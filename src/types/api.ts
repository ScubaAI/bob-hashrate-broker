/**
 * ═══════════════════════════════════════════════════════════════════════════
 * API REQUEST/RESPONSE TYPES - Hashrate Broker API Layer
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module types/api
 * @description Type-safe API contracts with Zod validation schemas.
 *              All routes use these envelopes for consistency.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 */

import { z } from 'zod';
import {
    Provider,
    MiningAlgorithm,
    HashrateUnit,
    OrderStatus,
    RiskLevel
} from './mining';

// ═══════════════════════════════════════════════════════════════════════════
// API ERROR TYPES - Standardized error responses
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Error classification codes for client handling.
 */
export enum ApiErrorCode {
    // ─── Client Errors (4xx) ────────────────────────────────────────────────
    BAD_REQUEST = 'E400',
    UNAUTHORIZED = 'E401',
    FORBIDDEN = 'E403',
    NOT_FOUND = 'E404',
    CONFLICT = 'E409',
    VALIDATION_FAILED = 'E422',
    RATE_LIMITED = 'E429',

    // ─── Server Errors (5xx) ────────────────────────────────────────────────
    INTERNAL_ERROR = 'E500',
    SERVICE_UNAVAILABLE = 'E503',
    UPSTREAM_ERROR = 'E502',
    TIMEOUT = 'E504',

    // ─── Domain-Specific Errors ─────────────────────────────────────────────
    PROVIDER_UNREACHABLE = 'E_PROVIDER_001',
    INSUFFICIENT_BALANCE = 'E_TREASURY_001',
    ORDER_FAILED = 'E_ORDER_001',
    SCAN_FAILED = 'E_SCAN_001',
    LEDN_ERROR = 'E_LEDN_001',
}

/**
 * Standardized API error envelope.
 * All error responses follow this structure for predictable client handling.
 * 
 * @example
 * // Client error response
 * {
 *   success: false,
 *   error: {
 *     code: 'E422',
 *     message: 'Invalid hashrate amount',
 *     details: { field: 'hashrateAmount', min: 0.1, actual: -5 }
 *   },
 *   requestId: 'req_abc123',
 *   timestamp: '2024-01-15T10:30:00Z'
 * }
 */
export interface ApiError {
    /** Machine-readable error code */
    code: ApiErrorCode;
    /** Human-readable error message */
    message: string;
    /** Additional context for debugging */
    details?: Record<string, unknown>;
    /** Stack trace (only in development) */
    stack?: string;
}

/**
 * Full error response envelope.
 */
export interface ApiErrorResponse {
    success: false;
    error: ApiError;
    /** Request identifier for support/troubleshooting */
    requestId: string;
    /** When the error occurred */
    timestamp: Date;
}

// ═══════════════════════════════════════════════════════════════════════════
// PAGINATION TYPES - Standardized list responses
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Pagination metadata for list endpoints.
 */
export interface PaginationMeta {
    /** Current page number (1-indexed) */
    page: number;
    /** Items per page */
    pageSize: number;
    /** Total items across all pages */
    total: number;
    /** Total number of pages */
    totalPages: number;
    /** Whether there's a next page */
    hasNext: boolean;
    /** Whether there's a previous page */
    hasPrev: boolean;
}

/**
 * Standard paginated response wrapper.
 * All list endpoints return this structure.
 * 
 * @example
 * // GET /api/mining/offers?page=1&pageSize=10
 * {
 *   success: true,
 *   data: [...offers],
 *   pagination: {
 *     page: 1,
 *     pageSize: 10,
 *     total: 47,
 *     totalPages: 5,
 *     hasNext: true,
 *     hasPrev: false
 *   }
 * }
 */
export interface PaginatedResponse<T> {
    success: true;
    data: T[];
    pagination: PaginationMeta;
    /** When this data was fetched/generated */
    generatedAt: Date;
}

/**
 * Zod schema for pagination query parameters.
 */
export const PaginationQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z.string().optional(),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

// ═══════════════════════════════════════════════════════════════════════════
// SUCCESS RESPONSE WRAPPER
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Standard success response envelope for single-item responses.
 */
export interface ApiSuccessResponse<T> {
    success: true;
    data: T;
    /** Request identifier */
    requestId: string;
    /** Response timestamp */
    timestamp: Date;
}

/**
 * Union type for all API responses.
 */
export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

// ═══════════════════════════════════════════════════════════════════════════
// AUTH API TYPES
// ═══════════════════════════════════════════════════════════════════════════

export const LoginRequestSchema = z.object({
    email: z.string().email('Invalid email format'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    totpCode: z.string().length(6).optional(),
});

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export interface LoginResponse {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    user: {
        id: string;
        email: string;
        role: 'admin' | 'operator' | 'viewer';
    };
}

export const RefreshTokenRequestSchema = z.object({
    refreshToken: z.string().min(1, 'Refresh token required'),
});

export type RefreshTokenRequest = z.infer<typeof RefreshTokenRequestSchema>;

// ═══════════════════════════════════════════════════════════════════════════
// SCAN API TYPES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Request to initiate a provider scan.
 */
export const ScanRequestSchema = z.object({
    providers: z.array(z.nativeEnum(Provider)).min(1, 'At least one provider required'),
    algorithms: z.array(z.nativeEnum(MiningAlgorithm)).optional(),
    minHashrate: z.number().positive().optional(),
    maxPrice: z.number().positive().optional(),
    riskLevels: z.array(z.nativeEnum(RiskLevel)).optional(),
    useCache: z.boolean().default(true),
    cacheMaxAge: z.number().int().positive().default(60000), // 1 minute default
});

export type ScanRequest = z.infer<typeof ScanRequestSchema>;

/**
 * Scan operation response.
 */
export interface ScanResponse {
    scanId: string;
    status: 'pending' | 'running' | 'completed' | 'failed';
    startedAt: Date;
    completedAt?: Date;
    results: ScanResultSummary[];
    /** Total offers discovered */
    totalOffers: number;
    /** Best price found */
    bestPricePerTH: number;
    /** Weighted average price */
    avgPricePerTH: number;
}

/**
 * Summary of a single provider scan.
 */
export interface ScanResultSummary {
    provider: Provider;
    success: boolean;
    offerCount: number;
    totalHashrateTH: number;
    bestPrice: number;
    avgPrice: number;
    scanDurationMs: number;
    errors: string[];
}

// ═══════════════════════════════════════════════════════════════════════════
// EXECUTE API TYPES - Order execution
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Request to execute a hashrate order.
 */
export const ExecuteRequestSchema = z.object({
    offerId: z.string().min(1, 'Offer ID required'),
    hashrateAmount: z.number().positive('Hashrate must be positive'),
    hashrateUnit: z.nativeEnum(HashrateUnit),
    durationDays: z.number().int().min(1).max(365),
    maxPrice: z.number().positive().optional(),
    poolUrl: z.string().url('Valid pool URL required'),
    walletAddress: z.string().min(1, 'Wallet address required'),
    dryRun: z.boolean().default(false), // For testing without execution
});

export type ExecuteRequest = z.infer<typeof ExecuteRequestSchema>;

/**
 * Order execution response.
 */
export interface ExecuteResponse {
    orderId: string;
    status: OrderStatus;

    // ─── Order Details ──────────────────────────────────────────────────────
    provider: Provider;
    algorithm: MiningAlgorithm;
    hashrateAmount: number;
    hashrateUnit: HashrateUnit;
    durationDays: number;

    // ─── Pricing ────────────────────────────────────────────────────────────
    pricePerUnitPerDay: number;
    totalCostBtc: number;
    totalCostUsd: number;
    feeBtc: number;

    // ─── Timestamps ─────────────────────────────────────────────────────────
    createdAt: Date;
    estimatedActivationAt?: Date;
    estimatedExpiryAt?: Date;

    // ─── Pool Configuration ─────────────────────────────────────────────────
    poolUrl: string;
    walletAddress: string;
}

/**
 * Request to cancel an active order.
 */
export const CancelOrderRequestSchema = z.object({
    orderId: z.string().min(1, 'Order ID required'),
    reason: z.string().max(500).optional(),
});

export type CancelOrderRequest = z.infer<typeof CancelOrderRequestSchema>;

// ═══════════════════════════════════════════════════════════════════════════
// TREASURY API TYPES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Treasury balance and transaction data.
 */
export interface TreasuryResponse {
    // ─── Balances ───────────────────────────────────────────────────────────
    balances: {
        btc: {
            available: number;
            pending: number;
            total: number;
            usdValue: number;
        };
        usd: {
            available: number;
            pending: number;
            total: number;
        };
    };

    // ─── Statistics ─────────────────────────────────────────────────────────
    stats: {
        totalRevenueBtc: number;
        totalCostBtc: number;
        netProfitBtc: number;
        netProfitUsd: number;
        roiPercent: number;
        activeOrdersValue: number;
    };

    // ─── Recent Transactions ────────────────────────────────────────────────
    recentTransactions: TransactionSummary[];

    // ─── Timestamps ─────────────────────────────────────────────────────────
    lastUpdated: Date;
}

/**
 * Summary of a treasury transaction.
 */
export interface TransactionSummary {
    id: string;
    type: 'deposit' | 'withdrawal' | 'order_payment' | 'revenue' | 'fee';
    amount: number;
    currency: 'BTC' | 'USD';
    status: 'pending' | 'confirmed' | 'failed';
    txHash?: string;
    createdAt: Date;
    confirmedAt?: Date;
}

/**
 * Deposit address generation request.
 */
export const GenerateDepositAddressRequestSchema = z.object({
    type: z.enum(['btc', 'lightning']),
    label: z.string().max(100).optional(),
});

export type GenerateDepositAddressRequest = z.infer<typeof GenerateDepositAddressRequestSchema>;

// ═══════════════════════════════════════════════════════════════════════════
// LEDN API TYPES - Yield optimization integration
// ═══════════════════════════════════════════════════════════════════════════

/**
 * LEDN deposit automation request.
 */
export const LednDepositRequestSchema = z.object({
    amountBtc: z.number().positive('Amount must be positive'),
    autoCompound: z.boolean().default(true),
    targetYieldAccount: z.enum(['savings', 'growth']),
    skipConfirmation: z.boolean().default(false), // Automation mode
});

export type LednDepositRequest = z.infer<typeof LednDepositRequestSchema>;

/**
 * LEDN withdrawal request.
 */
export const LednWithdrawRequestSchema = z.object({
    amountBtc: z.number().positive('Amount must be positive'),
    destinationAddress: z.string().min(1, 'Destination address required'),
    network: z.enum(['btc', 'lightning']).default('btc'),
    priority: z.enum(['slow', 'standard', 'fast']).default('standard'),
});

export type LednWithdrawRequest = z.infer<typeof LednWithdrawRequestSchema>;

/**
 * LEDN account status response.
 */
export interface LednStatusResponse {
    isConnected: boolean;
    accounts: {
        savings: {
            balanceBtc: number;
            yieldRate: number;
            lastInterestPayment: number;
            nextPaymentDate: Date;
        };
        growth: {
            balanceBtc: number;
            yieldRate: number;
            lastInterestPayment: number;
            nextPaymentDate: Date;
        };
    };
    automation: {
        autoDepositEnabled: boolean;
        autoDepositThresholdBtc: number;
        lastAutomationRun: Date;
        nextScheduledRun: Date;
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// WEBHOOK API TYPES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Generic webhook payload envelope.
 */
export interface WebhookPayload<T = unknown> {
    id: string;
    provider: Provider;
    event: string;
    timestamp: Date;
    data: T;
    signature: string;
}

/**
 * Nicehash-specific webhook events.
 */
export interface NicehashWebhookData {
    eventType: 'order_created' | 'order_completed' | 'order_cancelled' | 'hashrate_changed';
    orderId: string;
    hashrate?: number;
    remainingDuration?: number;
}

/**
 * Braiins pool webhook events.
 */
export interface BraiinsWebhookData {
    eventType: 'worker_offline' | 'worker_online' | 'payout_sent' | 'hashrate_alert';
    workerName?: string;
    poolUserId: string;
    hashrate?: number;
    payoutAmount?: number;
    payoutTxId?: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// SETTINGS API TYPES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Strategy configuration update request.
 */
export const UpdateStrategyRequestSchema = z.object({
    strategyId: z.string().min(1),
    name: z.string().min(1).max(100),
    riskLevel: z.nativeEnum(RiskLevel),
    maxExposurePerProvider: z.number().min(0).max(100),
    autoExecute: z.boolean(),
    autoReinvest: z.boolean(),
    reinvestmentThreshold: z.number().positive(),
    stopLossPercent: z.number().min(0).max(100).optional(),
    takeProfitPercent: z.number().positive().optional(),
});

export type UpdateStrategyRequest = z.infer<typeof UpdateStrategyRequestSchema>;

/**
 * Provider configuration update.
 */
export const UpdateProviderConfigRequestSchema = z.object({
    provider: z.nativeEnum(Provider),
    isEnabled: z.boolean(),
    apiKey: z.string().optional(),
    apiSecret: z.string().optional(),
    priority: z.number().int().min(1).max(10),
    notes: z.string().max(500).optional(),
});

export type UpdateProviderConfigRequest = z.infer<typeof UpdateProviderConfigRequestSchema>;

// ═══════════════════════════════════════════════════════════════════════════
// HEALTH CHECK TYPES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * System health status response.
 */
export interface HealthCheckResponse {
    status: 'healthy' | 'degraded' | 'unhealthy';
    version: string;
    uptime: number;
    services: {
        database: ServiceHealth;
        redis: ServiceHealth;
        queue: ServiceHealth;
        providers: Record<Provider, ServiceHealth>;
    };
    lastCheck: Date;
}

export interface ServiceHealth {
    status: 'up' | 'down' | 'degraded';
    latencyMs?: number;
    lastSuccess?: Date;
    lastFailure?: Date;
    errorCount?: number;
}