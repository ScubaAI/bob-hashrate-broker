/**
 * ═══════════════════════════════════════════════════════════════════════════
 * API MIDDLEWARE - Immune Barrier System
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/api/middleware
 * @description Composable middleware for API route protection.
 *              The "immune barrier" that filters all incoming requests.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { redis } from '@/lib/redis';
import { logger } from '@/lib/logger';
import { getServerSession } from '@/app/api/auth/[...nextauth]/route';

// ═══════════════════════════════════════════════════════════════════════════
// TYPE DEFINITIONS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * API Route handler function type.
 */
type RouteHandler = (
    req: NextRequest,
    context?: any
) => Promise<NextResponse> | NextResponse;

/**
 * Middleware function type.
 * Takes a handler and returns a wrapped handler.
 */
type Middleware = (handler: RouteHandler) => RouteHandler;

/**
 * Augmented request with additional context.
 */
interface AugmentedRequest extends NextRequest {
    /** Unique request identifier */
    requestId: string;
    /** Request start timestamp */
    startTime: number;
    /** Authenticated user (if any) */
    user?: {
        id: string;
        email: string;
        role: string;
    };
    /** IP address */
    ip: string;
}

/**
 * Rate limit configuration.
 */
interface RateLimitConfig {
    /** Window size in seconds */
    windowSeconds: number;
    /** Maximum requests per window */
    maxRequests: number;
    /** Key prefix for Redis */
    keyPrefix: string;
    /** Custom key generator */
    keyGenerator?: (req: NextRequest) => string;
}

/**
 * Auth configuration.
 */
interface AuthConfig {
    /** Required roles (empty = any authenticated user) */
    roles?: string[];
    /** Require 2FA verification */
    require2FA?: boolean;
    /** Allow unauthenticated access */
    allowUnauthenticated?: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════
// COMPOSER FUNCTION
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Compose multiple middleware into a single wrapper.
 * Middleware is applied right-to-left (last middleware runs first).
 * 
 * @example
 * ```typescript
 * export const GET = compose(
 *   withErrorHandler(),
 *   withLogging(),
 *   withRateLimit({ maxRequests: 100 }),
 *   withAuth({ roles: ['ADMIN'] })
 * )(myHandler);
 * ```
 */
export function compose(...middlewares: Middleware[]): (handler: RouteHandler) => RouteHandler {
    return (handler: RouteHandler) =>
        middlewares.reduceRight(
            (acc: RouteHandler, mw: Middleware) => mw(acc),
            handler
        );
}

// ═══════════════════════════════════════════════════════════════════════════
// REQUEST ID INJECTION
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Generate unique request ID.
 */
function generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Inject request ID and timing context.
 * Always include this middleware first for tracing.
 */
export function withRequestId(): Middleware {
    return (handler: RouteHandler) => {
        return async (req: NextRequest, context?: any) => {
            // Generate or extract request ID
            const requestId = req.headers.get('x-request-id') || generateRequestId();
            const startTime = Date.now();

            // Augment request
            (req as AugmentedRequest).requestId = requestId;
            (req as AugmentedRequest).startTime = startTime;

            // Execute handler
            const response = await handler(req, context);

            // Add request ID to response headers
            response.headers.set('x-request-id', requestId);
            response.headers.set('x-response-time', `${Date.now() - startTime}ms`);

            return response;
        };
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// AUTHENTICATION MIDDLEWARE
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Authentication and authorization middleware.
 * Validates session and checks role permissions.
 */
export function withAuth(config: AuthConfig = {}): Middleware {
    return (handler: RouteHandler) => {
        return async (req: NextRequest, context?: any) => {
            const requestId = (req as AugmentedRequest).requestId || 'unknown';

            try {
                // Get session
                const session = await getServerSession(req);

                // Check if authentication is required
                if (!session?.user) {
                    if (config.allowUnauthenticated) {
                        // Allow unauthenticated access
                        return handler(req, context);
                    }

                    logger.warn({ requestId }, 'Unauthorized access attempt');
                    return NextResponse.json(
                        {
                            success: false,
                            error: {
                                code: 'E401',
                                message: 'Authentication required',
                            },
                            requestId,
                            timestamp: new Date(),
                        },
                        { status: 401 }
                    );
                }

                // Attach user to request
                (req as AugmentedRequest).user = {
                    id: session.user.id,
                    email: session.user.email,
                    role: session.user.role,
                };

                // Check role authorization
                if (config.roles && config.roles.length > 0) {
                    if (!config.roles.includes(session.user.role)) {
                        logger.warn({
                            requestId,
                            userId: session.user.id,
                            userRole: session.user.role,
                            requiredRoles: config.roles,
                        }, 'Forbidden access attempt');

                        return NextResponse.json(
                            {
                                success: false,
                                error: {
                                    code: 'E403',
                                    message: 'Insufficient permissions',
                                    details: {
                                        required: config.roles,
                                        actual: session.user.role,
                                    },
                                },
                                requestId,
                                timestamp: new Date(),
                            },
                            { status: 403 }
                        );
                    }
                }

                // Check 2FA requirement
                if (config.require2FA && session.user.twoFactorEnabled && !session.user.twoFactorVerified) {
                    logger.warn({
                        requestId,
                        userId: session.user.id,
                    }, '2FA verification required');

                    return NextResponse.json(
                        {
                            success: false,
                            error: {
                                code: 'E403',
                                message: '2FA verification required',
                            },
                            requestId,
                            timestamp: new Date(),
                        },
                        { status: 403 }
                    );
                }

                return handler(req, context);

            } catch (error) {
                logger.error({ requestId, error }, 'Auth middleware error');
                return NextResponse.json(
                    {
                        success: false,
                        error: {
                            code: 'E500',
                            message: 'Authentication error',
                        },
                        requestId,
                        timestamp: new Date(),
                    },
                    { status: 500 }
                );
            }
        };
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// RATE LIMITING MIDDLEWARE
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Default key generator for rate limiting.
 * Uses IP address or user ID if authenticated.
 */
function defaultKeyGenerator(req: NextRequest): string {
    const user = (req as AugmentedRequest).user;
    if (user) {
        return `user:${user.id}`;
    }

    const ip = req.headers.get('x-forwarded-for')
        || req.headers.get('x-real-ip')
        || 'unknown';

    return `ip:${ip}`;
}

/**
 * Rate limiting middleware using Redis sliding window.
 * Prevents abuse and protects system resources.
 */
export function withRateLimit(config: RateLimitConfig): Middleware {
    return (handler: RouteHandler) => {
        return async (req: NextRequest, context?: any) => {
            const requestId = (req as AugmentedRequest).requestId || 'unknown';
            const keyGenerator = config.keyGenerator || defaultKeyGenerator;
            const key = `${config.keyPrefix}:${keyGenerator(req)}`;

            try {
                // Use Redis for distributed rate limiting
                const now = Date.now();
                const windowStart = now - config.windowSeconds * 1000;

                // Add current request to sorted set
                const member = `${now}:${Math.random().toString(36).substr(2, 9)}`;

                // Remove old entries and add new one
                const pipeline = redis.pipeline();
                pipeline.zremrangebyscore(key, 0, windowStart);
                pipeline.zadd(key, now, member);
                pipeline.zcard(key);
                pipeline.expire(key, config.windowSeconds);

                const results = await pipeline.exec();
                const requestCount = results?.[2]?.[1] as number || 0;

                if (requestCount > config.maxRequests) {
                    // Get time until oldest request expires
                    const oldestRequest = await redis.zrange(key, 0, 0, 'WITHSCORES');
                    const oldestTime = parseInt(oldestRequest[1] || '0');
                    const retryAfter = Math.ceil((oldestTime + config.windowSeconds * 1000 - now) / 1000);

                    logger.warn({
                        requestId,
                        key,
                        requestCount,
                        maxRequests: config.maxRequests,
                    }, 'Rate limit exceeded');

                    return NextResponse.json(
                        {
                            success: false,
                            error: {
                                code: 'E429',
                                message: 'Rate limit exceeded',
                                details: {
                                    limit: config.maxRequests,
                                    window: config.windowSeconds,
                                    retryAfter,
                                },
                            },
                            requestId,
                            timestamp: new Date(),
                        },
                        {
                            status: 429,
                            headers: {
                                'Retry-After': String(retryAfter),
                                'X-RateLimit-Limit': String(config.maxRequests),
                                'X-RateLimit-Remaining': '0',
                                'X-RateLimit-Reset': String(Math.ceil(now / 1000) + config.windowSeconds),
                            },
                        }
                    );
                }

                // Execute handler
                const response = await handler(req, context);

                // Add rate limit headers
                response.headers.set('X-RateLimit-Limit', String(config.maxRequests));
                response.headers.set('X-RateLimit-Remaining', String(Math.max(0, config.maxRequests - requestCount)));
                response.headers.set('X-RateLimit-Reset', String(Math.ceil(now / 1000) + config.windowSeconds));

                return response;

            } catch (error) {
                logger.error({ requestId, error }, 'Rate limit middleware error');
                // Allow request through if rate limiting fails (fail-open)
                return handler(req, context);
            }
        };
    };
}

/**
 * Preset rate limit configurations.
 */
export const RateLimitPresets = {
    /** Standard API rate limit */
    standard: (): RateLimitConfig => ({
        windowSeconds: 60,
        maxRequests: 100,
        keyPrefix: 'rl:standard',
    }),

    /** Strict rate limit for sensitive operations */
    strict: (): RateLimitConfig => ({
        windowSeconds: 60,
        maxRequests: 10,
        keyPrefix: 'rl:strict',
    }),

    /** Relaxed rate limit for read operations */
    relaxed: (): RateLimitConfig => ({
        windowSeconds: 60,
        maxRequests: 300,
        keyPrefix: 'rl:relaxed',
    }),

    /** Burst rate limit for short windows */
    burst: (): RateLimitConfig => ({
        windowSeconds: 10,
        maxRequests: 50,
        keyPrefix: 'rl:burst',
    }),
};

// ═══════════════════════════════════════════════════════════════════════════
// LOGGING MIDDLEWARE
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Request/response logging middleware.
 * Captures all API interactions for audit and debugging.
 */
export function withLogging(): Middleware {
    return (handler: RouteHandler) => {
        return async (req: NextRequest, context?: any) => {
            const requestId = (req as AugmentedRequest).requestId || generateRequestId();
            const startTime = (req as AugmentedRequest).startTime || Date.now();

            // Log request
            const requestLog = {
                requestId,
                method: req.method,
                path: req.nextUrl.pathname,
                query: Object.fromEntries(req.nextUrl.searchParams),
                userAgent: req.headers.get('user-agent'),
                ip: req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip'),
                userId: (req as AugmentedRequest).user?.id,
                timestamp: new Date().toISOString(),
            };

            logger.info(requestLog, `→ ${req.method} ${req.nextUrl.pathname}`);

            try {
                // Execute handler
                const response = await handler(req, context);
                const duration = Date.now() - startTime;

                // Log response
                logger.info({
                    requestId,
                    status: response.status,
                    duration,
                    userId: (req as AugmentedRequest).user?.id,
                }, `← ${req.method} ${req.nextUrl.pathname} [${response.status}] ${duration}ms`);

                return response;

            } catch (error) {
                const duration = Date.now() - startTime;

                // Log error
                logger.error({
                    requestId,
                    error: error instanceof Error ? error.message : 'Unknown error',
                    stack: error instanceof Error ? error.stack : undefined,
                    duration,
                }, `✗ ${req.method} ${req.nextUrl.pathname} [ERROR] ${duration}ms`);

                throw error;
            }
        };
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// ERROR HANDLING MIDDLEWARE
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Global error handling middleware.
 * Catches all errors and returns consistent error responses.
 */
export function withErrorHandler(): Middleware {
    return (handler: RouteHandler) => {
        return async (req: NextRequest, context?: any) => {
            const requestId = (req as AugmentedRequest).requestId || generateRequestId();

            try {
                return await handler(req, context);

            } catch (error) {
                // Determine error type and appropriate response
                let statusCode = 500;
                let errorCode = 'E500';
                let message = 'Internal server error';
                let details: any = undefined;

                if (error instanceof z.ZodError) {
                    statusCode = 422;
                    errorCode = 'E422';
                    message = 'Validation failed';
                    details = error.flatten();
                } else if (error instanceof Error) {
                    message = error.message;

                    // Check for known error types
                    if (error.message.includes('Unauthorized')) {
                        statusCode = 401;
                        errorCode = 'E401';
                        message = 'Unauthorized';
                    } else if (error.message.includes('Forbidden')) {
                        statusCode = 403;
                        errorCode = 'E403';
                        message = 'Forbidden';
                    } else if (error.message.includes('Not found')) {
                        statusCode = 404;
                        errorCode = 'E404';
                        message = 'Not found';
                    } else if (error.message.includes('Conflict')) {
                        statusCode = 409;
                        errorCode = 'E409';
                        message = 'Conflict';
                    }
                }

                // Log error with stack in development
                if (process.env.NODE_ENV === 'development') {
                    logger.error({
                        requestId,
                        error: error instanceof Error ? error.message : error,
                        stack: error instanceof Error ? error.stack : undefined,
                    }, 'Request error');
                } else {
                    logger.error({
                        requestId,
                        errorCode,
                        message,
                    }, 'Request error');
                }

                return NextResponse.json(
                    {
                        success: false,
                        error: {
                            code: errorCode,
                            message,
                            ...(details && { details }),
                        },
                        requestId,
                        timestamp: new Date(),
                    },
                    { status: statusCode }
                );
            }
        };
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// VALIDATION MIDDLEWARE
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Request body validation middleware using Zod.
 */
export function withValidation<T extends z.ZodType>(
    schema: T,
    options: {
        /** Validate query params instead of body */
        validateQuery?: boolean;
        /** Validate path params */
        validateParams?: boolean;
    } = {}
): Middleware {
    return (handler: RouteHandler) => {
        return async (req: NextRequest, context?: any) => {
            const requestId = (req as AugmentedRequest).requestId || 'unknown';

            try {
                let data: unknown;

                if (options.validateQuery) {
                    // Validate query parameters
                    data = Object.fromEntries(req.nextUrl.searchParams);
                } else if (options.validateParams && context?.params) {
                    // Validate path parameters
                    data = context.params;
                } else {
                    // Validate request body
                    try {
                        data = await req.json();
                    } catch {
                        data = {};
                    }
                }

                // Validate against schema
                const result = schema.safeParse(data);

                if (!result.success) {
                    logger.warn({
                        requestId,
                        errors: result.error.flatten(),
                    }, 'Validation failed');

                    return NextResponse.json(
                        {
                            success: false,
                            error: {
                                code: 'E422',
                                message: 'Validation failed',
                                details: result.error.flatten(),
                            },
                            requestId,
                            timestamp: new Date(),
                        },
                        { status: 422 }
                    );
                }

                // Attach validated data to request
                (req as any).validatedData = result.data;

                return handler(req, context);

            } catch (error) {
                logger.error({ requestId, error }, 'Validation middleware error');
                return NextResponse.json(
                    {
                        success: false,
                        error: {
                            code: 'E400',
                            message: 'Invalid request',
                        },
                        requestId,
                        timestamp: new Date(),
                    },
                    { status: 400 }
                );
            }
        };
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// CORS MIDDLEWARE
// ═══════════════════════════════════════════════════════════════════════════

/**
 * CORS configuration.
 */
interface CorsConfig {
    /** Allowed origins */
    origins: string[];
    /** Allowed methods */
    methods?: string[];
    /** Allowed headers */
    headers?: string[];
    /** Allow credentials */
    credentials?: boolean;
    /** Max age for preflight cache */
    maxAge?: number;
}

/**
 * CORS middleware for cross-origin requests.
 */
export function withCors(config: CorsConfig): Middleware {
    return (handler: RouteHandler) => {
        return async (req: NextRequest, context?: any) => {
            const origin = req.headers.get('origin') || '*';
            const isAllowed = config.origins.includes('*') || config.origins.includes(origin);

            // Handle preflight request
            if (req.method === 'OPTIONS') {
                const response = new NextResponse(null, { status: 204 });

                if (isAllowed) {
                    response.headers.set('Access-Control-Allow-Origin', origin);
                    response.headers.set('Access-Control-Allow-Methods', (config.methods || ['GET', 'POST', 'PUT', 'DELETE']).join(', '));
                    response.headers.set('Access-Control-Allow-Headers', (config.headers || ['Content-Type', 'Authorization']).join(', '));

                    if (config.credentials) {
                        response.headers.set('Access-Control-Allow-Credentials', 'true');
                    }

                    if (config.maxAge) {
                        response.headers.set('Access-Control-Max-Age', String(config.maxAge));
                    }
                }

                return response;
            }

            // Execute handler
            const response = await handler(req, context);

            // Add CORS headers to response
            if (isAllowed) {
                response.headers.set('Access-Control-Allow-Origin', origin);

                if (config.credentials) {
                    response.headers.set('Access-Control-Allow-Credentials', 'true');
                }
            }

            return response;
        };
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// SECURITY HEADERS MIDDLEWARE
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Security headers middleware.
 * Adds standard security headers to all responses.
 */
export function withSecurityHeaders(): Middleware {
    return (handler: RouteHandler) => {
        return async (req: NextRequest, context?: any) => {
            const response = await handler(req, context);

            // Security headers
            response.headers.set('X-Content-Type-Options', 'nosniff');
            response.headers.set('X-Frame-Options', 'DENY');
            response.headers.set('X-XSS-Protection', '1; mode=block');
            response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
            response.headers.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');

            // Content Security Policy
            if (process.env.NODE_ENV === 'production') {
                response.headers.set(
                    'Content-Security-Policy',
                    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https:;"
                );
            }

            return response;
        };
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// MAINTENANCE MODE MIDDLEWARE
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Maintenance mode middleware.
 * Blocks all requests when maintenance mode is active.
 */
export function withMaintenanceMode(): Middleware {
    return (handler: RouteHandler) => {
        return async (req: NextRequest, context?: any) => {
            const requestId = (req as AugmentedRequest).requestId || 'unknown';

            try {
                const maintenanceData = await redis.get('system:maintenance');

                if (maintenanceData) {
                    const maintenance = JSON.parse(maintenanceData);
                    const user = (req as AugmentedRequest).user;

                    // Allow admins during maintenance
                    if (user?.role === 'ADMIN') {
                        return handler(req, context);
                    }

                    logger.info({ requestId }, 'Request blocked: maintenance mode');

                    return NextResponse.json(
                        {
                            success: false,
                            error: {
                                code: 'E503',
                                message: 'System under maintenance',
                                details: {
                                    message: maintenance.message,
                                    estimatedDuration: maintenance.estimatedDuration,
                                },
                            },
                            requestId,
                            timestamp: new Date(),
                        },
                        {
                            status: 503,
                            headers: {
                                'Retry-After': String(maintenance.estimatedDuration || 300),
                            },
                        }
                    );
                }

                return handler(req, context);

            } catch (error) {
                // Allow request if Redis check fails
                return handler(req, context);
            }
        };
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// IP WHITELIST MIDDLEWARE
// ═══════════════════════════════════════════════════════════════════════════

/**
 * IP whitelist middleware.
 * Restricts access to specific IP addresses.
 */
export function withIpWhitelist(allowedIps: string[]): Middleware {
    return (handler: RouteHandler) => {
        return async (req: NextRequest, context?: any) => {
            const requestId = (req as AugmentedRequest).requestId || 'unknown';
            const ip = req.headers.get('x-forwarded-for')
                || req.headers.get('x-real-ip')
                || 'unknown';

            // Extract first IP if comma-separated
            const clientIp = ip.split(',')[0].trim();

            if (!allowedIps.includes(clientIp) && !allowedIps.includes('*')) {
                logger.warn({
                    requestId,
                    ip: clientIp,
                    allowedIps,
                }, 'IP not whitelisted');

                return NextResponse.json(
                    {
                        success: false,
                        error: {
                            code: 'E403',
                            message: 'Access denied',
                        },
                        requestId,
                        timestamp: new Date(),
                    },
                    { status: 403 }
                );
            }

            return handler(req, context);
        };
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// PRESET MIDDLEWARE COMBINATIONS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Standard API middleware stack.
 * Includes error handling, logging, request ID, and rate limiting.
 */
export function withStandardApi(): Middleware {
    return compose(
        withErrorHandler(),
        withLogging(),
        withRateLimit(RateLimitPresets.standard()),
        withRequestId()
    );
}

/**
 * Protected API middleware stack.
 * Includes authentication with standard protections.
 */
export function withProtectedApi(authConfig: AuthConfig = {}): Middleware {
    return compose(
        withErrorHandler(),
        withLogging(),
        withAuth(authConfig),
        withRateLimit(RateLimitPresets.standard()),
        withRequestId()
    );
}

/**
 * Admin API middleware stack.
 * Strict rate limiting and admin-only access.
 */
export function withAdminApi(): Middleware {
    return compose(
        withErrorHandler(),
        withLogging(),
        withAuth({ roles: ['ADMIN'] }),
        withRateLimit(RateLimitPresets.strict()),
        withRequestId()
    );
}

/**
 * Public API middleware stack.
 * For public endpoints with relaxed rate limiting.
 */
export function withPublicApi(): Middleware {
    return compose(
        withErrorHandler(),
        withLogging(),
        withRateLimit(RateLimitPresets.relaxed()),
        withRequestId(),
        withCors({
            origins: ['*'],
            methods: ['GET', 'POST'],
            headers: ['Content-Type', 'Authorization'],
            maxAge: 3600,
        })
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════

export {
    compose,
    withRequestId,
    withAuth,
    withRateLimit,
    withLogging,
    withErrorHandler,
    withValidation,
    withCors,
    withSecurityHeaders,
    withMaintenanceMode,
    withIpWhitelist,
    withStandardApi,
    withProtectedApi,
    withAdminApi,
    withPublicApi,
    RateLimitPresets,
};

export type {
    Middleware,
    RouteHandler,
    AugmentedRequest,
    RateLimitConfig,
    AuthConfig,
    CorsConfig,
};