/**
 * Reinvestment strategy definitions
 *
 * TODO: Define ReinvestmentStrategy type with allocation percentages
 * TODO: Add conservative, balanced, aggressive presets
 * TODO: Add dynamic strategy that adjusts based on market conditions
 */

export interface ReinvestmentStrategy {
    name: string;
    description: string;
    hashrateAllocationPct: number; // % of available capital to hashrate purchasing
    lednAllocationPct: number;     // % to LEDN lending
    treasuryReservePct: number;    // % to keep in reserve
}

export const strategies: Record<string, ReinvestmentStrategy> = {
    conservative: {
        name: 'Conservative',
        description: 'Prioritize treasury reserve and LEDN yield over hashrate.',
        hashrateAllocationPct: 30,
        lednAllocationPct: 50,
        treasuryReservePct: 20,
    },
    balanced: {
        name: 'Balanced',
        description: 'Equal weight between hashrate and lending with a reserve.',
        hashrateAllocationPct: 50,
        lednAllocationPct: 40,
        treasuryReservePct: 10,
    },
    aggressive: {
        name: 'Aggressive',
        description: 'Maximize hashrate acquisition.',
        hashrateAllocationPct: 80,
        lednAllocationPct: 10,
        treasuryReservePct: 10,
    },
};

export const DEFAULT_STRATEGY = strategies.balanced;
