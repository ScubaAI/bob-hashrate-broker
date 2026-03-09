/**
 * ═══════════════════════════════════════════════════════════════════════════
 * BASE SCANNER - Abstract Scanner Foundation
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module scanner/base
 * @description Abstract base class for all provider scanners.
 *              Defines the common interface and shared functionality.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import axios, { AxiosInstance, AxiosError, AxiosRequestConfig } from 'axios';
import { prisma } from '@/lib/prisma';
import { redis } from '@/lib/redis';
import { logger } from '@/lib/logger';

// ═══════════════════════════════════════════════════════════════════════════
// TYPE IMPORTS
// ═══════════════════════════════════════════════════════════════════════════

import {
    Provider,
    MiningAlgorithm,
    HashrateUnit,
    RiskLevel,
    HashrateOffer,
    ScanResult,
    ScanError,
    PoolConfig,
} from '@/types/mining';

// ═══════════════════════════════════════════════════════════════════════════
// SCANNER CONFIGURATION TYPES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Base configuration for all scanners.
 */
export interface ScannerConfig {
    /** Provider identifier */
    provider: Provider;
    /** API base URL */
    baseUrl: string;
    /** API key/token */
    apiKey?: string;
    /** API secret */
    apiSecret?: string;
    /** Request timeout in milliseconds */
    timeout: number;
    /** Rate limit: requests per minute */
    rateLimitPerMinute: number;
    /** Enable caching */
    enableCache: boolean;
    /** Cache TTL in seconds */
    cacheTtlSeconds: number;
    /** Retry attempts on failure */
    retryAttempts: number;
    /** Retry delay in milliseconds */
    retryDelayMs: number;
}

/**
 * Default scanner configuration.
 */
export const DEFAULT_SCANNER_CONFIG: Omit<ScannerConfig, 'provider'> = {
    baseUrl: '',
    timeout: 30000,
    rateLimitPerMinute: 60,
    enableCache: true,
    cacheTtlSeconds: 60,
    retryAttempts: 3,
    retryDelayMs: 1000,
};

/**
 * Scan options that can be passed to any scanner.
 */
export interface ScanOptions {
    /** Minimum hashrate in TH/s */
    minHashrateTH?: number;
    /** Maximum price per TH/s per day in BTC */
    maxPricePerTH?: number;
    /** Filter by algorithms */
    algorithms?: MiningAlgorithm[];
    /** Filter by risk levels */
    riskLevels?: RiskLevel[];
    /** Minimum reliability score (0-1) */
    minReliability?: number;
    /** Use cached results if available */
    useCache?: boolean;
    /** Force fresh scan, ignore cache */
    forceRefresh?: boolean;
    /** Custom filters (provider-specific) */
    customFilters?: Record<string, unknown>;
}

/**
 * API response wrapper for standardized error handling.
 */
export interface ApiResponse<T> {
    data: T;
    status: number;
    headers: Record<string, string>;
}

// ═══════════════════════════════════════════════════════════════════════════
// RATE LIMITER CLASS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Rate limiter using sliding window algorithm.
 */
class RateLimiter {
    private requests: number[] = [];
    private readonly windowMs: number;
    private readonly maxRequests: number;

    constructor(maxRequestsPerMinute: number) {
        this.maxRequests = maxRequestsPerMinute;
        this.windowMs = 60000; // 1 minute window
    }

    async waitForSlot(): Promise<void> {
        const now = Date.now();

        // Remove requests outside the window
        this.requests = this.requests.filter(time => now - time < this.windowMs);

        // Check if we're at the limit
        if (this.requests.length >= this.maxRequests) {
            const oldestRequest = this.requests[0];
            const waitTime = this.windowMs - (now - oldestRequest);

            if (waitTime > 0) {
                await new Promise(resolve => setTimeout(resolve, waitTime));
                // Recursively check again after waiting
                return this.waitForSlot();
            }
        }

        // Record this request
        this.requests.push(now);
    }

    getRemainingRequests(): number {
        const now = Date.now();
        this.requests = this.requests.filter(time => now - time < this.windowMs);
        return Math.max(0, this.maxRequests - this.requests.length);
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// BASE SCANNER ABSTRACT CLASS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * BaseScanner
 * 
 * Abstract base class for all provider-specific hashrate scanners.
 * Provides common functionality:
 * - Rate limiting
 * - Caching
 * - Error handling
 * - Retry logic
 * - Logging
 * - Database persistence
 * 
 * Implementation Requirements:
 * - Override `fetchOffers()` to fetch from provider API
 * - Override `transformOffer()` to convert provider format to HashrateOffer
 * - Optionally override `getEndpointConfig()` for custom API setup
 * 
 * @example
 * ```typescript
 * class NicehashScanner extends BaseScanner {
 *   protected async fetchOffers(options: ScanOptions): Promise<unknown[]> {
 *     // Fetch from Nicehash API
 *   }
 * 
 *   protected transformOffer(rawOffer: unknown): HashrateOffer {
 *     // Convert Nicehash format to HashrateOffer
 *   }
 * }
 * ```
 */
export abstract class BaseScanner {
    // ─── Configuration ─────────────────────────────────────────────────────

    protected config: ScannerConfig;
    protected client: AxiosInstance;
    protected rateLimiter: RateLimiter;

    // ─── Abstract Properties (must be implemented) ─────────────────────────

    /**
     * The provider this scanner handles.
     */
    abstract readonly provider: Provider;

    /**
     * Supported mining algorithms for this provider.
     */
    abstract readonly supportedAlgorithms: MiningAlgorithm[];

    // ─── Cache Keys ────────────────────────────────────────────────────────

    protected get CACHE_KEY_OFFERS(): string {
        return `scanner:${this.provider}:offers`;
    }

    protected get CACHE_KEY_STATUS(): string {
        return `scanner:${this.provider}:status`;
    }

    // ════════════════════════════════════════════════════════════════════════
    // CONSTRUCTOR
    // ════════════════════════════════════════════════════════════════════════

    constructor(config: Partial<ScannerConfig> & { provider: Provider }) {
        this.config = {
            ...DEFAULT_SCANNER_CONFIG,
            ...config,
        };

        // Initialize rate limiter
        this.rateLimiter = new RateLimiter(this.config.rateLimitPerMinute);

        // Initialize HTTP client
        this.client = axios.create({
            baseURL: this.config.baseUrl,
            timeout: this.config.timeout,
            ...this.getAxiosConfig(),
        });

        // Add response interceptor for logging
        this.client.interceptors.response.use(
            (response) => response,
            (error: AxiosError) => {
                this.logError('API request failed', error);
                throw error;
            }
        );

        logger.info({
            provider: config.provider,
            baseUrl: this.config.baseUrl,
        }, 'Scanner initialized');
    }

    // ════════════════════════════════════════════════════════════════════════
    // ABSTRACT METHODS (must be implemented by subclasses)
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Fetch raw offers from the provider API.
     * Must be implemented by each provider scanner.
     * 
     * @param options - Scan options/filters
     * @returns Raw offers from provider (will be transformed by transformOffer)
     */
    protected abstract fetchOffers(options: ScanOptions): Promise<unknown[]>;

    /**
     * Transform a raw provider offer to standardized HashrateOffer format.
     * Must be implemented by each provider scanner.
     * 
     * @param rawOffer - Raw offer from provider API
     * @returns Standardized HashrateOffer
     */
    protected abstract transformOffer(rawOffer: unknown): HashrateOffer | null;

    // ════════════════════════════════════════════════════════════════════════
    // OPTIONAL OVERRIDE METHODS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Get custom Axios configuration.
     * Override to add custom headers, auth, etc.
     */
    protected getAxiosConfig(): AxiosRequestConfig {
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
        };

        // Add API key if configured
        if (this.config.apiKey) {
            headers['Authorization'] = `Bearer ${this.config.apiKey}`;
        }

        return { headers };
    }

    /**
     * Get default risk level for this provider.
     */
    protected getDefaultRiskLevel(): RiskLevel {
        return RiskLevel.MEDIUM;
    }

    /**
     * Get default reliability score for this provider.
     */
    protected getDefaultReliabilityScore(): number {
        return 0.85;
    }

    /**
     * Provider-specific offer filtering logic.
     * Override to add custom filtering.
     */
    protected filterProviderSpecific(
        offers: HashrateOffer[],
        options: ScanOptions
    ): HashrateOffer[] {
        return offers;
    }

    /**
     * Health check endpoint override.
     * Return true if provider API is reachable.
     */
    protected async performHealthCheck(): Promise<boolean> {
        try {
            // Default: try to fetch with minimal options
            await this.fetchOffers({});
            return true;
        } catch {
            return false;
        }
    }

    // ════════════════════════════════════════════════════════════════════════
    // PUBLIC METHODS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Scan for available hashrate offers.
     * Main entry point for scanner.
     */
    async scan(options: ScanOptions = {}): Promise<ScanResult> {
        const startTime = Date.now();
        const scannedAt = new Date();

        logger.info({
            provider: this.provider,
            options,
        }, 'Starting scan');

        try {
            // Check cache
            if (this.config.enableCache && options.useCache !== false && !options.forceRefresh) {
                const cached = await this.getCachedResult();
                if (cached) {
                    logger.info({ provider: this.provider }, 'Returning cached result');
                    return cached;
                }
            }

            // Fetch offers (with retry)
            const rawOffers = await this.executeWithRetry(
                () => this.fetchOffers(options)
            );

            // Transform to standardized format
            const offers = rawOffers
                .map(raw => this.transformOffer(raw))
                .filter((offer): offer is HashrateOffer => offer !== null);

            // Apply standard filters
            let filtered = this.applyStandardFilters(offers, options);

            // Apply provider-specific filters
            filtered = this.filterProviderSpecific(filtered, options);

            // Calculate aggregates
            const stats = this.calculateAggregates(filtered);

            // Build result
            const result: ScanResult = {
                provider: this.provider,
                scannedAt,
                scanDurationMs: Date.now() - startTime,
                success: true,
                offers: filtered,
                totalHashrateAvailable: stats.totalHashrateTH,
                averagePricePerUnit: stats.avgPricePerTH,
                bestPricePerUnit: stats.bestPricePerTH,
                errors: [],
                filteredCount: offers.length - filtered.length,
            };

            // Cache result
            if (this.config.enableCache) {
                await this.cacheResult(result);
            }

            // Persist to database
            await this.persistOffers(filtered);

            logger.info({
                provider: this.provider,
                offers: filtered.length,
                totalHashrate: stats.totalHashrateTH,
                bestPrice: stats.bestPricePerTH,
                duration: result.scanDurationMs,
            }, 'Scan completed');

            return result;

        } catch (error) {
            return this.createErrorResult(error, startTime);
        }
    }

    /**
     * Health check - verify provider API is accessible.
     */
    async healthCheck(): Promise<boolean> {
        try {
            const isHealthy = await this.performHealthCheck();

            // Cache health status
            if (redis) {
                await redis.setex(
                    this.CACHE_KEY_STATUS,
                    30,
                    JSON.stringify({ healthy: isHealthy, checkedAt: new Date() })
                );
            }

            return isHealthy;
        } catch {
            return false;
        }
    }

    /**
     * Get cached scan result if available and fresh.
     */
    async getCachedOffers(): Promise<HashrateOffer[]> {
        const result = await this.getCachedResult();
        return result?.offers || [];
    }

    /**
     * Get provider configuration from database.
     */
    async getConfig(): Promise<PoolConfig | null> {
        const config = await prisma.providerConfig.findUnique({
            where: { provider: this.provider },
        });

        if (!config) return null;

        return {
            provider: config.provider,
            apiEndpoint: config.apiEndpoint || '',
            apiKey: config.apiKey || undefined,
            apiSecret: config.apiSecret || undefined,
            timeoutMs: config.timeoutMs,
            rateLimitPerMinute: config.rateLimit,
            isEnabled: config.isEnabled,
        };
    }

    // ════════════════════════════════════════════════════════════════════════
    // PROTECTED UTILITY METHODS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Execute a function with retry logic.
     */
    protected async executeWithRetry<T>(
        fn: () => Promise<T>,
        attempt: number = 1
    ): Promise<T> {
        try {
            await this.rateLimiter.waitForSlot();
            return await fn();
        } catch (error) {
            if (attempt < this.config.retryAttempts && this.isRecoverableError(error)) {
                logger.warn({
                    provider: this.provider,
                    attempt,
                    maxAttempts: this.config.retryAttempts,
                    error: error instanceof Error ? error.message : error,
                }, 'Retrying after error');

                await this.delay(this.config.retryDelayMs * attempt);
                return this.executeWithRetry(fn, attempt + 1);
            }
            throw error;
        }
    }

    /**
     * Make an API request with rate limiting and error handling.
     */
    protected async apiRequest<T>(
        method: 'GET' | 'POST' | 'PUT' | 'DELETE',
        endpoint: string,
        data?: unknown,
        config?: AxiosRequestConfig
    ): Promise<ApiResponse<T>> {
        await this.rateLimiter.waitForSlot();

        const response = await this.client.request<T>({
            method,
            url: endpoint,
            data,
            ...config,
        });

        return {
            data: response.data,
            status: response.status,
            headers: response.headers as Record<string, string>,
        };
    }

    /**
     * Apply standard filters to offers.
     */
    protected applyStandardFilters(
        offers: HashrateOffer[],
        options: ScanOptions
    ): HashrateOffer[] {
        return offers.filter(offer => {
            // Filter by minimum hashrate
            if (options.minHashrateTH && offer.hashrateNormalized < options.minHashrateTH) {
                return false;
            }

            // Filter by maximum price
            if (options.maxPricePerTH && offer.pricePerUnitPerDay > options.maxPricePerTH) {
                return false;
            }

            // Filter by algorithms
            if (options.algorithms && options.algorithms.length > 0) {
                if (!options.algorithms.includes(offer.algorithm)) {
                    return false;
                }
            }

            // Filter by risk levels
            if (options.riskLevels && options.riskLevels.length > 0) {
                if (!options.riskLevels.includes(offer.riskLevel)) {
                    return false;
                }
            }

            // Filter by minimum reliability
            if (options.minReliability && offer.reliabilityScore < options.minReliability) {
                return false;
            }

            // Filter out expired offers
            if (offer.availableUntil && new Date() > offer.availableUntil) {
                return false;
            }

            return true;
        });
    }

    /**
     * Calculate aggregate statistics.
     */
    protected calculateAggregates(offers: HashrateOffer[]): {
        totalHashrateTH: number;
        avgPricePerTH: number;
        bestPricePerTH: number;
    } {
        if (offers.length === 0) {
            return {
                totalHashrateTH: 0,
                avgPricePerTH: 0,
                bestPricePerTH: 0,
            };
        }

        const totalHashrateTH = offers.reduce((sum, o) => sum + o.hashrateNormalized, 0);
        const prices = offers.map(o => o.pricePerUnitPerDay);
        const avgPricePerTH = prices.reduce((a, b) => a + b, 0) / prices.length;
        const bestPricePerTH = Math.min(...prices);

        return { totalHashrateTH, avgPricePerTH, bestPricePerTH };
    }

    /**
     * Normalize hashrate to TH/s.
     */
    protected normalizeToTH(amount: number, unit: HashrateUnit): number {
        switch (unit) {
            case HashrateUnit.EH_S:
                return amount * 1_000_000;
            case HashrateUnit.PH_S:
                return amount * 1_000;
            case HashrateUnit.TH_S:
            default:
                return amount;
        }
    }

    /**
     * Convert satoshis to BTC.
     */
    protected satsToBtc(sats: number): number {
        return sats / 100_000_000;
    }

    /**
     * Convert BTC to satoshis.
     */
    protected btcToSats(btc: number): number {
        return Math.floor(btc * 100_000_000);
    }

    /**
     * Determine if error is recoverable.
     */
    protected isRecoverableError(error: unknown): boolean {
        if (axios.isAxiosError(error)) {
            const status = error.response?.status;
            // 5xx errors and rate limits are recoverable
            if (status && status >= 500) return true;
            if (status === 429) return true;
            // Network errors are recoverable
            if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') return true;
        }
        return false;
    }

    /**
     * Classify error type.
     */
    protected classifyError(error: unknown): ScanError['type'] {
        if (axios.isAxiosError(error)) {
            const status = error.response?.status;
            if (status === 401 || status === 403) return 'auth_failed';
            if (status === 429) return 'rate_limited';
            if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return 'timeout';
            if (error.code === 'ENETUNREACH' || error.code === 'ECONNREFUSED') return 'network_error';
        }
        if (error instanceof SyntaxError) return 'parse_error';
        return 'unknown';
    }

    // ════════════════════════════════════════════════════════════════════════
    // PRIVATE METHODS
    // ════════════════════════════════════════════════════════════════════════

    private async getCachedResult(): Promise<ScanResult | null> {
        try {
            if (!redis) return null;
            const cached = await redis.get(this.CACHE_KEY_OFFERS);
            if (!cached) return null;

            const result = JSON.parse(cached) as ScanResult;

            // Check freshness
            const cacheAge = Date.now() - new Date(result.scannedAt).getTime();
            if (cacheAge > this.config.cacheTtlSeconds * 1000) {
                return null;
            }

            return result;
        } catch {
            return null;
        }
    }

    private async cacheResult(result: ScanResult): Promise<void> {
        try {
            if (redis) {
                await redis.setex(
                    this.CACHE_KEY_OFFERS,
                    this.config.cacheTtlSeconds,
                    JSON.stringify(result)
                );
            }
        } catch (error) {
            logger.warn({ provider: this.provider, error }, 'Failed to cache result');
        }
    }

    private async persistOffers(offers: HashrateOffer[]): Promise<void> {
        const limit = 50; // Limit persistence to prevent DB overload

        for (const offer of offers.slice(0, limit)) {
            try {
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
                        priceUsdEquivalent: offer.priceUsdEquivalent,
                        providerFeePercent: offer.providerFeePercent,
                        durationDays: offer.durationDays,
                        availableFrom: offer.availableFrom,
                        availableUntil: offer.availableUntil,
                        minOrderSize: offer.minOrderSize,
                        maxOrderSize: offer.maxOrderSize,
                        riskLevel: offer.riskLevel,
                        reliabilityScore: offer.reliabilityScore,
                        deliveryVariance: offer.deliveryVariance,
                        region: offer.region,
                        scannedAt: offer.scannedAt,
                        expiresAt: new Date(Date.now() + this.config.cacheTtlSeconds * 1000),
                    },
                    update: {
                        pricePerUnitPerDay: offer.pricePerUnitPerDay,
                        hashrateAmount: offer.hashrateAmount,
                        scannedAt: offer.scannedAt,
                    },
                });
            } catch (error) {
                logger.warn({ provider: this.provider, offerId: offer.id }, 'Failed to persist offer');
            }
        }
    }

    private createErrorResult(error: unknown, startTime: number): ScanResult {
        const errorType = this.classifyError(error);
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';

        this.logError('Scan failed', error);

        return {
            provider: this.provider,
            scannedAt: new Date(),
            scanDurationMs: Date.now() - startTime,
            success: false,
            offers: [],
            totalHashrateAvailable: 0,
            averagePricePerUnit: 0,
            bestPricePerUnit: 0,
            errors: [{
                type: errorType,
                message: errorMessage,
                occurredAt: new Date(),
                isRecoverable: this.isRecoverableError(error),
            }],
            filteredCount: 0,
        };
    }

    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    private logError(message: string, error: unknown): void {
        const errorInfo = error instanceof Error
            ? { message: error.message, stack: error.stack }
            : { error };

        logger.error({
            provider: this.provider,
            ...errorInfo,
        }, message);
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// SCANNER REGISTRY
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Scanner registry for managing all provider scanners.
 */
export class ScannerRegistry {
    private scanners: Map<Provider, BaseScanner> = new Map();

    /**
     * Register a scanner for a provider.
     */
    register(provider: Provider, scanner: BaseScanner): void {
        this.scanners.set(provider, scanner);
        logger.info({ provider }, 'Scanner registered');
    }

    /**
     * Get scanner for a provider.
     */
    get(provider: Provider): BaseScanner | undefined {
        return this.scanners.get(provider);
    }

    /**
     * Get all registered scanners.
     */
    getAll(): Map<Provider, BaseScanner> {
        return this.scanners;
    }

    /**
     * Run health check on all scanners.
     */
    async healthCheckAll(): Promise<Map<Provider, boolean>> {
        const results = new Map<Provider, boolean>();

        for (const [provider, scanner] of this.scanners) {
            try {
                const isHealthy = await scanner.healthCheck();
                results.set(provider, isHealthy);
            } catch {
                results.set(provider, false);
            }
        }

        return results;
    }
}

// Global scanner registry singleton
export const scannerRegistry = new ScannerRegistry();

// ═══════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════

export default BaseScanner;
