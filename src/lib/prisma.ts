/**
 * Prisma client singleton
 *
 * TODO: Install prisma: `npm install prisma @prisma/client`
 * TODO: Initialize schema in prisma/schema.prisma
 * TODO: Run `npx prisma generate` after schema changes
 */

import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
    globalForPrisma.prisma ??
    new PrismaClient({
        log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
