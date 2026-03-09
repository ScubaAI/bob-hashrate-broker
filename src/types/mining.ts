/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MINING DOMAIN TYPES - Hashrate Broker Core Type Definitions
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module types/mining
 * @description Core domain types for hashrate arbitrage operations.
 *              Designed for institutional-grade reliability and investor transparency.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 */

// ═══════════════════════════════════════════════════════════════════════════
// ENUMS - Type-safe constants for consistent system-wide usage
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Standardized hashrate measurement units.
 * Used for consistent representation across all providers.
 */
export enum HashrateUnit {
    /** Terahash per second - 10^12 hashes/s */
    TH_S = 'TH_S',
    /** Petahash per second - 10^15 hashes/s */
    PH_S = 'PH_S',
    /** Exahash per second - 10^18 hashes/s */
    EH_S = 'EH_S',
}

/**
 * Supported mining algorithms.
 * Extensible as new providers are integrated.
 */
export enum MiningAlgorithm {
    SHA256 = 'SHA256',
    SCRYPT = 'SCRYPT',
    ETHASH = 'ETHASH',
    KAWPOW = 'KAWPOW',
    BLAKE2S = 'BLAKE2S',
    X11 = 'X11',
    RANDOMX = 'RANDOMX',
}

/**
 * Supported hashrate providers in the broker network.
 */
export enum Provider {
    NICEHASH = 'NICEHASH',
    BINANCE = 'BINANCE',
    F2POOL = 'F2POOL',
    VIABTC = 'VIABTC',
    BRAIINS = 'BRAIINS',
    MINING_RIGS = 'MINING_RIGS',
}

/**
 * Operational status of mining hardware.
 */
export enum RigStatus {
    /** Fully operational, contributing hashrate */
    ONLINE = 'ONLINE', // Syncing with Prisma
    /** Disconnected or unreachable */
    OFFLINE = 'OFFLINE',
    /** Partial hashrate or intermittent issues */
    DEGRADED = 'DEGRADED',
    /** Under maintenance */
    MAINTENANCE = 'MAINTENANCE',
}

/**
 * Risk classification for hashrate offers.
 * Used by strategy engine for portfolio balancing.
 */
export enum RiskLevel {
    /** Established providers, verified track record */
    LOW = 'LOW',
    /** Moderate volatility or newer providers */
    MEDIUM = 'MEDIUM',
    /** High variance, speculative positioning */
    HIGH = 'HIGH',
}

/**
 * Order lifecycle states.
 */
export enum OrderStatus {
    PENDING = 'PENDING',
    ACTIVE = 'ACTIVE',
    COMPLETED = 'COMPLETED',
    CANCELLED = 'CANCELLED',
    FAILED = 'FAILED',
}

// ═══════════════════════════════════════════════════════════════════════════
// CORE INTERFACES - Primary domain entities
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Represents a hashrate offer from a provider.
 * Core entity for arbitrage decision-making.
 * 
 * @example
 * const offer: HashrateOffer = {
 *   id: 'nh-btc-001',
 *   provider: Provider.NICEHASH,
 *   algorithm: MiningAlgorithm.SHA256,
 *   hashrateAmount: 100,
 *   hashrateUnit: HashrateUnit.TH_S,
 *   pricePerUnitPerDay: 0.00002850,
 *   priceCurrency: 'BTC',
 *   durationDays: 1,
 *   minOrderSize: 0.1,
 *   maxOrderSize: 500,
 *   availableFrom: new Date('2024-01-15T00:00:00Z'),
 *   availableUntil: new Date('2024-01-15T23:59:59Z'),
 *   riskLevel: RiskLevel.LOW,
 *   reliabilityScore: 0.98,
 *   region: 'EU',
 * };
 */
export interface HashrateOffer {
    /** Unique identifier: `{provider}-{algorithm}-{sequence}` */
    id: string;

    // ─── Provider Details ───────────────────────────────────────────────────
    /** Source provider from enum */
    provider: Provider;
    /** Mining algorithm */
    algorithm: MiningAlgorithm;
    /** Geographic region of mining infrastructure */
    region?: string;

    // ─── Hashrate Specification ─────────────────────────────────────────────
    /** Amount of hashrate available */
    hashrateAmount: number;
    /** Unit of measurement */
    hashrateUnit: HashrateUnit;
    /** Normalized hashrate in TH/s for comparison */
    hashrateNormalized: number;

    // ─── Pricing ────────────────────────────────────────────────────────────
    /** Price per unit per day in BTC */
    pricePerUnitPerDay: number;
    /** Currency for pricing (always BTC for consistency) */
    priceCurrency: 'BTC';
    /** USD equivalent at scan time for investor reporting */
    priceUsdEquivalent?: number;
    /** Provider fee percentage (if applicable) */
    providerFeePercent?: number;

    // ─── Availability Window ────────────────────────────────────────────────
    /** Duration of the hashrate contract in days */
    durationDays: number;
    /** When this offer becomes valid */
    availableFrom: Date;
    /** When this offer expires */
    availableUntil: Date;

    // ─── Order Constraints ──────────────────────────────────────────────────
    /** Minimum purchasable amount in hashrate units */
    minOrderSize: number;
    /** Maximum purchasable amount in hashrate units */
    maxOrderSize: number;

    // ─── Risk & Reliability Metrics ────────────────────────────────────────
    /** Risk classification for strategy matching */
    riskLevel: RiskLevel;
    /** Historical uptime ratio (0-1) */
    reliabilityScore: number;
    /** Average delivery variance vs. purchased hashrate */
    deliveryVariance?: number;

    // ─── Metadata ───────────────────────────────────────────────────────────
    /** When this offer was discovered */
    scannedAt: Date;
    /** Provider's internal offer ID for reconciliation */
    providerInternalId?: string;
}

/**
 * Represents a physical or virtual mining rig.
 * Used for inventory tracking and health monitoring.
 */
export interface MiningRig {
    /** Unique identifier in our system */
    id: string;
    /** Human-readable name for dashboard display */
    name: string;
    /** Current operational status */
    status: RigStatus;

    // ─── Hashrate Metrics ───────────────────────────────────────────────────
    /** Current reported hashrate */
    hashrateAmount: number;
    /** Unit of hashrate measurement */
    hashrateUnit: HashrateUnit;
    /** Rated/expected hashrate for efficiency calculation */
    ratedHashrate: number;
    /** Efficiency ratio: actual / rated */
    efficiencyRatio: number;

    // ─── Pool Configuration ─────────────────────────────────────────────────
    /** Mining pool connection URL */
    poolUrl: string;
    /** Wallet address for pool payouts */
    walletAddress: string;
    /** Worker identifier on the pool */
    workerName: string;

    // ─── Hardware Metrics ───────────────────────────────────────────────────
    /** Average temperature in Celsius */
    temperature: number;
    /** Fan speed percentage (0-100) */
    fanSpeed: number;
    /** Power consumption in watts */
    powerConsumption: number;
    /** Power efficiency: J/TH (joules per terahash) */
    powerEfficiency: number;

    // ─── Timestamps ─────────────────────────────────────────────────────────
    /** When the rig was added to our fleet */
    createdAt: Date;
    /** Last successful heartbeat from the rig */
    lastHeartbeatAt: Date;
    /** When the rig was last updated */
    updatedAt: Date;
}

/**
 * Pool connection configuration.
 * Used by scanners to authenticate and fetch data.
 */
export interface PoolConfig {
    /** Pool provider identifier */
    provider: Provider;
    /** API base URL */
    apiEndpoint: string;
    /** API key for authentication */
    apiKey?: string;
    /** API secret for authentication */
    apiSecret?: string;
    /** Read-only access token */
    accessToken?: string;
    /** Request timeout in milliseconds */
    timeoutMs: number;
    /** Rate limit: requests per minute */
    rateLimitPerMinute: number;
    /** Whether this pool is currently active */
    isEnabled: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════
// SCAN RESULT TYPES - Output from provider scanning operations
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Result of a provider scan operation.
 * Contains all discovered offers and scan metadata.
 */
export interface ScanResult {
    /** Provider that was scanned */
    provider: Provider;
    /** When the scan was initiated */
    scannedAt: Date;
    /** Time taken to complete the scan in milliseconds */
    scanDurationMs: number;
    /** Whether the scan completed successfully */
    success: boolean;

    // ─── Discovered Offers ──────────────────────────────────────────────────
    /** All hashrate offers discovered */
    offers: HashrateOffer[];
    /** Total hashrate available across all offers (normalized to TH/s) */
    totalHashrateAvailable: number;
    /** Weighted average price across offers */
    averagePricePerUnit: number;
    /** Best (lowest) price found */
    bestPricePerUnit: number;

    // ─── Error Handling ─────────────────────────────────────────────────────
    /** Any errors encountered during scanning */
    errors: ScanError[];
    /** Number of offers filtered out due to quality thresholds */
    filteredCount: number;
}

/**
 * Represents an error during a scan operation.
 */
export interface ScanError {
    /** Error classification */
    type: 'auth_failed' | 'rate_limited' | 'timeout' | 'parse_error' | 'network_error' | 'unknown';
    /** Human-readable error message */
    message: string;
    /** Original error for debugging */
    rawError?: unknown;
    /** Timestamp when error occurred */
    occurredAt: Date;
    /** Whether this error is recoverable */
    isRecoverable: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════
// PROFITABILITY TYPES - For investor reporting and decision making
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Profitability metrics for a hashrate offer.
 * Critical for investor confidence and strategy execution.
 */
export interface ProfitabilityMetrics {
    /** Estimated daily revenue in BTC */
    estimatedDailyRevenue: number;
    /** Estimated daily profit in BTC */
    estimatedDailyProfit: number;
    /** Profit margin percentage */
    profitMarginPercent: number;
    /** Break-even hashrate price */
    breakEvenPrice: number;
    /** Network difficulty at calculation time */
    networkDifficulty: number;
    /** BTC price at calculation time */
    btcPriceUsd: number;
    /** When these metrics were calculated */
    calculatedAt: Date;
}

/**
 * Aggregated market summary for dashboard display.
 */
export interface MarketSummary {
    /** Total hashrate scanned across all providers */
    globalHashrate: number;
    /** Average market price per TH/s */
    averageMarketPrice: number;
    /** 24-hour price trend percentage */
    priceTrend24h: number;
    /** Provider with best current offer */
    bestProvider: Provider;
    /** Most competitive algorithm */
    bestAlgorithm: MiningAlgorithm;
    /** When this summary was generated */
    generatedAt: Date;
}