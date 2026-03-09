/**
 * ═══════════════════════════════════════════════════════════════════════════
 * TREASURY MODULE - Barrel Export
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module treasury
 * @description Unified exports for treasury management operations.
 *              BTC/sats balance tracking, allocations, sweeps, and reporting.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

// ═══════════════════════════════════════════════════════════════════════════
// TREASURY MANAGER
// ═══════════════════════════════════════════════════════════════════════════

export {
    TreasuryManager,
    getTreasuryManager,
    createTreasuryManager,
    default as TreasuryManagerDefault,
} from './treasury-manager';

// Enums
export {
    AllocationType,
    WalletType,
    TreasuryEventType,
} from './treasury-manager';

// Interfaces
export type {
    WalletBalance,
    TreasuryBalance,
    AllocationRequest,
    AllocationResult,
    SweepConfig,
    SweepResult,
    TreasuryReport,
    TreasuryEventLog,
} from './treasury-manager';

// ═══════════════════════════════════════════════════════════════════════════
// WDK CLIENT (Wallet Development Kit)
// ═══════════════════════════════════════════════════════════════════════════

export {
    WDKClient,
    createWDKClient,
} from './wdk-client';

export type {
    Network,
    Utxo as WDKUtxo,
    FeeRate,
    TransactionResult,
} from './wdk-client';

// ═══════════════════════════════════════════════════════════════════════════
// CONVENIENCE RE-EXPORTS
// ═══════════════════════════════════════════════════════════════════════════

import { TreasuryManager, getTreasuryManager } from './treasury-manager';

/**
 * Quick access to the singleton treasury manager instance.
 */
export const treasury = {
    get manager(): TreasuryManager {
        return getTreasuryManager();
    },
};