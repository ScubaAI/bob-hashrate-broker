/**
 * Provider configuration
 *
 * TODO: Define per-provider config shapes (API keys, endpoints, limits)
 * TODO: Load from environment variables using assertEnv()
 * TODO: Validate required fields at startup
 */

export const providers = {
    binance: {
        apiKey: process.env.BINANCE_API_KEY ?? '',
        apiSecret: process.env.BINANCE_API_SECRET ?? '',
        baseUrl: 'https://api.binance.com',
    },
    f2pool: {
        apiKey: process.env.F2POOL_API_KEY ?? '',
        baseUrl: 'https://api.f2pool.com',
    },
    viabtc: {
        apiKey: process.env.VIABTC_API_KEY ?? '',
        baseUrl: 'https://www.viabtc.com/res',
    },
    nicehash: {
        apiKey: process.env.NICEHASH_API_KEY ?? '',
        apiSecret: process.env.NICEHASH_API_SECRET ?? '',
        orgId: process.env.NICEHASH_ORG_ID ?? '',
        baseUrl: 'https://api2.nicehash.com',
    },
} as const;
