/**
 * ═══════════════════════════════════════════════════════════════════════════
 * VOLTAGE ORCHESTRATOR - Credit & Lightning Payment Operations
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module voltage/voltage-orchestrator
 * @description Orchestrates Voltage Cloud operations for hashrate payments.
 *              Manages quotes, payments, and credit tracking.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import {
    VoltageClient,
    getVoltageClient,
    VoltageQuote,
    VoltagePayment,
    CreditSummary,
    CreditUsage,
} from '@/lib/voltage-client';
import { voltageConfig, voltageCreditConfig, isVoltageConfigured } from '@/config/voltage';

// ═══════════════════════════════════════════════════════════════════════════
// TYPES & INTERFACES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Payment result from orchestrator.
 */
export interface VoltagePaymentResult {
    success: boolean;
    quoteId: string;
    paymentId: string;
    amountMsats: number;
    amountUsd: number;
    rate: number;
    status: string;
    error?: string;
}

/**
 * Payment options for hashrate order.
 */
export interface HashratePaymentOptions {
    orderId: string;
    amountSats: number;
    lightningInvoice?: string;  // BOLT11 invoice from provider
    onchainAddress?: string;    // On-chain address if LN not available
    idempotencyKey?: string;
}

/**
 * Repayment calculation result.
 */
export interface RepaymentCalculation {
    totalUsedUsd: number;
    periodStart: Date;
    periodEnd: Date;
    daysRemaining: number;
    recommendedRepaymentUsd: number;
    btcNeededAtCurrentPrice: number;
}

// ═══════════════════════════════════════════════════════════════════════════
// VOLTAGE ORCHESTRATOR CLASS
// ═══════════════════════════════════════════════════════════════════════════

export class VoltageOrchestrator {
    private client: VoltageClient;
    private initialized: boolean = false;

    constructor(client?: VoltageClient) {
        this.client = client ?? getVoltageClient();
    }

    /**
     * Initialize the orchestrator.
     */
    async initialize(): Promise<void> {
        if (this.initialized) return;

        if (!isVoltageConfigured()) {
            logger.warn('Voltage not configured - orchestrator will operate in degraded mode');
        }

        this.initialized = true;
        logger.info('VoltageOrchestrator initialized');
    }

    /**
     * Check if Voltage is available.
     */
    isAvailable(): boolean {
        return isVoltageConfigured() && this.client.isReady();
    }

    // ════════════════════════════════════════════════════════════════════════
    // PAYMENT OPERATIONS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Pay for a hashrate order using Voltage credit.
     */
    async payForOrder(options: HashratePaymentOptions): Promise<VoltagePaymentResult> {
        await this.ensureInitialized();
        const startTime = Date.now();

        try {
            // 1. Check available credit
            const creditSummary = await this.getCreditSummary();
            if (creditSummary.availableUsd < 1) {
                throw new Error('Insufficient credit available');
            }

            // 2. Get quote
            const amountMsats = this.client.satsToMsats(options.amountSats);
            const quote = await this.client.getQuote({
                amountMsats,
                idempotencyKey: options.idempotencyKey
                    ? `quote_${options.idempotencyKey}`
                    : `quote_${options.orderId}`,
            });

            // Check if quote amount exceeds available credit
            if (quote.total_usd > creditSummary.availableUsd) {
                throw new Error(
                    `Quote amount ($${quote.total_usd.toFixed(2)}) exceeds available credit ($${creditSummary.availableUsd.toFixed(2)})`
                );
            }

            // 3. Execute payment
            let payment: VoltagePayment;

            if (options.lightningInvoice) {
                // Lightning payment (preferred)
                payment = await this.client.sendLightningPayment({
                    quoteId: quote.id,
                    paymentRequest: options.lightningInvoice,
                    idempotencyKey: options.idempotencyKey
                        ? `pay_${options.idempotencyKey}`
                        : `pay_${options.orderId}`,
                });
            } else if (options.onchainAddress) {
                // On-chain payment (fallback)
                payment = await this.client.sendOnchainPayment({
                    quoteId: quote.id,
                    address: options.onchainAddress,
                    amountMsats,
                    idempotencyKey: options.idempotencyKey
                        ? `pay_${options.idempotencyKey}`
                        : `pay_${options.orderId}`,
                });
            } else {
                throw new Error('Either lightningInvoice or onchainAddress is required');
            }

            // 4. Monitor payment
            payment = await this.client.monitorPayment(payment.id);

            // 5. Record credit usage
            await this.recordCreditUsage({
                amountUsd: quote.total_usd,
                amountMsats,
                quoteId: quote.id,
                paymentId: payment.id,
                orderId: options.orderId,
            });

            // 6. Update order in DB
            await this.updateOrderPayment(options.orderId, quote, payment);

            const result: VoltagePaymentResult = {
                success: payment.status === 'completed',
                quoteId: quote.id,
                paymentId: payment.id,
                amountMsats,
                amountUsd: quote.total_usd,
                rate: quote.rate,
                status: payment.status,
            };

            logger.info({
                orderId: options.orderId,
                paymentId: payment.id,
                amountUsd: quote.total_usd.toFixed(2),
                duration: Date.now() - startTime,
            }, 'Hashrate order paid via Voltage');

            return result;

        } catch (error) {
            logger.error({
                orderId: options.orderId,
                error: error instanceof Error ? error.message : error,
            }, 'Failed to pay for order via Voltage');

            return {
                success: false,
                quoteId: '',
                paymentId: '',
                amountMsats: 0,
                amountUsd: 0,
                rate: 0,
                status: 'failed',
                error: error instanceof Error ? error.message : String(error),
            };
        }
    }

    /**
     * Quick payment via Lightning invoice.
     */
    async payLightningInvoice(
        invoice: string,
        amountSats: number,
        metadata?: { orderId?: string }
    ): Promise<VoltagePaymentResult> {
        return this.payForOrder({
            orderId: metadata?.orderId ?? `ln_${Date.now()}`,
            amountSats,
            lightningInvoice: invoice,
        });
    }

    // ════════════════════════════════════════════════════════════════════════
    // CREDIT MANAGEMENT
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Get credit summary.
     */
    async getCreditSummary(): Promise<CreditSummary> {
        await this.ensureInitialized();

        const now = new Date();
        const periodStart = this.getBillingPeriodStart(now);
        const periodEnd = this.getBillingPeriodEnd(now);

        // Calculate used credit from database
        const usageRecords = await prisma.voltageCreditUsage.findMany({
            where: {
                createdAt: {
                    gte: periodStart,
                    lte: now,
                },
            },
        });

        const usedThisPeriodUsd = usageRecords.reduce(
            (sum, r) => sum + r.amountUsd,
            0
        );

        // Get total used (all time outstanding)
        const totalUsed = await prisma.voltageCreditUsage.aggregate({
            where: { repaidAt: null },
            _sum: { amountUsd: true },
        });

        const usedUsd = totalUsed._sum.amountUsd ?? 0;
        const availableUsd = voltageCreditConfig.totalCreditLimitUsd - usedUsd;

        return {
            totalLimitUsd: voltageCreditConfig.totalCreditLimitUsd,
            usedUsd,
            availableUsd: Math.max(0, availableUsd),
            usedThisPeriodUsd,
            periodStartDate: periodStart,
            periodEndDate: periodEnd,
            nextPaymentDue: this.getNextPaymentDue(now),
        };
    }

    /**
     * Calculate repayment details.
     */
    async calculateRepayment(): Promise<RepaymentCalculation> {
        const summary = await this.getCreditSummary();
        const now = new Date();

        const daysRemaining = Math.max(
            0,
            Math.ceil((summary.nextPaymentDue.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        );

        // Get current BTC price (placeholder - integrate with price feed)
        const btcPriceUsd = 95000; // TODO: Get from market signals

        const btcNeeded = summary.usedUsd / btcPriceUsd;

        return {
            totalUsedUsd: summary.usedUsd,
            periodStart: summary.periodStartDate,
            periodEnd: summary.periodEndDate,
            daysRemaining,
            recommendedRepaymentUsd: summary.usedUsd,
            btcNeededAtCurrentPrice: btcNeeded,
        };
    }

    /**
     * Mark credit as repaid.
     */
    async markRepaid(repaymentId: string, amountUsd: number): Promise<void> {
        await this.ensureInitialized();

        // Find oldest unrecovered usage records up to amount
        const records = await prisma.voltageCreditUsage.findMany({
            where: { repaidAt: null },
            orderBy: { createdAt: 'asc' },
        });

        let remaining = amountUsd;
        for (const record of records) {
            if (remaining <= 0) break;

            const applyAmount = Math.min(remaining, record.amountUsd);
            await prisma.voltageCreditUsage.update({
                where: { id: record.id },
                data: { repaidAt: new Date() },
            });

            remaining -= applyAmount;
        }

        // Record repayment
        await prisma.voltageRepayment.create({
            data: {
                repaymentId,
                amountUsd,
                repaidAt: new Date(),
            },
        });

        logger.info({ repaymentId, amountUsd }, 'Voltage credit marked as repaid');
    }

    // ════════════════════════════════════════════════════════════════════════
    // HEALTH & STATUS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Health check for Voltage integration.
     */
    async healthCheck(): Promise<{
        available: boolean;
        configured: boolean;
        creditAvailable: boolean;
        error?: string;
    }> {
        const configured = isVoltageConfigured();

        if (!configured) {
            return {
                available: false,
                configured: false,
                creditAvailable: false,
                error: 'Voltage not configured',
            };
        }

        try {
            const apiHealthy = await this.client.healthCheck();
            const creditSummary = await this.getCreditSummary();

            return {
                available: apiHealthy,
                configured: true,
                creditAvailable: creditSummary.availableUsd > 0,
            };
        } catch (error) {
            return {
                available: false,
                configured: true,
                creditAvailable: false,
                error: error instanceof Error ? error.message : String(error),
            };
        }
    }

    // ════════════════════════════════════════════════════════════════════════
    // PRIVATE HELPERS
    // ════════════════════════════════════════════════════════════════════════

    private async ensureInitialized(): Promise<void> {
        if (!this.initialized) {
            await this.initialize();
        }
    }

    private async recordCreditUsage(data: {
        amountUsd: number;
        amountMsats: number;
        quoteId: string;
        paymentId: string;
        orderId: string;
    }): Promise<void> {
        await prisma.voltageCreditUsage.create({
            data: {
                amountUsd: data.amountUsd,
                amountMsats: BigInt(data.amountMsats),
                quoteId: data.quoteId,
                paymentId: data.paymentId,
                orderId: data.orderId,
            },
        });
    }

    private async updateOrderPayment(
        orderId: string,
        quote: VoltageQuote,
        payment: VoltagePayment
    ): Promise<void> {
        await prisma.hashrateOrder.update({
            where: { id: orderId },
            data: {
                voltageQuoteId: quote.id,
                voltagePaymentId: payment.id,
                voltageAmountUsd: quote.total_usd,
                voltageRate: quote.rate,
                updatedAt: new Date(),
            },
        });
    }

    private getBillingPeriodStart(now: Date): Date {
        const start = new Date(now);
        start.setDate(voltageCreditConfig.billingCycleDay);
        start.setHours(0, 0, 0, 0);

        if (start > now) {
            start.setMonth(start.getMonth() - 1);
        }

        return start;
    }

    private getBillingPeriodEnd(now: Date): Date {
        const end = this.getBillingPeriodStart(now);
        end.setMonth(end.getMonth() + 1);
        return end;
    }

    private getNextPaymentDue(now: Date): Date {
        const due = this.getBillingPeriodEnd(now);
        due.setDate(due.getDate() + voltageCreditConfig.gracePeriodDays);
        return due;
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// FACTORY
// ═══════════════════════════════════════════════════════════════════════════

let voltageOrchestratorInstance: VoltageOrchestrator | null = null;

export function getVoltageOrchestrator(): VoltageOrchestrator {
    if (!voltageOrchestratorInstance) {
        voltageOrchestratorInstance = new VoltageOrchestrator();
    }
    return voltageOrchestratorInstance;
}

export function createVoltageOrchestrator(client?: VoltageClient): VoltageOrchestrator {
    return new VoltageOrchestrator(client);
}

export default VoltageOrchestrator;
