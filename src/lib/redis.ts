import Redis from 'ioredis';
import { logger } from './logger';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

/**
 * Redis client singleton for caching and rate limiting.
 */
const globalForRedis = globalThis as unknown as { redis: Redis };

export const redis = globalForRedis.redis || new Redis(redisUrl, {
    maxRetriesPerRequest: null,
    retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
    },
});

redis.on('error', (error) => {
    logger.error({ error }, 'Redis connection error');
});

redis.on('connect', () => {
    logger.info('Redis connected');
});

if (process.env.NODE_ENV !== 'production') globalForRedis.redis = redis;

export default redis;
