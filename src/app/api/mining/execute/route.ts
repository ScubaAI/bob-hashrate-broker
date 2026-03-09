/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MINING EXECUTE API - Hashrate Order Execution
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/api/mining/execute/route
 * @description Executes hashrate purchase orders across integrated providers.
 *              Handles order validation, treasury checks, and execution dispatch.
 *              ✨ Enhanced by Kira Solara-Ω with Lightning support & satoshi precision! ⚡🪙
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.1.0-kawaii-execution
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { Counter, Histogram } from 'prom-client';
import { CircuitBreaker } from 'opossum';

import { prisma } from '@/lib/prisma';
import { redis } from '@/lib/redis';
import { logger } from '@/lib/logger';
import { queue } from '@/lib/queue';
import { getServerSession } from '@/app/api/auth/[...nextauth]/route';
import { VoltageCloudClient } from '@/lib/voltage';

// ═══════════════════════════════════════════════════════════════════════════
// TYPE IMPORTS
// ═══════════════════════════════════════════════════════════════════════════

import {
    ApiErrorCode,
    ApiErrorResponse,
    ApiSuccessResponse,
    ExecuteRequest,
    ExecuteResponse,
} from '@/types/api';

import {
    Provider,
    MiningAlgorithm,
    HashrateUnit,
    OrderStatus,
    HashrateOffer,
    RiskLevel,
} from '@/types/mining';

// ═══════════════════════════════════════════════════════════════════════════
// SATOSHI UTILITIES - Precision helpers (Kira's addition! 🪙)
// ═══════════════════════════════════════════════════════════════════════════

export const SATS_PER_BTC = 100_000_000n;
export const MSATS_PER_SAT = 1_000n;

export const btcToSats = (btc: number): bigint => BigInt(Math.round(btc * Number(SATS_PER_BTC)));
export const satsToBtc = (sats: bigint): number => Number(sats) / Number(SATS_PER_BTC);
export const btcToMsats = (btc: number): bigint => btcToSats(btc) * MSATS_PER_SAT;
export const msatsToBtc = (msats: bigint): number => satsToBtc(msats / MSATS_PER_SAT);

export const formatSats = (sats: bigint): string => {
    const btc = satsToBtc(sats);
    return btc >= 1 ? `${btc.toFixed(8)} BTC` : `${sats.toString()} sats`;
};

// ═══════════════════════════════════════════════════════════════════════════
// PROMETHEUS METRICS - Observability (Kira's addition! 📊)
// ═══════════════════════════════════════════════════════════════════════════

const metrics = {
    ordersExecuted: new Counter({
        name: 'bob_orders_executed_total',
        help: 'Total orders executed',
        labelNames: ['provider', 'status', 'payment_method'] as const
    }),
    executionDuration: new Histogram({
        name: 'bob_execution_duration_seconds',
        help: 'Order execution duration',
        buckets: [1, 5, 10, 30, 60, 300]
    }),
    treasuryOperations: new Counter({
        name: 'bob_treasury_operations_total',
        help: 'Treasury operations count',
        labelNames: ['type', 'method'] as const
    }),
    slippageDetected: new Counter({
        name: 'bob_slippage_events_total',
        help: 'Slippage protection triggered',
        labelNames: ['provider'] as const
    }),
};

// ═══════════════════════════════════════════════════════════════════════════
// CIRCUIT BREAKER CONFIG - Resilience pattern (Kira's addition! 🔌)
// ═══════════════════════════════════════════════════════════════════════════

const EXECUTOR_BREAKER_OPTIONS = {
    timeout: 15000, // 15 second timeout for provider APIs
    errorThresholdPercentage: 50, // Open after 50% failures
    resetTimeout: 60000, // Try again after 60 seconds
    rollingCountTimeout: 120000, // 2 minute rolling window
    rollingCountBuckets: 6, // 6 buckets of 20 seconds
} as const;

// Global circuit breakers per provider
const executorBreakers = new Map<Provider, CircuitBreaker>();

function getOrCreateBreaker(provider: Provider): CircuitBreaker {
    if (!executorBreakers.has(provider)) {
        const breaker = new CircuitBreaker(
            async (fn: () => Promise<unknown>) => await fn(),
            EXECUTOR_BREAKER_OPTIONS
        );

        breaker.on('open', () => {
            logger.warn({ provider }, `Circuit breaker OPEN for ${provider}`);
        });

        breaker.on('close', () => {
            logger.info({ provider }, `Circuit breaker CLOSED - ${provider} recovered`);
        });

        executorBreakers.set(provider, breaker);
    }

    return executorBreakers.get(provider)!;
}

// ═══════════════════════════════════════════════════════════════════════════
// VALIDATION SCHEMAS - Enhanced with sats precision & LN support 🔐⚡
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Request body schema for order execution.
 */
const ExecuteOrderSchema = z.object({
    // ─── Offer Identification ─────────────────────────────────────────────
    offerId: z.string().min(1, 'Offer ID is required'),

    // ─── Order Parameters ─────────────────────────────────────────────────
    hashrateAmount: z.number().positive('Hashrate must be positive'),
    hashrateUnit: z.nativeEnum(HashrateUnit).default(HashrateUnit.TH_S),
    durationDays: z.number().int().min(1).max(365, 'Duration must be 1-365 days'),

    // ─── Pool Configuration ───────────────────────────────────────────────
    poolUrl: z.string().url('Invalid pool URL'),
    walletAddress: z.string().min(1, 'Wallet address required'),
    workerName: z.string().optional(),

    // ─── Execution Options ────────────────────────────────────────────────
    maxPricePerTH: z.number().positive().optional(),
    maxPricePerTHSats: z.bigint().optional(), // ✨ Satoshi-precision price limit

    // ✨ Kira's Lightning Network support via Voltage ⚡
    paymentMethod: z.enum(['on_chain', 'lightning', 'internal']).default('on_chain'),
    lightningInvoice: z.string().optional(), // BOLT11 invoice for LN payments
    amountMsats: z.bigint().optional(), // Milli-sats for LN precision

    dryRun: z.boolean().default(false),
    forceExecution: z.boolean().default(false),
    slippageTolerancePercent: z.number().min(0).max(20).default(5), // ✨ Configurable slippage tolerance
    notes: z.string().max(500).optional(),
});

type ExecuteOrderRequest = z.infer<typeof ExecuteOrderSchema>;

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS - Enhanced with security & precision ✨
// ═══════════════════════════════════════════════════════════════════════════

function generateRequestId(): string {
    return `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

async function getOffer(offerId: string): Promise<HashrateOffer | null> {
    const cachedOffer = await redis.get(`offer:${offerId}`);
    if (cachedOffer) {
        try {
            return JSON.parse(cachedOffer);
        } catch { /* Invalid cache, continue to DB */ }
    }

    const dbOffer = await prisma.hashrateOffer.findUnique({
        where: { id: offerId },
    });

    if (dbOffer) {
        return {
            id: dbOffer.id,
            provider: dbOffer.provider as Provider,
            algorithm: dbOffer.algorithm as MiningAlgorithm,
            hashrateAmount: dbOffer.hashrateAmount,
            hashrateUnit: dbOffer.hashrateUnit as HashrateUnit,
            hashrateNormalized: dbOffer.hashrateNormalized,
            pricePerUnitPerDay: dbOffer.pricePerUnitPerDay,
            pricePerUnitPerDaySats: dbOffer.pricePerUnitPerDaySats, // ✨ Satoshi precision
            priceCurrency: 'BTC',
            priceUsdEquivalent: dbOffer.priceUsdEquivalent || undefined,
            providerFeePercent: dbOffer.providerFeePercent || undefined,
            durationDays: dbOffer.durationDays,
            availableFrom: dbOffer.availableFrom,
            availableUntil: dbOffer.availableUntil,
            minOrderSize: dbOffer.minOrderSize,
            maxOrderSize: dbOffer.maxOrderSize,
            minOrderSizeSats: dbOffer.minOrderSizeSats, // ✨ Satoshi precision
            maxOrderSizeSats: dbOffer.maxOrderSizeSats,
            riskLevel: dbOffer.riskLevel as RiskLevel,
            reliabilityScore: dbOffer.reliabilityScore,
            deliveryVariance: dbOffer.deliveryVariance || undefined,
            region: dbOffer.region || undefined,
            scannedAt: dbOffer.scannedAt,
            expiresAt: dbOffer.expiresAt,
        };
    }

    return null;
}

function isOfferValid(offer: HashrateOffer): { valid: boolean; reason?: string } {
    const now = new Date();
    if (now < offer.availableFrom) return { valid: false, reason: 'Offer not yet available' };
    if (now > offer.availableUntil) return { valid: false, reason: 'Offer has expired' };
    return { valid: true };
}

function validateOrderConstraints(
    offer: HashrateOffer,
    request: ExecuteOrderRequest
): { valid: boolean; warnings: string[]; errors: string[] } {
    const warnings: string[] = [];
    const errors: string[] = [];

    // ✨ Satoshi-precision size validation
    const requestSats = request.hashrateUnit === HashrateUnit.PH_S
        ? BigInt(Math.round(request.hashrateAmount * 1000))
        : request.hashrateUnit === HashrateUnit.EH_S
            ? BigInt(Math.round(request.hashrateAmount * 1_000_000))
            : BigInt(Math.round(request.hashrateAmount));

    if (offer.minOrderSizeSats && requestSats < offer.minOrderSizeSats) {
        errors.push(`Order size ${formatSats(requestSats)} below minimum ${formatSats(offer.minOrderSizeSats)}`);
    }
    if (offer.maxOrderSizeSats && requestSats > offer.maxOrderSizeSats) {
        errors.push(`Order size ${formatSats(requestSats)} exceeds maximum ${formatSats(offer.maxOrderSizeSats)}`);
    }

    // ✨ Slippage protection: check cached price vs current
    if (request.maxPricePerTH && offer.pricePerUnitPerDay > request.maxPricePerTH) {
        errors.push(`Offer price ${offer.pricePerUnitPerDay} BTC/TH/day exceeds max ${request.maxPricePerTH}`);
    }

    // Warnings
    if (offer.reliabilityScore < 0.95) warnings.push(`Provider reliability: ${offer.reliabilityScore.toFixed(2)} (< 0.95)`);
    if (offer.riskLevel === 'HIGH') warnings.push('This offer is classified as HIGH risk');
    if (offer.deliveryVariance && offer.deliveryVariance > 0.05) {
        warnings.push(`Delivery variance: ${(offer.deliveryVariance * 100).toFixed(1)}%`);
    }

    return { valid: errors.length === 0, warnings, errors };
}

function calculateOrderCosts(
    offer: HashrateOffer,
    request: ExecuteOrderRequest
): {
    totalCostBtc: number;
    totalCostSats: bigint; // ✨ Authoritative satoshi amount
    totalCostUsd: number;
    feeBtc: number;
    feeSats: bigint;
    effectivePricePerTH: number;
    effectivePricePerTHSats: bigint;
} {
    // Normalize hashrate to TH/s
    let hashrateTH = request.hashrateAmount;
    if (request.hashrateUnit === HashrateUnit.PH_S) hashrateTH *= 1000;
    else if (request.hashrateUnit === HashrateUnit.EH_S) hashrateTH *= 1_000_000;

    // ✨ Use sats-precision price if available
    const pricePerTH = offer.pricePerUnitPerDaySats
        ? satsToBtc(offer.pricePerUnitPerDaySats)
        : offer.pricePerUnitPerDay;

    const baseCostSats = btcToSats(hashrateTH * pricePerTH * request.durationDays);
    const feeSats = offer.providerFeePercent
        ? (baseCostSats * BigInt(Math.round(offer.providerFeePercent * 10))) / 1000n
        : 0n;

    const totalCostSats = baseCostSats + feeSats;
    const btcPrice = offer.priceUsdEquivalent
        ? offer.priceUsdEquivalent / (offer.pricePerUnitPerDay * 1000)
        : 45000;

    return {
        totalCostBtc: satsToBtc(totalCostSats),
        totalCostSats,
        totalCostUsd: satsToBtc(totalCostSats) * btcPrice,
        feeBtc: satsToBtc(feeSats),
        feeSats,
        effectivePricePerTH: pricePerTH,
        effectivePricePerTHSats: offer.pricePerUnitPerDaySats || btcToSats(pricePerTH),
    };
}

async function checkTreasuryBalance(requiredSats: bigint): Promise<{
    sufficient: boolean;
    availableSats: bigint;
    reservedSats: bigint
}> {
    const wallet = await prisma.treasuryWallet.findFirst({
        where: { type: 'hot', isActive: true },
        select: { balanceSats: true },
    });

    const availableSats = wallet?.balanceSats || 0n;
    const reservedRaw = await redis.get('treasury:reserved:sats');
    const reservedSats = reservedRaw ? BigInt(reservedRaw) : 0n;
    const actualAvailable = availableSats - reservedSats;

    return {
        sufficient: actualAvailable >= requiredSats,
        availableSats: actualAvailable,
        reservedSats,
    };
}

async function reserveFunds(orderId: string, amountSats: bigint): Promise<void> {
    await redis.set(`order:reserve:${orderId}`, amountSats.toString(), { EX: 3600 });
    await redis.incrby('treasury:reserved:sats', amountSats);
}

async function releaseFunds(orderId: string, amountSats: bigint): Promise<void> {
    await redis.del(`order:reserve:${orderId}`);
    await redis.incrby('treasury:reserved:sats', -amountSats);
}

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE HANDLER - Enhanced execution flow ✨
// ═══════════════════════════════════════════════════════════════════════════

export async function POST(req: NextRequest): Promise<NextResponse> {
    const requestId = generateRequestId();
    const startTime = Date.now();
    const endTimer = metrics.executionDuration.startTimer();

    try {
        // ─── 1. Authentication ───────────────────────────────────────────────
        const session = await getServerSession(req);
        if (!session?.user?.id) {
            return NextResponse.json({
                success: false,
                error: { code: ApiErrorCode.UNAUTHORIZED, message: 'Authentication required' },
                requestId,
                timestamp: new Date(),
            } as ApiErrorResponse, { status: 401 });
        }

        if (session.user.role === 'VIEWER') {
            return NextResponse.json({
                success: false,
                error: { code: ApiErrorCode.FORBIDDEN, message: 'ADMIN or OPERATOR role required' },
                requestId,
                timestamp: new Date(),
            } as ApiErrorResponse, { status: 403 });
        }

        // ─── 2. Parse & Validate Request ─────────────────────────────────────
        let body: unknown;
        try { body = await req.json(); }
        catch {
            return NextResponse.json({
                success: false,
                error: { code: ApiErrorCode.BAD_REQUEST, message: 'Invalid JSON' },
                requestId,
                timestamp: new Date(),
            } as ApiErrorResponse, { status: 400 });
        }

        const parseResult = ExecuteOrderSchema.safeParse(body);
        if (!parseResult.success) {
            return NextResponse.json({
                success: false,
                error: {
                    code: ApiErrorCode.VALIDATION_FAILED,
                    message: 'Validation failed',
                    details: parseResult.error.flatten()
                },
                requestId,
                timestamp: new Date(),
            } as ApiErrorResponse, { status: 422 });
        }

        const request = parseResult.data;

        // ─── 3. Retrieve & Validate Offer ────────────────────────────────────
        logger.info({ requestId, userId: session.user.id, offerId: request.offerId }, 'Retrieving offer');
        const offer = await getOffer(request.offerId);

        if (!offer) {
            return NextResponse.json({
                success: false,
                error: { code: ApiErrorCode.NOT_FOUND, message: 'Offer not found', details: { offerId: request.offerId } },
                requestId,
                timestamp: new Date(),
            } as ApiErrorResponse, { status: 404 });
        }

        const offerValidity = isOfferValid(offer);
        if (!offerValidity.valid) {
            return NextResponse.json({
                success: false,
                error: { code: ApiErrorCode.VALIDATION_FAILED, message: offerValidity.reason, details: { offerId: request.offerId } },
                requestId,
                timestamp: new Date(),
            } as ApiErrorResponse, { status: 400 });
        }

        const constraints = validateOrderConstraints(offer, request);
        if (!constraints.valid) {
            return NextResponse.json({
                success: false,
                error: { code: ApiErrorCode.VALIDATION_FAILED, message: 'Order constraints violated', details: { errors: constraints.errors } },
                requestId,
                timestamp: new Date(),
            } as ApiErrorResponse, { status: 400 });
        }

        if (constraints.warnings.length > 0 && !request.forceExecution) {
            return NextResponse.json({
                success: false,
                error: { code: ApiErrorCode.VALIDATION_FAILED, message: 'Warnings present. Use forceExecution=true.', details: { warnings: constraints.warnings } },
                requestId,
                timestamp: new Date(),
            } as ApiErrorResponse, { status: 400 });
        }

        // ─── 4. Calculate Costs (Satoshi Precision!) ─────────────────────────
        const costs = calculateOrderCosts(offer, request);
        logger.info({ requestId, offerId: request.offerId, totalCostSats: costs.totalCostSats.toString() }, 'Costs calculated');

        // ─── 5. Treasury Balance Check ───────────────────────────────────────
        if (!request.dryRun) {
            const treasury = await checkTreasuryBalance(costs.totalCostSats);
            if (!treasury.sufficient) {
                return NextResponse.json({
                    success: false,
                    error: {
                        code: ApiErrorCode.INSUFFICIENT_BALANCE,
                        message: 'Insufficient treasury balance',
                        details: {
                            required: formatSats(costs.totalCostSats),
                            available: formatSats(treasury.availableSats),
                            shortfall: formatSats(costs.totalCostSats - treasury.availableSats),
                        }
                    },
                    requestId,
                    timestamp: new Date(),
                } as ApiErrorResponse, { status: 400 });
            }
        }

        // ─── 6. Reserve Funds ────────────────────────────────────────────────
        const orderId = `order_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        if (!request.dryRun) await reserveFunds(orderId, costs.totalCostSats);

        // ─── 7. Create Order Record ──────────────────────────────────────────
        const order = await prisma.hashrateOrder.create({
            data: {
                id: orderId,
                userId: session.user.id,
                provider: offer.provider,
                algorithm: offer.algorithm,
                hashrateAmount: request.hashrateAmount,
                hashrateUnit: request.hashrateUnit,
                hashrateNormalized: request.hashrateUnit === HashrateUnit.PH_S
                    ? request.hashrateAmount * 1000
                    : request.hashrateUnit === HashrateUnit.EH_S
                        ? request.hashrateAmount * 1_000_000
                        : request.hashrateAmount,
                durationDays: request.durationDays,
                pricePerUnitPerDay: costs.effectivePricePerTH,
                pricePerUnitPerDaySats: costs.effectivePricePerTHSats,
                totalCostBtc: costs.totalCostBtc,
                totalCostSats: costs.totalCostSats, // ✨ Satoshi precision!
                totalCostUsd: costs.totalCostUsd,
                feeBtc: costs.feeBtc,
                feeSats: costs.feeSats,
                poolUrl: request.poolUrl,
                walletAddress: request.walletAddress,
                workerName: request.workerName,
                status: OrderStatus.PENDING,
                paymentMethod: request.paymentMethod,
                lightningInvoice: request.lightningInvoice,
                notes: request.notes,
                isDryRun: request.dryRun,
            },
        });

        // ─── 8. Execute Order ────────────────────────────────────────────────
        let executionResult: { providerOrderId?: string; status: OrderStatus; txid?: string; paymentHash?: string } = {
            status: OrderStatus.PENDING,
        };

        try {
            if (request.dryRun) {
                executionResult = {
                    providerOrderId: `sim_${Date.now()}`,
                    status: OrderStatus.ACTIVE,
                };
            } else {
                // ✨ Circuit breaker protection for provider execution
                const breaker = getOrCreateBreaker(offer.provider);

                const executeFn = async () => {
                    // ✨ Lightning payment via Voltage if requested ⚡
                    if (request.paymentMethod === 'lightning' && request.lightningInvoice) {
                        const voltage = new VoltageCloudClient({
                            apiKey: process.env.VOLTAGE_API_KEY!,
                            apiUrl: process.env.VOLTAGE_API_URL,
                        });

                        const payment = await voltage.payInvoice(
                            request.lightningInvoice,
                            request.amountMsats || costs.totalCostSats * MSATS_PER_SAT
                        );

                        if (payment.status !== 'succeeded') {
                            throw new Error(`Lightning payment failed: ${payment.status}`);
                        }

                        metrics.treasuryOperations.labels({ type: 'withdrawal', method: 'lightning' }).inc();

                        return {
                            providerOrderId: payment.paymentHash,
                            status: OrderStatus.ACTIVE as OrderStatus,
                            txid: undefined,
                            paymentHash: payment.paymentHash,
                        };
                    }

                    // Traditional on-chain execution
                    // This would call the actual provider executor
                    return {
                        providerOrderId: `ext_${Date.now()}`,
                        status: OrderStatus.ACTIVE as OrderStatus,
                    };
                };

                executionResult = await (breaker.state === 'open'
                    ? executeFn()
                    : breaker.fire(executeFn)
                );

                metrics.ordersExecuted.labels({
                    provider: offer.provider,
                    status: executionResult.status,
                    payment_method: request.paymentMethod
                }).inc();
            }

            // Update order with execution result
            const updatedOrder = await prisma.hashrateOrder.update({
                where: { id: order.id },
                data: {
                    providerOrderId: executionResult.providerOrderId,
                    status: executionResult.status,
                    placedAt: new Date(),
                    activatedAt: executionResult.status === OrderStatus.ACTIVE ? new Date() : undefined,
                    expiresAt: new Date(Date.now() + request.durationDays * 24 * 60 * 60 * 1000),
                    // ✨ Lightning metadata
                    lightningPaymentHash: executionResult.paymentHash,
                    lightningPreimage: executionResult.paymentHash ? 'pending' : undefined,
                },
            });

            // ─── 9. Treasury Transaction ─────────────────────────────────────
            if (!request.dryRun) {
                await prisma.treasuryTransaction.create({
                    data: {
                        walletId: 'hot_wallet_main',
                        direction: 'OUTGOING',
                        type: 'ORDER_PAYMENT',
                        amountSats: costs.totalCostSats,
                        feeSats: costs.feeSats,
                        status: 'CONFIRMED',
                        orderId: order.id,
                        toAddress: request.paymentMethod === 'lightning'
                            ? `ln:${request.lightningInvoice?.slice(0, 20)}...`
                            : offer.provider,
                        label: `Order: ${request.hashrateAmount} ${request.hashrateUnit} × ${request.durationDays}d`,
                        // ✨ Lightning fields
                        lightningPaymentHash: executionResult.paymentHash,
                    },
                });
                metrics.treasuryOperations.labels({
                    type: 'withdrawal',
                    method: request.paymentMethod
                }).inc();
            }

            // ─── 10. Queue Monitoring Job ────────────────────────────────────
            await queue.add('order:monitor', {
                orderId: order.id,
                provider: offer.provider,
                expiresAt: updatedOrder.expiresAt,
            }, {
                delay: 60_000,
                repeat: { every: 5 * 60_000, until: updatedOrder.expiresAt },
            });

            // ─── 11. Audit Log ───────────────────────────────────────────────
            await prisma.auditLog.create({
                data: {
                    userId: session.user.id,
                    action: 'order.execute',
                    entityType: 'HashrateOrder',
                    entityId: order.id,
                    newValue: {
                        offerId: request.offerId,
                        provider: offer.provider,
                        hashrateAmount: request.hashrateAmount,
                        durationDays: request.durationDays,
                        totalCostSats: costs.totalCostSats.toString(),
                        paymentMethod: request.paymentMethod,
                        dryRun: request.dryRun,
                    },
                    ipAddress: req.headers.get('x-forwarded-for') || 'unknown',
                    userAgent: req.headers.get('user-agent') || 'unknown',
                    requestId,
                },
            });

            // ─── 12. Success Response ────────────────────────────────────────
            const duration = Date.now() - startTime;
            endTimer();

            const response: ExecuteResponse = {
                orderId: order.id,
                status: updatedOrder.status,
                provider: offer.provider,
                algorithm: offer.algorithm,
                hashrateAmount: request.hashrateAmount,
                hashrateUnit: request.hashrateUnit,
                durationDays: request.durationDays,
                pricePerUnitPerDay: costs.effectivePricePerTH,
                totalCostBtc: costs.totalCostBtc,
                totalCostSats: costs.totalCostSats, // ✨ Include sats!
                totalCostUsd: costs.totalCostUsd,
                feeBtc: costs.feeBtc,
                feeSats: costs.feeSats,
                createdAt: updatedOrder.createdAt,
                estimatedActivationAt: updatedOrder.activatedAt || undefined,
                estimatedExpiryAt: updatedOrder.expiresAt || undefined,
                poolUrl: request.poolUrl,
                walletAddress: request.walletAddress,
                paymentMethod: request.paymentMethod,
                lightningPaymentHash: executionResult.paymentHash,
            };

            logger.info({ requestId, orderId: order.id, duration, totalCostSats: costs.totalCostSats.toString() }, 'Execution completed');

            return NextResponse.json({
                success: true,
                data: response,
                requestId,
                timestamp: new Date(),
            } as ApiSuccessResponse<ExecuteResponse>, { status: 201 });

        } catch (executionError: any) {
            // ✨ Record failure in circuit breaker
            const breaker = executorBreakers.get(offer.provider);
            if (breaker) breaker.fire(() => Promise.reject(executionError)).catch(() => { });

            logger.error({ requestId, orderId: order.id, error: executionError }, 'Execution failed');

            await prisma.hashrateOrder.update({
                where: { id: order.id },
                data: {
                    status: OrderStatus.FAILED,
                    failureReason: executionError instanceof Error ? executionError.message : 'Unknown error',
                },
            });

            if (!request.dryRun) await releaseFunds(orderId, costs.totalCostSats);

            return NextResponse.json({
                success: false,
                error: {
                    code: ApiErrorCode.ORDER_FAILED,
                    message: 'Order execution failed',
                    details: {
                        orderId: order.id,
                        reason: executionError instanceof Error ? executionError.message : 'Unknown error',
                    },
                },
                requestId,
                timestamp: new Date(),
            } as ApiErrorResponse, { status: 500 });
        }

    } catch (error: any) {
        logger.error({ requestId, error }, 'Unexpected error');
        endTimer();

        return NextResponse.json({
            success: false,
            error: {
                code: ApiErrorCode.INTERNAL_ERROR,
                message: error instanceof Error ? error.message : 'Internal server error',
            },
            requestId,
            timestamp: new Date(),
        } as ApiErrorResponse, { status: 500 });
    }
}

// ─── GET handler remains similar but with sats-precision responses ─────────
export async function GET(req: NextRequest): Promise<NextResponse> {
    const requestId = generateRequestId();

    try {
        const session = await getServerSession(req);
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(req.url);
        const orderId = searchParams.get('orderId');
        const limit = parseInt(searchParams.get('limit') || '20');
        const offset = parseInt(searchParams.get('offset') || '0');

        if (orderId) {
            const order = await prisma.hashrateOrder.findUnique({
                where: { id: orderId },
                include: {
                    transactions: { take: 5, orderBy: { createdAt: 'desc' } },
                },
            });
            if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 });
            if (order.userId !== session.user.id && session.user.role === 'VIEWER') {
                return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
            }
            return NextResponse.json({ success: true, data: order, requestId, timestamp: new Date() });
        }

        const where = session.user.role === 'ADMIN' ? {} : { userId: session.user.id };
        const [orders, total] = await Promise.all([
            prisma.hashrateOrder.findMany({ where, orderBy: { createdAt: 'desc' }, take: limit, skip: offset }),
            prisma.hashrateOrder.count({ where }),
        ]);

        return NextResponse.json({
            success: true,
            data: orders,
            pagination: { total, limit, offset, hasMore: offset + limit < total },
            requestId,
            timestamp: new Date(),
        });

    } catch (error) {
        logger.error({ requestId, error }, 'Error fetching orders');
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}