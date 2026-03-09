/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MINING STATUS API - Real-Time System Vitals
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/api/mining/status/route
 * @description Real-time status dashboard for all mining operations.
 *              The "smart watch" monitoring vital signs of the system.
 *              ✨ Enhanced by Kira Solara-Ω with sats-precision + Prometheus observability! ⚡📊
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.1.0-kawaii-status
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Counter, Gauge, Histogram, register } from 'prom-client';
import { CircuitBreaker } from 'opossum';

import { prisma } from '@/lib/prisma';
import { redis } from '@/lib/redis';
import { logger } from '@/lib/logger';
import { getServerSession } from '@/app/api/auth/[...nextauth]/route';

// ═══════════════════════════════════════════════════════════════════════════
// TYPE IMPORTS
// ═══════════════════════════════════════════════════════════════════════════

import {
    ApiErrorCode,
    ApiErrorResponse,
    ApiSuccessResponse,
} from '@/types/api';

import {
    Provider,
    OrderStatus,
    RigStatus,
    MiningAlgorithm,
    HashrateUnit,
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
    // Status endpoint metrics
    statusRequestsTotal: new Counter({
        name: 'bob_status_requests_total',
        help: 'Total status API requests',
        labelNames: ['user_role', 'response_status'] as const,
    }),
    statusResponseTime: new Histogram({
        name: 'bob_status_response_time_seconds',
        help: 'Status endpoint response time',
        buckets: [0.1, 0.5, 1, 2, 5, 10],
    }),

    // System health gauges
    systemHealthScore: new Gauge({
        name: 'bob_system_health_score',
        help: 'Overall system health (0-100)',
    }),
    activeOrdersGauge: new Gauge({
        name: 'bob_active_orders_count',
        help: 'Number of active hashrate orders',
    }),
    onlineRigsGauge: new Gauge({
        name: 'bob_online_rigs_count',
        help: 'Number of online mining rigs',
    }),
    treasuryBalanceSats: new Gauge({
        name: 'bob_treasury_balance_sats',
        help: 'Treasury balance in satoshis',
    }),

    // Alert metrics
    activeAlertsGauge: new Gauge({
        name: 'bob_active_alerts_count',
        help: 'Number of unacknowledged alerts',
        labelNames: ['severity'] as const,
    }),

    // Register all metrics
    registerMetrics: () => {
        register.setDefaultLabels({ app: 'bob-hashrate-broker', env: process.env.NODE_ENV || 'development' });
        return register;
    },
};

// ═══════════════════════════════════════════════════════════════════════════
// CIRCUIT BREAKER CONFIG - Resilience for status aggregation 🔌
// ═══════════════════════════════════════════════════════════════════════════

const STATUS_BREAKER_OPTIONS = {
    timeout: 10000, // 10 second timeout per aggregation function
    errorThresholdPercentage: 50,
    resetTimeout: 30000,
    rollingCountTimeout: 60000,
    rollingCountBuckets: 6,
} as const;

const aggregationBreakers = {
    orders: new CircuitBreaker(async (fn: () => Promise<unknown>) => await fn(), STATUS_BREAKER_OPTIONS),
    rigs: new CircuitBreaker(async (fn: () => Promise<unknown>) => await fn(), STATUS_BREAKER_OPTIONS),
    providers: new CircuitBreaker(async (fn: () => Promise<unknown>) => await fn(), STATUS_BREAKER_OPTIONS),
    treasury: new CircuitBreaker(async (fn: () => Promise<unknown>) => await fn(), STATUS_BREAKER_OPTIONS),
    agent: new CircuitBreaker(async (fn: () => Promise<unknown>) => await fn(), STATUS_BREAKER_OPTIONS),
    performance: new CircuitBreaker(async (fn: () => Promise<unknown>) => await fn(), STATUS_BREAKER_OPTIONS),
    alerts: new CircuitBreaker(async (fn: () => Promise<unknown>) => await fn(), STATUS_BREAKER_OPTIONS),
};

// ═══════════════════════════════════════════════════════════════════════════
// STATUS INTERFACES - Enhanced with sats precision ⚡🪙
// ═══════════════════════════════════════════════════════════════════════════

interface OrderStatusSummary {
    active: number;
    pending: number;
    completedToday: number;
    failedToday: number;
    totalActiveHashrateTH: number;
    totalActiveCostBtc: number;
    totalActiveCostSats: bigint; // ✨ Satoshi precision!
    estimatedDailyRevenueBtc: number;
    estimatedDailyRevenueSats: bigint;
    estimatedDailyProfitBtc: number;
    estimatedDailyProfitSats: bigint;
    activeOrderIds: string[];
}

interface OrderDetail {
    id: string;
    provider: Provider;
    algorithm: MiningAlgorithm;
    hashrateAmount: number;
    hashrateUnit: HashrateUnit;
    status: OrderStatus;
    durationDays: number;
    daysRemaining: number;
    totalCostBtc: number;
    totalCostSats: bigint;
    revenueBtc: number | null;
    revenueSats: bigint | null;
    profitBtc: number | null;
    profitSats: bigint | null;
    poolUrl: string;
    activatedAt: Date | null;
    expiresAt: Date | null;
    health: 'healthy' | 'warning' | 'critical';
    paymentMethod?: 'on_chain' | 'lightning' | 'internal'; // ✨ Lightning support
    lightningPaymentHash?: string;
}

interface RigStatusSummary {
    total: number;
    online: number;
    offline: number;
    degraded: number;
    maintenance: number;
    totalHashrateTH: number;
    avgEfficiency: number;
    avgTemperature: number;
    totalPowerConsumption: number;
    avgPowerEfficiency: number;
    uptimePercent: number;
}

interface RigDetail {
    id: string;
    name: string;
    status: RigStatus;
    hashrateAmount: number;
    hashrateUnit: HashrateUnit;
    efficiencyRatio: number;
    temperature: number | null;
    fanSpeed: number | null;
    powerConsumption: number | null;
    poolUrl: string | null;
    lastHeartbeatAt: Date | null;
    health: 'healthy' | 'warning' | 'critical';
}

interface ProviderStatusSummary {
    provider: Provider;
    isEnabled: boolean;
    lastScanAt: Date | null;
    scanStatus: 'success' | 'failed' | 'pending' | 'never';
    activeOrders: number;
    totalHashrateTH: number;
    avgPricePerTH: number;
    avgPricePerTHSats: bigint; // ✨ Satoshi precision
    reliabilityScore: number;
    health: 'healthy' | 'degraded' | 'offline';
    circuitBreakerState?: 'closed' | 'open' | 'half-open'; // ✨ Circuit breaker visibility
}

interface TreasuryStatusSummary {
    availableBtc: number;
    availableSats: bigint; // ✨ Authoritative sats
    pendingBtc: number;
    pendingSats: bigint;
    reservedBtc: number;
    reservedSats: bigint;
    lednBtc: number;
    lednSats: bigint;
    totalBtc: number;
    totalSats: bigint;
    btcPriceUsd: number;
    totalValueUsd: number;
    pendingWithdrawals: number;
    recentDeposits: number;
    voltageLocalBalanceSats?: bigint; // ✨ Voltage Lightning channel balance
}

interface AgentStatusSummary {
    status: 'idle' | 'running' | 'paused' | 'error';
    currentAction: string | null;
    lastScanAt: Date | null;
    lastExecutionAt: Date | null;
    uptimeMs: number;
    totalScans: number;
    totalOrders: number;
    totalProfitBtc: number;
    totalProfitSats: bigint; // ✨ Satoshi precision
    activeStrategy: string | null;
}

interface PerformanceMetrics {
    revenue24hBtc: number;
    revenue24hSats: bigint;
    cost24hBtc: number;
    cost24hSats: bigint;
    profit24hBtc: number;
    profit24hSats: bigint;
    profitMarginPercent: number;
    roiDailyPercent: number;
    ordersExecuted: number;
    scansPerformed: number;
    avgExecutionTimeMs: number;
    systemUptimePercent: number;
}

interface Alert {
    id: string;
    severity: 'info' | 'warning' | 'error' | 'critical';
    type: string;
    message: string;
    entityType: 'order' | 'rig' | 'provider' | 'treasury' | 'agent';
    entityId: string;
    createdAt: Date;
    acknowledged: boolean;
    metadata?: Record<string, unknown>; // ✨ Extended alert context
}

interface MiningStatusResponse {
    timestamp: Date;
    systemHealth: 'healthy' | 'degraded' | 'critical' | 'offline';
    systemHealthScore: number; // ✨ 0-100 numeric score for dashboards
    orders: OrderStatusSummary;
    orderDetails: OrderDetail[];
    rigs: RigStatusSummary;
    rigDetails: RigDetail[];
    providers: ProviderStatusSummary[];
    treasury: TreasuryStatusSummary;
    agent: AgentStatusSummary;
    performance: PerformanceMetrics;
    alerts: Alert[];
    // ✨ Kira's additions for real-time dashboards:
    lastUpdatedAgoMs: number;
    cacheHit: boolean;
    aggregationErrors: Array<{ component: string; error: string }>;
}

// ═══════════════════════════════════════════════════════════════════════════
// CACHE CONFIG - Redis caching for status responses ⚡
// ═══════════════════════════════════════════════════════════════════════════

const STATUS_CACHE_KEY = 'status:mining:latest';
const STATUS_CACHE_TTL_SECONDS = 30; // 30 second cache for dashboard polling

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS - Enhanced with precision & resilience ✨
// ═══════════════════════════════════════════════════════════════════════════

function generateRequestId(): string {
    return `status_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

function calculateOrderHealth(order: {
    status: OrderStatus;
    actualHashrate: number | null;
    expiresAt: Date | null;
    purchasedHashrateTH: number;
}): 'healthy' | 'warning' | 'critical' {
    if (order.status === 'FAILED') return 'critical';
    if (order.status === 'CANCELLED') return 'warning';

    if (order.expiresAt) {
        const hoursRemaining = (order.expiresAt.getTime() - Date.now()) / (1000 * 60 * 60);
        if (hoursRemaining < 1) return 'warning';
        if (hoursRemaining < 0.25) return 'critical'; // <15 min
    }

    // Check hashrate delivery variance
    if (order.actualHashrate !== null && order.purchasedHashrateTH > 0) {
        const variance = Math.abs(order.actualHashrate - order.purchasedHashrateTH) / order.purchasedHashrateTH;
        if (variance > 0.2) return 'critical';
        if (variance > 0.1) return 'warning';
    }

    return 'healthy';
}

function calculateRigHealth(rig: {
    status: RigStatus;
    temperature: number | null;
    efficiencyRatio: number;
    lastHeartbeatAt: Date | null;
}): 'healthy' | 'warning' | 'critical' {
    if (rig.status === 'OFFLINE') return 'critical';
    if (rig.status === 'DEGRADED') return 'warning';
    if (rig.status === 'MAINTENANCE') return 'warning';

    // Heartbeat check
    if (rig.lastHeartbeatAt) {
        const minutesSinceHeartbeat = (Date.now() - rig.lastHeartbeatAt.getTime()) / (1000 * 60);
        if (minutesSinceHeartbeat > 10) return 'critical';
        if (minutesSinceHeartbeat > 5) return 'warning';
    }

    // Temperature check
    if (rig.temperature !== null) {
        if (rig.temperature > 90) return 'critical';
        if (rig.temperature > 80) return 'warning';
    }

    // Efficiency check
    if (rig.efficiencyRatio < 0.7) return 'critical';
    if (rig.efficiencyRatio < 0.85) return 'warning';

    return 'healthy';
}

function calculateSystemHealthScore(
    orders: OrderStatusSummary,
    rigs: RigStatusSummary,
    agent: AgentStatusSummary,
    treasury: TreasuryStatusSummary,
    alerts: Alert[]
): { health: 'healthy' | 'degraded' | 'critical' | 'offline'; score: number } {
    let score = 100;

    // Critical alerts (-30 each)
    const criticalAlerts = alerts.filter(a => a.severity === 'critical' && !a.acknowledged);
    score -= criticalAlerts.length * 30;

    // Error alerts (-10 each)
    const errorAlerts = alerts.filter(a => a.severity === 'error' && !a.acknowledged);
    score -= errorAlerts.length * 10;

    // Warning alerts (-3 each)
    const warningAlerts = alerts.filter(a => a.severity === 'warning' && !a.acknowledged);
    score -= warningAlerts.length * 3;

    // Agent status
    if (agent.status === 'error') score -= 40;
    else if (agent.status === 'paused') score -= 15;

    // Rig health
    if (rigs.total > 0) {
        const offlinePercent = (rigs.offline / rigs.total) * 100;
        if (offlinePercent > 50) score -= 40;
        else if (offlinePercent > 20) score -= 20;
        else score -= offlinePercent * 0.4;
    }

    // Treasury balance warning
    if (treasury.availableSats < btcToSats(0.01)) score -= 10;

    // Order failure rate
    const totalOrders = orders.active + orders.pending + orders.completedToday + orders.failedToday;
    if (totalOrders > 0) {
        const failureRate = (orders.failedToday / totalOrders) * 100;
        if (failureRate > 20) score -= 20;
        else if (failureRate > 10) score -= 10;
    }

    score = Math.max(0, Math.min(100, score));

    let health: 'healthy' | 'degraded' | 'critical' | 'offline';
    if (score >= 80) health = 'healthy';
    else if (score >= 50) health = 'degraded';
    else if (score >= 20) health = 'critical';
    else health = 'offline';

    return { health, score: Math.round(score) };
}

// ═══════════════════════════════════════════════════════════════════════════
// DATA AGGREGATION FUNCTIONS - Enhanced with sats precision & circuit breakers ✨
// ═══════════════════════════════════════════════════════════════════════════

async function aggregateOrderStatus(): Promise<{
    summary: OrderStatusSummary;
    details: OrderDetail[];
}> {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const orders = await prisma.hashrateOrder.findMany({
        where: {
            OR: [
                { status: 'ACTIVE' },
                { status: 'PENDING' },
                { status: 'COMPLETED', completedAt: { gte: todayStart } },
                { status: 'FAILED', updatedAt: { gte: todayStart } },
            ],
        },
        orderBy: { createdAt: 'desc' },
    });

    const activeOrders = orders.filter(o => o.status === 'ACTIVE');
    const pendingOrders = orders.filter(o => o.status === 'PENDING');
    const completedToday = orders.filter(o => o.status === 'COMPLETED');
    const failedToday = orders.filter(o => o.status === 'FAILED');

    const totalActiveHashrateTH = activeOrders.reduce((sum, o) => sum + o.hashrateNormalized, 0);

    // ✨ Satoshi-precision cost aggregation
    const totalActiveCostSats = activeOrders.reduce((sum, o) =>
        sum + (o.totalCostSats || btcToSats(o.totalCostBtc)), 0n);
    const totalActiveCostBtc = satsToBtc(totalActiveCostSats);

    // ✨ Simplified revenue estimation (would use actual difficulty/oracle in prod)
    const estimatedDailyRevenueSats = btcToSats(totalActiveHashrateTH * 0.0000001);
    const estimatedDailyRevenueBtc = satsToBtc(estimatedDailyRevenueSats);
    const estimatedDailyProfitSats = estimatedDailyRevenueSats - (totalActiveCostSats / 7n);
    const estimatedDailyProfitBtc = satsToBtc(estimatedDailyProfitSats);

    const details: OrderDetail[] = orders
        .filter(o => o.status === 'ACTIVE' || o.status === 'PENDING')
        .slice(0, 20)
        .map(order => {
            const daysRemaining = order.expiresAt
                ? Math.max(0, (order.expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
                : order.durationDays;

            const costSats = order.totalCostSats || btcToSats(order.totalCostBtc);
            const revenueSats = order.revenueSats || (order.revenueBtc ? btcToSats(order.revenueBtc) : null);
            const profitSats = revenueSats ? revenueSats - costSats : null;

            return {
                id: order.id,
                provider: order.provider,
                algorithm: order.algorithm,
                hashrateAmount: order.hashrateAmount,
                hashrateUnit: order.hashrateUnit,
                status: order.status,
                durationDays: order.durationDays,
                daysRemaining: Math.round(daysRemaining * 10) / 10,
                totalCostBtc: order.totalCostBtc,
                totalCostSats: costSats,
                revenueBtc: order.revenueBtc,
                revenueSats,
                profitBtc: order.profitBtc,
                profitSats,
                poolUrl: order.poolUrl,
                activatedAt: order.activatedAt,
                expiresAt: order.expiresAt,
                health: calculateOrderHealth({
                    status: order.status,
                    actualHashrate: order.actualHashrate,
                    expiresAt: order.expiresAt,
                    purchasedHashrateTH: order.hashrateNormalized,
                }),
                paymentMethod: order.paymentMethod,
                lightningPaymentHash: order.lightningPaymentHash,
            };
        });

    return {
        summary: {
            active: activeOrders.length,
            pending: pendingOrders.length,
            completedToday: completedToday.length,
            failedToday: failedToday.length,
            totalActiveHashrateTH,
            totalActiveCostBtc,
            totalActiveCostSats,
            estimatedDailyRevenueBtc,
            estimatedDailyRevenueSats,
            estimatedDailyProfitBtc,
            estimatedDailyProfitSats,
            activeOrderIds: activeOrders.map(o => o.id).slice(0, 10),
        },
        details,
    };
}

async function aggregateRigStatus(): Promise<{
    summary: RigStatusSummary;
    details: RigDetail[];
}> {
    const rigs = await prisma.miningRig.findMany({
        where: { deletedAt: null },
        include: {
            metrics: {
                orderBy: { recordedAt: 'desc' },
                take: 1,
            },
        },
    });

    const total = rigs.length;
    const online = rigs.filter(r => r.status === 'ONLINE').length;
    const offline = rigs.filter(r => r.status === 'OFFLINE').length;
    const degraded = rigs.filter(r => r.status === 'DEGRADED').length;
    const maintenance = rigs.filter(r => r.status === 'MAINTENANCE').length;

    const totalHashrateTH = rigs.reduce((sum, r) => {
        let hashrate = r.hashrateAmount;
        if (r.hashrateUnit === 'PH_S') hashrate *= 1000;
        if (r.hashrateUnit === 'EH_S') hashrate *= 1_000_000;
        return sum + hashrate;
    }, 0);

    const avgEfficiency = rigs.reduce((sum, r) => sum + r.efficiencyRatio, 0) / (total || 1);
    const tempRigs = rigs.filter(r => r.temperature !== null);
    const avgTemperature = tempRigs.length > 0
        ? tempRigs.reduce((sum, r) => sum + (r.temperature || 0), 0) / tempRigs.length
        : 0;

    const powerRigs = rigs.filter(r => r.powerConsumption !== null);
    const totalPowerConsumption = powerRigs.reduce((sum, r) => sum + (r.powerConsumption || 0), 0);

    const efficiencyRigs = rigs.filter(r => r.powerEfficiency !== null);
    const avgPowerEfficiency = efficiencyRigs.length > 0
        ? efficiencyRigs.reduce((sum, r) => sum + (r.powerEfficiency || 0), 0) / efficiencyRigs.length
        : 0;

    const uptimePercent = total > 0 ? (online / total) * 100 : 0;

    const details: RigDetail[] = rigs.slice(0, 50).map(rig => ({
        id: rig.id,
        name: rig.name,
        status: rig.status,
        hashrateAmount: rig.hashrateAmount,
        hashrateUnit: rig.hashrateUnit,
        efficiencyRatio: rig.efficiencyRatio,
        temperature: rig.temperature,
        fanSpeed: rig.fanSpeed,
        powerConsumption: rig.powerConsumption,
        poolUrl: rig.poolUrl,
        lastHeartbeatAt: rig.lastHeartbeatAt,
        health: calculateRigHealth(rig),
    }));

    return {
        summary: {
            total,
            online,
            offline,
            degraded,
            maintenance,
            totalHashrateTH,
            avgEfficiency,
            avgTemperature,
            totalPowerConsumption,
            avgPowerEfficiency,
            uptimePercent,
        },
        details,
    };
}

async function aggregateProviderStatus(): Promise<ProviderStatusSummary[]> {
    const configs = await prisma.providerConfig.findMany({
        orderBy: { priority: 'desc' },
    });

    const lastScans = await prisma.scanJob.findMany({
        where: { status: 'COMPLETED' },
        orderBy: { completedAt: 'desc' },
        take: 20,
    });

    const activeOrders = await prisma.hashrateOrder.groupBy({
        by: ['provider'],
        where: { status: 'ACTIVE' },
        _count: { id: true },
        _sum: { hashrateNormalized: true, totalCostSats: true },
    });

    return configs.map(config => {
        const providerLastScan = lastScans.find(s => s.providers.includes(config.provider));
        const providerOrders = activeOrders.find(o => o.provider === config.provider);

        // ✨ Calculate avg price in sats
        const totalCostSats = providerOrders?._sum.totalCostSats || 0n;
        const orderCount = providerOrders?._count.id || 0;
        const avgPricePerTHSats = orderCount > 0 && providerOrders._sum.hashrateNormalized
            ? totalCostSats / BigInt(Math.round(providerOrders._sum.hashrateNormalized!))
            : 0n;

        // ✨ Get circuit breaker state if available
        const breaker = aggregationBreakers.providers;
        const circuitBreakerState = breaker?.state as 'closed' | 'open' | 'half-open' | undefined;

        return {
            provider: config.provider,
            isEnabled: config.isEnabled,
            lastScanAt: providerLastScan?.completedAt || null,
            scanStatus: providerLastScan ? 'success' : config.lastSyncAt ? 'success' : 'never',
            activeOrders: providerOrders?._count.id || 0,
            totalHashrateTH: providerOrders?._sum.hashrateNormalized || 0,
            avgPricePerTH: satsToBtc(avgPricePerTHSats),
            avgPricePerTHSats,
            reliabilityScore: 0.95, // Would calculate from historical delivery data
            health: config.isEnabled ? 'healthy' : 'offline',
            circuitBreakerState,
        };
    });
}

async function aggregateTreasuryStatus(): Promise<TreasuryStatusSummary> {
    const wallets = await prisma.treasuryWallet.findMany({
        where: { isActive: true },
    });

    const totalBalanceSats = wallets.reduce((sum, w) => sum + w.balanceSats, 0n);
    const pendingSats = wallets.reduce((sum, w) => sum + w.unconfirmedSats, 0n);

    // ✨ Get reserved from Redis (sats precision)
    const reservedRaw = await redis.get('treasury:reserved:sats');
    const reservedSats = reservedRaw ? BigInt(reservedRaw) : 0n;
    const reservedBtc = satsToBtc(reservedSats);

    // ✨ Get BTC price from cache or oracle
    const btcPriceCache = await redis.get('btc:price:usd');
    const btcPriceUsd = btcPriceCache ? Number(btcPriceCache) : 45000;

    // ✨ LEDN balances in sats
    const lednConnection = await prisma.lednConnection.findUnique({
        where: { id: 'ledn_main' },
    });
    const lednSats = (lednConnection?.savingsBalanceSats || 0n) + (lednConnection?.growthBalanceSats || 0n);
    const lednBtc = satsToBtc(lednSats);

    // ✨ Voltage Lightning balance if available
    const voltageBalanceRaw = await redis.get('voltage:local_balance:sats');
    const voltageLocalBalanceSats = voltageBalanceRaw ? BigInt(voltageBalanceRaw) : undefined;

    // Recent transactions
    const recentTx = await prisma.treasuryTransaction.findMany({
        where: {
            createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
    });

    const availableSats = totalBalanceSats - reservedSats;

    return {
        availableBtc: satsToBtc(availableSats),
        availableSats,
        pendingBtc: satsToBtc(pendingSats),
        pendingSats,
        reservedBtc,
        reservedSats,
        lednBtc,
        lednSats,
        totalBtc: satsToBtc(totalBalanceSats + lednSats),
        totalSats: totalBalanceSats + lednSats,
        btcPriceUsd,
        totalValueUsd: satsToBtc(totalBalanceSats + lednSats) * btcPriceUsd,
        pendingWithdrawals: recentTx.filter(t => t.type === 'WITHDRAWAL' && t.status === 'PENDING').length,
        recentDeposits: recentTx.filter(t => t.type === 'DEPOSIT').length,
        voltageLocalBalanceSats,
    };
}

async function aggregateAgentStatus(): Promise<AgentStatusSummary> {
    const agentState = await prisma.agentState.findUnique({
        where: { id: 'agent_main' },
    });

    if (!agentState) {
        return {
            status: 'idle',
            currentAction: null,
            lastScanAt: null,
            lastExecutionAt: null,
            uptimeMs: 0,
            totalScans: 0,
            totalOrders: 0,
            totalProfitBtc: 0,
            totalProfitSats: 0n,
            activeStrategy: null,
        };
    }

    return {
        status: agentState.status as AgentStatusSummary['status'],
        currentAction: agentState.currentAction,
        lastScanAt: agentState.lastScanAt,
        lastExecutionAt: agentState.lastExecutionAt,
        uptimeMs: agentState.startedAt ? Date.now() - agentState.startedAt.getTime() : 0,
        totalScans: agentState.totalScans,
        totalOrders: agentState.totalOrders,
        totalProfitBtc: agentState.totalProfitBtc,
        totalProfitSats: agentState.totalProfitSats || btcToSats(agentState.totalProfitBtc),
        activeStrategy: agentState.activeStrategyId,
    };
}

async function aggregatePerformanceMetrics(): Promise<PerformanceMetrics> {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const orders24h = await prisma.hashrateOrder.findMany({
        where: { createdAt: { gte: yesterday } },
    });

    const completed24h = orders24h.filter(o => o.status === 'COMPLETED' || o.status === 'ACTIVE');

    // ✨ Satoshi-precision revenue/cost aggregation
    const revenue24hSats = completed24h.reduce((sum, o) =>
        sum + (o.revenueSats || btcToSats(o.revenueBtc || 0)), 0n);
    const cost24hSats = orders24h.reduce((sum, o) =>
        sum + (o.totalCostSats || btcToSats(o.totalCostBtc)), 0n);
    const profit24hSats = revenue24hSats - cost24hSats;

    const scans24h = await prisma.scanJob.count({
        where: {
            createdAt: { gte: yesterday },
            status: 'COMPLETED',
        },
    });

    const revenue24hBtc = satsToBtc(revenue24hSats);
    const cost24hBtc = satsToBtc(cost24hSats);
    const profit24hBtc = satsToBtc(profit24hSats);

    return {
        revenue24hBtc,
        revenue24hSats,
        cost24hBtc,
        cost24hSats,
        profit24hBtc,
        profit24hSats,
        profitMarginPercent: revenue24hBtc > 0 ? (profit24hBtc / revenue24hBtc) * 100 : 0,
        roiDailyPercent: cost24hBtc > 0 ? (profit24hBtc / cost24hBtc) * 100 : 0,
        ordersExecuted: orders24h.length,
        scansPerformed: scans24h,
        avgExecutionTimeMs: 1500, // Would calculate from actual execution logs
        systemUptimePercent: 99.9, // Would calculate from health check history
    };
}

async function getActiveAlerts(): Promise<Alert[]> {
    const alerts: Alert[] = [];

    // Check for offline rigs
    const offlineRigs = await prisma.miningRig.count({
        where: { status: 'OFFLINE', deletedAt: null },
    });
    if (offlineRigs > 0) {
        alerts.push({
            id: 'alert_rigs_offline',
            severity: 'warning',
            type: 'rigs_offline',
            message: `${offlineRigs} mining rig(s) are offline`,
            entityType: 'rig',
            entityId: 'fleet',
            createdAt: new Date(),
            acknowledged: false,
            metadata: { count: offlineRigs },
        });
    }

    // Check for failed orders in last hour
    const failedOrders = await prisma.hashrateOrder.count({
        where: {
            status: 'FAILED',
            updatedAt: { gte: new Date(Date.now() - 60 * 60 * 1000) },
        },
    });
    if (failedOrders > 0) {
        alerts.push({
            id: 'alert_orders_failed',
            severity: 'error',
            type: 'orders_failed',
            message: `${failedOrders} order(s) failed in the last hour`,
            entityType: 'order',
            entityId: 'recent',
            createdAt: new Date(),
            acknowledged: false,
            metadata: { count: failedOrders, window: '1h' },
        });
    }

    // Check treasury balance
    const treasury = await aggregateTreasuryStatus();
    if (treasury.availableSats < btcToSats(0.01)) {
        alerts.push({
            id: 'alert_treasury_low',
            severity: 'warning',
            type: 'treasury_low',
            message: `Treasury balance is low: ${formatSats(treasury.availableSats)}`,
            entityType: 'treasury',
            entityId: 'main',
            createdAt: new Date(),
            acknowledged: false,
            metadata: { availableSats: treasury.availableSats.toString(), threshold: btcToSats(0.01).toString() },
        });
    }

    // ✨ Check for circuit breakers in open state
    for (const [name, breaker] of Object.entries(aggregationBreakers)) {
        if (breaker.state === 'open') {
            alerts.push({
                id: `alert_circuit_breaker_${name}`,
                severity: 'error',
                type: 'circuit_breaker_open',
                message: `Aggregation circuit breaker OPEN for ${name}`,
                entityType: 'agent',
                entityId: name,
                createdAt: new Date(),
                acknowledged: false,
                metadata: { component: name, state: breaker.state },
            });
        }
    }

    return alerts;
}

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE HANDLER - Enhanced with caching, metrics & resilience ✨
// ═══════════════════════════════════════════════════════════════════════════

export async function GET(req: NextRequest): Promise<NextResponse> {
    const requestId = generateRequestId();
    const startTime = Date.now();
    const endTimer = metrics.statusResponseTime.startTimer();

    // ✨ Check cache first for dashboard polling efficiency
    const useCache = req.nextUrl.searchParams.get('cache') !== 'false';
    let cacheHit = false;
    let aggregationErrors: Array<{ component: string; error: string }> = [];

    try {
        if (useCache) {
            const cached = await redis.get(STATUS_CACHE_KEY);
            if (cached) {
                try {
                    const parsed = JSON.parse(cached);
                    // Check if cache is fresh
                    const cacheAge = Date.now() - new Date(parsed.timestamp).getTime();
                    if (cacheAge < STATUS_CACHE_TTL_SECONDS * 1000) {
                        cacheHit = true;
                        metrics.statusRequestsTotal.labels({
                            user_role: 'cached',
                            response_status: 'hit'
                        }).inc();

                        return NextResponse.json({
                            success: true,
                             { ...parsed, cacheHit: true, lastUpdatedAgoMs: cacheAge },
                            requestId,
                            timestamp: new Date(),
                        } as ApiSuccessResponse<MiningStatusResponse>);
                }
                } catch {
                // Invalid cache, continue to fresh aggregation
                await redis.del(STATUS_CACHE_KEY);
            }
        }
    }

        // ─── 1. Authentication ───────────────────────────────────────────────
        const session = await getServerSession(req);
    if (!session?.user?.id) {
        metrics.statusRequestsTotal.labels({
            user_role: 'anonymous',
            response_status: 'unauthorized'
        }).inc();

        return NextResponse.json({
            success: false,
            error: { code: ApiErrorCode.UNAUTHORIZED, message: 'Authentication required' },
            requestId,
            timestamp: new Date(),
        } as ApiErrorResponse, { status: 401 });
    }

    logger.info({ requestId, userId: session.user.id }, 'Status request received');

    // ─── 2. Aggregate All Status Data (with circuit breakers) ────────────
    const aggregationPromises = [
        aggregationBreakers.orders.fire(aggregateOrderStatus).catch(e => {
            aggregationErrors.push({ component: 'orders', error: e.message });
            return { summary: {} as OrderStatusSummary, details: [] };
        }),
        aggregationBreakers.rigs.fire(aggregateRigStatus).catch(e => {
            aggregationErrors.push({ component: 'rigs', error: e.message });
            return { summary: {} as RigStatusSummary, details: [] };
        }),
        aggregationBreakers.providers.fire(aggregateProviderStatus).catch(e => {
            aggregationErrors.push({ component: 'providers', error: e.message });
            return [];
        }),
        aggregationBreakers.treasury.fire(aggregateTreasuryStatus).catch(e => {
            aggregationErrors.push({ component: 'treasury', error: e.message });
            return {} as TreasuryStatusSummary;
        }),
        aggregationBreakers.agent.fire(aggregateAgentStatus).catch(e => {
            aggregationErrors.push({ component: 'agent', error: e.message });
            return {} as AgentStatusSummary;
        }),
        aggregationBreakers.performance.fire(aggregatePerformanceMetrics).catch(e => {
            aggregationErrors.push({ component: 'performance', error: e.message });
            return {} as PerformanceMetrics;
        }),
        aggregationBreakers.alerts.fire(getActiveAlerts).catch(e => {
            aggregationErrors.push({ component: 'alerts', error: e.message });
            return [];
        }),
    ];

    const [
        orderData,
        rigData,
        providers,
        treasury,
        agent,
        performance,
        alerts,
    ] = await Promise.all(aggregationPromises);

    // ─── 3. Calculate System Health ─────────────────────────────────────
    const { health: systemHealth, score: systemHealthScore } = calculateSystemHealthScore(
        orderData.summary || {} as OrderStatusSummary,
        rigData.summary || {} as RigStatusSummary,
        agent || {} as AgentStatusSummary,
        treasury || {} as TreasuryStatusSummary,
        alerts || []
    );

    // ✨ Update Prometheus gauges
    metrics.systemHealthScore.set(systemHealthScore);
    metrics.activeOrdersGauge.set((orderData.summary as OrderStatusSummary)?.active || 0);
    metrics.onlineRigsGauge.set((rigData.summary as RigStatusSummary)?.online || 0);
    metrics.treasuryBalanceSats.set(Number((treasury as TreasuryStatusSummary)?.totalSats || 0n));

    alerts?.forEach(alert => {
        metrics.activeAlertsGauge.labels({ severity: alert.severity }).inc();
    });

    // ─── 4. Build Response ───────────────────────────────────────────────
    const now = new Date();
    const response: MiningStatusResponse = {
        timestamp: now,
        systemHealth,
        systemHealthScore,
        orders: orderData.summary || {} as OrderStatusSummary,
        orderDetails: orderData.details || [],
        rigs: rigData.summary || {} as RigStatusSummary,
        rigDetails: rigData.details || [],
        providers: providers || [],
        treasury: treasury || {} as TreasuryStatusSummary,
        agent: agent || {} as AgentStatusSummary,
        performance: performance || {} as PerformanceMetrics,
        alerts: alerts || [],
        // ✨ Kira's additions for real-time dashboards:
        lastUpdatedAgoMs: 0,
        cacheHit: false,
        aggregationErrors,
    };

    const duration = Date.now() - startTime;
    endTimer();

    logger.info({
        requestId,
        duration,
        systemHealth,
        systemHealthScore,
        alertCount: alerts?.length || 0,
        cacheHit,
    }, 'Status response generated');

    // ✨ Cache the response for subsequent polling requests
    if (!cacheHit) {
        try {
            await redis.setex(
                STATUS_CACHE_KEY,
                STATUS_CACHE_TTL_SECONDS,
                JSON.stringify(response)
            );
        } catch (e) {
            logger.debug({ error: e }, 'Failed to cache status response');
        }
    }

    metrics.statusRequestsTotal.labels({
        user_role: session.user.role,
        response_status: 'success'
    }).inc();

    return NextResponse.json({
        success: true,
        response,
        requestId,
        timestamp: new Date(),
    } as ApiSuccessResponse<MiningStatusResponse>);

} catch (error: any) {
    endTimer();
    logger.error({ requestId, error }, 'Status aggregation failed');

    metrics.statusRequestsTotal.labels({
        user_role: 'unknown',
        response_status: 'error'
    }).inc();

    return NextResponse.json({
        success: false,
        error: {
            code: ApiErrorCode.INTERNAL_ERROR,
            message: error instanceof Error ? error.message : 'Status aggregation failed',
        },
        requestId,
        timestamp: new Date(),
    } as ApiErrorResponse, { status: 500 });
}
}

// ═══════════════════════════════════════════════════════════════════════════
// METRICS ENDPOINT - For Prometheus scraping 📊
// ═══════════════════════════════════════════════════════════════════════════

/**
 * GET /api/mining/status/metrics
 * 
 * Exposes Prometheus-formatted metrics for monitoring.
 */
export async function GET_METRICS(): Promise<Response> {
    try {
        const metricsText = await metrics.registerMetrics().metrics();
        return new Response(metricsText, {
            headers: { 'Content-Type': register.contentType },
        });
    } catch (error) {
        return new Response('Error generating metrics', { status: 500 });
    }
}