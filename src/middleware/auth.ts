/**
 * Auth Middleware
 *
 * Validates JWT / session tokens on protected API routes.
 *
 * TODO: Choose auth strategy (NextAuth session, JWT bearer, API key)
 * TODO: Implement token validation and expiry checks
 * TODO: Extract and attach user/role context to request
 * TODO: Return 401/403 with structured error on failure
 */

import type { NextRequest } from 'next/server';

export function withAuth(handler: Function) {
    return async (req: NextRequest, ...args: unknown[]) => {
        // TODO: validate token and forward to handler
        throw new Error('Not implemented');
    };
}
