/**
 * ═══════════════════════════════════════════════════════════════════════════
 * VOLTAGE CLIENT - Lightning & Credit API
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module lib/voltage-client
 * @description API client for Voltage Cloud operations.
 *              Lightning payments, quotes, and credit management.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

import axios, { AxiosInstance } from 'axios';
import { logger } from '@/lib/logger';
import { voltageConfig, isVoltageConfigured } from '@/config/voltage';

// ═══════════════════════════════════════════════════════════════════════════
// TYPES & INTERFACES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Voltage quote for payment.
 */
export interface VoltageQuote {
    id: string;
    line_of_credit_id: string;
    amount_msats: number;
    rate: number;           // Conversion rate
    fee_msats: number;
    total_usd: number;
    expires_at: string;
    created_at: string;
}

/**
 * Voltage payment status.
 */
export type PaymentStatus =
    | 'pending'
    | 'processing'
    | 'completed'
    | 'failed'
    | 'expired';

/**
 * Voltage payment result.
 */
export interface VoltagePayment {
    id: string;
    quote_id: string;
    wallet_id: string;
    amount_msats: number;
    amount_usd: number;
    status: PaymentStatus;
    type: 'bolt11' | 'onchain';
    created_at: string;
    completed_at?: string;
    error?: string;
}

/**
 * Quote request options.
 */
export interface GetQuoteOptions {
    amountMsats: number;
    lineOfCreditId?: string;
    idempotencyKey?: string;
}

/**
 * Lightning payment options.
 */
export interface SendLightningOptions {
    quoteId: string;
    paymentRequest: string;  // BOLT11 invoice
    walletId?: string;
    idempotencyKey?: string;
}

/**
 * On-chain payment options.
 */
export interface SendOnchainOptions {
    quoteId: string;
    address: string;
    amountMsats: number;
    walletId?: string;
    idempotencyKey?: string;
}

/**
 * Credit usage record.
 */
export interface CreditUsage {
    id: string;
    amountUsd: number;
    amountMsats: number;
    quoteId: string;
    paymentId: string;
    createdAt: Date;
}

/**
 * Credit summary.
 */
export interface CreditSummary {
    totalLimitUsd: number;
    usedUsd: number;
    availableUsd: number;
    usedThisPeriodUsd: number;
    periodStartDate: Date;
    periodEndDate: Date;
    nextPaymentDue: Date;
}

// ═══════════════════════════════════════════════════════════════════════════
// VOLTAGE CLIENT CLASS
// ═══════════════════════════════════════════════════════════════════════════

export class VoltageClient {
    private client: AxiosInstance;
    private requestCount: number = 0;
    private windowStart: number = Date.now();

    private readonly RATE_LIMIT_MAX = 100;
    private readonly RATE_LIMIT_WINDOW = 60000; // 1 minute

    constructor() {
        this.client = axios.create({
            baseURL: voltageConfig.baseUrl,
            timeout: 30000,
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': voltageConfig.apiKey,
            },
        });

        logger.info('VoltageClient initialized');
    }

    /**
     * Check if Voltage is configured and ready.
     */
    isReady(): boolean {
        return isVoltageConfigured();
    }

    // ════════════════════════════════════════════════════════════════════════
    // QUOTE OPERATIONS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Get a quote for payment.
     */
    async getQuote(options: GetQuoteOptions): Promise<VoltageQuote> {
        await this.checkRateLimit();

        const lineOfCreditId = options.lineOfCreditId ?? voltageConfig.lineOfCreditId;
        const idempotencyKey = options.idempotencyKey ?? this.generateIdempotencyKey();

        logger.info({
            amountMsats: options.amountMsats,
            lineOfCreditId,
        }, 'Requesting Voltage quote');

        const response = await this.client.post<VoltageQuote>(
            '/quotes',
            {
                id: idempotencyKey,
                line_of_credit_id: lineOfCreditId,
                amount_msats: options.amountMsats,
            }
        );

        logger.info({
            quoteId: response.data.id,
            rate: response.data.rate,
            totalUsd: response.data.total_usd,
        }, 'Voltage quote obtained');

        return response.data;
    }

    // ════════════════════════════════════════════════════════════════════════
    // PAYMENT OPERATIONS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Send a Lightning payment (BOLT11).
     */
    async sendLightningPayment(options: SendLightningOptions): Promise<VoltagePayment> {
        await this.checkRateLimit();

        const walletId = options.walletId ?? voltageConfig.usdWalletId;
        const idempotencyKey = options.idempotencyKey ?? this.generateIdempotencyKey();

        logger.info({
            quoteId: options.quoteId,
            walletId,
        }, 'Sending Lightning payment via Voltage');

        const response = await this.client.post<VoltagePayment>(
            '/payments',
            {
                id: idempotencyKey,
                wallet_id: walletId,
                quote_id: options.quoteId,
                type: 'bolt11',
                data: {
                    payment_request: options.paymentRequest,
                },
            }
        );

        logger.info({
            paymentId: response.data.id,
            status: response.data.status,
        }, 'Lightning payment initiated');

        return response.data;
    }

    /**
     * Send an on-chain Bitcoin payment.
     */
    async sendOnchainPayment(options: SendOnchainOptions): Promise<VoltagePayment> {
        await this.checkRateLimit();

        const walletId = options.walletId ?? voltageConfig.usdWalletId;
        const idempotencyKey = options.idempotencyKey ?? this.generateIdempotencyKey();

        logger.info({
            quoteId: options.quoteId,
            address: options.address,
            amountMsats: options.amountMsats,
        }, 'Sending on-chain payment via Voltage');

        const response = await this.client.post<VoltagePayment>(
            '/payments',
            {
                id: idempotencyKey,
                wallet_id: walletId,
                quote_id: options.quoteId,
                type: 'onchain',
                data: {
                    address: options.address,
                    amount_msats: options.amountMsats,
                },
            }
        );

        logger.info({
            paymentId: response.data.id,
            status: response.data.status,
        }, 'On-chain payment initiated');

        return response.data;
    }

    /**
     * Get payment status.
     */
    async getPaymentStatus(paymentId: string): Promise<VoltagePayment> {
        await this.checkRateLimit();

        const response = await this.client.get<VoltagePayment>(
            `/payments/${paymentId}`
        );

        return response.data;
    }

    /**
     * Monitor payment until completion or failure.
     */
    async monitorPayment(
        paymentId: string,
        options?: {
            timeoutMs?: number;
            pollIntervalMs?: number;
        }
    ): Promise<VoltagePayment> {
        const timeoutMs = options?.timeoutMs ?? 120000; // 2 minutes
        const pollIntervalMs = options?.pollIntervalMs ?? 2000; // 2 seconds
        const startTime = Date.now();

        while (Date.now() - startTime < timeoutMs) {
            const payment = await this.getPaymentStatus(paymentId);

            if (payment.status === 'completed') {
                logger.info({ paymentId }, 'Payment completed successfully');
                return payment;
            }

            if (payment.status === 'failed' || payment.status === 'expired') {
                logger.error({
                    paymentId,
                    status: payment.status,
                    error: payment.error,
                }, 'Payment failed');
                throw new Error(`Payment ${payment.status}: ${payment.error ?? 'Unknown error'}`);
            }

            await this.sleep(pollIntervalMs);
        }

        throw new Error(`Payment monitoring timeout for ${paymentId}`);
    }

    // ════════════════════════════════════════════════════════════════════════
    // HELPER METHODS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Convert BTC to millisatoshis.
     */
    btcToMsats(btc: number): number {
        return Math.floor(btc * 100_000_000_000); // BTC * 100B
    }

    /**
     * Convert satoshis to millisatoshis.
     */
    satsToMsats(sats: number): number {
        return sats * 1000;
    }

    /**
     * Convert millisatoshis to satoshis.
     */
    msatsToSats(msats: number): number {
        return Math.floor(msats / 1000);
    }

    /**
     * Convert millisatoshis to BTC.
     */
    msatsToBtc(msats: number): number {
        return msats / 100_000_000_000;
    }

    /**
     * Health check.
     */
    async healthCheck(): Promise<boolean> {
        try {
            // Try a minimal quote to verify API connectivity
            await this.getQuote({ amountMsats: 1 });
            return true;
        } catch {
            return false;
        }
    }

    // ════════════════════════════════════════════════════════════════════════
    // PRIVATE HELPERS
    // ════════════════════════════════════════════════════════════════════════

    private async checkRateLimit(): Promise<void> {
        const now = Date.now();

        if (now - this.windowStart > this.RATE_LIMIT_WINDOW) {
            this.requestCount = 0;
            this.windowStart = now;
        }

        if (this.requestCount >= this.RATE_LIMIT_MAX) {
            const wait = this.RATE_LIMIT_WINDOW - (now - this.windowStart);
            await this.sleep(wait);
            this.requestCount = 0;
        }

        this.requestCount++;
    }

    private generateIdempotencyKey(): string {
        return `${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// FACTORY
// ═══════════════════════════════════════════════════════════════════════════

let voltageClientInstance: VoltageClient | null = null;

export function getVoltageClient(): VoltageClient {
    if (!voltageClientInstance) {
        voltageClientInstance = new VoltageClient();
    }
    return voltageClientInstance;
}

export function createVoltageClient(): VoltageClient {
    return new VoltageClient();
}

export default VoltageClient;
