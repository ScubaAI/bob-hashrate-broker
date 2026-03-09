/**
 * Validation Middleware
 *
 * Validates and parses incoming request bodies against Zod schemas.
 *
 * TODO: Install zod: `npm install zod`
 * TODO: Define schemas per route in src/types/api.ts
 * TODO: Return 400 with field-level error details on validation failure
 */

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function withValidation<T>(schema: unknown, handler: Function) {
    return async (req: NextRequest, ...args: unknown[]) => {
        // TODO: parse request body with schema.safeParse()
        // TODO: return 400 if invalid
        throw new Error('Not implemented');
    };
}
