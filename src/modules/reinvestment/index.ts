/**
 * ═══════════════════════════════════════════════════════════════════════════
 * STRATEGY MODULE - Barrel Export
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module strategy
 * @description Unified exports for strategy and reinvestment operations.
 *              Market evaluation, capital allocation, and execution.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

// ═══════════════════════════════════════════════════════════════════════════
// STRATEGY ENGINE
// ═══════════════════════════════════════════════════════════════════════════

export {
    StrategyEngine,
    getStrategyEngine,
    createStrategyEngine,
    default as StrategyEngineDefault,
} from './strategy-engine';

// ═══════════════════════════════════════════════════════════════════════════
// TYPES & INTERFACES
// ═══════════════════════════════════════════════════════════════════════════

export type {
    MarketSignals,
    ProviderMarketData,
    ReinvestmentAllocation,
    HashrateAllocation,
    StrategyRecommendation,
    StrategyExecutionResult,
    EvaluationContext,
    StrategyConfig,
    StrategyRule,
} from './strategy-engine';

// ═══════════════════════════════════════════════════════════════════════════
// DEFAULT RULES
// ═══════════════════════════════════════════════════════════════════════════

export { DEFAULT_RULES } from './strategy-engine';

// ═══════════════════════════════════════════════════════════════════════════
// CONVENIENCE RE-EXPORTS
// ═══════════════════════════════════════════════════════════════════════════

import { StrategyEngine, getStrategyEngine } from './strategy-engine';

/**
 * Quick access to the singleton strategy engine instance.
 */
export const strategy = {
    get engine(): StrategyEngine {
        return getStrategyEngine();
    },
};