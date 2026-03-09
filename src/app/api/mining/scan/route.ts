/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MINING SCAN API - Hashrate Market Scanner
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/api/mining/scan/route
 * @description Triggers and retrieves hashrate market scans across providers.
 *              The "visual system" that perceives market opportunities.
 *              ✨ Enhanced by Kira Solara-Ω with Braiins focus + institutional hardening! ⚡🪙
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.1.0-kawaii-scanner
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { Counter, Histogram, Gauge } from 'prom-client';
import { CircuitBreaker } from 'opossum';

import { prisma } from '@/lib/prisma';
import { redis } from '@/lib/redis';
import { logger } from '@/lib/logger';
import { queue } from '@/lib/queue';
import { getServerSession } from '@/app/api/auth/[...nextauth]/route';

// ═══════════════════════════════════════════════════════════════════════════
// TYPE IMPORTS
// ═══════════════════════════════════════════════════════════════════════════

import {
    ApiErrorCode,
    ApiErrorResponse,
    ApiSuccessResponse,
    ScanRequest,
    ScanResponse,
    ScanResultSummary,
    PaginatedResponse,
} from '@/types/api';

import {
    Provider,
    MiningAlgorithm,
    RiskLevel,
    HashrateOffer,
    ScanResult,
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
    scansTotal: new Counter({
        name: 'bob_scans_total',
        help: 'Total scan cycles executed',
        labelNames: ['provider', 'status'] as const
    }),
    scanDuration: new Histogram({
        name: 'bob_scan_duration_seconds',
        help: 'Duration of scan cycles in seconds',
        buckets: [1, 5, 10, 30, 60, 120, 300]
    }),
    offersDiscovered: new Counter({
        name: 'bob_offers_discovered_total',
        help: 'Total hashrate offers discovered',
        labelNames: ['provider', 'algorithm'] as const
    }),
    scanErrors: new Counter({
        name: 'bob_scan_errors_total',
        help: 'Scan errors encountered',
        labelNames: ['provider', 'error_type'] as const
    }),
    cacheHitRate: new Gauge({
        name: 'bob_scan_cache_hit_rate',
        help: 'Cache hit rate for scan results',
    }),
};

// ═══════════════════════════════════════════════════════════════════════════
// BRAIINS API CLIENT - Focused provider integration ⛏️✨
// ═══════════════════════════════════════════════════════════════════════════

interface BraiinsOffer {
    id: string;
    algorithm: MiningAlgorithm;
    hashrateAmount: number;
    hashrateUnit: HashrateUnit;
    pricePerUnitPerDay: number;
    pricePerUnitPerDaySats: bigint;
    durationDays: number;
    availableFrom: Date;
    availableUntil: Date;
    minOrderSize: number;
    maxOrderSize: number;
    riskLevel: RiskLevel;
    reliabilityScore: number;
    region?: string;
    metadata?: Record<string, unknown>;
}

class BraiinsAPIClient {
    private readonly baseUrl: string;
    private readonly apiKey?: string;
    private readonly timeout: number;

    constructor(config: { baseUrl: string; apiKey?: string; timeout?: number }) {
        this.baseUrl = config.baseUrl;
        this.apiKey = config.apiKey;
        this.timeout = config.timeout || 15000;
    }

    async getOffers(filters?: {
        algorithms?: MiningAlgorithm[];
        maxPriceSats?: bigint;
        minHashrateTH?: number;
        riskLevels?: RiskLevel[];
    }): Promise<BraiinsOffer[]> {
        const params = new URLSearchParams();

        if (filters?.algorithms?.length) {
            params.append('algorithms', filters.algorithms.join(','));
        }
        if (filters?.maxPriceSats) {
            params.append('max_price_sats', filters.maxPriceSats.toString());
        }
        if (filters?.minHashrateTH) {
            params.append('min_hashrate_th', filters.minHashrateTH.toString());
        }
        if (filters?.riskLevels?.length) {
            params.append('risk_levels', filters.riskLevels.join(','));
        }

        const response = await fetch(`${this.baseUrl}/api/v1/offers?${params}`, {
            headers: {
                'Authorization': this.apiKey ? `Bearer ${this.apiKey}` : '',
                'Accept': 'application/json',
            },
            signal: AbortSignal.timeout(this.timeout),
        });

        if (!response.ok) {
            throw new Error(`Braiins API error: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        return data.offers?.map((o: any) => ({
            id: o.id || `braiins-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            algorithm: o.algorithm as MiningAlgorithm || MiningAlgorithm.SHA256,
            hashrateAmount: parseFloat(o.hashrate_amount),
            hashrateUnit: (o.hashrate_unit || 'TH_S') as HashrateUnit,
            pricePerUnitPerDay: parseFloat(o.price_per_unit_per_day),
            pricePerUnitPerDaySats: btcToSats(parseFloat(o.price_per_unit_per_day)),
            durationDays: parseInt(o.duration_days) || 1,
            availableFrom: new Date(o.available_from || Date.now()),
            availableUntil: new Date(o.available_until || Date.now() + 86400000),
            minOrderSize: parseFloat(o.min_order_size) || 0,
            maxOrderSize: parseFloat(o.max_order_size) || Infinity,
            riskLevel: (o.risk_level || 'MEDIUM') as RiskLevel,
            reliabilityScore: parseFloat(o.reliability_score) || 0.9,
            region: o.region,
            metadata: o.metadata,
        })) || [];
    }

    async healthCheck(): Promise<boolean> {
        try {
            const response = await fetch(`${this.baseUrl}/api/v1/health`, {
                signal: AbortSignal.timeout(5000),
            });
            return response.ok;
        } catch {
            return false;
        }
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// CIRCUIT BREAKER CONFIG - Resilience pattern (Kira's addition! 🔌)
// ═══════════════════════════════════════════════════════════════════════════

const SCAN_BREAKER_OPTIONS = {
    timeout: 20000, // 20 second timeout for provider APIs
    errorThresholdPercentage: 50, // Open after 50% failures
    resetTimeout: 60000, // Try again after 60 seconds
    rollingCountTimeout: 120000, // 2 minute rolling window
    rollingCountBuckets: 6,
} as const;

const providerBreakers = new Map<Provider, CircuitBreaker>();

function getOrCreateBreaker(provider: Provider): CircuitBreaker {
    if (!providerBreakers.has(provider)) {
        const breaker = new CircuitBreaker(
            async (fn: () => Promise<unknown>) => await fn(),
            SCAN_BREAKER_OPTIONS
        );

        breaker.on('open', () => {
            logger.warn({ provider }, `Circuit breaker OPEN for ${provider} scanner`);
            metrics.scanErrors.labels({ provider, error_type: 'circuit_breaker' }).inc();
        });

        breaker.on('close', () => {
            logger.info({ provider }, `Circuit breaker CLOSED - ${provider} recovered`);
        });

        providerBreakers.set(provider, breaker);
    }

    return providerBreakers.get(provider)!;
}

// ═══════════════════════════════════════════════════════════════════════════
// VALIDATION SCHEMAS - Enhanced with sats precision 🔐
// ═══════════════════════════════════════════════════════════════════════════

const ScanRequestSchema = z.object({
    // ─── Provider Selection ───────────────────────────────────────────────
    providers: z.array(z.nativeEnum(Provider)).optional(),

    // ─── Algorithm Filter ─────────────────────────────────────────────────
    algorithms: z.array(z.nativeEnum(MiningAlgorithm)).optional(),

    // ─── Price Filters ────────────────────────────────────────────────────
    maxPrice: z.number().positive().optional(),
    maxPriceSats: z.bigint().optional(), // ✨ Satoshi-precision price limit
    minHashrate: z.number().positive().optional(),

    // ─── Risk Filters ─────────────────────────────────────────────────────
    riskLevels: z.array(z.nativeEnum(RiskLevel)).optional(),
    minReliability: z.number().min(0).max(1).optional(),

    // ─── Execution Options ────────────────────────────────────────────────
    useCache: z.boolean().default(true),
    cacheMaxAge: z.number().int().positive().default(60),
    async: z.boolean().default(false),
    forceRefresh: z.boolean().default(false),

    // ✨ Braiins-specific filters
    braiinsRegion: z.string().optional(), // Filter by Braiins data center region
    braiinsMinUptime: z.number().min(0).max(1).optional(), // Minimum historical uptime
});

type ScanRequestBody = z.infer<typeof ScanRequestSchema>;

// ═══════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

const SCAN_CACHE_KEY = 'scan:latest';
const PROVIDER_CACHE_PREFIX = 'scan:provider:';
const DEFAULT_CACHE_TTL = 60;
const BRAIINS_API_BASE = process.env.BRAIINS_API_URL || 'https://api.braiins.com';

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS - Enhanced with security & precision ✨
// ═══════════════════════════════════════════════════════════════════════════

function generateRequestId(): string {
    return `scan_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

async function getEnabledProviders(): Promise<Provider[]> {
    const configs = await prisma.providerConfig.findMany({
        where: { isEnabled: true },
        select: { provider: true },
        orderBy: { priority: 'desc' },
    });
    return configs.map(c => c.provider);
}

async function getCachedScan(
    providers: Provider[],
    maxAge: number
): Promise<Map<Provider, ScanResult> | null> {
    const results = new Map<Provider, ScanResult>();
    const cutoff = Date.now() - maxAge * 1000;
    let cacheHits = 0;

    for (const provider of providers) {
        const key = `${PROVIDER_CACHE_PREFIX}${provider}`;
        const cached = await redis.get(key);

        if (cached) {
            try {
                const data = JSON.parse(cached);
                if (new Date(data.scannedAt).getTime() > cutoff) {
                    results.set(provider, data);
                    cacheHits++;
                }
            } catch { /* Invalid cache */ }
        }
    }

    // Track cache hit rate
    if (providers.length > 0) {
        metrics.cacheHitRate.set(cacheHits / providers.length);
    }

    return results.size > 0 ? results : null;
}

async function cacheScanResult(result: ScanResult): Promise<void> {
    const key = `${PROVIDER_CACHE_PREFIX}${result.provider}`;
    // Serialize BigInt fields properly
    const serializable = {
        ...result,
        offers: result.offers.map(o => ({
            ...o,
            pricePerUnitPerDaySats: o.pricePerUnitPerDaySats?.toString(),
            minOrderSizeSats: o.minOrderSizeSats?.toString(),
            maxOrderSizeSats: o.maxOrderSizeSats?.toString(),
        })),
    };
    await redis.setex(key, 300, JSON.stringify(serializable));
}

// ═══════════════════════════════════════════════════════════════════════════
// BRAIINS SCANNER - Focused implementation ⛏️✨
// ═══════════════════════════════════════════════════════════════════════════

async function scanBraiins(
    filters: {
        algorithms?: MiningAlgorithm[];
        maxPriceSats?: bigint;
        minHashrateTH?: number;
        riskLevels?: RiskLevel[];
        braiinsRegion?: string;
        braiinsMinUptime?: number;
    }
): Promise<ScanResult> {
    const startTime = Date.now();
    const provider = Provider.BRAIINS;

    try {
        const client = new BraiinsAPIClient({
            baseUrl: BRAIINS_API_BASE,
            apiKey: process.env.BRAIINS_API_KEY,
        });

        // ✨ Circuit breaker protection
        const breaker = getOrCreateBreaker(provider);

        const braiinsOffers = await (breaker.state === 'open'
            ? Promise.reject(new Error('Circuit breaker open'))
            : breaker.fire(() => client.getOffers({
                algorithms: filters.algorithms,
                maxPriceSats: filters.maxPriceSats,
                minHashrateTH: filters.minHashrateTH,
                riskLevels: filters.riskLevels,
            }))
        );

        // Apply additional Braiins-specific filters
        const filteredOffers = braiinsOffers.filter(offer => {
            if (filters.braiinsRegion && offer.region !== filters.braiinsRegion) return false;
            if (filters.braiinsMinUptime && offer.reliabilityScore < filters.braiinsMinUptime) return false;
            return true;
        });

        // Transform to our HashrateOffer type with sats precision
        const offers: HashrateOffer[] = filteredOffers.map(o => ({
            id: o.id,
            provider: Provider.BRAIINS,
            providerInternalId: o.id,
            algorithm: o.algorithm,
            hashrateAmount: o.hashrateAmount,
            hashrateUnit: o.hashrateUnit,
            hashrateNormalized: o.hashrateUnit === HashrateUnit.PH_S
                ? o.hashrateAmount * 1000
                : o.hashrateUnit === HashrateUnit.EH_S
                    ? o.hashrateAmount * 1_000_000
                    : o.hashrateAmount,
            pricePerUnitPerDay: o.pricePerUnitPerDay,
            pricePerUnitPerDaySats: o.pricePerUnitPerDaySats,
            priceUsdEquivalent: undefined, // Could fetch from price oracle
            providerFeePercent: 2.0, // Braiins standard fee
            durationDays: o.durationDays,
            availableFrom: o.availableFrom,
            availableUntil: o.availableUntil,
            minOrderSize: o.minOrderSize,
            maxOrderSize: o.maxOrderSize,
            minOrderSizeSats: btcToSats(o.minOrderSize),
            maxOrderSizeSats: btcToSats(o.maxOrderSize),
            riskLevel: o.riskLevel,
            reliabilityScore: o.reliabilityScore,
            deliveryVariance: 0.02, // Braiins historical variance
            region: o.region,
            scannedAt: new Date(),
            expiresAt: new Date(Date.now() + 60_000), // 1 minute cache
        }));

        // Track metrics
        offers.forEach(offer => {
            metrics.offersDiscovered.labels({
                provider: Provider.BRAIINS,
                algorithm: offer.algorithm
            }).inc();
        });

        const totalHashrate = offers.reduce((sum, o) => {
            const th = o.hashrateUnit === HashrateUnit.PH_S
                ? o.hashrateAmount * 1000
                : o.hashrateUnit === HashrateUnit.EH_S
                    ? o.hashrateAmount * 1_000_000
                    : o.hashrateAmount;
            return sum + th;
        }, 0);

        const prices = offers.map(o => o.pricePerUnitPerDay).filter(Boolean);
        const bestPrice = prices.length > 0 ? Math.min(...prices) : 0;
        const avgPrice = prices.length > 0
            ? prices.reduce((a, b) => a + b, 0) / prices.length
            : 0;

        const result: ScanResult = {
            provider: Provider.BRAIINS,
            scannedAt: new Date(),
            scanDurationMs: Date.now() - startTime,
            success: true,
            offers,
            totalHashrateAvailable: totalHashrate,
            averagePricePerUnit: avgPrice,
            bestPricePerUnit: bestPrice,
            errors: [],
            filteredCount: braiinsOffers.length - filteredOffers.length,
        };

        // Cache result
        await cacheScanResult(result);
        metrics.scansTotal.labels({ provider: Provider.BRAIINS, status: 'success' }).inc();

        return result;

    } catch (error: any) {
        logger.error({ provider, error }, 'Braiins scan failed');

        metrics.scansTotal.labels({ provider: Provider.BRAIINS, status: 'failed' }).inc();
        metrics.scanErrors.labels({
            provider: Provider.BRAIINS,
            error_type: error.name || 'unknown'
        }).inc();

        // Record failure in circuit breaker
        const breaker = providerBreakers.get(provider);
        if (breaker) breaker.fire(() => Promise.reject(error)).catch(() => { });

        return {
            provider: Provider.BRAIINS,
            scannedAt: new Date(),
            scanDurationMs: Date.now() - startTime,
            success: false,
            offers: [],
            totalHashrateAvailable: 0,
            averagePricePerUnit: 0,
            bestPricePerUnit: 0,
            errors: [{
                type: 'api_error',
                message: error instanceof Error ? error.message : 'Unknown error',
                occurredAt: new Date(),
                isRecoverable: error?.code !== 'AUTH_FAILED',
            }],
            filteredCount: 0,
        };
    }
}

// Generic provider scanner dispatcher (for future expansion)
async function scanProvider(
    provider: Provider,
    filters: any
): Promise<ScanResult> {
    // ✨ Route to provider-specific scanner
    switch (provider) {
        case Provider.BRAIINS:
            return scanBraiins(filters);
        // Future providers:
        // case Provider.NICEHASH: return scanNicehash(filters);
        // case Provider.BINANCE: return scanBinance(filters);
        default:
            return {
                provider,
                scannedAt: new Date(),
                scanDurationMs: 0,
                success: false,
                offers: [],
                totalHashrateAvailable: 0,
                averagePricePerUnit: 0,
                bestPricePerUnit: 0,
                errors: [{
                    type: 'not_implemented',
                    message: `Scanner not implemented for ${provider}`,
                    occurredAt: new Date(),
                    isRecoverable: false,
                }],
                filteredCount: 0,
            };
    }
}

async function runScan(
    providers: Provider[],
    filters: ScanRequestBody
): Promise<ScanResult[]> {
    const concurrencyLimit = 3; // Conservative for API rate limits
    const results: ScanResult[] = [];
    const endTimer = metrics.scanDuration.startTimer();

    // Process in batches
    for (let i = 0; i < providers.length; i += concurrencyLimit) {
        const batch = providers.slice(i, i + concurrencyLimit);
        const batchResults = await Promise.allSettled(
            batch.map(provider => scanProvider(provider, filters))
        );

        results.push(...batchResults
            .filter((r): r is PromiseFulfilledResult<ScanResult> => r.status === 'fulfilled')
            .map(r => r.value)
        );
    }

    endTimer();
    return results;
}

async function persistScanResults(
    scanJobId: string,
    results: ScanResult[],
    triggeredBy: string
): Promise<void> {
    // Update scan job
    const successful = results.filter(r => r.success);
    const allPrices = successful.flatMap(r => r.offers.map(o => o.pricePerUnitPerDay)).filter(Boolean);

    await prisma.scanJob.update({
        where: { id: scanJobId },
        data: {
            status: 'COMPLETED',
            completedAt: new Date(),
            totalOffers: results.reduce((sum, r) => sum + r.offers.length, 0),
            totalHashrateTH: results.reduce((sum, r) => sum + r.totalHashrateAvailable, 0),
            bestPricePerTH: allPrices.length > 0 ? Math.min(...allPrices) : null,
            avgPricePerTH: allPrices.length > 0
                ? allPrices.reduce((a, b) => a + b, 0) / allPrices.length
                : null,
            errors: results.flatMap(r => r.errors).length > 0
                ? results.flatMap(r => r.errors)
                : null,
        },
    });

    // Store offers with sats precision
    for (const result of results) {
        for (const offer of result.offers) {
            await prisma.hashrateOffer.upsert({
                where: { id: offer.id },
                create: {
                    id: offer.id,
                    provider: offer.provider,
                    providerInternalId: offer.providerInternalId,
                    algorithm: offer.algorithm,
                    hashrateAmount: offer.hashrateAmount,
                    hashrateUnit: offer.hashrateUnit,
                    hashrateNormalized: offer.hashrateNormalized,
                    pricePerUnitPerDay: offer.pricePerUnitPerDay,
                    pricePerUnitPerDaySats: offer.pricePerUnitPerDaySats,
                    priceUsdEquivalent: offer.priceUsdEquivalent,
                    providerFeePercent: offer.providerFeePercent,
                    durationDays: offer.durationDays,
                    availableFrom: offer.availableFrom,
                    availableUntil: offer.availableUntil,
                    minOrderSize: offer.minOrderSize,
                    maxOrderSize: offer.maxOrderSize,
                    minOrderSizeSats: offer.minOrderSizeSats,
                    maxOrderSizeSats: offer.maxOrderSizeSats,
                    riskLevel: offer.riskLevel,
                    reliabilityScore: offer.reliabilityScore,
                    deliveryVariance: offer.deliveryVariance,
                    region: offer.region,
                    scannedAt: offer.scannedAt,
                    expiresAt: offer.expiresAt,
                    scanJobId,
                },
                update: {
                    pricePerUnitPerDay: offer.pricePerUnitPerDay,
                    pricePerUnitPerDaySats: offer.pricePerUnitPerDaySats,
                    availableFrom: offer.availableFrom,
                    availableUntil: offer.availableUntil,
                    scannedAt: offer.scannedAt,
                    expiresAt: offer.expiresAt,
                },
            });
        }
    }
}

function aggregateResults(results: ScanResult[]): {
    totalOffers: number;
    totalHashrateTH: number;
    bestPricePerTH: number;
    avgPricePerTH: number;
    successfulProviders: number;
    failedProviders: number;
} {
    const successful = results.filter(r => r.success);
    const allPrices = successful
        .flatMap(r => r.offers.map(o => o.pricePerUnitPerDay))
        .filter(Boolean);

    return {
        totalOffers: successful.reduce((sum, r) => sum + r.offers.length, 0),
        totalHashrateTH: successful.reduce((sum, r) => sum + r.totalHashrateAvailable, 0),
        bestPricePerTH: allPrices.length > 0 ? Math.min(...allPrices) : 0,
        avgPricePerTH: allPrices.length > 0
            ? allPrices.reduce((a, b) => a + b, 0) / allPrices.length
            : 0,
        successfulProviders: successful.length,
        failedProviders: results.length - successful.length,
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE HANDLERS
// ═══════════════════════════════════════════════════════════════════════════

export async function POST(req: NextRequest): Promise<NextResponse> {
    const requestId = generateRequestId();
    const startTime = Date.now();
    const endTimer = metrics.scanDuration.startTimer();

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
        catch { body = {}; }

        const parseResult = ScanRequestSchema.safeParse(body);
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

        logger.info({ requestId, userId: session.user.id, providers: request.providers }, 'Scan request received');

        // ─── 3. Determine Providers ──────────────────────────────────────────
        const targetProviders = request.providers?.length
            ? request.providers
            : [Provider.BRAIINS]; // ✨ Default to Braiins for now

        if (targetProviders.length === 0) {
            return NextResponse.json({
                success: false,
                error: { code: ApiErrorCode.BAD_REQUEST, message: 'No providers available' },
                requestId,
                timestamp: new Date(),
            } as ApiErrorResponse, { status: 400 });
        }

        // ─── 4. Create Scan Job ──────────────────────────────────────────────
        const scanJob = await prisma.scanJob.create({
            data: {
                providers: targetProviders,
                algorithms: request.algorithms || [],
                status: 'PENDING',
                triggeredBy: session.user.id,
                triggerType: 'manual',
            },
        });

        // ─── 5. Check Cache ──────────────────────────────────────────────────
        if (request.useCache && !request.forceRefresh) {
            const cachedResults = await getCachedScan(targetProviders, request.cacheMaxAge);

            if (cachedResults && cachedResults.size === targetProviders.length) {
                logger.info({ requestId }, 'Returning cached scan results');
                const results = Array.from(cachedResults.values());
                const aggregate = aggregateResults(results);

                await prisma.scanJob.update({
                    where: { id: scanJob.id },
                    data: {
                        status: 'COMPLETED',
                        completedAt: new Date(),
                        totalOffers: aggregate.totalOffers,
                        totalHashrateTH: aggregate.totalHashrateTH,
                        bestPricePerTH: aggregate.bestPricePerTH,
                        avgPricePerTH: aggregate.avgPricePerTH,
                    },
                });

                endTimer();
                return NextResponse.json({
                    success: true,
                    data: {
                        scanId: scanJob.id,
                        status: 'completed',
                        startedAt: scanJob.createdAt,
                        completedAt: new Date(),
                        results: results.map(r => ({
                            provider: r.provider,
                            success: r.success,
                            offerCount: r.offers.length,
                            totalHashrateTH: r.totalHashrateAvailable,
                            bestPrice: r.bestPricePerUnit,
                            avgPrice: r.averagePricePerUnit,
                            scanDurationMs: r.scanDurationMs,
                            errors: r.errors.map(e => e.message),
                        })),
                        totalOffers: aggregate.totalOffers,
                        bestPricePerTH: aggregate.bestPricePerTH,
                        avgPricePerTH: aggregate.avgPricePerTH,
                    },
                    requestId,
                    timestamp: new Date(),
                } as ApiSuccessResponse<ScanResponse>, { status: 200 });
            }
        }

        // ─── 6. Async Execution ──────────────────────────────────────────────
        if (request.async) {
            await queue.add('scan:execute', {
                scanJobId: scanJob.id,
                providers: targetProviders,
                filters: request,
                triggeredBy: session.user.id,
                requestId,
            });

            await prisma.scanJob.update({
                where: { id: scanJob.id },
                data: { status: 'RUNNING', startedAt: new Date() },
            });

            logger.info({ requestId, scanJobId: scanJob.id }, 'Scan job queued');
            endTimer();

            return NextResponse.json({
                success: true,
                data: {
                    scanId: scanJob.id,
                    status: 'pending',
                    startedAt: scanJob.createdAt,
                    results: [],
                    totalOffers: 0,
                    bestPricePerTH: 0,
                    avgPricePerTH: 0,
                },
                requestId,
                timestamp: new Date(),
            } as ApiSuccessResponse<ScanResponse>, { status: 202 });
        }

        // ─── 7. Sync Execution ───────────────────────────────────────────────
        await prisma.scanJob.update({
            where: { id: scanJob.id },
            data: { status: 'RUNNING', startedAt: new Date() },
        });

        const results = await runScan(targetProviders, request);
        const aggregate = aggregateResults(results);

        await persistScanResults(scanJob.id, results, session.user.id);

        const duration = Date.now() - startTime;
        endTimer();

        logger.info({ requestId, scanJobId: scanJob.id, duration, totalOffers: aggregate.totalOffers }, 'Scan completed');

        return NextResponse.json({
            success: true,
            data: {
                scanId: scanJob.id,
                status: 'completed',
                startedAt: scanJob.createdAt,
                completedAt: new Date(),
                results: results.map(r => ({
                    provider: r.provider,
                    success: r.success,
                    offerCount: r.offers.length,
                    totalHashrateTH: r.totalHashrateAvailable,
                    bestPrice: r.bestPricePerUnit,
                    avgPrice: r.averagePricePerUnit,
                    scanDurationMs: r.scanDurationMs,
                    errors: r.errors.map(e => e.message),
                })),
                totalOffers: aggregate.totalOffers,
                bestPricePerTH: aggregate.bestPricePerTH,
                avgPricePerTH: aggregate.avgPricePerTH,
            },
            requestId,
            timestamp: new Date(),
        } as ApiSuccessResponse<ScanResponse>, { status: 200 });

    } catch (error: any) {
        logger.error({ requestId, error }, 'Scan failed');
        endTimer();

        return NextResponse.json({
            success: false,
            error: {
                code: ApiErrorCode.SCAN_FAILED,
                message: error instanceof Error ? error.message : 'Scan failed',
            },
            requestId,
            timestamp: new Date(),
        } as ApiErrorResponse, { status: 500 });
    }
}

export async function GET(req: NextRequest): Promise<NextResponse> {
    const requestId = generateRequestId();

    try {
        const session = await getServerSession(req);
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(req.url);
        const scanId = searchParams.get('scanId');
        const latest = searchParams.get('latest') === 'true';
        const limit = parseInt(searchParams.get('limit') || '10');

        if (scanId) {
            const scanJob = await prisma.scanJob.findUnique({
                where: { id: scanId },
                include: {
                    offers: {
                        take: 100,
                        orderBy: { pricePerUnitPerDay: 'asc' },
                    },
                },
            });

            if (!scanJob) {
                return NextResponse.json({ error: 'Scan not found' }, { status: 404 });
            }

            return NextResponse.json({ success: true, data: scanJob, requestId, timestamp: new Date() });
        }

        if (latest) {
            const latestScan = await prisma.scanJob.findFirst({
                where: { status: 'COMPLETED' },
                orderBy: { createdAt: 'desc' },
                include: {
                    offers: { take: 50, orderBy: { pricePerUnitPerDay: 'asc' } },
                },
            });

            return NextResponse.json({ success: true, data: latestScan, requestId, timestamp: new Date() });
        }

        const scanJobs = await prisma.scanJob.findMany({
            orderBy: { createdAt: 'desc' },
            take: limit,
        });

        return NextResponse.json({
            success: true,
            data: scanJobs,
            pagination: {
                page: 1,
                pageSize: limit,
                total: scanJobs.length,
                totalPages: Math.ceil(scanJobs.length / limit),
                hasNext: scanJobs.length === limit,
                hasPrev: false,
            },
            generatedAt: new Date(),
        });

    } catch (error) {
        logger.error({ requestId, error }, 'Error fetching scan data');
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}