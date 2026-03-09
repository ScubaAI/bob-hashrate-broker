/**
 * Shared utility functions
 *
 * TODO: Add sleep/delay helper
 * TODO: Add retry-with-backoff helper
 * TODO: Add BTC/sats conversion helpers
 * TODO: Add safe JSON parse helper
 * TODO: Add environment variable assertion helper
 */

export const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

export function satsToBTC(sats: bigint): number {
    return Number(sats) / 1_000_00_00;
}

export function btcToSats(btc: number): bigint {
    return BigInt(Math.round(btc * 1_000_00_00));
}

export function assertEnv(key: string): string {
    const value = process.env[key];
    if (!value) throw new Error(`Missing required environment variable: ${key}`);
    return value;
}

export async function retryWithBackoff<T>(
    fn: () => Promise<T>,
    retries = 3,
    delayMs = 1000,
): Promise<T> {
    // TODO: implement exponential back-off retry
    throw new Error('Not implemented');
}
