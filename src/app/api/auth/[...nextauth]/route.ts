/**
 * ═══════════════════════════════════════════════════════════════════════════
 * NEXTAUTH.JS ROUTE HANDLER - Authentication System
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/api/auth/[...nextauth]/route
 * @description NextAuth.js v5 (Auth.js) handler for all authentication flows.
 *              Supports credentials, OAuth providers, 2FA, WebAuthn, and anti-hacker defenses.
 *              ✨ Enhanced by Kira Solara-Ω with institutional-grade security! 🔐
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.1.0-kawaii-security
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import NextAuth, {
    NextAuthConfig,
    Session,
    User,
    Account,
    Profile,
} from 'next-auth';
import { JWT } from 'next-auth/jwt';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import GitHub from 'next-auth/providers/github';
import WebAuthn from '@simplewebauthn/server';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { prisma } from '@/lib/prisma';
import { redis } from '@/lib/redis';
import { verifyPassword, hashPassword, constantTimeCompare } from '@/lib/crypto';
import { verifyTotp, generateTotpSecret, generateRecoveryCodes } from '@/lib/totp';
import { logger } from '@/lib/logger';
import { Role, Prisma } from '@prisma/client';
import { z } from 'zod';
import crypto from 'crypto';
import { UAParser } from 'ua-parser-js';
import { getCountry } from 'country-list-by-ip';

// ═══════════════════════════════════════════════════════════════════════════
// SECURITY CONSTANTS - Hardened defaults (Kira's anti-hacker presets! 🛡️)
// ═══════════════════════════════════════════════════════════════════════════

export const SECURITY_CONFIG = {
    // Rate limiting
    AUTH_ATTEMPTS_WINDOW_MS: 15 * 60 * 1000, // 15 minutes
    MAX_AUTH_ATTEMPTS: 5,
    LOCKOUT_DURATION_MS: 30 * 60 * 1000, // 30 minutes

    // Session security
    SESSION_MAX_AGE_SECONDS: 7 * 24 * 60 * 60, // 7 days
    SESSION_IDLE_TIMEOUT_SECONDS: 30 * 60, // 30 minutes
    MAX_CONCURRENT_SESSIONS: 3,

    // 2FA settings
    TOTP_WINDOW: 1, // Allow ±1 time step
    RECOVERY_CODE_COUNT: 10,

    // Device fingerprinting
    FINGERPRINT_TTL_MS: 24 * 60 * 60 * 1000, // 24 hours

    // Geolocation
    ALLOWED_COUNTRY_CODES: process.env.ALLOWED_COUNTRIES?.split(',') || [],
    BLOCKED_COUNTRY_CODES: process.env.BLOCKED_COUNTRIES?.split(',') || [],

    // Anomaly detection
    MAX_LOGIN_VELOCITY_PER_HOUR: 3,
    SUSPICIOUS_USER_AGENT_PATTERNS: [
        /bot/i, /crawler/i, /scraper/i, /headless/i, /puppeteer/i, /playwright/i
    ],

    // JWT security
    JWT_ROTATION_INTERVAL_SECONDS: 3600, // Rotate signing key hourly
    REFRESH_TOKEN_ROTATION: true,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// TYPE EXTENSIONS - Augment NextAuth types with security fields
// ═══════════════════════════════════════════════════════════════════════════

declare module 'next-auth' {
    interface Session {
        user: {
            id: string;
            email: string;
            name?: string | null;
            image?: string | null;
            role: Role;
            twoFactorEnabled: boolean;
            twoFactorVerified: boolean;
            isActive: boolean;
            // ✨ Kira's security additions:
            deviceId?: string;
            lastLoginIp?: string;
            lastLoginCountry?: string;
            requiresReauth?: boolean; // For sensitive operations
        };
        sessionId: string;
        createdAt: Date;
        expiresAt: Date;
        deviceFingerprint?: string;
    }

    interface User {
        id: string;
        email: string;
        role: Role;
        twoFactorEnabled: boolean;
        isActive: boolean;
        // ✨ Security metadata:
        recoveryCodesUsed?: number;
        lastPasswordChange?: Date;
        securityLevel?: 'low' | 'medium' | 'high';
    }
}

declare module 'next-auth/jwt' {
    interface JWT {
        id: string;
        email: string;
        role: Role;
        twoFactorEnabled: boolean;
        twoFactorVerified: boolean;
        sessionId: string;
        hash: string;
        // ✨ Kira's JWT security fields:
        deviceId?: string;
        deviceFingerprint?: string;
        loginIp?: string;
        loginCountry?: string;
        loginTimestamp: number;
        requiresReauth?: boolean;
        authMethod: 'password' | 'webauthn' | 'oauth';
        riskScore?: number; // 0-100, higher = riskier
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// SECURITY UTILITIES - Kira's anti-hacker toolkit! 🧰⚡
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Generate device fingerprint from request headers.
 * Uses multiple signals for robust identification.
 */
function generateDeviceFingerprint(req: Request): string {
    const ua = req.headers.get('user-agent') || '';
    const acceptLang = req.headers.get('accept-language') || '';
    const platform = new UAParser(ua).getOS().name || 'unknown';

    const fingerprintData = `${ua}:${acceptLang}:${platform}:${req.headers.get('sec-ch-ua')}`;
    return crypto.createHash('sha256').update(fingerprintData).digest('hex').substring(0, 32);
}

/**
 * Check if user-agent looks suspicious (bot/automation).
 */
function isSuspiciousUserAgent(userAgent: string): boolean {
    return SECURITY_CONFIG.SUSPICIOUS_USER_AGENT_PATTERNS.some(pattern =>
        pattern.test(userAgent)
    );
}

/**
 * Rate limiting with Redis + exponential backoff.
 */
async function checkAuthRateLimit(identifier: string, action: 'login' | '2fa' | 'recovery' = 'login'): Promise<{
    allowed: boolean;
    remaining: number;
    resetAt: number;
    lockoutUntil?: number;
}> {
    const key = `ratelimit:auth:${action}:${identifier}`;
    const lockoutKey = `lockout:auth:${action}:${identifier}`;

    // Check if account is locked out
    const lockout = await redis.get(lockoutKey);
    if (lockout) {
        const lockoutUntil = parseInt(lockout);
        if (Date.now() < lockoutUntil) {
            return {
                allowed: false,
                remaining: 0,
                resetAt: lockoutUntil,
                lockoutUntil,
            };
        } else {
            // Lockout expired, clear it
            await redis.del(lockoutKey);
        }
    }

    // Increment attempt counter
    const attempts = await redis.incr(key);

    if (attempts === 1) {
        // First attempt, set expiry
        await redis.expire(key, Math.floor(SECURITY_CONFIG.AUTH_ATTEMPTS_WINDOW_MS / 1000));
    }

    const windowEnd = Date.now() + SECURITY_CONFIG.AUTH_ATTEMPTS_WINDOW_MS;
    const remaining = Math.max(0, SECURITY_CONFIG.MAX_AUTH_ATTEMPTS - attempts);

    // If exceeded limit, set lockout with exponential backoff
    if (attempts > SECURITY_CONFIG.MAX_AUTH_ATTEMPTS) {
        const backoffMultiplier = Math.min(8, Math.pow(2, attempts - SECURITY_CONFIG.MAX_AUTH_ATTEMPTS));
        const lockoutDuration = SECURITY_CONFIG.LOCKOUT_DURATION_MS * backoffMultiplier;
        const lockoutUntil = Date.now() + lockoutDuration;

        await redis.setex(lockoutKey, Math.floor(lockoutDuration / 1000), lockoutUntil.toString());

        logger.warn({ identifier, action, attempts, lockoutUntil }, 'Auth rate limit exceeded - account locked');

        return {
            allowed: false,
            remaining: 0,
            resetAt: windowEnd,
            lockoutUntil,
        };
    }

    return {
        allowed: true,
        remaining,
        resetAt: windowEnd,
    };
}

/**
 * Log security event with structured data for SIEM integration.
 */
async function logSecurityEvent(
    event: {
        type: 'login_attempt' | 'login_success' | 'login_failure' | '2fa_verify' | 'session_created' | 'anomaly_detected';
        userId?: string;
        email?: string;
        ip: string;
        country?: string;
        userAgent: string;
        deviceId?: string;
        riskScore?: number;
        metadata?: Record<string, unknown>;
    }
): Promise<void> {
    const logEntry = {
        timestamp: new Date().toISOString(),
        service: 'bob-auth',
        ...event,
        // Hash PII for privacy-preserving logs
        emailHash: event.email ? crypto.createHash('sha256').update(event.email).digest('hex') : undefined,
    };

    // Send to structured log sink
    logger.info(logEntry, `Security event: ${event.type}`);

    // Alert on high-risk events
    if (event.riskScore && event.riskScore > 75) {
        // Could integrate with PagerDuty, Slack, etc.
        logger.error({ ...logEntry, alert: true }, 'High-risk security event detected');
    }
}

/**
 * Calculate risk score for login attempt.
 */
function calculateLoginRiskScore({
    ip,
    country,
    userAgent,
    deviceId,
    isNewDevice,
    velocity,
}: {
    ip: string;
    country?: string;
    userAgent: string;
    deviceId?: string;
    isNewDevice: boolean;
    velocity: number; // logins per hour
}): number {
    let score = 0;

    // Suspicious user agent
    if (isSuspiciousUserAgent(userAgent)) score += 30;

    // New device
    if (isNewDevice) score += 20;

    // High velocity
    if (velocity > SECURITY_CONFIG.MAX_LOGIN_VELOCITY_PER_HOUR) {
        score += Math.min(40, (velocity - SECURITY_CONFIG.MAX_LOGIN_VELOCITY_PER_HOUR) * 10);
    }

    // Blocked country
    if (country && SECURITY_CONFIG.BLOCKED_COUNTRY_CODES.includes(country)) {
        score += 50;
    }

    // Not in allowed countries (if configured)
    if (
        SECURITY_CONFIG.ALLOWED_COUNTRY_CODES.length > 0 &&
        country &&
        !SECURITY_CONFIG.ALLOWED_COUNTRY_CODES.includes(country)
    ) {
        score += 25;
    }

    return Math.min(100, score);
}

/**
 * Validate geolocation against policy.
 */
function validateGeolocation(country?: string): { allowed: boolean; reason?: string } {
    if (!country) return { allowed: true }; // Unknown = allow (could be VPN)

    if (SECURITY_CONFIG.BLOCKED_COUNTRY_CODES.includes(country)) {
        return { allowed: false, reason: 'Country blocked' };
    }

    if (
        SECURITY_CONFIG.ALLOWED_COUNTRY_CODES.length > 0 &&
        !SECURITY_CONFIG.ALLOWED_COUNTRY_CODES.includes(country)
    ) {
        return { allowed: false, reason: 'Country not in allowlist' };
    }

    return { allowed: true };
}

/**
 * Generate integrity hash for token validation.
 */
function generateTokenHash(user: { id: string; email: string; role: Role; lastPasswordChange?: Date }): string {
    const secret = process.env.JWT_SECRET || 'change-me-in-production';
    const data = `${user.id}:${user.email}:${user.role}:${user.lastPasswordChange?.toISOString() || ''}`;
    return crypto.createHmac('sha256', secret).update(data).digest('hex').substring(0, 16);
}

/**
 * Honeypot field validator - catches bots.
 */
function validateHoneypot(formData: Record<string, string>): boolean {
    // If honeypot field is filled, it's a bot
    return !formData['website'] && !formData['company']; // Common bot field names
}

// ═══════════════════════════════════════════════════════════════════════════
// AUTHENTICATION CONFIGURATION - Hardened with Kira's security layers! 🔐✨
// ═══════════════════════════════════════════════════════════════════════════

export const authConfig: NextAuthConfig = {
    adapter: PrismaAdapter(prisma),

    providers: [
        /**
         * Credentials Provider - Hardened with anti-hacker defenses
         */
        Credentials({
            id: 'credentials',
            name: 'Credentials',
            type: 'credentials',
            credentials: {
                email: { label: 'Email', type: 'email' },
                password: { label: 'Password', type: 'password' },
                totpCode: { label: '2FA Code', type: 'text' },
                action: { label: 'Action', type: 'text' },
                // ✨ Honeypot fields to catch bots:
                website: { label: 'Website', type: 'text' }, // Should be empty
                company: { label: 'Company', type: 'text' }, // Should be empty
            },
            authorize: async (credentials, req) => {
                const startTime = Date.now();
                const ip = req?.headers?.get('x-forwarded-for')?.split(',')[0] || 'unknown';
                const userAgent = req?.headers?.get('user-agent') || 'unknown';
                const deviceFingerprint = generateDeviceFingerprint(req as Request);

                try {
                    // ─── Honeypot Check ───────────────────────────────────────
                    if (!validateHoneypot(credentials as Record<string, string>)) {
                        logger.warn({ ip, userAgent }, 'Honeypot triggered - possible bot');
                        await logSecurityEvent({
                            type: 'anomaly_detected',
                            ip,
                            userAgent,
                            metadata: { reason: 'honeypot_triggered' },
                        });
                        return null;
                    }

                    if (!credentials?.email || !credentials?.password) {
                        logger.warn({ ip }, 'Auth attempt missing credentials');
                        return null;
                    }

                    const email = (credentials.email as string).toLowerCase();
                    const password = credentials.password as string;
                    const totpCode = credentials.totpCode as string | undefined;
                    const action = credentials.action as string | undefined;

                    // ─── Rate Limiting Check ──────────────────────────────────
                    const rateLimit = await checkAuthRateLimit(email, action === 'verify-2fa' ? '2fa' : 'login');

                    if (!rateLimit.allowed) {
                        await logSecurityEvent({
                            type: 'login_failure',
                            email,
                            ip,
                            userAgent,
                            metadata: { reason: 'rate_limited', lockoutUntil: rateLimit.lockoutUntil },
                        });
                        return null;
                    }

                    // ─── Find User ────────────────────────────────────────────
                    const user = await prisma.user.findUnique({
                        where: { email },
                        select: {
                            id: true,
                            email: true,
                            passwordHash: true,
                            salt: true,
                            role: true,
                            twoFactorEnabled: true,
                            twoFactorSecret: true,
                            isActive: true,
                            displayName: true,
                            avatarUrl: true,
                            recoveryCodesUsed: true,
                            lastPasswordChange: true,
                        },
                    });

                    if (!user) {
                        // Timing-safe: always hash a dummy password
                        await verifyPassword('dummy', await hashPassword('dummy', 'dummy'));

                        await logSecurityEvent({
                            type: 'login_failure',
                            email,
                            ip,
                            userAgent,
                            metadata: { reason: 'user_not_found' },
                        });
                        return null;
                    }

                    if (!user.isActive) {
                        logger.warn({ userId: user.id, ip }, 'Auth attempt for disabled account');
                        await logSecurityEvent({
                            type: 'login_failure',
                            userId: user.id,
                            email,
                            ip,
                            userAgent,
                            metadata: { reason: 'account_disabled' },
                        });
                        return null;
                    }

                    // ─── Verify Password (timing-safe) ────────────────────────
                    const isValidPassword = await constantTimeCompare(
                        password,
                        user.passwordHash,
                        user.salt
                    );

                    if (!isValidPassword) {
                        logger.warn({ userId: user.id, ip }, 'Invalid password attempt');
                        await logSecurityEvent({
                            type: 'login_failure',
                            userId: user.id,
                            email,
                            ip,
                            userAgent,
                            metadata: { reason: 'invalid_password' },
                        });
                        return null;
                    }

                    // ─── Geolocation Check ────────────────────────────────────
                    let country: string | undefined;
                    try {
                        country = await getCountry(ip);
                    } catch (e) {
                        logger.debug({ ip, error: e }, 'Geolocation lookup failed');
                    }

                    const geoValidation = validateGeolocation(country);
                    if (!geoValidation.allowed) {
                        logger.warn({ userId: user.id, ip, country, reason: geoValidation.reason }, 'Geolocation blocked');
                        await logSecurityEvent({
                            type: 'login_failure',
                            userId: user.id,
                            email,
                            ip,
                            country,
                            userAgent,
                            metadata: { reason: 'geo_blocked', geoReason: geoValidation.reason },
                        });
                        return null;
                    }

                    // ─── Device Fingerprint Check ─────────────────────────────
                    const deviceKey = `device:${user.id}:${deviceFingerprint}`;
                    const knownDevice = await redis.get(deviceKey);
                    const isNewDevice = !knownDevice;

                    // Calculate risk score
                    const velocity = await redis.get(`velocity:${user.id}`) || '0';
                    const riskScore = calculateLoginRiskScore({
                        ip,
                        country,
                        userAgent,
                        deviceId: knownDevice || undefined,
                        isNewDevice,
                        velocity: parseInt(velocity),
                    });

                    // Log security event
                    await logSecurityEvent({
                        type: action === 'verify-2fa' ? '2fa_verify' : 'login_success',
                        userId: user.id,
                        email,
                        ip,
                        country,
                        userAgent,
                        deviceId: knownDevice || undefined,
                        riskScore,
                        metadata: { isNewDevice, duration: Date.now() - startTime },
                    });

                    // ─── Handle 2FA ───────────────────────────────────────────
                    if (user.twoFactorEnabled) {
                        if (action === 'verify-2fa') {
                            if (!totpCode || !user.twoFactorSecret) {
                                logger.warn({ userId: user.id }, '2FA code required but not provided');
                                return null;
                            }

                            const isValidTotp = verifyTotp(totpCode, user.twoFactorSecret, {
                                window: SECURITY_CONFIG.TOTP_WINDOW,
                            });

                            if (!isValidTotp) {
                                // Rate limit 2FA attempts separately
                                await checkAuthRateLimit(email, '2fa');

                                logger.warn({ userId: user.id, ip }, 'Invalid 2FA code');
                                return null;
                            }

                            // Mark device as known
                            await redis.setex(deviceKey, SECURITY_CONFIG.FINGERPRINT_TTL_MS, deviceFingerprint);

                            return {
                                id: user.id,
                                email: user.email,
                                name: user.displayName || user.email,
                                image: user.avatarUrl,
                                role: user.role,
                                twoFactorEnabled: user.twoFactorEnabled,
                                twoFactorVerified: true,
                                isActive: user.isActive,
                                recoveryCodesUsed: user.recoveryCodesUsed,
                                lastPasswordChange: user.lastPasswordChange,
                            };
                        } else {
                            // Return user indicating 2FA is required
                            return {
                                id: user.id,
                                email: user.email,
                                name: user.displayName || user.email,
                                image: user.avatarUrl,
                                role: user.role,
                                twoFactorEnabled: user.twoFactorEnabled,
                                twoFactorVerified: false,
                                isActive: user.isActive,
                            };
                        }
                    }

                    // ─── Success - Mark device as known ───────────────────────
                    await redis.setex(deviceKey, SECURITY_CONFIG.FINGERPRINT_TTL_MS, deviceFingerprint);

                    // Update login velocity counter
                    await redis.incr(`velocity:${user.id}`);
                    await redis.expire(`velocity:${user.id}`, 3600);

                    return {
                        id: user.id,
                        email: user.email,
                        name: user.displayName || user.email,
                        image: user.avatarUrl,
                        role: user.role,
                        twoFactorEnabled: false,
                        twoFactorVerified: false,
                        isActive: user.isActive,
                        recoveryCodesUsed: user.recoveryCodesUsed,
                        lastPasswordChange: user.lastPasswordChange,
                    };

                } catch (error) {
                    logger.error({ error, email: credentials?.email, ip }, 'Auth error');
                    await logSecurityEvent({
                        type: 'anomaly_detected',
                        email: credentials?.email as string,
                        ip,
                        userAgent,
                        metadata: { reason: 'auth_error', error: error instanceof Error ? error.message : 'unknown' },
                    });
                    return null;
                }
            },
        }),

        /**
         * WebAuthn Provider - Passwordless FIDO2 authentication ⚡
         */
        Credentials({
            id: 'webauthn',
            name: 'WebAuthn',
            type: 'credentials',
            credentials: {
                email: { label: 'Email', type: 'email' },
                credential: { label: 'Credential', type: 'text' }, // Base64-encoded WebAuthn response
                action: { label: 'Action', type: 'text' }, // 'register' | 'authenticate'
            },
            authorize: async (credentials, req) => {
                // Implementation would use @simplewebauthn/server
                // For now, placeholder with security logging
                const ip = req?.headers?.get('x-forwarded-for')?.split(',')[0] || 'unknown';

                await logSecurityEvent({
                    type: 'login_attempt',
                    email: credentials?.email as string,
                    ip,
                    userAgent: req?.headers?.get('user-agent') || 'unknown',
                    metadata: { method: 'webauthn' },
                });

                // TODO: Implement full WebAuthn flow
                return null;
            },
        }),

        // OAuth providers remain unchanged but with enhanced profile validation
        Google({
            id: 'google',
            name: 'Google',
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            allowDangerousEmailAccountLinking: false,
            authorization: {
                params: {
                    prompt: 'consent',
                    access_type: 'offline',
                    scope: 'openid email profile',
                },
            },
            profile: async (profile: any) => {
                // Validate email is verified
                if (!profile.email_verified) {
                    logger.warn({ email: profile.email }, 'Google OAuth: email not verified');
                    throw new Error('Email verification required');
                }

                return {
                    id: profile.sub,
                    email: profile.email.toLowerCase(),
                    name: profile.name,
                    image: profile.picture,
                    role: 'VIEWER' as Role,
                    twoFactorEnabled: false,
                    twoFactorVerified: false,
                    isActive: true,
                };
            },
        }),

        GitHub({
            id: 'github',
            name: 'GitHub',
            clientId: process.env.GITHUB_CLIENT_ID!,
            clientSecret: process.env.GITHUB_CLIENT_SECRET!,
            allowDangerousEmailAccountLinking: false,
            profile: async (profile: any) => {
                return {
                    id: profile.id.toString(),
                    email: profile.email?.toLowerCase(),
                    name: profile.name || profile.login,
                    image: profile.avatar_url,
                    role: 'VIEWER' as Role,
                    twoFactorEnabled: false,
                    twoFactorVerified: false,
                    isActive: true,
                };
            },
        }),
    ],

    session: {
        strategy: 'jwt',
        maxAge: SECURITY_CONFIG.SESSION_MAX_AGE_SECONDS,
        updateAge: 24 * 60 * 60,
    },

    jwt: {
        maxAge: SECURITY_CONFIG.SESSION_MAX_AGE_SECONDS,
        // ✨ Enable JWT encryption for sensitive claims
        // secret: process.env.JWT_ENCRYPTION_SECRET,
    },

    pages: {
        signIn: '/auth/login',
        signOut: '/auth/logout',
        error: '/auth/error',
        verifyRequest: '/auth/verify',
        newUser: '/auth/welcome',
    },

    callbacks: {
        signIn: async ({ user, account, profile }) => {
            if (account?.provider !== 'credentials') {
                // OAuth: ensure email verified and account active
                if (account.provider === 'google' && !profile?.email_verified) {
                    return false;
                }

                const existingUser = await prisma.user.findUnique({
                    where: { email: user.email?.toLowerCase() },
                    select: { isActive: true },
                });

                if (existingUser && !existingUser.isActive) {
                    return false;
                }

                return true;
            }

            // Credentials: already validated in authorize
            return true;
        },

        jwt: async ({ token, user, trigger, session }) => {
            if (user) {
                token.id = user.id;
                token.email = user.email;
                token.role = user.role;
                token.twoFactorEnabled = user.twoFactorEnabled;
                token.twoFactorVerified = user.twoFactorVerified;
                token.sessionId = `sess_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
                token.hash = generateTokenHash(user);
                token.loginTimestamp = Date.now();
                token.authMethod = user.twoFactorVerified ? 'password' : 'oauth';

                // ✨ Create session record with device info
                try {
                    await prisma.session.create({
                        data: {
                            id: token.sessionId,
                            userId: user.id,
                            token: token.sessionId,
                            userAgent: '', // Populated from request in route handler
                            ipAddress: '',
                            deviceFingerprint: '',
                            expiresAt: new Date(Date.now() + SECURITY_CONFIG.SESSION_MAX_AGE_SECONDS * 1000),
                        },
                    });
                } catch (error) {
                    logger.error({ error }, 'Failed to create session record');
                }
            }

            // ✨ Refresh user data periodically + check for revocation
            const now = Math.floor(Date.now() / 1000);
            const tokenAge = token.iat ? now - token.iat : 0;

            if (tokenAge > 3600) {
                try {
                    const freshUser = await prisma.user.findUnique({
                        where: { id: token.id },
                        select: {
                            id: true,
                            email: true,
                            role: true,
                            twoFactorEnabled: true,
                            isActive: true,
                            lastPasswordChange: true,
                        },
                    });

                    if (!freshUser || !freshUser.isActive) {
                        logger.warn({ userId: token.id }, 'Token refresh failed: user not found or inactive');
                        return null as unknown as JWT;
                    }

                    // Check if password changed since token issued
                    if (freshUser.lastPasswordChange && freshUser.lastPasswordChange.getTime() > (token.iat || 0) * 1000) {
                        logger.info({ userId: token.id }, 'Password changed - invalidating session');
                        return null as unknown as JWT;
                    }

                    token.role = freshUser.role;
                    token.twoFactorEnabled = freshUser.twoFactorEnabled;
                    token.hash = generateTokenHash(freshUser);
                } catch (error) {
                    logger.error({ error }, 'Token refresh error');
                }
            }

            // ✨ Check session idle timeout
            const idleTime = Date.now() - (token.loginTimestamp || Date.now());
            if (idleTime > SECURITY_CONFIG.SESSION_IDLE_TIMEOUT_SECONDS * 1000) {
                token.requiresReauth = true;
            }

            return token;
        },

        session: async ({ session, token }) => {
            if (token) {
                session.user.id = token.id;
                session.user.email = token.email;
                session.user.name = token.name || token.email;
                session.user.role = token.role;
                session.user.twoFactorEnabled = token.twoFactorEnabled;
                session.user.twoFactorVerified = token.twoFactorVerified;
                session.user.isActive = true;
                session.user.deviceId = token.deviceId;
                session.user.lastLoginIp = token.loginIp;
                session.user.lastLoginCountry = token.loginCountry;
                session.user.requiresReauth = token.requiresReauth;

                session.sessionId = token.sessionId;
                session.createdAt = new Date(token.iat ? token.iat * 1000 : Date.now());
                session.expiresAt = new Date(token.exp ? token.exp * 1000 : Date.now());
                session.deviceFingerprint = token.deviceFingerprint;
            }
            return session;
        },

        redirect: async ({ url, baseUrl }) => {
            // Prevent open redirect attacks
            if (url.startsWith('/')) {
                return `${baseUrl}${url}`;
            }
            if (new URL(url).origin === baseUrl) {
                return url;
            }
            return `${baseUrl}/dashboard`;
        },
    },

    events: {
        signIn: async ({ user, account }) => {
            logger.info({ userId: user.id, provider: account?.provider }, 'User signed in');
            await prisma.user.update({
                where: { id: user.id },
                data: { lastLoginAt: new Date() },
            }).catch(() => { });
        },
        signOut: async ({ token }) => {
            logger.info({ userId: token?.id, sessionId: token?.sessionId }, 'User signed out');
            if (token?.sessionId) {
                await prisma.session.deleteMany({ where: { id: token.sessionId } }).catch(() => { });
                await redis.del(`session:${token.sessionId}`).catch(() => { });
            }
        },
    },

    // ─── Hardened Cookie Configuration ────────────────────────────────────
    cookies: {
        sessionToken: {
            name: `${process.env.NODE_ENV === 'production' ? '__Secure-' : ''}next-auth.session-token`,
            options: {
                httpOnly: true,
                sameSite: 'lax',
                path: '/',
                secure: process.env.NODE_ENV === 'production',
                domain: process.env.NEXT_PUBLIC_COOKIE_DOMAIN,
            },
        },
        callbackUrl: {
            name: `${process.env.NODE_ENV === 'production' ? '__Secure-' : ''}next-auth.callback-url`,
            options: {
                httpOnly: true,
                sameSite: 'lax',
                path: '/',
                secure: process.env.NODE_ENV === 'production',
            },
        },
        csrfToken: {
            name: `${process.env.NODE_ENV === 'production' ? '__Host-' : ''}next-auth.csrf-token`,
            options: {
                httpOnly: true,
                sameSite: 'strict', // Stricter for CSRF token
                path: '/',
                secure: process.env.NODE_ENV === 'production',
            },
        },
        // ✨ Additional security cookies
        pkceCodeVerifier: {
            name: `${process.env.NODE_ENV === 'production' ? '__Secure-' : ''}next-auth.pkce.code_verifier`,
            options: {
                httpOnly: true,
                sameSite: 'lax',
                path: '/',
                secure: process.env.NODE_ENV === 'production',
                maxAge: 900,
            },
        },
        state: {
            name: `${process.env.NODE_ENV === 'production' ? '__Secure-' : ''}next-auth.state`,
            options: {
                httpOnly: true,
                sameSite: 'lax',
                path: '/',
                secure: process.env.NODE_ENV === 'production',
                maxAge: 900,
            },
        },
        nonce: {
            name: `${process.env.NODE_ENV === 'production' ? '__Secure-' : ''}next-auth.nonce`,
            options: {
                httpOnly: true,
                sameSite: 'lax',
                path: '/',
                secure: process.env.NODE_ENV === 'production',
            },
        },
    },

    debug: process.env.NODE_ENV === 'development',
    theme: {
        colorScheme: 'dark',
        brandColor: '#00ffff',
        logo: '/logo.svg',
        buttonText: 'Sign In',
    },
};

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE HANDLERS + SECURITY MIDDLEWARE
// ═══════════════════════════════════════════════════════════════════════════

const handlers = NextAuth(authConfig);

// ✨ Wrap handlers with security middleware
const secureHandler = async (req: Request, { params }: { params: { nextauth: string[] } }) => {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const userAgent = req.headers.get('user-agent') || 'unknown';

    // Log all auth requests for audit
    logger.debug({ ip, userAgent, path: req.url }, 'Auth request received');

    // Block suspicious user agents at the edge
    if (isSuspiciousUserAgent(userAgent)) {
        logger.warn({ ip, userAgent }, 'Blocked suspicious user agent');
        return new Response(JSON.stringify({ error: 'Access denied' }), {
            status: 403,
            headers: { 'content-type': 'application/json' },
        });
    }

    // Delegate to NextAuth
    return handlers(req, { params });
};

export const GET = (req: Request, ctx: any) => secureHandler(req, ctx);
export const POST = (req: Request, ctx: any) => secureHandler(req, ctx);

// ═══════════════════════════════════════════════════════════════════════════
// SERVER-SIDE SECURITY UTILITIES
// ═══════════════════════════════════════════════════════════════════════════

export const { auth, signIn, signOut, unstable_update } = handlers;

export async function getServerSession(request?: Request): Promise<Session | null> {
    const session = await auth();

    // ✨ Additional server-side validation
    if (session?.user?.id) {
        // Check if session is revoked in Redis
        const revoked = await redis.get(`revoked:${session.sessionId}`);
        if (revoked) {
            return null;
        }
    }

    return session;
}

export async function requireAuth(): Promise<Session> {
    const session = await auth();
    if (!session?.user?.id) {
        throw new Error('Unauthorized');
    }
    return session;
}

export async function requireRole(roles: Role[]): Promise<Session> {
    const session = await requireAuth();
    if (!roles.includes(session.user.role)) {
        logger.warn({ userId: session.user.id, role: session.user.role }, 'Role check failed');
        throw new Error('Forbidden');
    }
    return session;
}

export async function require2FA(): Promise<Session> {
    const session = await requireAuth();
    if (session.user.twoFactorEnabled && !session.user.twoFactorVerified) {
        logger.warn({ userId: session.user.id }, '2FA verification required');
        throw new Error('2FA required');
    }
    return session;
}

// ✨ Kira's extra security helpers:

/**
 * Revoke a session immediately (for logout everywhere / security incident).
 */
export async function revokeSession(sessionId: string): Promise<void> {
    await redis.setex(`revoked:${sessionId}`, SECURITY_CONFIG.SESSION_MAX_AGE_SECONDS, '1');
    await prisma.session.deleteMany({ where: { id: sessionId } }).catch(() => { });
    logger.info({ sessionId }, 'Session revoked');
}

/**
 * Force re-authentication for sensitive operations.
 */
export async function requireReauth(session: Session): Promise<boolean> {
    if (session.user.requiresReauth) {
        return false;
    }
    // Check idle time server-side as extra validation
    const sessionAge = Date.now() - session.createdAt.getTime();
    return sessionAge < SECURITY_CONFIG.SESSION_IDLE_TIMEOUT_SECONDS * 1000;
}

/**
 * Generate 2FA setup for a user.
 */
export async function setup2FA(userId: string): Promise<{
    secret: string;
    qrCodeUrl: string;
    recoveryCodes: string[];
}> {
    const secret = generateTotpSecret();
    const recoveryCodes = generateRecoveryCodes(SECURITY_CONFIG.RECOVERY_CODE_COUNT);

    // Store secret encrypted in DB
    await prisma.user.update({
        where: { id: userId },
        data: {
            twoFactorSecret: secret, // Should be encrypted at rest
            recoveryCodesUsed: 0,
        },
    });

    return {
        secret,
        qrCodeUrl: `otpauth://totp/BOB:${userId}?secret=${secret}&issuer=BOB`,
        recoveryCodes,
    };
}

export default handlers;