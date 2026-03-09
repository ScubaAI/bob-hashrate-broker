/**
 * ═══════════════════════════════════════════════════════════════════════════
 * STRATEGY ENGINE - Hashrate Arbitrage Decision Engine
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module strategy/strategy-engine
 * @description Core decision engine for hashrate arbitrage.
 *              Evaluates market conditions and determines optimal capital
 *              allocation across hashrate purchasing, lending, and reserves.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { TreasuryManager, AllocationType, TreasuryEventType } from '@/modules/treasury';
import { getScannerRegistry } from '@/modules/scanner';
import { Provider, RiskLevel, OrderStatus } from '@/types/mining';

// ═══════════════════════════════════════════════════════════════════════════
// TYPES & INTERFACES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Market signals used for strategy evaluation.
 */
export interface MarketSignals {
    btcPriceUsd: number;
    btcPriceChange24h: number;
    networkDifficulty: number;
    difficultyChangePercent: number;
    blockRewardBtc: number;
    avgTransactionFeeBtc: number;
    hashpriceUsd: number;          // USD per TH/day
    hashpriceBtc: number;          // BTC per TH/day
    marketSentiment: 'bullish' | 'bearish' | 'neutral';
    timestamp: Date;
}

/**
 * Provider market data.
 */
export interface ProviderMarketData {
    provider: Provider;
    algorithm: string;
    availableHashrateTH: number;
    pricePerTHPerDayBtc: number;
    pricePerTHPerDayUsd: number;
    minOrderSizeBtc: number;
    reliabilityScore: number;
    deliveryVariance: number;
    riskLevel: RiskLevel;
}

/**
 * Reinvestment allocation percentages.
 */
export interface ReinvestmentAllocation {
    hashrate: number;      // % for hashrate purchases
    lending: number;       // % for LEDN/lending
    reserve: number;       // % to cold storage
    operating: number;     // % for daily operations
    trading: number;       // % for active trading
}

/**
 * Hashrate allocation by provider.
 */
export interface HashrateAllocation {
    provider: Provider;
    amountBtc: number;
    hashrateTH: number;
    expectedRoiPercent: number;
    riskLevel: RiskLevel;
    reasoning: string;
}

/**
 * Complete strategy recommendation.
 */
export interface StrategyRecommendation {
    id: string;
    timestamp: Date;

    // Capital available
    availableCapitalBtc: number;
    availableCapitalUsd: number;

    // Allocations
    allocation: ReinvestmentAllocation;
    hashrateAllocations: HashrateAllocation[];
    lendingAmountBtc: number;
    reserveAmountBtc: number;

    // Expected outcomes
    expectedDailyRevenueBtc: number;
    expectedDailyRevenueUsd: number;
    expectedRoiPercent: number;
    weightedRiskLevel: RiskLevel;

    // Market context
    signals: MarketSignals;
    providerData: ProviderMarketData[];

    // Confidence
    confidenceScore: number;  // 0-1
    reasoning: string;

    // Execution
    requiresApproval: boolean;
    autoExecutable: boolean;
}

/**
 * Strategy execution result.
 */
export interface StrategyExecutionResult {
    success: boolean;
    executionId: string;
    ordersCreated: string[];
    ledgerDeposited: number;
    reserveAllocated: number;
    totalAllocatedBtc: number;
    errors: string[];
    duration: number;
}

/**
 * Strategy evaluation context.
 */
export interface EvaluationContext {
    treasuryBalance: {
        totalBtc: number;
        availableBtc: number;
        reserveBtc: number;
        operatingBtc: number;
    };
    activeOrders: {
        count: number;
        totalHashrateTH: number;
        totalValueBtc: number;
    };
    marketSignals: MarketSignals;
    providerData: ProviderMarketData[];
    strategy: StrategyConfig;
}

/**
 * Strategy configuration from DB.
 */
export interface StrategyConfig {
    id: string;
    name: string;
    riskLevel: RiskLevel;
    maxExposurePerProvider: number;
    maxExposureTotalBtc: number;
    autoExecute: boolean;
    minProfitMargin: number;
    maxDurationDays: number;
    autoReinvest: boolean;
    reinvestmentThreshold: number;
    lednAllocation: number;
    tradingAllocation: number;
    reserveAllocation: number;
    preferredProviders: Provider[];
    blockedProviders: Provider[];
}

/**
 * Rule for strategy evaluation.
 */
export interface StrategyRule {
    id: string;
    name: string;
    condition: (context: EvaluationContext) => boolean;
    action: (context: EvaluationContext) => Partial<ReinvestmentAllocation>;
    priority: number;
    enabled: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════
// DEFAULT STRATEGY RULES
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Built-in strategy rules for evaluation.
 */
const DEFAULT_RULES: StrategyRule[] = [
    {
        id: 'low-hashprice',
        name: 'Accumulate when hashprice is low',
        priority: 100,
        enabled: true,
        condition: (ctx) => ctx.marketSignals.hashpriceUsd < 0.08,
        action: () => ({ hashrate: 0.50, reserve: 0.20, lending: 0.20, operating: 0.10 }),
    },
    {
        id: 'high-hashprice',
        name: 'Capitalize on high hashprice',
        priority: 100,
        enabled: true,
        condition: (ctx) => ctx.marketSignals.hashpriceUsd > 0.15,
        action: () => ({ hashrate: 0.30, reserve: 0.30, lending: 0.30, operating: 0.10 }),
    },
    {
        id: 'bullish-sentiment',
        name: 'Aggressive during bull market',
        priority: 80,
        enabled: true,
        condition: (ctx) => ctx.marketSignals.marketSentiment === 'bullish',
        action: () => ({ hashrate: 0.45, trading: 0.20, lending: 0.20, reserve: 0.15 }),
    },
    {
        id: 'bearish-sentiment',
        name: 'Conservative during bear market',
        priority: 80,
        enabled: true,
        condition: (ctx) => ctx.marketSignals.marketSentiment === 'bearish',
        action: () => ({ hashrate: 0.20, reserve: 0.40, lending: 0.30, operating: 0.10 }),
    },
    {
        id: 'difficulty-drop',
        name: 'Buy before difficulty adjustment',
        priority: 90,
        enabled: true,
        condition: (ctx) => ctx.marketSignals.difficultyChangePercent < -5,
        action: () => ({ hashrate: 0.55, reserve: 0.20, lending: 0.15, operating: 0.10 }),
    },
    {
        id: 'high-availability',
        name: 'Capitalize on high hashrate availability',
        priority: 70,
        enabled: true,
        condition: (ctx) =>
            ctx.providerData.some(p => p.availableHashrateTH > 1000 && p.reliabilityScore > 0.95),
        action: () => ({ hashrate: 0.45, reserve: 0.25, lending: 0.20, operating: 0.10 }),
    },
    {
        id: 'default',
        name: 'Default balanced allocation',
        priority: 1,
        enabled: true,
        condition: () => true,
        action: () => ({ hashrate: 0.35, reserve: 0.30, lending: 0.25, operating: 0.10 }),
    },
];

// ═══════════════════════════════════════════════════════════════════════════
// STRATEGY ENGINE CLASS
// ═══════════════════════════════════════════════════════════════════════════

export class StrategyEngine {
    private treasuryManager: TreasuryManager;
    private rules: StrategyRule[];
    private config: {
        minEvaluationIntervalMs: number;
        maxCapitalPerEvaluation: number;
        defaultRiskTolerance: number;
        enableAutoExecution: boolean;
    };

    private lastEvaluation: Date | null = null;
    private lastSignals: MarketSignals | null = null;

    constructor(options?: {
        treasuryManager?: TreasuryManager;
        rules?: StrategyRule[];
        config?: Partial<typeof StrategyEngine.prototype.config>;
    }) {
        this.treasuryManager = options?.treasuryManager ?? new TreasuryManager();
        this.rules = options?.rules ?? DEFAULT_RULES;

        this.config = {
            minEvaluationIntervalMs: 60000,
            maxCapitalPerEvaluation: 0.5, // Max 0.5 BTC per evaluation
            defaultRiskTolerance: 0.5,
            enableAutoExecution: false,
            ...options?.config,
        };

        logger.info('StrategyEngine initialized');
    }

    // ════════════════════════════════════════════════════════════════════════
    // MAIN EVALUATION
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Evaluate market conditions and generate strategy recommendation.
     */
    async evaluate(): Promise<StrategyRecommendation> {
        const startTime = Date.now();

        logger.info('Starting strategy evaluation');

        // Gather context
        const context = await this.gatherContext();

        // Get active strategy from DB
        const strategy = await this.getActiveStrategy();
        context.strategy = strategy;

        // Evaluate rules
        const allocation = this.evaluateRules(context);

        // Calculate hashrate allocations
        const hashrateAllocations = this.calculateHashrateAllocations(
            context,
            allocation.hashrate
        );

        // Calculate amounts
        const availableCapitalBtc = context.treasuryBalance.availableBtc;
        const lendingAmountBtc = availableCapitalBtc * (allocation.lending ?? 0);
        const reserveAmountBtc = availableCapitalBtc * (allocation.reserve ?? 0);

        // Calculate expected outcomes
        const expectedDailyRevenueBtc = this.calculateExpectedRevenue(
            hashrateAllocations,
            context.marketSignals
        );

        // Determine risk level
        const weightedRiskLevel = this.calculateWeightedRisk(hashrateAllocations);

        // Build recommendation
        const recommendation: StrategyRecommendation = {
            id: `rec_${Date.now()}`,
            timestamp: new Date(),
            availableCapitalBtc,
            availableCapitalUsd: availableCapitalBtc * context.marketSignals.btcPriceUsd,
            allocation,
            hashrateAllocations,
            lendingAmountBtc,
            reserveAmountBtc,
            expectedDailyRevenueBtc,
            expectedDailyRevenueUsd: expectedDailyRevenueBtc * context.marketSignals.btcPriceUsd,
            expectedRoiPercent: availableCapitalBtc > 0
                ? (expectedDailyRevenueBtc / availableCapitalBtc) * 100
                : 0,
            weightedRiskLevel,
            signals: context.marketSignals,
            providerData: context.providerData,
            confidenceScore: this.calculateConfidence(context),
            reasoning: this.generateReasoning(context, allocation, hashrateAllocations),
            requiresApproval: !strategy.autoExecute,
            autoExecutable: strategy.autoExecute && this.config.enableAutoExecution,
        };

        this.lastEvaluation = new Date();
        this.lastSignals = context.marketSignals;

        logger.info({
            recommendation: recommendation.id,
            allocation,
            expectedRoi: recommendation.expectedRoiPercent.toFixed(4),
            duration: Date.now() - startTime,
        }, 'Strategy evaluation completed');

        return recommendation;
    }

    /**
     * Execute a strategy recommendation.
     */
    async execute(recommendation: StrategyRecommendation): Promise<StrategyExecutionResult> {
        const startTime = Date.now();
        const errors: string[] = [];
        const ordersCreated: string[] = [];

        logger.info({ recommendation: recommendation.id }, 'Executing strategy');

        // Create execution record
        const execution = await prisma.strategyExecution.create({
            data: {
                strategyId: 'default', // TODO: Use actual strategy ID
                triggerReason: 'manual',
                strategySnapshot: recommendation as unknown as Record<string, unknown>,
                status: 'EXECUTING',
            },
        });

        try {
            // Execute hashrate purchases
            for (const allocation of recommendation.hashrateAllocations) {
                if (allocation.amountBtc <= 0) continue;

                try {
                    const order = await this.executeHashratePurchase(allocation, recommendation);
                    if (order) {
                        ordersCreated.push(order);
                    }
                } catch (error) {
                    const errMsg = error instanceof Error ? error.message : String(error);
                    errors.push(`Hashrate purchase failed for ${allocation.provider}: ${errMsg}`);
                    logger.error({ error, provider: allocation.provider }, 'Hashrate purchase failed');
                }
            }

            // Execute LEDN deposit
            if (recommendation.lendingAmountBtc > 0) {
                try {
                    // TODO: Integrate with actual LEDN client
                    logger.info({
                        amountBtc: recommendation.lendingAmountBtc,
                    }, 'LEDN deposit would be executed here');
                } catch (error) {
                    const errMsg = error instanceof Error ? error.message : String(error);
                    errors.push(`LEDN deposit failed: ${errMsg}`);
                }
            }

            // Allocate to reserve
            if (recommendation.reserveAmountBtc > 0) {
                try {
                    // TODO: Use TreasuryManager to allocate to reserve
                    logger.info({
                        amountBtc: recommendation.reserveAmountBtc,
                    }, 'Reserve allocation would be executed here');
                } catch (error) {
                    const errMsg = error instanceof Error ? error.message : String(error);
                    errors.push(`Reserve allocation failed: ${errMsg}`);
                }
            }

            // Update execution record
            await prisma.strategyExecution.update({
                where: { id: execution.id },
                data: {
                    status: errors.length > 0 ? 'FAILED' : 'COMPLETED',
                    completedAt: new Date(),
                    totalAllocatedBtc: recommendation.availableCapitalBtc,
                    ordersCreated: ordersCreated.length,
                    lednDeposits: recommendation.lendingAmountBtc > 0 ? 1 : 0,
                    errorMessage: errors.length > 0 ? errors.join('; ') : null,
                },
            });

            const result: StrategyExecutionResult = {
                success: errors.length === 0,
                executionId: execution.id,
                ordersCreated,
                ledgerDeposited: recommendation.lendingAmountBtc,
                reserveAllocated: recommendation.reserveAmountBtc,
                totalAllocatedBtc: recommendation.availableCapitalBtc,
                errors,
                duration: Date.now() - startTime,
            };

            logger.info({
                executionId: execution.id,
                ordersCreated: ordersCreated.length,
                duration: result.duration,
            }, 'Strategy execution completed');

            return result;

        } catch (error) {
            // Update execution as failed
            await prisma.strategyExecution.update({
                where: { id: execution.id },
                data: {
                    status: 'FAILED',
                    completedAt: new Date(),
                    errorMessage: error instanceof Error ? error.message : String(error),
                },
            });

            throw error;
        }
    }

    // ════════════════════════════════════════════════════════════════════════
    // CONTEXT GATHERING
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Gather all context needed for evaluation.
     */
    private async gatherContext(): Promise<EvaluationContext> {
        const [treasuryBalance, activeOrders, marketSignals, providerData] = await Promise.all([
            this.getTreasuryBalance(),
            this.getActiveOrders(),
            this.getMarketSignals(),
            this.getProviderMarketData(),
        ]);

        return {
            treasuryBalance,
            activeOrders,
            marketSignals,
            providerData,
            strategy: null as unknown as StrategyConfig, // Set by caller
        };
    }

    /**
     * Get treasury balance information.
     */
    private async getTreasuryBalance(): Promise<EvaluationContext['treasuryBalance']> {
        const balance = await this.treasuryManager.getBalance();

        return {
            totalBtc: Number(balance.totalSats) / 100_000_000,
            availableBtc: Number(balance.confirmedSats) / 100_000_000,
            reserveBtc: Number(balance.byAllocation[AllocationType.RESERVE]) / 100_000_000,
            operatingBtc: Number(balance.byAllocation[AllocationType.OPERATING]) / 100_000_000,
        };
    }

    /**
     * Get active hashrate orders.
     */
    private async getActiveOrders(): Promise<EvaluationContext['activeOrders']> {
        const orders = await prisma.hashrateOrder.findMany({
            where: { status: OrderStatus.ACTIVE },
        });

        return {
            count: orders.length,
            totalHashrateTH: orders.reduce((sum, o) => sum + (o.hashrateNormalized ?? 0), 0),
            totalValueBtc: orders.reduce((sum, o) => sum + (o.totalCostBtc ?? 0), 0),
        };
    }

    /**
     * Get market signals.
     */
    private async getMarketSignals(): Promise<MarketSignals> {
        // TODO: Integrate with real market data APIs (CoinGecko, mempool.space, etc.)
        // For now, return placeholder data

        return {
            btcPriceUsd: 95000,
            btcPriceChange24h: 2.5,
            networkDifficulty: 7.2e14,
            difficultyChangePercent: 1.2,
            blockRewardBtc: 3.125,
            avgTransactionFeeBtc: 0.0001,
            hashpriceUsd: 0.095,
            hashpriceBtc: 0.000001,
            marketSentiment: 'neutral',
            timestamp: new Date(),
        };
    }

    /**
     * Get provider market data from scanner.
     */
    private async getProviderMarketData(): Promise<ProviderMarketData[]> {
        const offers = await prisma.hashrateOffer.findMany({
            where: {
                expiresAt: { gt: new Date() },
            },
            orderBy: { scannedAt: 'desc' },
            take: 100,
        });

        return offers.map(offer => ({
            provider: offer.provider,
            algorithm: offer.algorithm,
            availableHashrateTH: offer.hashrateNormalized,
            pricePerTHPerDayBtc: offer.pricePerUnitPerDay,
            pricePerTHPerDayUsd: (offer.priceUsdEquivalent ?? 0),
            minOrderSizeBtc: offer.minOrderSize,
            reliabilityScore: offer.reliabilityScore,
            deliveryVariance: offer.deliveryVariance ?? 0,
            riskLevel: offer.riskLevel,
        }));
    }

    /**
     * Get active strategy configuration.
     */
    private async getActiveStrategy(): Promise<StrategyConfig> {
        const strategy = await prisma.strategy.findFirst({
            where: { isActive: true },
            orderBy: { isDefault: 'desc' },
        });

        if (strategy) {
            return {
                id: strategy.id,
                name: strategy.name,
                riskLevel: strategy.riskLevel,
                maxExposurePerProvider: strategy.maxExposurePerProvider,
                maxExposureTotalBtc: strategy.maxExposureTotalBtc ?? 1,
                autoExecute: strategy.autoExecute,
                minProfitMargin: strategy.minProfitMargin,
                maxDurationDays: strategy.maxDurationDays,
                autoReinvest: strategy.autoReinvest,
                reinvestmentThreshold: strategy.reinvestmentThreshold,
                lednAllocation: strategy.lednAllocation,
                tradingAllocation: strategy.tradingAllocation,
                reserveAllocation: strategy.reserveAllocation,
                preferredProviders: strategy.preferredProviders as Provider[],
                blockedProviders: strategy.blockedProviders as Provider[],
            };
        }

        // Default strategy
        return {
            id: 'default',
            name: 'Default Strategy',
            riskLevel: RiskLevel.MEDIUM,
            maxExposurePerProvider: 30,
            maxExposureTotalBtc: 0.5,
            autoExecute: false,
            minProfitMargin: 2,
            maxDurationDays: 7,
            autoReinvest: false,
            reinvestmentThreshold: 0.01,
            lednAllocation: 30,
            tradingAllocation: 50,
            reserveAllocation: 20,
            preferredProviders: [],
            blockedProviders: [],
        };
    }

    // ════════════════════════════════════════════════════════════════════════
    // RULE EVALUATION
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Evaluate all rules and compute allocation.
     */
    private evaluateRules(context: EvaluationContext): ReinvestmentAllocation {
        // Sort rules by priority (highest first)
        const sortedRules = [...this.rules]
            .filter(r => r.enabled)
            .sort((a, b) => b.priority - a.priority);

        // Find first matching rule
        for (const rule of sortedRules) {
            if (rule.condition(context)) {
                const partial = rule.action(context);

                // Fill in missing allocations
                const allocation: ReinvestmentAllocation = {
                    hashrate: partial.hashrate ?? 0.35,
                    lending: partial.lending ?? 0.25,
                    reserve: partial.reserve ?? 0.30,
                    operating: partial.operating ?? 0.10,
                    trading: partial.trading ?? 0,
                };

                logger.info({
                    rule: rule.name,
                    allocation,
                }, 'Strategy rule matched');

                return allocation;
            }
        }

        // Fallback (shouldn't reach here due to default rule)
        return {
            hashrate: 0.35,
            lending: 0.25,
            reserve: 0.30,
            operating: 0.10,
            trading: 0,
        };
    }

    /**
     * Calculate hashrate allocations across providers.
     */
    private calculateHashrateAllocations(
        context: EvaluationContext,
        hashratePercent: number
    ): HashrateAllocation[] {
        const allocations: HashrateAllocation[] = [];
        const availableBtc = context.treasuryBalance.availableBtc * hashratePercent;

        // Filter and sort providers
        const validProviders = context.providerData
            .filter(p =>
                !context.strategy.blockedProviders.includes(p.provider) &&
                p.reliabilityScore >= 0.8
            )
            .sort((a, b) => {
                // Prefer preferred providers
                const aPreferred = context.strategy.preferredProviders.includes(a.provider);
                const bPreferred = context.strategy.preferredProviders.includes(b.provider);
                if (aPreferred && !bPreferred) return -1;
                if (!aPreferred && bPreferred) return 1;

                // Then by price (lower is better)
                return a.pricePerTHPerDayBtc - b.pricePerTHPerDayBtc;
            });

        // Distribute capital
        let remainingBtc = availableBtc;

        for (const provider of validProviders) {
            if (remainingBtc <= 0) break;

            // Check max exposure per provider
            const maxProviderBtc = context.treasuryBalance.totalBtc *
                (context.strategy.maxExposurePerProvider / 100);
            const amountBtc = Math.min(remainingBtc, maxProviderBtc);

            if (amountBtc < provider.minOrderSizeBtc) continue;

            const hashrateTH = amountBtc / provider.pricePerTHPerDayBtc;
            const expectedRoi = this.calculateProviderRoi(provider, context.marketSignals);

            allocations.push({
                provider: provider.provider,
                amountBtc,
                hashrateTH,
                expectedRoiPercent: expectedRoi,
                riskLevel: provider.riskLevel,
                reasoning: `Price: ${provider.pricePerTHPerDayBtc.toFixed(8)} BTC/TH/day, ` +
                    `Reliability: ${(provider.reliabilityScore * 100).toFixed(1)}%`,
            });

            remainingBtc -= amountBtc;
        }

        return allocations;
    }

    // ════════════════════════════════════════════════════════════════════════
    // CALCULATIONS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Calculate expected daily revenue from hashrate allocations.
     */
    private calculateExpectedRevenue(
        allocations: HashrateAllocation[],
        signals: MarketSignals
    ): number {
        return allocations.reduce((total, a) => {
            const dailyBtc = a.hashrateTH * signals.hashpriceBtc;
            return total + dailyBtc;
        }, 0);
    }

    /**
     * Calculate expected ROI for a provider.
     */
    private calculateProviderRoi(
        provider: ProviderMarketData,
        signals: MarketSignals
    ): number {
        // ROI = (hashprice - cost) / cost * 100
        const dailyRevenueBtc = signals.hashpriceBtc;
        const dailyCostBtc = provider.pricePerTHPerDayBtc;

        if (dailyCostBtc <= 0) return 0;

        return ((dailyRevenueBtc - dailyCostBtc) / dailyCostBtc) * 100;
    }

    /**
     * Calculate weighted risk level across allocations.
     */
    private calculateWeightedRisk(allocations: HashrateAllocation[]): RiskLevel {
        if (allocations.length === 0) return RiskLevel.LOW;

        const totalAmount = allocations.reduce((sum, a) => sum + a.amountBtc, 0);
        if (totalAmount === 0) return RiskLevel.LOW;

        // Weight risk levels numerically
        const riskScores: Record<RiskLevel, number> = {
            [RiskLevel.LOW]: 1,
            [RiskLevel.MEDIUM]: 2,
            [RiskLevel.HIGH]: 3,
        };

        const weightedScore = allocations.reduce((sum, a) => {
            return sum + (riskScores[a.riskLevel] * a.amountBtc);
        }, 0) / totalAmount;

        if (weightedScore < 1.5) return RiskLevel.LOW;
        if (weightedScore < 2.5) return RiskLevel.MEDIUM;
        return RiskLevel.HIGH;
    }

    /**
     * Calculate confidence score based on data quality.
     */
    private calculateConfidence(context: EvaluationContext): number {
        let score = 1.0;

        // Penalize for lack of provider data
        if (context.providerData.length < 3) {
            score *= 0.7;
        }

        // Penalize for stale market data
        const signalAge = Date.now() - context.marketSignals.timestamp.getTime();
        if (signalAge > 300000) { // 5 minutes
            score *= 0.8;
        }

        // Penalize for low treasury
        if (context.treasuryBalance.availableBtc < 0.01) {
            score *= 0.6;
        }

        // Penalize for high volatility
        if (Math.abs(context.marketSignals.btcPriceChange24h) > 5) {
            score *= 0.9;
        }

        return score;
    }

    /**
     * Generate human-readable reasoning.
     */
    private generateReasoning(
        context: EvaluationContext,
        allocation: ReinvestmentAllocation,
        hashrateAllocations: HashrateAllocation[]
    ): string {
        const parts: string[] = [];

        // Market sentiment
        parts.push(`Market sentiment: ${context.marketSignals.marketSentiment}`);

        // Hashprice context
        if (context.marketSignals.hashpriceUsd < 0.08) {
            parts.push('Hashprice is low - good time to accumulate hashrate');
        } else if (context.marketSignals.hashpriceUsd > 0.15) {
            parts.push('Hashprice is high - consider capitalizing on revenue');
        }

        // Difficulty context
        if (context.marketSignals.difficultyChangePercent < -3) {
            parts.push('Difficulty dropping - increased mining profitability expected');
        }

        // Allocation summary
        parts.push(
            `Allocation: ${(allocation.hashrate * 100).toFixed(0)}% hashrate, ` +
            `${(allocation.lending * 100).toFixed(0)}% lending, ` +
            `${(allocation.reserve * 100).toFixed(0)}% reserve`
        );

        // Provider selection
        if (hashrateAllocations.length > 0) {
            const topProviders = hashrateAllocations
                .slice(0, 3)
                .map(a => `${a.provider} (${a.amountBtc.toFixed(4)} BTC)`)
                .join(', ');
            parts.push(`Top providers: ${topProviders}`);
        }

        return parts.join('. ') + '.';
    }

    // ════════════════════════════════════════════════════════════════════════
    // EXECUTION HELPERS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Execute a hashrate purchase.
     */
    private async executeHashratePurchase(
        allocation: HashrateAllocation,
        recommendation: StrategyRecommendation
    ): Promise<string | null> {
        // TODO: Integrate with actual executor
        logger.info({
            provider: allocation.provider,
            amountBtc: allocation.amountBtc,
            hashrateTH: allocation.hashrateTH,
        }, 'Hashrate purchase would be executed here');

        // Placeholder: Create order record
        const order = await prisma.hashrateOrder.create({
            data: {
                userId: 'system', // TODO: Use actual user ID
                provider: allocation.provider,
                algorithm: 'SHA256',
                hashrateAmount: allocation.hashrateTH,
                hashrateUnit: 'TH_S',
                hashrateNormalized: allocation.hashrateTH,
                durationDays: recommendation.signals.hashpriceBtc > 0
                    ? Math.floor(allocation.amountBtc / (allocation.hashrateTH * recommendation.signals.hashpriceBtc))
                    : 1,
                pricePerUnitPerDay: allocation.reasoning.match(/Price: ([\d.]+)/)?.[1]
                    ? parseFloat(allocation.reasoning.match(/Price: ([\d.]+)/)![1])
                    : 0,
                totalCostBtc: allocation.amountBtc,
                status: OrderStatus.PENDING,
                poolUrl: 'stratum+tcp://placeholder:3333',
                walletAddress: 'placeholder',
            },
        });

        return order.id;
    }

    // ════════════════════════════════════════════════════════════════════════
    // PUBLIC HELPERS
    // ════════════════════════════════════════════════════════════════════════

    /**
     * Get last evaluation time.
     */
    getLastEvaluation(): Date | null {
        return this.lastEvaluation;
    }

    /**
     * Get last market signals.
     */
    getLastSignals(): MarketSignals | null {
        return this.lastSignals;
    }

    /**
     * Add a custom rule.
     */
    addRule(rule: StrategyRule): void {
        this.rules.push(rule);
        logger.info({ rule: rule.name }, 'Strategy rule added');
    }

    /**
     * Remove a rule by ID.
     */
    removeRule(ruleId: string): boolean {
        const index = this.rules.findIndex(r => r.id === ruleId);
        if (index >= 0) {
            this.rules.splice(index, 1);
            logger.info({ ruleId }, 'Strategy rule removed');
            return true;
        }
        return false;
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// FACTORY
// ═══════════════════════════════════════════════════════════════════════════

let strategyEngineInstance: StrategyEngine | null = null;

export function getStrategyEngine(): StrategyEngine {
    if (!strategyEngineInstance) {
        strategyEngineInstance = new StrategyEngine();
    }
    return strategyEngineInstance;
}

export async function createStrategyEngine(options?: {
    treasuryManager?: TreasuryManager;
    rules?: StrategyRule[];
    config?: Partial<typeof StrategyEngine.prototype.config>;
}): Promise<StrategyEngine> {
    return new StrategyEngine(options);
}

export default StrategyEngine;