/**
 * ═══════════════════════════════════════════════════════════════════════════
 * VOLTAGE MODULE - Barrel Export
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module voltage
 * @description Unified exports for Voltage Cloud integration.
 *              Lightning payments and USD credit management.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

// ═══════════════════════════════════════════════════════════════════════════
// ORCHESTRATOR
// ═══════════════════════════════════════════════════════════════════════════

export {
    VoltageOrchestrator,
    getVoltageOrchestrator,
    createVoltageOrchestrator,
    default as VoltageOrchestratorDefault,
} from './voltage-orchestrator';

// ═══════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════

export type {
    VoltagePaymentResult,
    HashratePaymentOptions,
    RepaymentCalculation,
} from './voltage-orchestrator';

// ═══════════════════════════════════════════════════════════════════════════
// CONVENIENCE
// ═══════════════════════════════════════════════════════════════════════════

import { VoltageOrchestrator, getVoltageOrchestrator } from './voltage-orchestrator';

export const voltage = {
    get orchestrator(): VoltageOrchestrator {
        return getVoltageOrchestrator();
    },
};