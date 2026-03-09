import pino from 'pino';

/**
 * Standard Logger for BOB Broker
 * Configured for structured logging in production and readable output in development.
 */
export const logger = pino({
    level: process.env.LOG_LEVEL || 'info',
    base: {
        env: process.env.NODE_ENV,
        service: 'bob-hashrate-broker',
    },
    transport: process.env.NODE_ENV === 'development' ? {
        target: 'pino-pretty',
        options: {
            colorize: true,
            ignore: 'pid,hostname',
            translateTime: 'SYS:standard',
        },
    } : undefined,
});
