/**
 * ═══════════════════════════════════════════════════════════════════════════
 * TREASURY MANAGER - BTC/Sats Treasury Operations
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module treasury/treasury-manager
 * @description Manages BTC treasury: balances, allocations, sweeps, and reporting.
 *              Integrates with WDK for on-chain operations and Prisma for persistence.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';

// ═══════════════════════════════════════════════════════════════════════════
// TYPES & INTERFACES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Allocation categories for treasury funds.
 */
export enum AllocationType {
    RESERVE = 'RESERVE',           // Cold storage - emergency funds
    OPERATING = 'OPERATING',       // Hot wallet - daily operations
    REINVESTMENT = 'REINVESTMENT', // Funds for buying hashrate
    TRADING = 'TRADING',           // Active trading capital
    FEE_RESERVE = 'FEE_RESERVE',   // Reserved for transaction fees
}

/**
 * Treasury wallet types.
 */
export enum WalletType {
    HOT = 'HOT',           // Online, for daily operations
    WARM = 'WARM',         // Semi-offline, for intermediate storage
    COLD = 'COLD',         // Offline, for long-term storage
    EXCHANGE = 'EXCHANGE', // Exchange wallets (Braiins, NiceHash, etc.)
}

/**
 * Treasury event types for audit trail.
 */
export enum TreasuryEventType {
    DEPOSIT = 'DEPOSIT',
    WITHDRAWAL = 'WITHDRAWAL',
    ALLOCATION = 'ALLOCATION',
    SWEEP = 'SWEEP',
    FEE_PAID = 'FEE_PAID',
    REBALANCE = 'REBALANCE',
}

/**
 * Individual wallet balance info.
 */
export interface WalletBalance {
    walletId: string;
    walletType: WalletType;
    allocationType: AllocationType;
    address: string;
    balanceSats: bigint;
    unconfirmedSats: bigint;
    lastSynced: Date;
}

/**
 * Aggregated treasury balance.
 */
export interface TreasuryBalance {
    totalSats: bigint;
    confirmedSats: bigint;
    unconfirmedSats: bigint;
    byAllocation: Record<AllocationType, bigint>;
    byWalletType: Record<WalletType, bigint>;
    lastUpdated: Date;
}

/**
 * Allocation request.
 */
export interface AllocationRequest {
    amountSats: bigint;
    fromAllocation: AllocationType;
    toAllocation: AllocationType;
    destinationAddress?: string;
    memo?: string;
}

/**
 * Allocation result.
 */
export interface AllocationResult {
    success: boolean;
    txId?: string;
    amountSats: bigint;
    feeSats: bigint;
    fromWallet: string;
    toWallet: string;
}

/**
 * Sweep configuration.
 */
export interface SweepConfig {
    minUtxos: number;              // Min UTXOs to trigger sweep
    minAmountSats: bigint;         // Min total to sweep
    targetWalletType: WalletType;  // Where to sweep to
    feeRateSatsPerVbyte: number;   // Fee rate for sweep tx
}

/**
 * Sweep result.
 */
export interface SweepResult {
    success: boolean;
    txId?: string;
    inputCount: number;
    totalSweptSats: bigint;
    feeSats: bigint;
    sourceWallets: string[];
    destinationWallet: string;
}

/**
 * Treasury report.
 */
export interface TreasuryReport {
    timestamp: Date;
    balance: TreasuryBalance;
    recentEvents: TreasuryEventLog[];
    allocationHealth: {
        type: AllocationType;
        currentSats: bigint;
        targetSats: bigint;
        healthPercent: number;
    }[];
}

/**
 * Treasury event log entry.
 */
export interface TreasuryEventLog {
    id: string;
    type: TreasuryEventType;
    amountSats: bigint;
    feeSats?: bigint;
    txId?: string;
    fromWallet?: string;
    toWallet?: string;
    memo?: string;
    createdAt: Date;
}

// ═══════════════════════════════════════════════════════════════════════════
// DEFAULT CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════

const DEFAULT_SWEEP_CONFIG: SweepConfig = {
    minUtxos: 5,
    minAmountSats: BigInt(100_000),  // 0.001 BTC
    targetWalletType: WalletType.COLD,
    feeRateSatsPerVbyte: 10,
};

/**
 * Default allocation targets (percentage of total treasury).
 */
const DEFAULT_ALLOCATION_TARGETS: Record<AllocationType, number> = {
    [AllocationType.RESERVE]: 0.50,       // 50% cold storage
    [AllocationType.OPERATING]: 0.15,     // 15% daily ops
    [AllocationType.REINVESTMENT]: 0.25,  // 25% hashrate buying
    [AllocationType.TRADING]: 0.05,       // 5% trading
    [AllocationType.FEE_RESERVE]: 0.05,   // 5% tx fees
};

// ═══════════════════════════════════════════════════════════════════════════
// TREASURY MANAGER CLASS
// ═══════════════════════════════════════════════════════════════════════════

export class TreasuryManager {
    private wdkClient: unknown | null = null; // TODO: type as WDKClient when available
    private sweepConfig: SweepConfig;
    private allocationTargets: Record<AllocationType, number>;

    constructor(config?: {
        sweepConfig?: Partial<SweepConfig>;
        allocationTargets?: Partial<Record<AllocationType, number>>;
    }) {
        this.sweepConfig = { ...DEFAULT_SWEEP_CONFIG, ...config?.sweepConfig };
        this.allocationTargets = { ...DEFAULT_ALLOCATION_TARGETS, ...config?.allocationTargets };

        logger.info('TreasuryManager initialized');
    }

    /**
     * Set WDK client for on-chain operations.
     */
    setWDKClient(client: unknown): void {
        this.wdkClient = client;
        logger.info('WDK client attached to TreasuryManager');
    }

    // ════════════════════════════════════════════════════════════════════════
    // BALANCE OPERATIONS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Get aggregated treasury balance.
     */
    async getBalance(): Promise<TreasuryBalance> {
        const wallets = await this.getAllWalletBalances();

        const balance: TreasuryBalance = {
            totalSats: BigInt(0),
            confirmedSats: BigInt(0),
            unconfirmedSats: BigInt(0),
            byAllocation: Object.values(AllocationType).reduce((acc, type) => {
                acc[type] = BigInt(0);
                return acc;
            }, {} as Record<AllocationType, bigint>),
            byWalletType: Object.values(WalletType).reduce((acc, type) => {
                acc[type] = BigInt(0);
                return acc;
            }, {} as Record<WalletType, bigint>),
            lastUpdated: new Date(),
        };

        for (const wallet of wallets) {
            balance.totalSats += wallet.balanceSats + wallet.unconfirmedSats;
            balance.confirmedSats += wallet.balanceSats;
            balance.unconfirmedSats += wallet.unconfirmedSats;
            balance.byAllocation[wallet.allocationType] += wallet.balanceSats;
            balance.byWalletType[wallet.walletType] += wallet.balanceSats;
        }

        return balance;
    }

    /**
     * Get balance for a specific allocation type.
     */
    async getAllocationBalance(type: AllocationType): Promise<bigint> {
        const wallets = await prisma.treasuryWallet.findMany({
            where: { allocationType: type, isActive: true },
        });

        return wallets.reduce((sum, w) => sum + BigInt(w.balanceSats), BigInt(0));
    }

    /**
     * Get all wallet balances from database.
     */
    private async getAllWalletBalances(): Promise<WalletBalance[]> {
        const wallets = await prisma.treasuryWallet.findMany({
            where: { isActive: true },
        });

        return wallets.map(w => ({
            walletId: w.id,
            walletType: w.walletType as WalletType,
            allocationType: w.allocationType as AllocationType,
            address: w.address,
            balanceSats: BigInt(w.balanceSats),
            unconfirmedSats: BigInt(w.unconfirmedSats || 0),
            lastSynced: w.lastSynced,
        }));
    }

    // ════════════════════════════════════════════════════════════════════════
    // ALLOCATION OPERATIONS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Allocate funds from one allocation to another.
     */
    async allocate(request: AllocationRequest): Promise<AllocationResult> {
        const startTime = Date.now();

        try {
            // Get source wallet
            const sourceWallet = await this.getWalletForAllocation(request.fromAllocation);
            if (!sourceWallet) {
                throw new Error(`No active wallet for allocation type: ${request.fromAllocation}`);
            }

            // Check balance
            const availableBalance = BigInt(sourceWallet.balanceSats);
            if (availableBalance < request.amountSats) {
                throw new Error(
                    `Insufficient balance: have ${availableBalance}, need ${request.amountSats}`
                );
            }

            // Get or create destination wallet
            const destWallet = await this.getOrCreateWalletForAllocation(
                request.toAllocation,
                request.destinationAddress
            );

            // Execute transfer
            const result = await this.executeTransfer({
                fromWalletId: sourceWallet.id,
                toAddress: destWallet.address,
                amountSats: request.amountSats,
                memo: request.memo,
            });

            // Log event
            await this.logEvent({
                type: TreasuryEventType.ALLOCATION,
                amountSats: request.amountSats,
                feeSats: result.feeSats,
                txId: result.txId,
                fromWallet: sourceWallet.id,
                toWallet: destWallet.id,
                memo: request.memo,
            });

            logger.info({
                amountSats: request.amountSats.toString(),
                from: request.fromAllocation,
                to: request.toAllocation,
                duration: Date.now() - startTime,
            }, 'Treasury allocation completed');

            return result;

        } catch (error) {
            logger.error({
                error: error instanceof Error ? error.message : error,
                request,
            }, 'Treasury allocation failed');

            throw error;
        }
    }

    /**
     * Rebalance allocations to match target percentages.
     */
    async rebalance(): Promise<AllocationResult[]> {
        const balance = await this.getBalance();
        const results: AllocationResult[] = [];

        // Calculate target amounts
        const targets: Record<AllocationType, bigint> = {} as Record<AllocationType, bigint>;
        for (const [type, percent] of Object.entries(this.allocationTargets)) {
            targets[type as AllocationType] = BigInt(
                Math.floor(Number(balance.confirmedSats) * percent)
            );
        }

        // Find imbalances
        for (const type of Object.values(AllocationType)) {
            const current = balance.byAllocation[type];
            const target = targets[type];
            const diff = current - target;

            if (diff > BigInt(0)) {
                // Over-allocated, need to move funds out
                logger.info({
                    type,
                    excessSats: diff.toString(),
                }, 'Treasury rebalance: excess detected');

                // Move to reserve if over-allocated
                // Implementation depends on business logic
            } else if (diff < BigInt(0)) {
                // Under-allocated
                logger.info({
                    type,
                    deficitSats: (-diff).toString(),
                }, 'Treasury rebalance: deficit detected');
            }
        }

        return results;
    }

    // ════════════════════════════════════════════════════════════════════════
    // SWEEP OPERATIONS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Sweep UTXOs from hot wallets to cold storage.
     */
    async sweep(): Promise<SweepResult> {
        const startTime = Date.now();

        try {
            // Get hot wallets with UTXOs to sweep
            const hotWallets = await prisma.treasuryWallet.findMany({
                where: {
                    walletType: WalletType.HOT,
                    isActive: true,
                },
            });

            if (hotWallets.length === 0) {
                logger.info('No hot wallets found for sweep');
                return {
                    success: false,
                    inputCount: 0,
                    totalSweptSats: BigInt(0),
                    feeSats: BigInt(0),
                    sourceWallets: [],
                    destinationWallet: '',
                };
            }

            // Get destination cold wallet
            const coldWallet = await prisma.treasuryWallet.findFirst({
                where: {
                    walletType: this.sweepConfig.targetWalletType,
                    isActive: true,
                },
            });

            if (!coldWallet) {
                throw new Error('No cold wallet configured for sweep destination');
            }

            // Aggregate UTXOs from hot wallets
            let totalSats = BigInt(0);
            const sourceWalletIds: string[] = [];

            for (const wallet of hotWallets) {
                const balance = BigInt(wallet.balanceSats);
                if (balance >= this.sweepConfig.minAmountSats) {
                    totalSats += balance;
                    sourceWalletIds.push(wallet.id);
                }
            }

            if (totalSats < this.sweepConfig.minAmountSats) {
                logger.info({
                    totalSats: totalSats.toString(),
                    minRequired: this.sweepConfig.minAmountSats.toString(),
                }, 'Sweep skipped: below minimum threshold');

                return {
                    success: false,
                    inputCount: sourceWalletIds.length,
                    totalSweptSats: totalSats,
                    feeSats: BigInt(0),
                    sourceWallets: sourceWalletIds,
                    destinationWallet: coldWallet.id,
                };
            }

            // Execute sweep transaction
            const sweepResult = await this.executeSweep({
                sourceWalletIds,
                destinationAddress: coldWallet.address,
                feeRate: this.sweepConfig.feeRateSatsPerVbyte,
            });

            // Log sweep event
            await this.logEvent({
                type: TreasuryEventType.SWEEP,
                amountSats: sweepResult.totalSweptSats,
                feeSats: sweepResult.feeSats,
                txId: sweepResult.txId,
                fromWallet: sourceWalletIds.join(','),
                toWallet: coldWallet.id,
                memo: 'Automated UTXO sweep',
            });

            logger.info({
                totalSweptSats: sweepResult.totalSweptSats.toString(),
                feeSats: sweepResult.feeSats.toString(),
                duration: Date.now() - startTime,
            }, 'Treasury sweep completed');

            return sweepResult;

        } catch (error) {
            logger.error({
                error: error instanceof Error ? error.message : error,
            }, 'Treasury sweep failed');

            throw error;
        }
    }

    // ════════════════════════════════════════════════════════════════════════
    // REPORTING
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Generate comprehensive treasury report.
     */
    async generateReport(): Promise<TreasuryReport> {
        const balance = await this.getBalance();

        // Get recent events
        const recentEventsRaw = await prisma.treasuryEvent.findMany({
            take: 50,
            orderBy: { createdAt: 'desc' },
        });

        const recentEvents: TreasuryEventLog[] = recentEventsRaw.map(e => ({
            id: e.id,
            type: e.eventType as TreasuryEventType,
            amountSats: BigInt(e.amountSats),
            feeSats: e.feeSats ? BigInt(e.feeSats) : undefined,
            txId: e.txId || undefined,
            fromWallet: e.fromWalletId || undefined,
            toWallet: e.toWalletId || undefined,
            memo: e.memo || undefined,
            createdAt: e.createdAt,
        }));

        // Calculate allocation health
        const allocationHealth = Object.values(AllocationType).map(type => {
            const current = balance.byAllocation[type];
            const targetPercent = this.allocationTargets[type];
            const target = BigInt(Math.floor(Number(balance.confirmedSats) * targetPercent));
            const healthPercent = target > BigInt(0)
                ? Math.min(100, Number((current * BigInt(100)) / target))
                : 100;

            return {
                type,
                currentSats: current,
                targetSats: target,
                healthPercent,
            };
        });

        return {
            timestamp: new Date(),
            balance,
            recentEvents,
            allocationHealth,
        };
    }

    /**
     * Get event history with filters.
     */
    async getEventHistory(filters?: {
        type?: TreasuryEventType;
        fromWallet?: string;
        toWallet?: string;
        limit?: number;
    }): Promise<TreasuryEventLog[]> {
        const events = await prisma.treasuryEvent.findMany({
            where: {
                ...(filters?.type && { eventType: filters.type }),
                ...(filters?.fromWallet && { fromWalletId: filters.fromWallet }),
                ...(filters?.toWallet && { toWalletId: filters.toWallet }),
            },
            take: filters?.limit ?? 100,
            orderBy: { createdAt: 'desc' },
        });

        return events.map(e => ({
            id: e.id,
            type: e.eventType as TreasuryEventType,
            amountSats: BigInt(e.amountSats),
            feeSats: e.feeSats ? BigInt(e.feeSats) : undefined,
            txId: e.txId || undefined,
            fromWallet: e.fromWalletId || undefined,
            toWallet: e.toWalletId || undefined,
            memo: e.memo || undefined,
            createdAt: e.createdAt,
        }));
    }

    // ════════════════════════════════════════════════════════════════════════
    // WALLET MANAGEMENT
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Register a new treasury wallet.
     */
    async registerWallet(options: {
        name: string;
        address: string;
        walletType: WalletType;
        allocationType: AllocationType;
        providerId?: string;
    }): Promise<string> {
        const wallet = await prisma.treasuryWallet.create({
            data: {
                name: options.name,
                address: options.address,
                walletType: options.walletType,
                allocationType: options.allocationType,
                balanceSats: 0,
                unconfirmedSats: 0,
                isActive: true,
                providerId: options.providerId,
            },
        });

        logger.info({
            walletId: wallet.id,
            name: options.name,
            type: options.walletType,
            allocation: options.allocationType,
        }, 'Treasury wallet registered');

        return wallet.id;
    }

    /**
     * Sync wallet balance from on-chain data.
     */
    async syncWalletBalance(walletId: string): Promise<void> {
        // TODO: Use WDK client to fetch on-chain balance
        // For now, this is a placeholder

        logger.info({ walletId }, 'Wallet balance sync triggered');

        // Placeholder: Update lastSynced timestamp
        await prisma.treasuryWallet.update({
            where: { id: walletId },
            data: { lastSynced: new Date() },
        });
    }

    // ════════════════════════════════════════════════════════════════════════
    // INTERNAL HELPERS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Get wallet for a specific allocation type.
     */
    private async getWalletForAllocation(type: AllocationType) {
        return prisma.treasuryWallet.findFirst({
            where: {
                allocationType: type,
                isActive: true,
            },
        });
    }

    /**
     * Get or create wallet for allocation.
     */
    private async getOrCreateWalletForAllocation(
        type: AllocationType,
        address?: string
    ) {
        const existing = await this.getWalletForAllocation(type);
        if (existing) return existing;

        if (!address) {
            throw new Error(`No wallet exists for allocation ${type} and no address provided`);
        }

        // Create new wallet
        return prisma.treasuryWallet.create({
            data: {
                name: `${type}_WALLET`,
                address,
                walletType: WalletType.WARM,
                allocationType: type,
                balanceSats: 0,
                unconfirmedSats: 0,
                isActive: true,
            },
        });
    }

    /**
     * Execute a transfer between wallets.
     * TODO: Integrate with WDK for actual on-chain transaction.
     */
    private async executeTransfer(options: {
        fromWalletId: string;
        toAddress: string;
        amountSats: bigint;
        memo?: string;
    }): Promise<AllocationResult> {
        // Placeholder - integrate with WDK client
        // For now, just update database balances

        const feeSats = BigInt(500); // Estimated fee

        // Deduct from source
        await prisma.treasuryWallet.update({
            where: { id: options.fromWalletId },
            data: {
                balanceSats: {
                    decrement: Number(options.amountSats + feeSats),
                },
            },
        });

        // Add to destination (will be confirmed when tx confirms)
        // This is a simplified version

        logger.warn(
            { options },
            'executeTransfer called but WDK not integrated - simulating transfer'
        );

        return {
            success: true,
            txId: `simulated_${Date.now()}`,
            amountSats: options.amountSats,
            feeSats,
            fromWallet: options.fromWalletId,
            toWallet: options.toAddress,
        };
    }

    /**
     * Execute sweep transaction.
     * TODO: Integrate with WDK for actual on-chain transaction.
     */
    private async executeSweep(options: {
        sourceWalletIds: string[];
        destinationAddress: string;
        feeRate: number;
    }): Promise<SweepResult> {
        // Placeholder - integrate with WDK client

        let totalSats = BigInt(0);
        for (const walletId of options.sourceWalletIds) {
            const wallet = await prisma.treasuryWallet.findUnique({
                where: { id: walletId },
            });
            if (wallet) {
                totalSats += BigInt(wallet.balanceSats);
            }
        }

        const estimatedFee = BigInt(2000); // Placeholder

        logger.warn(
            { options, totalSats: totalSats.toString() },
            'executeSweep called but WDK not integrated - simulating sweep'
        );

        return {
            success: true,
            txId: `sweep_${Date.now()}`,
            inputCount: options.sourceWalletIds.length,
            totalSweptSats: totalSats - estimatedFee,
            feeSats: estimatedFee,
            sourceWallets: options.sourceWalletIds,
            destinationWallet: options.destinationAddress,
        };
    }

    /**
     * Log treasury event to database.
     */
    private async logEvent(event: {
        type: TreasuryEventType;
        amountSats: bigint;
        feeSats?: bigint;
        txId?: string;
        fromWallet?: string;
        toWallet?: string;
        memo?: string;
    }): Promise<void> {
        await prisma.treasuryEvent.create({
            data: {
                eventType: event.type,
                amountSats: Number(event.amountSats),
                feeSats: event.feeSats ? Number(event.feeSats) : null,
                txId: event.txId,
                fromWalletId: event.fromWallet,
                toWalletId: event.toWallet,
                memo: event.memo,
            },
        });
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// FACTORY
// ═══════════════════════════════════════════════════════════════════════════

let treasuryManagerInstance: TreasuryManager | null = null;

export function getTreasuryManager(): TreasuryManager {
    if (!treasuryManagerInstance) {
        treasuryManagerInstance = new TreasuryManager();
    }
    return treasuryManagerInstance;
}

export async function createTreasuryManager(config?: {
    sweepConfig?: Partial<SweepConfig>;
    allocationTargets?: Partial<Record<AllocationType, number>>;
}): Promise<TreasuryManager> {
    return new TreasuryManager(config);
}

export default TreasuryManager;
