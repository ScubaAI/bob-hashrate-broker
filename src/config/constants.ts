/**
 * Application-wide constants
 *
 * TODO: Replace placeholder values with production values
 */

export const SATS_PER_BTC = 100_000_000n;

export const SCAN_INTERVAL_MS = 60_000; // 1 minute

export const SUPPORTED_ALGORITHMS = ['SHA256'] as const;

export const SUPPORTED_PROVIDERS = [
    'binance',
    'f2pool',
    'viabtc',
    'nicehash',
    'mining-rigs',
] as const;

export const MIN_HASHRATE_THS = 1; // minimum order size in TH/s

export const MAX_ORDER_DURATION_DAYS = 30;

export const TREASURY_RESERVE_RATIO = 0.1; // 10% kept as operating reserve
