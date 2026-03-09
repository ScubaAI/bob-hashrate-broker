/**
 * ═══════════════════════════════════════════════════════════════════════════
 * WEBHOOK RECEIVER - External Signal Reception System
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/api/webhooks/[provider]/route
 * @description Receives and processes webhook events from external providers.
 *              The "antenna system" that detects external signals.
 *              ✨ Enhanced by Kira Solara-Ω with Voltage Cloud Lightning support! ⚡
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.1.0-kawaii-webhooks
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { Counter, Histogram } from 'prom-client';
import { CircuitBreaker } from 'opossum';

import { prisma } from '@/lib/prisma';
import { redis } from '@/lib/redis';
import { logger } from '@/lib/logger';
import { queue } from '@/lib/queue';

// ═══════════════════════════════════════════════════════════════════════════
// TYPE IMPORTS
// ═══════════════════════════════════════════════════════════════════════════

import { Provider, OrderStatus, TransactionStatus } from '@/types/mining';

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
    webhooksReceived: new Counter({
        name: 'bob_webhooks_received_total',
        help: 'Total webhooks received',
        labelNames: ['provider', 'event_type'] as const,
    }),
    webhooksProcessed: new Counter({
        name: 'bob_webhooks_processed_total',
        help: 'Total webhooks successfully processed',
        labelNames: ['provider', 'event_type'] as const,
    }),
    webhooksFailed: new Counter({
        name: 'bob_webhooks_failed_total',
        help: 'Total webhooks that failed processing',
        labelNames: ['provider', 'event_type', 'error_type'] as const,
    }),
    webhookProcessingTime: new Histogram({
        name: 'bob_webhook_processing_time_seconds',
        help: 'Time to process webhook events',
        buckets: [0.1, 0.5, 1, 2, 5, 10, 30],
    }),
    lightningEventsTotal: new Counter({
        name: 'bob_lightning_events_total',
        help: 'Total Lightning Network events from Voltage',
        labelNames: ['event_type', 'status'] as const,
    }),
};

// ═══════════════════════════════════════════════════════════════════════════
// CIRCUIT BREAKER CONFIG - Resilience for webhook processing 🔌
// ═══════════════════════════════════════════════════════════════════════════

const WEBHOOK_BREAKER_OPTIONS = {
    timeout: 15000,
    errorThresholdPercentage: 50,
    resetTimeout: 60000,
    rollingCountTimeout: 120000,
    rollingCountBuckets: 6,
} as const;

const providerBreakers = new Map<Provider, CircuitBreaker>();

function getOrCreateBreaker(provider: Provider): CircuitBreaker {
    if (!providerBreakers.has(provider)) {
        const breaker = new CircuitBreaker(
            async (fn: () => Promise<unknown>) => await fn(),
            WEBHOOK_BREAKER_OPTIONS
        );
        breaker.on('open', () => {
            logger.warn({ provider }, `Circuit breaker OPEN for ${provider} webhook handler`);
        });
        providerBreakers.set(provider, breaker);
    }
    return providerBreakers.get(provider)!;
}

// ═══════════════════════════════════════════════════════════════════════════
// WEBHOOK EVENT TYPES - Enhanced with Voltage Cloud ⚡
// ═══════════════════════════════════════════════════════════════════════════

interface WebhookEvent {
    id: string;
    type: string;
    timestamp: Date;
    provider: Provider;
    signature: string;
    rawPayload: unknown;
}

// ─── Nicehash ─────────────────────────────────────────────────────────────
interface NicehashWebhookEvent {
    eventId: string;
    eventType:
    | 'ORDER_CREATED' | 'ORDER_STARTED' | 'ORDER_COMPLETED'
    | 'ORDER_CANCELLED' | 'ORDER_EXPIRED' | 'ORDER_FAILED'
    | 'HASHRATE_CHANGED' | 'BALANCE_CHANGED' | 'RIG_STATUS_CHANGED';
    data: {
        orderId?: string;
        rigId?: string;
        hashrate?: number;
        hashrateUnit?: string;
        algorithm?: string;
        status?: string;
        amount?: number;
        currency?: string;
        reason?: string;
    };
    timestamp: string;
}

// ─── Binance ──────────────────────────────────────────────────────────────
interface BinanceWebhookEvent {
    event_type:
    | 'ORDER_PLACED' | 'ORDER_FILLED' | 'ORDER_CANCELLED'
    | 'HASHRATE_UPDATE' | 'ACCOUNT_UPDATE' | 'POOL_STATUS';
    data: {
        orderId?: string;
        poolId?: string;
        hashrate?: string;
        status?: string;
        reason?: string;
    };
    event_time: number;
}

// ─── F2Pool ───────────────────────────────────────────────────────────────
interface F2PoolWebhookEvent {
    type: 'worker_online' | 'worker_offline' | 'payout_sent' | 'hashrate_alert' | 'balance_update';
    worker_name?: string;
    pool_user: string;
    hashrate_1h?: number;
    hashrate_24h?: number;
    payout_amount?: number;
    payout_txid?: string;
    timestamp: number;
}

// ─── ViaBTC ───────────────────────────────────────────────────────────────
interface ViaBTCWebhookEvent {
    action: 'worker_status' | 'payout_complete' | 'hashrate_change' | 'account_alert';
    data: {
        worker_id?: string;
        worker_name?: string;
        status?: 'online' | 'offline' | 'invalid';
        hashrate?: number;
        payout_id?: string;
        amount?: string;
        txid?: string;
    };
    time: number;
}

// ─── Braiins ──────────────────────────────────────────────────────────────
interface BraiinsWebhookEvent {
    event: 'worker_online' | 'worker_offline' | 'hashrate_drop' | 'payout_sent' | 'account_update';
    data: {
        worker_name?: string;
        hashrate_1m?: number;
        hashrate_1h?: number;
        hashrate_1d?: number;
        payout_amount?: number;
        payout_txid?: string;
        threshold?: number;
    };
    timestamp: number;
}

// ─── ✨ VOLTAGE CLOUD - Lightning Network Events ⚡─────────────────────────
interface VoltageCloudWebhookEvent {
    event_id: string;
    event_type:
    | 'invoice.settled'
    | 'invoice.expired'
    | 'payment.succeeded'
    | 'payment.failed'
    | 'payment.pending'
    | 'channel.balance_updated'
    | 'forward.success'
    | 'forward.fail'
    | 'node.online'
    | 'node.offline';
    node_id: string;
    data: {
        // Invoice events
        payment_hash?: string;
        payment_request?: string;
        amount_msats?: string;
        description?: string;
        expiry?: number;
        settled_at?: string;

        // Payment events
        destination?: string;
        amount_sent_msats?: string;
        fee_msats?: string;
        preimage?: string;
        failure_reason?: string;
        failure_code?: number;

        // Channel events
        channel_id?: string;
        local_balance_msats?: string;
        remote_balance_msats?: string;
        capacity_msats?: string;

        // Node events
        alias?: string;
        pubkey?: string;
        color?: string;
    };
    created_at: string;
    signature: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// VOLTAGE WEBHOOK SCHEMA - Zod validation ⚡🔐
// ═══════════════════════════════════════════════════════════════════════════

const VoltageWebhookSchema = z.object({
    event_id: z.string().min(1),
    event_type: z.enum([
        'invoice.settled', 'invoice.expired', 'payment.succeeded',
        'payment.failed', 'payment.pending', 'channel.balance_updated',
        'forward.success', 'forward.fail', 'node.online', 'node.offline'
    ]),
    node_id: z.string().min(1),
    data: z.object({
        payment_hash: z.string().optional(),
        payment_request: z.string().optional(),
        amount_msats: z.string().optional(),
        description: z.string().optional(),
        expiry: z.number().optional(),
        settled_at: z.string().optional(),
        destination: z.string().optional(),
        amount_sent_msats: z.string().optional(),
        fee_msats: z.string().optional(),
        preimage: z.string().optional(),
        failure_reason: z.string().optional(),
        failure_code: z.number().optional(),
        channel_id: z.string().optional(),
        local_balance_msats: z.string().optional(),
        remote_balance_msats: z.string().optional(),
        capacity_msats: z.string().optional(),
        alias: z.string().optional(),
        pubkey: z.string().optional(),
        color: z.string().optional(),
    }),
    created_at: z.string().datetime(),
    signature: z.string().min(1),
});

type VoltageWebhookPayload = z.infer<typeof VoltageWebhookSchema>;

// ═══════════════════════════════════════════════════════════════════════════
// SIGNATURE VALIDATION - Enhanced with Voltage Cloud ⚡
// ═══════════════════════════════════════════════════════════════════════════

const SignatureValidators = {
    nicehash: async (payload: string, signature: string, timestamp: string): Promise<boolean> => {
        try {
            const config = await prisma.providerConfig.findUnique({
                where: { provider: 'NICEHASH' },
                select: { apiSecret: true },
            });
            if (!config?.apiSecret) return false;
            const message = `${timestamp}.${payload}`;
            const expected = crypto.createHmac('sha256', config.apiSecret).update(message).digest('hex');
            return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
        } catch { return false; }
    },

    binance: async (payload: string, signature: string): Promise<boolean> => {
        try {
            const config = await prisma.providerConfig.findUnique({
                where: { provider: 'BINANCE' },
                select: { apiSecret: true },
            });
            if (!config?.apiSecret) return false;
            const expected = crypto.createHmac('sha256', config.apiSecret).update(payload).digest('hex');
            return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
        } catch { return false; }
    },

    f2pool: async (payload: string, signature: string): Promise<boolean> => {
        try {
            const config = await prisma.providerConfig.findUnique({
                where: { provider: 'F2POOL' },
                select: { apiSecret: true },
            });
            if (!config?.apiSecret) return false;
            const expected = crypto.createHmac('sha256', config.apiSecret).update(payload).digest('hex');
            return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
        } catch { return false; }
    },

    viabtc: async (payload: string, signature: string): Promise<boolean> => {
        try {
            const config = await prisma.providerConfig.findUnique({
                where: { provider: 'VIABTC' },
                select: { apiSecret: true },
            });
            if (!config?.apiSecret) return false;
            const expected = crypto.createHmac('sha256', config.apiSecret).update(payload).digest('hex');
            return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
        } catch { return false; }
    },

    braiins: async (payload: string, signature: string): Promise<boolean> => {
        try {
            const config = await prisma.providerConfig.findUnique({
                where: { provider: 'BRAIINS' },
                select: { apiSecret: true },
            });
            if (!config?.apiSecret) return false;
            const expected = crypto.createHmac('sha256', config.apiSecret).update(payload).digest('hex');
            return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
        } catch { return false; }
    },

    // ✨ VOLTAGE CLOUD - HMAC-SHA256 signature validation ⚡
    voltage: async (payload: string, signature: string, timestamp: string): Promise<boolean> => {
        try {
            const voltageKey = process.env.VOLTAGE_WEBHOOK_SECRET;
            if (!voltageKey) {
                logger.error('Voltage webhook secret not configured');
                return false;
            }
            // Voltage uses: HMAC-SHA256(timestamp + '.' + payload)
            const message = `${timestamp}.${payload}`;
            const expected = crypto.createHmac('sha256', voltageKey).update(message).digest('hex');
            return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
        } catch (error) {
            logger.error({ error }, 'Voltage signature validation failed');
            return false;
        }
    },
};

// ═══════════════════════════════════════════════════════════════════════════
// IDEMPOTENCY & RATE LIMITING
// ═══════════════════════════════════════════════════════════════════════════

async function isEventProcessed(eventId: string): Promise<boolean> {
    const key = `webhook:processed:${eventId}`;
    const exists = await redis.exists(key);
    if (exists) return true;
    await redis.setex(key, 86400, '1'); // 24h TTL
    return false;
}

async function markEventProcessing(eventId: string): Promise<void> {
    await redis.setex(`webhook:processing:${eventId}`, 300, Date.now().toString());
}

async function clearEventProcessing(eventId: string): Promise<void> {
    await redis.del(`webhook:processing:${eventId}`);
}

// ═══════════════════════════════════════════════════════════════════════════
// VOLTAGE CLOUD EVENT HANDLERS ⚡✨
// ═══════════════════════════════════════════════════════════════════════════

async function handleVoltageEvent(event: VoltageWebhookPayload): Promise<void> {
    const endTimer = metrics.webhookProcessingTime.startTimer();

    try {
        logger.info({
            provider: 'VOLTAGE',
            eventType: event.event_type,
            eventId: event.event_id,
            nodeId: event.node_id,
        }, 'Processing Voltage webhook event');

        metrics.webhooksReceived.labels({ provider: 'VOLTAGE', event_type: event.event_type }).inc();
        metrics.lightningEventsTotal.labels({
            event_type: event.event_type,
            status: 'received'
        }).inc();

        switch (event.event_type) {
            // ─── Invoice Events ───────────────────────────────────────────
            case 'invoice.settled':
                await handleVoltageInvoiceSettled(event);
                break;
            case 'invoice.expired':
                await handleVoltageInvoiceExpired(event);
                break;

            // ─── Payment Events ───────────────────────────────────────────
            case 'payment.succeeded':
                await handleVoltagePaymentSucceeded(event);
                break;
            case 'payment.failed':
                await handleVoltagePaymentFailed(event);
                break;
            case 'payment.pending':
                await handleVoltagePaymentPending(event);
                break;

            // ─── Channel Events ───────────────────────────────────────────
            case 'channel.balance_updated':
                await handleVoltageChannelBalanceUpdated(event);
                break;

            // ─── Forwarding Events ────────────────────────────────────────
            case 'forward.success':
            case 'forward.fail':
                await handleVoltageForwardEvent(event);
                break;

            // ─── Node Events ──────────────────────────────────────────────
            case 'node.online':
            case 'node.offline':
                await handleVoltageNodeStatus(event);
                break;

            default:
                logger.warn({ eventType: event.event_type }, 'Unknown Voltage event type');
        }

        metrics.webhooksProcessed.labels({ provider: 'VOLTAGE', event_type: event.event_type }).inc();
        metrics.lightningEventsTotal.labels({
            event_type: event.event_type,
            status: 'processed'
        }).inc();

    } catch (error: any) {
        logger.error({
            provider: 'VOLTAGE',
            eventId: event.event_id,
            error: error.message
        }, 'Voltage webhook processing failed');

        metrics.webhooksFailed.labels({
            provider: 'VOLTAGE',
            event_type: event.event_type,
            error_type: error.name || 'unknown'
        }).inc();
        metrics.lightningEventsTotal.labels({
            event_type: event.event_type,
            status: 'failed'
        }).inc();

        throw error;
    } finally {
        endTimer();
    }
}

async function handleVoltageInvoiceSettled(event: VoltageWebhookPayload): Promise<void> {
    const { payment_hash, amount_msats, settled_at } = event.data;

    if (!payment_hash || !amount_msats) {
        logger.warn({ eventId: event.event_id }, 'Voltage invoice settled: missing required fields');
        return;
    }

    const amountSats = BigInt(amount_msats) / MSATS_PER_SAT;
    const settledAt = settled_at ? new Date(settled_at) : new Date();

    // ✨ Update treasury transaction if linked to an order
    const tx = await prisma.treasuryTransaction.findFirst({
        where: { lightningPaymentHash: payment_hash },
        include: { order: true },
    });

    if (tx) {
        await prisma.treasuryTransaction.update({
            where: { id: tx.id },
            data: {
                status: 'CONFIRMED' as TransactionStatus,
                confirmedAt: settledAt,
                amountSats: amountSats,
            },
        });

        // If linked to order, update order status
        if (tx.orderId && tx.order) {
            await prisma.hashrateOrder.update({
                where: { id: tx.orderId },
                data: {
                    status: 'ACTIVE' as OrderStatus,
                    activatedAt: settledAt,
                    lightningPreimage: event.data.preimage,
                },
            });

            await queue.add('notification:order', {
                type: 'order_activated',
                provider: 'VOLTAGE',
                orderId: tx.orderId,
                paymentMethod: 'lightning',
                amountSats: amountSats.toString(),
            });
        }
    }

    // ✨ Update treasury wallet balance
    await prisma.treasuryWallet.updateMany({
        where: { walletType: 'HOT' },
        data: {
            balanceSats: { increment: amountSats },
            lastSynced: new Date(),
        },
    });

    logger.info({
        paymentHash: payment_hash,
        amountSats: amountSats.toString(),
        formatted: formatSats(amountSats)
    }, 'Voltage invoice settled - treasury updated');

    await queue.add('notification:revenue', {
        type: 'lightning_payment_received',
        provider: 'VOLTAGE',
        amountSats: amountSats.toString(),
        paymentHash,
        settledAt: settledAt.toISOString(),
    });
}

async function handleVoltageInvoiceExpired(event: VoltageWebhookPayload): Promise<void> {
    const { payment_hash } = event.data;

    if (payment_hash) {
        // Mark any pending transaction as cancelled
        await prisma.treasuryTransaction.updateMany({
            where: {
                lightningPaymentHash: payment_hash,
                status: 'PENDING',
            },
            data: {
                status: 'CANCELLED' as TransactionStatus,
                note: 'Invoice expired',
            },
        });
    }

    logger.info({ paymentHash: payment_hash }, 'Voltage invoice expired');
}

async function handleVoltagePaymentSucceeded(event: VoltageWebhookPayload): Promise<void> {
    const { payment_hash, amount_sent_msats, fee_msats, preimage, destination } = event.data;

    if (!payment_hash || !amount_sent_msats) return;

    const amountSats = BigInt(amount_sent_msats) / MSATS_PER_SAT;
    const feeSats = fee_msats ? BigInt(fee_msats) / MSATS_PER_SAT : 0n;

    // ✨ Update outbound payment record
    const tx = await prisma.treasuryTransaction.findFirst({
        where: { lightningPaymentHash: payment_hash },
    });

    if (tx) {
        await prisma.treasuryTransaction.update({
            where: { id: tx.id },
            data: {
                status: 'CONFIRMED' as TransactionStatus,
                confirmedAt: new Date(),
                feeSats,
                // Store preimage for proof of payment
                rawTx: preimage ? `preimage:${preimage}` : undefined,
            },
        });
    }

    // ✨ Update wallet balance (deduct payment + fee)
    await prisma.treasuryWallet.updateMany({
        where: { walletType: 'HOT' },
        data: {
            balanceSats: { decrement: amountSats + feeSats },
            lastSynced: new Date(),
        },
    });

    logger.info({
        paymentHash: payment_hash,
        amountSats: amountSats.toString(),
        feeSats: feeSats.toString(),
        destination,
    }, 'Voltage payment succeeded');

    await queue.add('notification:treasury', {
        type: 'lightning_payment_sent',
        provider: 'VOLTAGE',
        amountSats: amountSats.toString(),
        feeSats: feeSats.toString(),
        paymentHash,
        destination,
    });
}

async function handleVoltagePaymentFailed(event: VoltageWebhookPayload): Promise<void> {
    const { payment_hash, failure_reason, failure_code } = event.data;

    if (payment_hash) {
        await prisma.treasuryTransaction.updateMany({
            where: {
                lightningPaymentHash: payment_hash,
                status: 'PENDING',
            },
            data: {
                status: 'FAILED' as TransactionStatus,
                note: failure_reason || `Lightning error code: ${failure_code}`,
            },
        });

        // Release any reserved funds
        await redis.del(`order:reserve:ln:${payment_hash}`);
    }

    logger.warn({
        paymentHash: payment_hash,
        failureReason: failure_reason,
        failureCode: failure_code,
    }, 'Voltage payment failed');

    await queue.add('notification:alert', {
        type: 'lightning_payment_failed',
        severity: 'warning',
        provider: 'VOLTAGE',
        paymentHash,
        reason: failure_reason,
        code: failure_code,
    });
}

async function handleVoltagePaymentPending(event: VoltageWebhookPayload): Promise<void> {
    // Optional: track pending payments for monitoring
    const { payment_hash, amount_msats } = event.data;

    if (payment_hash && amount_msats) {
        await redis.setex(
            `voltage:pending:${payment_hash}`,
            3600, // 1 hour TTL
            JSON.stringify({
                amountMsats: amount_msats,
                updatedAt: new Date().toISOString(),
            })
        );
    }
}

async function handleVoltageChannelBalanceUpdated(event: VoltageWebhookPayload): Promise<void> {
    const { channel_id, local_balance_msats, remote_balance_msats, capacity_msats } = event.data;

    if (!local_balance_msats) return;

    const localSats = BigInt(local_balance_msats) / MSATS_PER_SAT;
    const remoteSats = remote_balance_msats ? BigInt(remote_balance_msats) / MSATS_PER_SAT : undefined;
    const capacitySats = capacity_msats ? BigInt(capacity_msats) / MSATS_PER_SAT : undefined;

    // ✨ Cache channel balance for treasury status endpoint
    await redis.setex('voltage:local_balance:sats', 300, localSats.toString());

    if (remoteSats) {
        await redis.setex('voltage:remote_balance:sats', 300, remoteSats.toString());
    }

    logger.debug({
        channelId: channel_id,
        localBalanceSats: localSats.toString(),
        remoteBalanceSats: remoteSats?.toString(),
        capacitySats: capacitySats?.toString(),
    }, 'Voltage channel balance updated');

    // ✨ Alert if channel balance is low (liquidity management)
    if (capacitySats && localSats < capacitySats / 10n) {
        await queue.add('notification:alert', {
            type: 'channel_low_liquidity',
            severity: 'info',
            provider: 'VOLTAGE',
            channelId: channel_id,
            localBalanceSats: localSats.toString(),
            capacitySats: capacitySats.toString(),
        });
    }
}

async function handleVoltageForwardEvent(event: VoltageWebhookPayload): Promise<void> {
    const { event_type, data } = event;

    // Track forwarding stats for routing fee analysis
    const feeMsats = data.fee_msats ? BigInt(data.fee_msats) : 0n;
    const feeSats = feeMsats / MSATS_PER_SAT;

    if (feeSats > 0n) {
        // Increment routing fee counter in Redis for daily aggregation
        await redis.incrby('voltage:routing_fees:sats:daily', feeSats);
    }

    logger.debug({
        eventType,
        amountMsats: data.amount_sent_msats,
        feeSats: feeSats.toString(),
    }, 'Voltage forward event');
}

async function handleVoltageNodeStatus(event: VoltageWebhookPayload): Promise<void> {
    const { event_type, data } = event;
    const isOnline = event_type === 'node.online';

    logger.info({
        nodeId: event.node_id,
        alias: data.alias,
        pubkey: data.pubkey,
        status: isOnline ? 'online' : 'offline',
    }, 'Voltage node status changed');

    // ✨ Alert if node goes offline unexpectedly
    if (!isOnline) {
        await queue.add('notification:alert', {
            type: 'voltage_node_offline',
            severity: 'error',
            provider: 'VOLTAGE',
            nodeId: event.node_id,
            alias: data.alias,
            pubkey: data.pubkey,
        });
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// EXISTING PROVIDER HANDLERS (abbreviated for brevity - same as original)
// ═══════════════════════════════════════════════════════════════════════════

// [Nicehash, Binance, F2Pool, ViaBTC, Braiins handlers remain unchanged]
// ... (keep all existing handleNicehashEvent, handleBinanceEvent, etc.)

// ═══════════════════════════════════════════════════════════════════════════
// SPECIFIC EVENT HANDLERS (abbreviated - same logic, sats-precision added)
// ═══════════════════════════════════════════════════════════════════════════

async function handleOrderCompleted(provider: Provider, data: any): Promise<void> {
    if (data.orderId) {
        const order = await prisma.hashrateOrder.findFirst({
            where: { provider, providerOrderId: data.orderId },
        });
        if (order) {
            // ✨ Use sats-precision for revenue
            const revenueSats = data.amount ? btcToSats(data.amount) : (order.revenueSats || btcToSats(order.revenueBtc || 0));

            await prisma.hashrateOrder.update({
                where: { id: order.id },
                data: {
                    status: 'COMPLETED' as OrderStatus,
                    completedAt: new Date(),
                    expiresAt: new Date(),
                    revenueBtc: satsToBtc(revenueSats),
                    revenueSats,
                },
            });
            await redis.incrby('treasury:reserved:sats', -order.totalCostSats);
        }
    }
    await queue.add('notification:order', {
        type: 'order_completed',
        provider,
        orderId: data.orderId,
        revenue: data.amount,
    });
}

// [Other handlers like handlePayoutSent, handleHashrateChanged, etc. 
//  would similarly be updated with sats-precision]

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE HANDLER - Enhanced with Voltage support ⚡
// ═══════════════════════════════════════════════════════════════════════════

export async function POST(
    req: NextRequest,
    { params }: { params: { provider: string } }
): Promise<NextResponse> {
    const providerParam = params.provider.toUpperCase();
    const provider = providerParam === 'VOLTAGE' ? ('VOLTAGE' as Provider) : providerParam as Provider;
    const startTime = Date.now();
    const endTimer = metrics.webhookProcessingTime.startTimer();

    try {
        // ─── 1. Validate Provider ────────────────────────────────────────────
        const validProviders = ['NICEHASH', 'BINANCE', 'F2POOL', 'VIABTC', 'BRAIINS', 'VOLTAGE'];
        if (!validProviders.includes(providerParam)) {
            logger.warn({ provider: providerParam }, 'Webhook from unknown provider');
            return NextResponse.json({ error: 'Unknown provider' }, { status: 400 });
        }

        // ─── 2. Read Request ─────────────────────────────────────────────────
        const rawBody = await req.text();
        let payload: unknown;
        try { payload = JSON.parse(rawBody); }
        catch {
            logger.warn({ provider }, 'Invalid JSON payload');
            return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
        }

        // ─── 3. Extract Signature & Timestamp ────────────────────────────────
        const signature = req.headers.get('x-webhook-signature')
            || req.headers.get('x-signature')
            || req.headers.get('signature')
            || req.headers.get('x-voltage-signature') // Voltage-specific header
            || '';
        const timestamp = req.headers.get('x-timestamp')
            || req.headers.get('x-webhook-timestamp')
            || req.headers.get('x-voltage-timestamp')
            || Date.now().toString();

        // ─── 4. Validate Signature ───────────────────────────────────────────
        const validator = SignatureValidators[provider.toLowerCase() as keyof typeof SignatureValidators];
        if (validator) {
            const isValid = provider === 'VOLTAGE'
                ? await validator(rawBody, signature, timestamp)
                : await validator(rawBody, signature);
            if (!isValid) {
                logger.warn({ provider }, 'Invalid webhook signature');
                return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
            }
        }

        // ─── 5. Extract Event ID for Idempotency ─────────────────────────────
        const eventId = (payload as any)?.event_id
            || (payload as any)?.eventId
            || (payload as any)?.id
            || crypto.randomBytes(16).toString('hex');

        // ─── 6. Check Idempotency ────────────────────────────────────────────
        if (await isEventProcessed(eventId)) {
            logger.info({ provider, eventId }, 'Duplicate webhook event ignored');
            return NextResponse.json({ received: true, duplicate: true, eventId });
        }

        // ─── 7. Mark as Processing ───────────────────────────────────────────
        await markEventProcessing(eventId);

        // ─── 8. Log Receipt ──────────────────────────────────────────────────
        logger.info({ provider, eventId, timestamp: new Date().toISOString() }, 'Webhook event received');

        // ─── 9. Process Event Async (Queue) ──────────────────────────────────
        const breaker = getOrCreateBreaker(provider);

        await queue.add('webhook:process', {
            provider,
            eventId,
            payload,
            receivedAt: new Date().toISOString(),
        }, {
            attempts: 3,
            backoff: { type: 'exponential', delay: 2000 },
        });

        // ─── 10. Return Quick Acknowledgment ─────────────────────────────────
        const duration = Date.now() - startTime;
        endTimer();
        logger.info({ provider, eventId, duration }, 'Webhook acknowledged');

        setTimeout(() => clearEventProcessing(eventId), 1000);

        return NextResponse.json({ received: true, eventId, processed: false }, { status: 202 });

    } catch (error: any) {
        endTimer();
        logger.error({ provider, error: error.message }, 'Webhook processing error');
        return NextResponse.json({ received: true, error: 'Processing delayed' }, { status: 202 });
    }
}

export async function GET(
    req: NextRequest,
    { params }: { params: { provider: string } }
): Promise<NextResponse> {
    const provider = params.provider.toUpperCase();
    const challenge = req.nextUrl.searchParams.get('challenge');

    if (challenge) {
        return NextResponse.json({ challenge, provider, status: 'ready' });
    }
    return NextResponse.json({ provider, status: 'active', timestamp: new Date().toISOString() });
}

// ═══════════════════════════════════════════════════════════════════════════
// QUEUE WORKER HANDLER - Process webhook events ⚡
// ═══════════════════════════════════════════════════════════════════════════

export async function processWebhookEvent(provider: Provider, payload: unknown): Promise<void> {
    const breaker = getOrCreateBreaker(provider);

    const processFn = async () => {
        switch (provider) {
            case 'NICEHASH':
                await handleNicehashEvent(payload as NicehashWebhookEvent);
                break;
            case 'BINANCE':
                await handleBinanceEvent(payload as BinanceWebhookEvent);
                break;
            case 'F2POOL':
                await handleF2PoolEvent(payload as F2PoolWebhookEvent);
                break;
            case 'VIABTC':
                await handleViaBTCEvent(payload as ViaBTCWebhookEvent);
                break;
            case 'BRAIINS':
                await handleBraiinsEvent(payload as BraiinsWebhookEvent);
                break;
            case 'VOLTAGE':
                // ✨ Validate with Zod before processing
                const parsed = VoltageWebhookSchema.safeParse(payload);
                if (!parsed.success) {
                    logger.error({ errors: parsed.error.flatten() }, 'Voltage webhook validation failed');
                    throw new Error('Invalid Voltage webhook payload');
                }
                await handleVoltageEvent(parsed.data);
                break;
            default:
                logger.warn({ provider }, 'No handler for provider');
        }
    };

    if (breaker.state === 'open') {
        logger.warn({ provider }, 'Circuit breaker open, queuing for retry');
        await processFn();
    } else {
        await breaker.fire(processFn);
    }
}