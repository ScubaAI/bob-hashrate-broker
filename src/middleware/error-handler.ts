/**
 * Error Handler Middleware
 *
 * Catches unhandled errors from API route handlers and returns
 * a consistent JSON error envelope.
 *
 * TODO: Map known error types to HTTP status codes
 * TODO: Sanitize error messages for production (hide stack traces)
 * TODO: Report unexpected errors to Sentry / error tracking
 */

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function withErrorHandler(handler: Function) {
    return async (req: NextRequest, ...args: unknown[]) => {
        try {
            return await handler(req, ...args);
        } catch (error) {
            // TODO: map error to appropriate HTTP status and message
            console.error('[ErrorHandler]', error);
            return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
        }
    };
}
