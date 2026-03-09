/**
 * ═══════════════════════════════════════════════════════════════════════════
 * EXECUTOR MODULE - Barrel Export
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module executor
 * @description Unified exports for all hashrate marketplace executors.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

// ═══════════════════════════════════════════════════════════════════════════
// BASE FOUNDATION
// ═══════════════════════════════════════════════════════════════════════════

export {
    BaseExecutor,
    SATS_PER_BTC,
    PH_TO_TH,
    default as BaseExecutorDefault,
} from './base-executor';

export type {
    ExecutorConfig,
    CreateBidOptions,
    ModifyBidOptions,
    CancelBidOptions,
    ProviderBalance,
    ProviderBid,
    RateLimitConfig,
} from './base-executor';

// ═══════════════════════════════════════════════════════════════════════════
// BRAIINS EXECUTOR
// ═══════════════════════════════════════════════════════════════════════════

export {
    BraiinsExecutor,
    createBraiinsExecutor,
    default as BraiinsExecutorDefault,
} from './braiins-executor';

// ═══════════════════════════════════════════════════════════════════════════
// FUTURE PROVIDERS (uncomment when implemented)
// ═══════════════════════════════════════════════════════════════════════════

// export { NicehashExecutor, createNicehashExecutor } from './nicehash-executor';
// export { F2PoolExecutor, createF2PoolExecutor } from './f2pool-executor';
// export { AntpoolExecutor, createAntpoolExecutor } from './antpool-executor';
// export { BinanceExecutor, createBinanceExecutor } from './binance-executor';

// ═══════════════════════════════════════════════════════════════════════════
// EXECUTOR REGISTRY
// ═══════════════════════════════════════════════════════════════════════════

import { Provider } from '@/types/mining';
import { BaseExecutor, ExecutorConfig } from './base-executor';
import { BraiinsExecutor, createBraiinsExecutor } from './braiins-executor';

/**
 * Registry of all available executors.
 * Maps provider identifiers to their executor classes.
 */
export const ExecutorRegistry = {
    BRAIINS: {
        Executor: BraiinsExecutor,
        factory: createBraiinsExecutor,
    },
    // Future providers:
    // NICEHASH: { Executor: NicehashExecutor, factory: createNicehashExecutor },
    // F2POOL: { Executor: F2PoolExecutor, factory: createF2PoolExecutor },
} as const;

/**
 * Type for valid provider keys in the registry.
 */
export type ExecutorProvider = keyof typeof ExecutorRegistry;

/**
 * Get an executor instance by provider.
 */
export async function getExecutor(provider: Provider): Promise<BaseExecutor | null> {
    switch (provider) {
        case Provider.BRAIINS:
            return createBraiinsExecutor();
        // case Provider.NICEHASH:
        //     return createNicehashExecutor();
        default:
            logger.warn({ provider }, 'Unknown executor provider');
            return null;
    }
}

import { logger } from '@/lib/logger';