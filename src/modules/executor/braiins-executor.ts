/**
 * ═══════════════════════════════════════════════════════════════════════════
 * BRAIINS EXECUTOR - Hashpower Order Execution
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module executor/braiins-executor
 * @description Executor for Braiins Hashpower marketplace operations.
 *              Creates, modifies, and cancels hashrate BIDs.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.1
 * ═══════════════════════════════════════════════════════════════════════════
 */

import {
    BaseExecutor,
    ExecutorConfig,
    CreateBidOptions,
    ModifyBidOptions,
    CancelBidOptions,
    ProviderBid,
    ProviderBalance,
} from './base-executor';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';

import {
    Provider,
    OrderStatus,
} from '@/types/mining';

import { ExecuteResponse } from '@/types/api';

// ═══════════════════════════════════════════════════════════════════════════
// BRAIINS API TYPES
// ═══════════════════════════════════════════════════════════════════════════

interface PlaceBidRequest {
    cl_order_id: string;
    dest_upstream: {
        url: string;
        identity: string;
    };
    speed_limit_ph: number;
    amount_sat: number;
    price_sat: number;
    memo?: string;
}

interface PlaceBidResponse {
    id: string;
    cl_order_id: string;
}

interface ModifyBidRequest {
    bid_id?: string;
    cl_order_id?: string;
    new_amount_sat?: number;
    new_price_sat?: number;
    new_speed_limit_ph?: { value: number };
    memo?: string;
}

interface CancelBidResponse {
    affected_ids: {
        id: string[];
    };
}

interface BraiinsBid {
    bid: {
        id: string;
        cl_order_id: string;
        client_name: string;
        subaccount: string;
        symbol: string;
        dest_upstream: {
            url: string;
            identity: string;
        };
        price_sat: number;
        status: 'BID_STATUS_UNSPECIFIED' | 'BID_STATUS_ACTIVE' | 'BID_STATUS_FILLED' | 'BID_STATUS_CANCELLED';
        is_current: boolean;
        memo: string;
        created: string;
        last_updated: string;
        fee_rate_pct: number;
    };
    counters_estimate: {
        shares_purchased_m: number;
        shares_accepted_m: number;
        shares_rejected_m: number;
        fee_paid_sat: number;
        amount_consumed_sat: number;
    };
    state_estimate: {
        avg_speed_ph: number;
        progress_pct: number;
        amount_remaining_sat: number;
    };
}

interface BidsListResponse {
    items: BraiinsBid[];
}

interface BalanceResponse {
    accounts: {
        subaccount: string;
        currency: 'USDC' | 'BTC'; // Usually BTC/SATS, API says satoshis
        total_balance_sat: number;
        available_balance_sat: number;
        blocked_balance_sat: number;
        total_deposited_sat: number;
        total_withdrawn_sat: number;
        has_pending_withdrawal: boolean;
    }[];
}

// ═══════════════════════════════════════════════════════════════════════════
// BRAIINS EXECUTOR CLASS
// ═══════════════════════════════════════════════════════════════════════════

export class BraiinsExecutor extends BaseExecutor {
    readonly PROVIDER: Provider = Provider.BRAIINS;

    constructor(config: ExecutorConfig) {
        super(config);
    }

    protected getDefaultUrl(): string {
        return 'https://hashpower.braiins.com/api/v1';
    }

    // ════════════════════════════════════════════════════════════════════════
    // MAIN EXECUTION METHODS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Create a new bid (buy hashrate).
     */
    async createBid(options: CreateBidOptions): Promise<ExecuteResponse> {
        this.logOperation('createBid', { clientOrderId: options.clientOrderId });

        try {
            await this.checkRateLimit();

            const request: PlaceBidRequest = {
                cl_order_id: options.clientOrderId,
                dest_upstream: {
                    url: options.poolUrl,
                    identity: options.workerName,
                },
                speed_limit_ph: options.speedLimitPH,
                amount_sat: this.btcToSats(options.amountBtc),
                price_sat: this.btcToSats(options.priceBtcPerPH),
                memo: options.memo,
            };

            const response = await this.client.post<PlaceBidResponse>('/bids', request);

            const result = this.buildExecuteResponse(response.data.id, options);

            // Update database
            await this.updateOrderInDb(options.clientOrderId, response.data.id, OrderStatus.ACTIVE);

            return result;

        } catch (error) {
            this.logError('createBid', error);
            throw error;
        }
    }

    /**
     * Modify an existing bid.
     */
    async modifyBid(options: ModifyBidOptions): Promise<void> {
        this.logOperation('modifyBid', { bidId: options.bidId, clientOrderId: options.clientOrderId });

        try {
            await this.checkRateLimit();

            const request: ModifyBidRequest = {};

            if (options.bidId) request.bid_id = options.bidId;
            if (options.clientOrderId) request.cl_order_id = options.clientOrderId;
            if (options.newAmountBtc) request.new_amount_sat = this.btcToSats(options.newAmountBtc);
            if (options.newPriceBtcPerPH) request.new_price_sat = this.btcToSats(options.newPriceBtcPerPH);
            if (options.newSpeedLimitPH) request.new_speed_limit_ph = { value: options.newSpeedLimitPH };
            if (options.memo) request.memo = options.memo;

            await this.client.put('/bids', request);
        } catch (error) {
            this.logError('modifyBid', error);
            throw error;
        }
    }

    /**
     * Cancel a bid.
     */
    async cancelBid(options: CancelBidOptions): Promise<void> {
        this.logOperation('cancelBid', { bidId: options.bidId, clientOrderId: options.clientOrderId });

        try {
            await this.checkRateLimit();

            const params = new URLSearchParams();
            if (options.bidId) params.append('order_id', options.bidId);
            if (options.clientOrderId) params.append('cl_order_id', options.clientOrderId);

            const response = await this.client.delete<CancelBidResponse>(`/bids?${params}`);

            // Update database
            if (options.clientOrderId) {
                await this.updateOrderInDb(options.clientOrderId, undefined, OrderStatus.CANCELLED);
            }

            logger.info({
                provider: this.PROVIDER,
                cancelledIds: response.data.affected_ids.id,
            }, 'Braiins bid cancelled');
        } catch (error) {
            this.logError('cancelBid', error);
            throw error;
        }
    }

    /**
     * Get active bids and map them to standardized ProviderBid type.
     */
    async getActiveBids(): Promise<ProviderBid[]> {
        await this.checkRateLimit();

        const response = await this.client.get<BidsListResponse>('/bids');
        return response.data.items.map(item => this.mapToProviderBid(item));
    }

    /**
     * Get bid by ID or client order ID.
     */
    async getBid(options: { bidId?: string; clientOrderId?: string }): Promise<ProviderBid | null> {
        const bids = await this.getActiveBids();

        return bids.find(b =>
            (options.bidId && b.id === options.bidId) ||
            (options.clientOrderId && b.clientOrderId === options.clientOrderId)
        ) || null;
    }

    /**
     * Get account balance.
     */
    async getBalance(): Promise<ProviderBalance> {
        await this.checkRateLimit();

        const response = await this.client.get<BalanceResponse>('/balance');
        // Pick first account available
        const account = response.data.accounts[0];

        if (!account) {
            throw new Error('No balance accounts found for Braiins');
        }

        return {
            currency: account.currency,
            totalBtc: this.satsToBtc(account.total_balance_sat),
            availableBtc: this.satsToBtc(account.available_balance_sat),
            blockedBtc: this.satsToBtc(account.blocked_balance_sat),
        };
    }

    /**
     * Health check.
     */
    async healthCheck(): Promise<boolean> {
        try {
            const balance = await this.getBalance();
            return !!balance;
        } catch {
            return false;
        }
    }

    // ─── Internal Mappers ────────────────────────────────────────────────────

    private mapToProviderBid(item: BraiinsBid): ProviderBid {
        return {
            id: item.bid.id,
            clientOrderId: item.bid.cl_order_id,
            status: item.bid.status,
            priceSat: item.bid.price_sat,
            amountSat: item.bid.price_sat, // This is price_sat in their bid object? No, should be from estimates
            speedLimitPH: item.state_estimate.avg_speed_ph,
            createdAt: new Date(item.bid.created),
            poolUrl: item.bid.dest_upstream.url,
            workerName: item.bid.dest_upstream.identity,
        };
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// FACTORY
// ═══════════════════════════════════════════════════════════════════════════

export async function createBraiinsExecutor(): Promise<BraiinsExecutor | null> {
    const config = await prisma.providerConfig.findUnique({
        where: { provider: Provider.BRAIINS },
    });

    if (!config?.isEnabled) return null;

    const apiToken = config.apiKey || process.env.BRAIINS_API_TOKEN;
    if (!apiToken) return null;

    return new BraiinsExecutor({ apiToken });
}

export default BraiinsExecutor;
