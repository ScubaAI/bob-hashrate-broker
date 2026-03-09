/**
 * ═══════════════════════════════════════════════════════════════════════════
 * BASE EXECUTOR - Abstract Foundation for Hashpower Providers
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module executor/base-executor
 * @description Abstract base class for all hashrate marketplace executors.
 *              Provides common rate limiting, logging, and database operations.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

import axios, { AxiosInstance } from 'axios';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import {
    Provider,
    OrderStatus,
    MiningAlgorithm,
    HashrateUnit,
} from '@/types/mining';
import { ExecuteResponse } from '@/types/api';

// ═══════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

export const SATS_PER_BTC = 100_000_000;
export const PH_TO_TH = 1000;

// ═══════════════════════════════════════════════════════════════════════════
// COMMON INTERFACES
// ═══════════════════════════════════════════════════════════════════════════

export interface ExecutorConfig {
    apiToken: string;
    baseUrl?: string;
    timeout?: number;
}

export interface CreateBidOptions {
    clientOrderId: string;
    poolUrl: string;
    workerName: string;
    speedLimitPH: number;
    amountBtc: number;
    priceBtcPerPH: number;
    memo?: string;
}

export interface ModifyBidOptions {
    bidId?: string;
    clientOrderId?: string;
    newAmountBtc?: number;
    newPriceBtcPerPH?: number;
    newSpeedLimitPH?: number;
    memo?: string;
}

export interface CancelBidOptions {
    bidId?: string;
    clientOrderId?: string;
}

export interface ProviderBalance {
    currency: string;
    totalBtc: number;
    availableBtc: number;
    blockedBtc: number;
}

export interface ProviderBid {
    id: string;
    clientOrderId: string;
    status: string;
    priceSat: number;
    amountSat: number;
    speedLimitPH: number;
    createdAt: Date;
    poolUrl: string;
    workerName: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// RATE LIMITER INTERFACE
// ═══════════════════════════════════════════════════════════════════════════

export interface RateLimitConfig {
    maxRequests: number;
    windowMs: number;
}

// ═══════════════════════════════════════════════════════════════════════════
// ABSTRACT BASE EXECUTOR
// ═══════════════════════════════════════════════════════════════════════════

export abstract class BaseExecutor {
    protected baseUrl: string;
    protected apiToken: string;
    protected client: AxiosInstance;

    // Rate limiting state
    protected requestCount: number = 0;
    protected windowStart: number = Date.now();

    // Rate limit config (can be overridden by subclasses)
    protected rateLimitConfig: RateLimitConfig = {
        maxRequests: 120,
        windowMs: 60000,
    };

    /**
     * Each provider must define its identifier.
     */
    abstract readonly PROVIDER: Provider;

    /**
     * Each provider must define its default API URL.
     */
    protected abstract getDefaultUrl(): string;

    constructor(config: ExecutorConfig) {
        this.apiToken = config.apiToken;
        this.baseUrl = config.baseUrl || this.getDefaultUrl();

        this.client = axios.create({
            baseURL: this.baseUrl,
            timeout: config.timeout ?? 30000,
            headers: this.buildHeaders(),
        });

        logger.info({ provider: this.PROVIDER }, `${this.constructor.name} initialized`);
    }

    // ════════════════════════════════════════════════════════════════════════
    // ABSTRACT METHODS - Must be implemented by each provider
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Create a new hashrate bid/order.
     */
    abstract createBid(options: CreateBidOptions): Promise<ExecuteResponse>;

    /**
     * Modify an existing bid/order.
     */
    abstract modifyBid(options: ModifyBidOptions): Promise<void>;

    /**
     * Cancel a bid/order.
     */
    abstract cancelBid(options: CancelBidOptions): Promise<void>;

    /**
     * Get all active bids/orders.
     */
    abstract getActiveBids(): Promise<ProviderBid[]>;

    /**
     * Get a specific bid by ID or client order ID.
     */
    abstract getBid(options: { bidId?: string; clientOrderId?: string }): Promise<ProviderBid | null>;

    /**
     * Get account balance.
     */
    abstract getBalance(): Promise<ProviderBalance>;

    /**
     * Health check - verify API connectivity.
     */
    abstract healthCheck(): Promise<boolean>;

    // ════════════════════════════════════════════════════════════════════════
    // PROTECTED HELPER METHODS - Shared across all executors
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Build authorization headers for the provider.
     * Override this for providers with different auth schemes.
     */
    protected buildHeaders(): Record<string, string> {
        return {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Authorization': `Bearer ${this.apiToken}`,
        };
    }

    /**
     * Check and enforce rate limiting.
     * Waits if limit is reached.
     */
    protected async checkRateLimit(): Promise<void> {
        const now = Date.now();

        // Reset window if expired
        if (now - this.windowStart > this.rateLimitConfig.windowMs) {
            this.requestCount = 0;
            this.windowStart = now;
        }

        // Wait if at limit
        if (this.requestCount >= this.rateLimitConfig.maxRequests) {
            const waitTime = this.rateLimitConfig.windowMs - (now - this.windowStart);
            logger.warn(
                { provider: this.PROVIDER, waitTime },
                'Rate limit reached, waiting...'
            );
            await new Promise(r => setTimeout(r, waitTime));
            this.requestCount = 0;
        }

        this.requestCount++;
    }

    /**
     * Convert BTC to satoshis.
     */
    protected btcToSats(btc: number): number {
        return Math.floor(btc * SATS_PER_BTC);
    }

    /**
     * Convert satoshis to BTC.
     */
    protected satsToBtc(sats: number): number {
        return sats / SATS_PER_BTC;
    }

    /**
     * Update order status in database.
     */
    protected async updateOrderInDb(
        clientOrderId: string,
        providerOrderId?: string,
        status?: OrderStatus
    ): Promise<void> {
        try {
            await prisma.hashrateOrder.updateMany({
                where: { id: clientOrderId },
                data: {
                    ...(providerOrderId && { providerOrderId }),
                    ...(status && { status }),
                    updatedAt: new Date(),
                },
            });
        } catch (error) {
            logger.warn(
                { error, clientOrderId, provider: this.PROVIDER },
                'Failed to update order in DB'
            );
        }
    }

    /**
     * Build a standardized ExecuteResponse.
     */
    protected buildExecuteResponse(
        orderId: string,
        options: CreateBidOptions,
        extras?: Partial<ExecuteResponse>
    ): ExecuteResponse {
        return {
            orderId,
            status: OrderStatus.ACTIVE,
            provider: this.PROVIDER,
            algorithm: MiningAlgorithm.SHA256,
            hashrateAmount: options.speedLimitPH,
            hashrateUnit: HashrateUnit.PH_S,
            durationDays: 1,
            pricePerUnitPerDay: options.priceBtcPerPH,
            totalCostBtc: options.amountBtc,
            totalCostUsd: 0,
            feeBtc: 0,
            createdAt: new Date(),
            poolUrl: options.poolUrl,
            walletAddress: options.workerName,
            ...extras,
        };
    }

    /**
     * Log an API operation.
     */
    protected logOperation(
        operation: string,
        data?: Record<string, unknown>
    ): void {
        logger.info(
            { provider: this.PROVIDER, operation, ...data },
            `${this.PROVIDER} ${operation}`
        );
    }

    /**
     * Log an error.
     */
    protected logError(
        operation: string,
        error: unknown
    ): void {
        logger.error(
            {
                provider: this.PROVIDER,
                operation,
                error: error instanceof Error ? error.message : error,
            },
            `${this.PROVIDER} ${operation} failed`
        );
    }
}

export default BaseExecutor;
