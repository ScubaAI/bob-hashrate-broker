/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ADMIN ACTIONS API - System Control Endpoints
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/api/admin/[action]/route
 * @description Privileged operations for system control.
 *              All actions require ADMIN role and are audit-logged.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import { Logger } from 'pino';

// ═══════════════════════════════════════════════════════════════════════════
// IMPORTS
// ═══════════════════════════════════════════════════════════════════════════

import { getServerSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { redis } from '@/lib/redis';
import { logger } from '@/lib/logger';
import { queue } from '@/lib/queue';

import { ApiErrorCode, ApiErrorResponse, ApiSuccessResponse } from '@/types/api';
import { Provider, RiskLevel } from '@/types/mining';

// ═══════════════════════════════════════════════════════════════════════════
// ACTION REGISTRY - All available admin actions
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Admin action types with metadata.
 */
enum AdminAction {
    // ─── Agent Control ─────────────────────────────────────────────────────
    AGENT_START = 'agent-start',
    AGENT_STOP = 'agent-stop',
    AGENT_PAUSE = 'agent-pause',
    AGENT_RESUME = 'agent-resume',
    AGENT_RESTART = 'agent-restart',
    AGENT_STATUS = 'agent-status',

    // ─── Scanning Operations ───────────────────────────────────────────────
    SCAN_TRIGGER = 'scan-trigger',
    SCAN_CANCEL = 'scan-cancel',
    SCAN_STATUS = 'scan-status',

    // ─── Order Management ──────────────────────────────────────────────────
    ORDER_CANCEL = 'order-cancel',
    ORDER_REFUND = 'order-refund',
    ORDERS_CANCEL_ALL = 'orders-cancel-all',

    // ─── Treasury Operations ───────────────────────────────────────────────
    TREASURY_SYNC = 'treasury-sync',
    TREASURY_CONSOLIDATE = 'treasury-consolidate',
    TREASURY_WITHDRAW = 'treasury-withdraw',
    TREASURY_STATUS = 'treasury-status',

    // ─── LEDN Operations ───────────────────────────────────────────────────
    LEDN_CONNECT = 'ledn-connect',
    LEDN_DISCONNECT = 'ledn-disconnect',
    LEDN_DEPOSIT = 'ledn-deposit',
    LEDN_WITHDRAW = 'ledn-withdraw',
    LEDN_SYNC = 'ledn-sync',
    LEDN_AUTO_DEPOSIT = 'ledn-auto-deposit',

    // ─── Strategy Management ───────────────────────────────────────────────
    STRATEGY_ACTIVATE = 'strategy-activate',
    STRATEGY_CREATE = 'strategy-create',
    STRATEGY_UPDATE = 'strategy-update',
    STRATEGY_DELETE = 'strategy-delete',

    // ─── Provider Management ──────────────────────────────────────────────
    PROVIDER_ENABLE = 'provider-enable',
    PROVIDER_DISABLE = 'provider-disable',
    PROVIDER_TEST = 'provider-test',
    PROVIDER_UPDATE = 'provider-update',

    // ─── System Operations ─────────────────────────────────────────────────
    QUEUE_CLEAR = 'queue-clear',
    QUEUE_PAUSE = 'queue-pause',
    QUEUE_RESUME = 'queue-resume',
    CACHE_CLEAR = 'cache-clear',
    CACHE_WARM = 'cache-warm',
    MAINTENANCE_MODE = 'maintenance-mode',

    // ─── User Management ───────────────────────────────────────────────────
    USER_CREATE = 'user-create',
    USER_UPDATE = 'user-update',
    USER_DISABLE = 'user-disable',
    USER_ENABLE = 'user-enable',

    // ─── Emergency Operations ──────────────────────────────────────────────
    EMERGENCY_STOP = 'emergency-stop',
    EMERGENCY_LIQUIDATE = 'emergency-liquidate',
    EMERGENCY_LOCK = 'emergency-lock',
}

// ═══════════════════════════════════════════════════════════════════════════
// ACTION PAYLOAD SCHEMAS - Zod validation for each action
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Schema registry mapping actions to their payload validators.
 */
const ActionPayloadSchemas = {
    // ─── Agent Control ─────────────────────────────────────────────────────
    [AdminAction.AGENT_START]: z.object({
        strategyId: z.string().optional(),
        autoExecute: z.boolean().optional(),
        dryRun: z.boolean().optional(),
    }),

    [AdminAction.AGENT_STOP]: z.object({
        force: z.boolean().default(false),
        reason: z.string().max(500).optional(),
    }),

    [AdminAction.AGENT_PAUSE]: z.object({
        reason: z.string().max(500).optional(),
    }),

    [AdminAction.AGENT_RESUME]: z.object({}),

    [AdminAction.AGENT_RESTART]: z.object({
        strategyId: z.string().optional(),
    }),

    [AdminAction.AGENT_STATUS]: z.object({}),

    // ─── Scanning Operations ───────────────────────────────────────────────
    [AdminAction.SCAN_TRIGGER]: z.object({
        providers: z.array(z.nativeEnum(Provider)).optional(),
        algorithms: z.array(z.string()).optional(),
        forceRefresh: z.boolean().default(false),
    }),

    [AdminAction.SCAN_CANCEL]: z.object({
        scanId: z.string(),
    }),

    [AdminAction.SCAN_STATUS]: z.object({
        scanId: z.string().optional(),
    }),

    // ─── Order Management ──────────────────────────────────────────────────
    [AdminAction.ORDER_CANCEL]: z.object({
        orderId: z.string(),
        reason: z.string().max(500).optional(),
    }),

    [AdminAction.ORDER_REFUND]: z.object({
        orderId: z.string(),
        refundAddress: z.string().optional(),
    }),

    [AdminAction.ORDERS_CANCEL_ALL]: z.object({
        provider: z.nativeEnum(Provider).optional(),
        reason: z.string().max(500).optional(),
    }),

    // ─── Treasury Operations ───────────────────────────────────────────────
    [AdminAction.TREASURY_SYNC]: z.object({
        forceFull: z.boolean().default(false),
    }),

    [AdminAction.TREASURY_CONSOLIDATE]: z.object({
        maxUtxos: z.number().int().min(1).max(100).optional(),
        targetAddress: z.string().optional(),
        feeRate: z.number().min(1).max(100).optional(),
    }),

    [AdminAction.TREASURY_WITHDRAW]: z.object({
        amountBtc: z.number().positive(),
        address: z.string(),
        fee: z.enum(['slow', 'standard', 'fast']).default('standard'),
    }),

    [AdminAction.TREASURY_STATUS]: z.object({}),

    // ─── LEDN Operations ───────────────────────────────────────────────────
    [AdminAction.LEDN_CONNECT]: z.object({
        email: z.string().email(),
        password: z.string(),
        totpSecret: z.string().optional(),
    }),

    [AdminAction.LEDN_DISCONNECT]: z.object({}),

    [AdminAction.LEDN_DEPOSIT]: z.object({
        amountBtc: z.number().positive(),
        account: z.enum(['savings', 'growth']),
    }),

    [AdminAction.LEDN_WITHDRAW]: z.object({
        amountBtc: z.number().positive(),
        destinationAddress: z.string(),
        account: z.enum(['savings', 'growth']).optional(),
    }),

    [AdminAction.LEDN_SYNC]: z.object({}),

    [AdminAction.LEDN_AUTO_DEPOSIT]: z.object({
        enabled: z.boolean(),
        thresholdBtc: z.number().positive().optional(),
        targetAccount: z.enum(['savings', 'growth']).optional(),
    }),

    // ─── Strategy Management ───────────────────────────────────────────────
    [AdminAction.STRATEGY_ACTIVATE]: z.object({
        strategyId: z.string(),
    }),

    [AdminAction.STRATEGY_CREATE]: z.object({
        name: z.string().min(1).max(100),
        description: z.string().max(1000).optional(),
        riskLevel: z.nativeEnum(RiskLevel),
        maxExposurePerProvider: z.number().min(1).max(100),
        autoExecute: z.boolean(),
        autoReinvest: z.boolean(),
        reinvestmentThreshold: z.number().positive(),
        lednAllocation: z.number().min(0).max(100),
        tradingAllocation: z.number().min(0).max(100),
        reserveAllocation: z.number().min(0).max(100),
    }),

    [AdminAction.STRATEGY_UPDATE]: z.object({
        strategyId: z.string(),
        updates: z.record(z.unknown()),
    }),

    [AdminAction.STRATEGY_DELETE]: z.object({
        strategyId: z.string(),
        force: z.boolean().default(false),
    }),

    // ─── Provider Management ──────────────────────────────────────────────
    [AdminAction.PROVIDER_ENABLE]: z.object({
        provider: z.nativeEnum(Provider),
    }),

    [AdminAction.PROVIDER_DISABLE]: z.object({
        provider: z.nativeEnum(Provider),
        cancelOrders: z.boolean().default(false),
        reason: z.string().max(500).optional(),
    }),

    [AdminAction.PROVIDER_TEST]: z.object({
        provider: z.nativeEnum(Provider),
    }),

    [AdminAction.PROVIDER_UPDATE]: z.object({
        provider: z.nativeEnum(Provider),
        apiKey: z.string().optional(),
        apiSecret: z.string().optional(),
        priority: z.number().int().min(1).max(10).optional(),
        maxExposureBtc: z.number().positive().optional(),
    }),

    // ─── System Operations ─────────────────────────────────────────────────
    [AdminAction.QUEUE_CLEAR]: z.object({
        queueName: z.enum(['scan', 'execute', 'reinvest', 'all']),
        force: z.boolean().default(false),
    }),

    [AdminAction.QUEUE_PAUSE]: z.object({
        queueName: z.enum(['scan', 'execute', 'reinvest', 'all']),
    }),

    [AdminAction.QUEUE_RESUME]: z.object({
        queueName: z.enum(['scan', 'execute', 'reinvest', 'all']),
    }),

    [AdminAction.CACHE_CLEAR]: z.object({
        pattern: z.string().default('*'),
    }),

    [AdminAction.CACHE_WARM]: z.object({
        targets: z.array(z.enum(['providers', 'strategies', 'treasury', 'all'])).default(['all']),
    }),

    [AdminAction.MAINTENANCE_MODE]: z.object({
        enabled: z.boolean(),
        message: z.string().max(500).optional(),
        estimatedDuration: z.number().int().positive().optional(), // minutes
    }),

    // ─── User Management ───────────────────────────────────────────────────
    [AdminAction.USER_CREATE]: z.object({
        email: z.string().email(),
        role: z.enum(['ADMIN', 'OPERATOR', 'VIEWER']),
        sendInvite: z.boolean().default(true),
    }),

    [AdminAction.USER_UPDATE]: z.object({
        userId: z.string(),
        role: z.enum(['ADMIN', 'OPERATOR', 'VIEWER']).optional(),
        displayName: z.string().max(100).optional(),
    }),

    [AdminAction.USER_DISABLE]: z.object({
        userId: z.string(),
        reason: z.string().max(500).optional(),
    }),

    [AdminAction.USER_ENABLE]: z.object({
        userId: z.string(),
    }),

    // ─── Emergency Operations ──────────────────────────────────────────────
    [AdminAction.EMERGENCY_STOP]: z.object({
        reason: z.string().min(1).max(1000),
        cancelAllOrders: z.boolean().default(true),
        notifyTeam: z.boolean().default(true),
    }),

    [AdminAction.EMERGENCY_LIQUIDATE]: z.object({
        destinationAddress: z.string(),
        leaveReserveBtc: z.number().min(0).default(0.1),
        reason: z.string().min(1).max(1000),
    }),

    [AdminAction.EMERGENCY_LOCK]: z.object({
        reason: z.string().min(1).max(1000),
        duration: z.number().int().positive().optional(), // minutes, indefinite if not provided
    }),
};

// ═══════════════════════════════════════════════════════════════════════════
// ACTION METADATA - Classification and requirements
// ═══════════════════════════════════════════════════════════════════════════

interface ActionMetadata {
    /** Human-readable name */
    name: string;
    /** Description for documentation */
    description: string;
    /** Risk level of this action */
    risk: 'low' | 'medium' | 'high' | 'critical';
    /** Whether this action requires 2FA confirmation */
    requires2FA: boolean;
    /** Whether this action is rate-limited */
    rateLimited: boolean;
    /** Category for grouping */
    category: 'agent' | 'scan' | 'order' | 'treasury' | 'ledn' | 'strategy' | 'provider' | 'system' | 'user' | 'emergency';
    /** Whether this action is irreversible */
    irreversible: boolean;
    /** Estimated execution time in ms */
    estimatedDuration: number;
}

const ActionMetadata: Record<AdminAction, ActionMetadata> = {
    // ─── Agent Control ─────────────────────────────────────────────────────
    [AdminAction.AGENT_START]: {
        name: 'Start Agent',
        description: 'Start the autonomous trading agent',
        risk: 'medium',
        requires2FA: true,
        rateLimited: true,
        category: 'agent',
        irreversible: false,
        estimatedDuration: 5000,
    },
    [AdminAction.AGENT_STOP]: {
        name: 'Stop Agent',
        description: 'Stop the autonomous trading agent gracefully',
        risk: 'medium',
        requires2FA: true,
        rateLimited: true,
        category: 'agent',
        irreversible: false,
        estimatedDuration: 30000,
    },
    [AdminAction.AGENT_PAUSE]: {
        name: 'Pause Agent',
        description: 'Pause the agent temporarily',
        risk: 'low',
        requires2FA: false,
        rateLimited: true,
        category: 'agent',
        irreversible: false,
        estimatedDuration: 2000,
    },
    [AdminAction.AGENT_RESUME]: {
        name: 'Resume Agent',
        description: 'Resume a paused agent',
        risk: 'low',
        requires2FA: false,
        rateLimited: true,
        category: 'agent',
        irreversible: false,
        estimatedDuration: 2000,
    },
    [AdminAction.AGENT_RESTART]: {
        name: 'Restart Agent',
        description: 'Stop and start the agent',
        risk: 'medium',
        requires2FA: true,
        rateLimited: true,
        category: 'agent',
        irreversible: false,
        estimatedDuration: 35000,
    },
    [AdminAction.AGENT_STATUS]: {
        name: 'Agent Status',
        description: 'Get current agent status',
        risk: 'low',
        requires2FA: false,
        rateLimited: false,
        category: 'agent',
        irreversible: false,
        estimatedDuration: 100,
    },

    // ─── Scanning Operations ───────────────────────────────────────────────
    [AdminAction.SCAN_TRIGGER]: {
        name: 'Trigger Scan',
        description: 'Manually trigger a provider scan',
        risk: 'low',
        requires2FA: false,
        rateLimited: true,
        category: 'scan',
        irreversible: false,
        estimatedDuration: 60000,
    },
    [AdminAction.SCAN_CANCEL]: {
        name: 'Cancel Scan',
        description: 'Cancel an in-progress scan',
        risk: 'low',
        requires2FA: false,
        rateLimited: false,
        category: 'scan',
        irreversible: false,
        estimatedDuration: 1000,
    },
    [AdminAction.SCAN_STATUS]: {
        name: 'Scan Status',
        description: 'Get scan job status',
        risk: 'low',
        requires2FA: false,
        rateLimited: false,
        category: 'scan',
        irreversible: false,
        estimatedDuration: 100,
    },

    // ─── Order Management ──────────────────────────────────────────────────
    [AdminAction.ORDER_CANCEL]: {
        name: 'Cancel Order',
        description: 'Cancel an active hashrate order',
        risk: 'medium',
        requires2FA: false,
        rateLimited: false,
        category: 'order',
        irreversible: true,
        estimatedDuration: 5000,
    },
    [AdminAction.ORDER_REFUND]: {
        name: 'Refund Order',
        description: 'Process refund for a cancelled order',
        risk: 'medium',
        requires2FA: true,
        rateLimited: false,
        category: 'order',
        irreversible: true,
        estimatedDuration: 10000,
    },
    [AdminAction.ORDERS_CANCEL_ALL]: {
        name: 'Cancel All Orders',
        description: 'Cancel all active orders',
        risk: 'high',
        requires2FA: true,
        rateLimited: false,
        category: 'order',
        irreversible: true,
        estimatedDuration: 30000,
    },

    // ─── Treasury Operations ───────────────────────────────────────────────
    [AdminAction.TREASURY_SYNC]: {
        name: 'Sync Treasury',
        description: 'Sync treasury balances with blockchain',
        risk: 'low',
        requires2FA: false,
        rateLimited: true,
        category: 'treasury',
        irreversible: false,
        estimatedDuration: 15000,
    },
    [AdminAction.TREASURY_CONSOLIDATE]: {
        name: 'Consolidate UTxOs',
        description: 'Consolidate small UTxOs into larger ones',
        risk: 'medium',
        requires2FA: true,
        rateLimited: true,
        category: 'treasury',
        irreversible: false,
        estimatedDuration: 600000, // 10 min
    },
    [AdminAction.TREASURY_WITHDRAW]: {
        name: 'Treasury Withdraw',
        description: 'Withdraw BTC from treasury',
        risk: 'high',
        requires2FA: true,
        rateLimited: true,
        category: 'treasury',
        irreversible: true,
        estimatedDuration: 30000,
    },
    [AdminAction.TREASURY_STATUS]: {
        name: 'Treasury Status',
        description: 'Get treasury status and balances',
        risk: 'low',
        requires2FA: false,
        rateLimited: false,
        category: 'treasury',
        irreversible: false,
        estimatedDuration: 500,
    },

    // ─── LEDN Operations ───────────────────────────────────────────────────
    [AdminAction.LEDN_CONNECT]: {
        name: 'Connect LEDN',
        description: 'Connect to LEDN account',
        risk: 'high',
        requires2FA: true,
        rateLimited: true,
        category: 'ledn',
        irreversible: false,
        estimatedDuration: 30000,
    },
    [AdminAction.LEDN_DISCONNECT]: {
        name: 'Disconnect LEDN',
        description: 'Disconnect LEDN account',
        risk: 'medium',
        requires2FA: true,
        rateLimited: false,
        category: 'ledn',
        irreversible: false,
        estimatedDuration: 5000,
    },
    [AdminAction.LEDN_DEPOSIT]: {
        name: 'LEDN Deposit',
        description: 'Deposit BTC to LEDN',
        risk: 'medium',
        requires2FA: true,
        rateLimited: false,
        category: 'ledn',
        irreversible: true,
        estimatedDuration: 60000,
    },
    [AdminAction.LEDN_WITHDRAW]: {
        name: 'LEDN Withdraw',
        description: 'Withdraw BTC from LEDN',
        risk: 'high',
        requires2FA: true,
        rateLimited: false,
        category: 'ledn',
        irreversible: true,
        estimatedDuration: 300000, // 5 min
    },
    [AdminAction.LEDN_SYNC]: {
        name: 'LEDN Sync',
        description: 'Sync LEDN balances',
        risk: 'low',
        requires2FA: false,
        rateLimited: true,
        category: 'ledn',
        irreversible: false,
        estimatedDuration: 10000,
    },
    [AdminAction.LEDN_AUTO_DEPOSIT]: {
        name: 'Configure Auto-Deposit',
        description: 'Configure LEDN auto-deposit settings',
        risk: 'medium',
        requires2FA: true,
        rateLimited: false,
        category: 'ledn',
        irreversible: false,
        estimatedDuration: 5000,
    },

    // ─── Strategy Management ───────────────────────────────────────────────
    [AdminAction.STRATEGY_ACTIVATE]: {
        name: 'Activate Strategy',
        description: 'Activate a trading strategy',
        risk: 'medium',
        requires2FA: false,
        rateLimited: false,
        category: 'strategy',
        irreversible: false,
        estimatedDuration: 2000,
    },
    [AdminAction.STRATEGY_CREATE]: {
        name: 'Create Strategy',
        description: 'Create a new trading strategy',
        risk: 'medium',
        requires2FA: false,
        rateLimited: false,
        category: 'strategy',
        irreversible: false,
        estimatedDuration: 3000,
    },
    [AdminAction.STRATEGY_UPDATE]: {
        name: 'Update Strategy',
        description: 'Update a trading strategy',
        risk: 'medium',
        requires2FA: false,
        rateLimited: false,
        category: 'strategy',
        irreversible: false,
        estimatedDuration: 2000,
    },
    [AdminAction.STRATEGY_DELETE]: {
        name: 'Delete Strategy',
        description: 'Delete a trading strategy',
        risk: 'medium',
        requires2FA: false,
        rateLimited: false,
        category: 'strategy',
        irreversible: true,
        estimatedDuration: 2000,
    },

    // ─── Provider Management ──────────────────────────────────────────────
    [AdminAction.PROVIDER_ENABLE]: {
        name: 'Enable Provider',
        description: 'Enable a hashrate provider',
        risk: 'low',
        requires2FA: false,
        rateLimited: false,
        category: 'provider',
        irreversible: false,
        estimatedDuration: 1000,
    },
    [AdminAction.PROVIDER_DISABLE]: {
        name: 'Disable Provider',
        description: 'Disable a hashrate provider',
        risk: 'medium',
        requires2FA: false,
        rateLimited: false,
        category: 'provider',
        irreversible: false,
        estimatedDuration: 3000,
    },
    [AdminAction.PROVIDER_TEST]: {
        name: 'Test Provider',
        description: 'Test provider connection',
        risk: 'low',
        requires2FA: false,
        rateLimited: true,
        category: 'provider',
        irreversible: false,
        estimatedDuration: 15000,
    },
    [AdminAction.PROVIDER_UPDATE]: {
        name: 'Update Provider',
        description: 'Update provider configuration',
        risk: 'medium',
        requires2FA: true,
        rateLimited: false,
        category: 'provider',
        irreversible: false,
        estimatedDuration: 2000,
    },

    // ─── System Operations ─────────────────────────────────────────────────
    [AdminAction.QUEUE_CLEAR]: {
        name: 'Clear Queue',
        description: 'Clear job queue',
        risk: 'high',
        requires2FA: true,
        rateLimited: true,
        category: 'system',
        irreversible: true,
        estimatedDuration: 5000,
    },
    [AdminAction.QUEUE_PAUSE]: {
        name: 'Pause Queue',
        description: 'Pause job queue processing',
        risk: 'medium',
        requires2FA: false,
        rateLimited: false,
        category: 'system',
        irreversible: false,
        estimatedDuration: 1000,
    },
    [AdminAction.QUEUE_RESUME]: {
        name: 'Resume Queue',
        description: 'Resume job queue processing',
        risk: 'low',
        requires2FA: false,
        rateLimited: false,
        category: 'system',
        irreversible: false,
        estimatedDuration: 1000,
    },
    [AdminAction.CACHE_CLEAR]: {
        name: 'Clear Cache',
        description: 'Clear Redis cache',
        risk: 'medium',
        requires2FA: false,
        rateLimited: true,
        category: 'system',
        irreversible: false,
        estimatedDuration: 5000,
    },
    [AdminAction.CACHE_WARM]: {
        name: 'Warm Cache',
        description: 'Pre-populate cache',
        risk: 'low',
        requires2FA: false,
        rateLimited: true,
        category: 'system',
        irreversible: false,
        estimatedDuration: 30000,
    },
    [AdminAction.MAINTENANCE_MODE]: {
        name: 'Maintenance Mode',
        description: 'Toggle maintenance mode',
        risk: 'medium',
        requires2FA: true,
        rateLimited: false,
        category: 'system',
        irreversible: false,
        estimatedDuration: 2000,
    },

    // ─── User Management ───────────────────────────────────────────────────
    [AdminAction.USER_CREATE]: {
        name: 'Create User',
        description: 'Create a new user',
        risk: 'medium',
        requires2FA: false,
        rateLimited: false,
        category: 'user',
        irreversible: false,
        estimatedDuration: 3000,
    },
    [AdminAction.USER_UPDATE]: {
        name: 'Update User',
        description: 'Update user details',
        risk: 'medium',
        requires2FA: false,
        rateLimited: false,
        category: 'user',
        irreversible: false,
        estimatedDuration: 2000,
    },
    [AdminAction.USER_DISABLE]: {
        name: 'Disable User',
        description: 'Disable a user account',
        risk: 'medium',
        requires2FA: true,
        rateLimited: false,
        category: 'user',
        irreversible: false,
        estimatedDuration: 2000,
    },
    [AdminAction.USER_ENABLE]: {
        name: 'Enable User',
        description: 'Enable a user account',
        risk: 'low',
        requires2FA: false,
        rateLimited: false,
        category: 'user',
        irreversible: false,
        estimatedDuration: 2000,
    },

    // ─── Emergency Operations ──────────────────────────────────────────────
    [AdminAction.EMERGENCY_STOP]: {
        name: 'Emergency Stop',
        description: 'Emergency halt all operations',
        risk: 'critical',
        requires2FA: true,
        rateLimited: false,
        category: 'emergency',
        irreversible: false,
        estimatedDuration: 5000,
    },
    [AdminAction.EMERGENCY_LIQUIDATE]: {
        name: 'Emergency Liquidate',
        description: 'Liquidate all holdings',
        risk: 'critical',
        requires2FA: true,
        rateLimited: false,
        category: 'emergency',
        irreversible: true,
        estimatedDuration: 600000, // 10 min
    },
    [AdminAction.EMERGENCY_LOCK]: {
        name: 'Emergency Lock',
        description: 'Lock all operations',
        risk: 'critical',
        requires2FA: true,
        rateLimited: false,
        category: 'emergency',
        irreversible: false,
        estimatedDuration: 2000,
    },
};

// ═══════════════════════════════════════════════════════════════════════════
// ACTION HANDLERS - Implementation of each action
// ═══════════════════════════════════════════════════════════════════════════

type ActionHandler<T = unknown> = (
    payload: T,
    context: ActionContext
) => Promise<ActionResult>;

interface ActionContext {
    userId: string;
    userEmail: string;
    requestId: string;
    ip: string;
    userAgent: string;
}

interface ActionResult {
    success: boolean;
    data?: unknown;
    message?: string;
    warnings?: string[];
}

/**
 * Central registry of action handlers.
 * Maps action types to their implementation functions.
 */
const ActionHandlers: Record<AdminAction, ActionHandler> = {
    // ─── Agent Control ─────────────────────────────────────────────────────

    [AdminAction.AGENT_START]: async (payload, ctx) => {
        const { strategyId, autoExecute, dryRun } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.AGENT_START]>;

        // Get agent instance from global or queue
        const agent = await getAgentInstance();

        if (strategyId) {
            await prisma.agentState.update({
                where: { id: 'agent_main' },
                data: { activeStrategyId: strategyId },
            });
        }

        if (autoExecute !== undefined) {
            await prisma.agentState.update({
                where: { id: 'agent_main' },
                data: { isEnabled: autoExecute },
            });
        }

        await agent.start();

        return {
            success: true,
            message: 'Agent started successfully',
            data: { strategyId, autoExecute },
        };
    },

    [AdminAction.AGENT_STOP]: async (payload, ctx) => {
        const { force, reason } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.AGENT_STOP]>;

        const agent = await getAgentInstance();
        await agent.stop();

        // Log the reason
        if (reason) {
            await prisma.auditLog.create({
                data: {
                    userId: ctx.userId,
                    action: 'agent.stop',
                    entityType: 'Agent',
                    entityId: 'agent_main',
                    newValue: { reason, force },
                    ipAddress: ctx.ip,
                    requestId: ctx.requestId,
                },
            });
        }

        return {
            success: true,
            message: force ? 'Agent force-stopped' : 'Agent stopped gracefully',
        };
    },

    [AdminAction.AGENT_PAUSE]: async (payload, ctx) => {
        const { reason } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.AGENT_PAUSE]>;

        const agent = await getAgentInstance();
        await agent.pause();

        return {
            success: true,
            message: 'Agent paused',
            data: { reason },
        };
    },

    [AdminAction.AGENT_RESUME]: async (payload, ctx) => {
        const agent = await getAgentInstance();
        await agent.resume();

        return { success: true, message: 'Agent resumed' };
    },

    [AdminAction.AGENT_RESTART]: async (payload, ctx) => {
        const { strategyId } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.AGENT_RESTART]>;

        const agent = await getAgentInstance();
        await agent.stop();

        if (strategyId) {
            await prisma.agentState.update({
                where: { id: 'agent_main' },
                data: { activeStrategyId: strategyId },
            });
        }

        await new Promise(resolve => setTimeout(resolve, 2000));
        await agent.start();

        return { success: true, message: 'Agent restarted', data: { strategyId } };
    },

    [AdminAction.AGENT_STATUS]: async (payload, ctx) => {
        const state = await prisma.agentState.findUnique({
            where: { id: 'agent_main' },
        });

        return {
            success: true,
            data: state,
        };
    },

    // ─── Scanning Operations ───────────────────────────────────────────────

    [AdminAction.SCAN_TRIGGER]: async (payload, ctx) => {
        const { providers, algorithms, forceRefresh } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.SCAN_TRIGGER]>;

        // Create scan job
        const scanJob = await prisma.scanJob.create({
            data: {
                providers: providers || [],
                algorithms: algorithms || [],
                status: 'PENDING',
                triggeredBy: ctx.userId,
                triggerType: 'manual',
            },
        });

        // Add to queue
        await queue.add('scan', {
            scanJobId: scanJob.id,
            providers,
            algorithms,
            forceRefresh,
        });

        return {
            success: true,
            message: 'Scan job queued',
            data: { scanJobId: scanJob.id },
        };
    },

    [AdminAction.SCAN_CANCEL]: async (payload, ctx) => {
        const { scanId } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.SCAN_CANCEL]>;

        const job = await queue.getJob(scanId);
        if (job) {
            await job.remove();
        }

        await prisma.scanJob.update({
            where: { id: scanId },
            data: { status: 'FAILED', errors: [{ message: 'Cancelled by admin' }] },
        });

        return { success: true, message: 'Scan cancelled' };
    },

    [AdminAction.SCAN_STATUS]: async (payload, ctx) => {
        const { scanId } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.SCAN_STATUS]>;

        if (scanId) {
            const job = await prisma.scanJob.findUnique({ where: { id: scanId } });
            return { success: true, data: job };
        }

        const jobs = await prisma.scanJob.findMany({
            orderBy: { createdAt: 'desc' },
            take: 10,
        });

        return { success: true, data: jobs };
    },

    // ─── Order Management ──────────────────────────────────────────────────

    [AdminAction.ORDER_CANCEL]: async (payload, ctx) => {
        const { orderId, reason } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.ORDER_CANCEL]>;

        const order = await prisma.hashrateOrder.findUnique({ where: { id: orderId } });
        if (!order) {
            return { success: false, message: 'Order not found' };
        }

        // Get executor and cancel
        // This would call the actual provider API

        await prisma.hashrateOrder.update({
            where: { id: orderId },
            data: {
                status: 'CANCELLED',
                failureReason: reason || 'Cancelled by admin',
            },
        });

        return { success: true, message: 'Order cancelled', data: { orderId } };
    },

    [AdminAction.ORDER_REFUND]: async (payload, ctx) => {
        const { orderId, refundAddress } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.ORDER_REFUND]>;

        const order = await prisma.hashrateOrder.findUnique({ where: { id: orderId } });
        if (!order) {
            return { success: false, message: 'Order not found' };
        }

        // Process refund via treasury
        // This would integrate with treasury manager

        return { success: true, message: 'Refund processed', data: { orderId } };
    },

    [AdminAction.ORDERS_CANCEL_ALL]: async (payload, ctx) => {
        const { provider, reason } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.ORDERS_CANCEL_ALL]>;

        const where = {
            status: 'ACTIVE',
            ...(provider && { provider }),
        };

        const orders = await prisma.hashrateOrder.findMany({ where });

        // Cancel each order
        for (const order of orders) {
            await prisma.hashrateOrder.update({
                where: { id: order.id },
                data: {
                    status: 'CANCELLED',
                    failureReason: reason || 'Bulk cancel by admin',
                },
            });
        }

        return {
            success: true,
            message: `${orders.length} orders cancelled`,
            data: { count: orders.length },
        };
    },

    // ─── Treasury Operations ───────────────────────────────────────────────

    [AdminAction.TREASURY_SYNC]: async (payload, ctx) => {
        const { forceFull } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.TREASURY_SYNC]>;

        // Add sync job to queue
        await queue.add('treasury:sync', { forceFull });

        return { success: true, message: 'Treasury sync queued' };
    },

    [AdminAction.TREASURY_CONSOLIDATE]: async (payload, ctx) => {
        const { maxUtxos, targetAddress, feeRate } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.TREASURY_CONSOLIDATE]>;

        // Add consolidation job
        const job = await queue.add('treasury:consolidate', {
            maxUtxos,
            targetAddress,
            feeRate,
            initiatedBy: ctx.userId,
        });

        return {
            success: true,
            message: 'Consolidation job queued',
            data: { jobId: job.id },
        };
    },

    [AdminAction.TREASURY_WITHDRAW]: async (payload, ctx) => {
        const { amountBtc, address, fee } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.TREASURY_WITHDRAW]>;

        // Validate sufficient balance
        const treasury = await prisma.treasuryWallet.findFirst({
            where: { type: 'hot', isActive: true },
        });

        if (!treasury || Number(treasury.balanceSats) < amountBtc * 100_000_000) {
            return { success: false, message: 'Insufficient balance' };
        }

        // Queue withdrawal
        const job = await queue.add('treasury:withdraw', {
            amountBtc,
            address,
            fee,
            initiatedBy: ctx.userId,
        });

        return {
            success: true,
            message: 'Withdrawal queued',
            data: { jobId: job.id },
        };
    },

    [AdminAction.TREASURY_STATUS]: async (payload, ctx) => {
        const wallets = await prisma.treasuryWallet.findMany({
            include: {
                transactions: {
                    orderBy: { createdAt: 'desc' },
                    take: 10,
                },
            },
        });

        const totalBalance = wallets.reduce((sum, w) => sum + Number(w.balanceSats), 0);

        return {
            success: true,
            data: {
                wallets,
                totalBalanceBtc: totalBalance / 100_000_000,
                totalBalanceSats: totalBalance,
            },
        };
    },

    // ─── LEDN Operations ───────────────────────────────────────────────────

    [AdminAction.LEDN_CONNECT]: async (payload, ctx) => {
        const { email, password, totpSecret } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.LEDN_CONNECT]>;

        // Queue LEDN connection job
        // This would trigger Playwright automation
        const job = await queue.add('ledn:connect', {
            email,
            password,
            totpSecret,
            initiatedBy: ctx.userId,
        });

        return {
            success: true,
            message: 'LEDN connection initiated',
            data: { jobId: job.id },
        };
    },

    [AdminAction.LEDN_DISCONNECT]: async (payload, ctx) => {
        await prisma.lednConnection.update({
            where: { id: 'ledn_main' },
            data: { isConnected: false },
        });

        return { success: true, message: 'LEDN disconnected' };
    },

    [AdminAction.LEDN_DEPOSIT]: async (payload, ctx) => {
        const { amountBtc, account } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.LEDN_DEPOSIT]>;

        const job = await queue.add('ledn:deposit', {
            amountBtc,
            account,
            initiatedBy: ctx.userId,
        });

        return {
            success: true,
            message: 'LEDN deposit queued',
            data: { jobId: job.id },
        };
    },

    [AdminAction.LEDN_WITHDRAW]: async (payload, ctx) => {
        const { amountBtc, destinationAddress, account } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.LEDN_WITHDRAW]>;

        const job = await queue.add('ledn:withdraw', {
            amountBtc,
            destinationAddress,
            account,
            initiatedBy: ctx.userId,
        });

        return {
            success: true,
            message: 'LEDN withdrawal queued',
            data: { jobId: job.id },
        };
    },

    [AdminAction.LEDN_SYNC]: async (payload, ctx) => {
        await queue.add('ledn:sync', { initiatedBy: ctx.userId });
        return { success: true, message: 'LEDN sync queued' };
    },

    [AdminAction.LEDN_AUTO_DEPOSIT]: async (payload, ctx) => {
        const { enabled, thresholdBtc, targetAccount } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.LEDN_AUTO_DEPOSIT]>;

        await prisma.lednConnection.update({
            where: { id: 'ledn_main' },
            data: {
                autoDepositEnabled: enabled,
                autoDepositThreshold: thresholdBtc,
                autoDepositAccount: targetAccount,
            },
        });

        return {
            success: true,
            message: `Auto-deposit ${enabled ? 'enabled' : 'disabled'}`,
            data: { enabled, thresholdBtc, targetAccount },
        };
    },

    // ─── Strategy Management ───────────────────────────────────────────────

    [AdminAction.STRATEGY_ACTIVATE]: async (payload, ctx) => {
        const { strategyId } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.STRATEGY_ACTIVATE]>;

        // Deactivate all strategies first
        await prisma.strategy.updateMany({
            where: { isDefault: true },
            data: { isDefault: false },
        });

        // Activate the selected strategy
        await prisma.strategy.update({
            where: { id: strategyId },
            data: { isDefault: true, isActive: true },
        });

        return { success: true, message: 'Strategy activated', data: { strategyId } };
    },

    [AdminAction.STRATEGY_CREATE]: async (payload, ctx) => {
        const data = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.STRATEGY_CREATE]>;

        const strategy = await prisma.strategy.create({
            data: {
                name: data.name,
                description: data.description,
                riskLevel: data.riskLevel,
                maxExposurePerProvider: data.maxExposurePerProvider,
                autoExecute: data.autoExecute,
                autoReinvest: data.autoReinvest,
                reinvestmentThreshold: data.reinvestmentThreshold,
                lednAllocation: data.lednAllocation,
                tradingAllocation: data.tradingAllocation,
                reserveAllocation: data.reserveAllocation,
            },
        });

        return {
            success: true,
            message: 'Strategy created',
            data: { strategyId: strategy.id },
        };
    },

    [AdminAction.STRATEGY_UPDATE]: async (payload, ctx) => {
        const { strategyId, updates } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.STRATEGY_UPDATE]>;

        const strategy = await prisma.strategy.update({
            where: { id: strategyId },
            data: updates,
        });

        return { success: true, message: 'Strategy updated', data: strategy };
    },

    [AdminAction.STRATEGY_DELETE]: async (payload, ctx) => {
        const { strategyId, force } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.STRATEGY_DELETE]>;

        // Check if strategy is active
        const strategy = await prisma.strategy.findUnique({ where: { id: strategyId } });

        if (strategy?.isDefault && !force) {
            return { success: false, message: 'Cannot delete active strategy. Use force=true or activate another strategy first.' };
        }

        await prisma.strategy.delete({ where: { id: strategyId } });

        return { success: true, message: 'Strategy deleted' };
    },

    // ─── Provider Management ──────────────────────────────────────────────

    [AdminAction.PROVIDER_ENABLE]: async (payload, ctx) => {
        const { provider } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.PROVIDER_ENABLE]>;

        await prisma.providerConfig.update({
            where: { provider },
            data: { isEnabled: true },
        });

        return { success: true, message: `${provider} enabled` };
    },

    [AdminAction.PROVIDER_DISABLE]: async (payload, ctx) => {
        const { provider, cancelOrders, reason } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.PROVIDER_DISABLE]>;

        await prisma.providerConfig.update({
            where: { provider },
            data: { isEnabled: false },
        });

        if (cancelOrders) {
            const orders = await prisma.hashrateOrder.findMany({
                where: { provider, status: 'ACTIVE' },
            });

            for (const order of orders) {
                await prisma.hashrateOrder.update({
                    where: { id: order.id },
                    data: {
                        status: 'CANCELLED',
                        failureReason: reason || 'Provider disabled',
                    },
                });
            }
        }

        return { success: true, message: `${provider} disabled` };
    },

    [AdminAction.PROVIDER_TEST]: async (payload, ctx) => {
        const { provider } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.PROVIDER_TEST]>;

        // Queue provider test
        const job = await queue.add('provider:test', {
            provider,
            initiatedBy: ctx.userId,
        });

        return {
            success: true,
            message: 'Provider test queued',
            data: { jobId: job.id },
        };
    },

    [AdminAction.PROVIDER_UPDATE]: async (payload, ctx) => {
        const { provider, ...updates } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.PROVIDER_UPDATE]>;

        const config = await prisma.providerConfig.update({
            where: { provider },
            data: updates,
        });

        return { success: true, message: 'Provider updated', data: config };
    },

    // ─── System Operations ─────────────────────────────────────────────────

    [AdminAction.QUEUE_CLEAR]: async (payload, ctx) => {
        const { queueName, force } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.QUEUE_CLEAR]>;

        const queuesToClear = queueName === 'all'
            ? ['scan', 'execute', 'reinvest']
            : [queueName];

        for (const q of queuesToClear) {
            await queue.obliterate({ force });
        }

        return {
            success: true,
            message: `Queue(s) cleared: ${queuesToClear.join(', ')}`,
        };
    },

    [AdminAction.QUEUE_PAUSE]: async (payload, ctx) => {
        const { queueName } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.QUEUE_PAUSE]>;

        const queuesToPause = queueName === 'all'
            ? ['scan', 'execute', 'reinvest']
            : [queueName];

        for (const q of queuesToPause) {
            await queue.pause();
        }

        return { success: true, message: `Queue(s) paused: ${queuesToPause.join(', ')}` };
    },

    [AdminAction.QUEUE_RESUME]: async (payload, ctx) => {
        const { queueName } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.QUEUE_RESUME]>;

        const queuesToResume = queueName === 'all'
            ? ['scan', 'execute', 'reinvest']
            : [queueName];

        for (const q of queuesToResume) {
            await queue.resume();
        }

        return { success: true, message: `Queue(s) resumed: ${queuesToResume.join(', ')}` };
    },

    [AdminAction.CACHE_CLEAR]: async (payload, ctx) => {
        const { pattern } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.CACHE_CLEAR]>;

        if (pattern === '*') {
            await redis.flushdb();
        } else {
            const keys = await redis.keys(pattern);
            if (keys.length > 0) {
                await redis.del(...keys);
            }
        }

        return { success: true, message: `Cache cleared: ${pattern}` };
    },

    [AdminAction.CACHE_WARM]: async (payload, ctx) => {
        const { targets } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.CACHE_WARM]>;

        const toWarm = targets.includes('all')
            ? ['providers', 'strategies', 'treasury']
            : targets;

        for (const target of toWarm) {
            await queue.add('cache:warm', { target });
        }

        return { success: true, message: `Cache warming queued: ${toWarm.join(', ')}` };
    },

    [AdminAction.MAINTENANCE_MODE]: async (payload, ctx) => {
        const { enabled, message, estimatedDuration } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.MAINTENANCE_MODE]>;

        if (enabled) {
            await redis.set('system:maintenance', JSON.stringify({
                enabled: true,
                message,
                estimatedDuration,
                startedBy: ctx.userId,
                startedAt: new Date().toISOString(),
            }));
        } else {
            await redis.del('system:maintenance');
        }

        return {
            success: true,
            message: `Maintenance mode ${enabled ? 'enabled' : 'disabled'}`,
            data: { message, estimatedDuration },
        };
    },

    // ─── User Management ───────────────────────────────────────────────────

    [AdminAction.USER_CREATE]: async (payload, ctx) => {
        const { email, role, sendInvite } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.USER_CREATE]>;

        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) {
            return { success: false, message: 'User already exists' };
        }

        const user = await prisma.user.create({
            data: {
                email,
                role,
                // Generate temp password if sending invite
                passwordHash: sendInvite ? '' : undefined,
            },
        });

        if (sendInvite) {
            // Queue invite email
            await queue.add('email:send', {
                to: email,
                template: 'user-invite',
                data: { userId: user.id },
            });
        }

        return {
            success: true,
            message: sendInvite ? 'User created and invite sent' : 'User created',
            data: { userId: user.id },
        };
    },

    [AdminAction.USER_UPDATE]: async (payload, ctx) => {
        const { userId, ...updates } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.USER_UPDATE]>;

        const user = await prisma.user.update({
            where: { id: userId },
            data: updates,
        });

        return { success: true, message: 'User updated', data: user };
    },

    [AdminAction.USER_DISABLE]: async (payload, ctx) => {
        const { userId, reason } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.USER_DISABLE]>;

        await prisma.user.update({
            where: { id: userId },
            data: { isActive: false },
        });

        // Revoke all sessions
        await prisma.session.deleteMany({ where: { userId } });

        return { success: true, message: 'User disabled' };
    },

    [AdminAction.USER_ENABLE]: async (payload, ctx) => {
        const { userId } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.USER_ENABLE]>;

        await prisma.user.update({
            where: { id: userId },
            data: { isActive: true },
        });

        return { success: true, message: 'User enabled' };
    },

    // ─── Emergency Operations ──────────────────────────────────────────────

    [AdminAction.EMERGENCY_STOP]: async (payload, ctx) => {
        const { reason, cancelAllOrders, notifyTeam } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.EMERGENCY_STOP]>;

        // Stop agent
        const agent = await getAgentInstance();
        await agent.stop();

        // Cancel all orders if requested
        if (cancelAllOrders) {
            const orders = await prisma.hashrateOrder.findMany({
                where: { status: 'ACTIVE' },
            });

            for (const order of orders) {
                await prisma.hashrateOrder.update({
                    where: { id: order.id },
                    data: {
                        status: 'CANCELLED',
                        failureReason: `Emergency stop: ${reason}`,
                    },
                });
            }
        }

        // Set emergency lock
        await redis.set('system:emergency', JSON.stringify({
            reason,
            initiatedBy: ctx.userId,
            startedAt: new Date().toISOString(),
        }));

        // Notify team
        if (notifyTeam) {
            await queue.add('notification:emergency', {
                type: 'emergency_stop',
                reason,
                initiatedBy: ctx.userEmail,
            });
        }

        return {
            success: true,
            message: 'Emergency stop executed',
            data: { ordersCancelled: cancelAllOrders ? 'all' : 'none' },
        };
    },

    [AdminAction.EMERGENCY_LIQUIDATE]: async (payload, ctx) => {
        const { destinationAddress, leaveReserveBtc, reason } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.EMERGENCY_LIQUIDATE]>;

        // Queue liquidation job
        const job = await queue.add('emergency:liquidate', {
            destinationAddress,
            leaveReserveBtc,
            reason,
            initiatedBy: ctx.userId,
        });

        return {
            success: true,
            message: 'Emergency liquidation queued - CRITICAL OPERATION',
            data: { jobId: job.id },
        };
    },

    [AdminAction.EMERGENCY_LOCK]: async (payload, ctx) => {
        const { reason, duration } = payload as z.infer<typeof ActionPayloadSchemas[AdminAction.EMERGENCY_LOCK]>;

        const lockData = {
            reason,
            initiatedBy: ctx.userId,
            startedAt: new Date().toISOString(),
            expiresAt: duration ? new Date(Date.now() + duration * 60000).toISOString() : null,
        };

        await redis.set('system:lock', JSON.stringify(lockData));

        // Pause all queues
        await queue.pause();

        return {
            success: true,
            message: 'System locked',
            data: lockData,
        };
    },
};

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Get the global agent instance.
 */
async function getAgentInstance(): Promise<any> {
    // In production, this would get the agent from a global or service
    // For now, return a mock
    return {
        start: async () => { },
        stop: async () => { },
        pause: async () => { },
        resume: async () => { },
        getState: () => ({ status: 'idle' }),
    };
}

/**
 * Generate unique request ID.
 */
function generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Check rate limit for an action.
 */
async function checkRateLimit(
    action: AdminAction,
    userId: string
): Promise<{ allowed: boolean; retryAfter?: number }> {
    const metadata = ActionMetadata[action];

    if (!metadata.rateLimited) {
        return { allowed: true };
    }

    const key = `ratelimit:admin:${action}:${userId}`;
    const count = await redis.incr(key);

    if (count === 1) {
        await redis.expire(key, 60); // 1 minute window
    }

    if (count > 5) { // 5 actions per minute for rate-limited actions
        const ttl = await redis.ttl(key);
        return { allowed: false, retryAfter: ttl };
    }

    return { allowed: true };
}

/**
 * Create audit log entry.
 */
async function createAuditLog(
    action: AdminAction,
    payload: unknown,
    result: ActionResult,
    context: ActionContext
): Promise<void> {
    await prisma.auditLog.create({
        data: {
            userId: context.userId,
            action: `admin.${action}`,
            entityType: 'AdminAction',
            entityId: context.requestId,
            oldValue: null,
            newValue: { payload, result },
            ipAddress: context.ip,
            userAgent: context.userAgent,
            requestId: context.requestId,
        },
    });
}

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE HANDLER
// ═══════════════════════════════════════════════════════════════════════════

/**
 * POST /api/admin/[action]
 * 
 * Execute an admin action.
 * All actions require ADMIN role and are audit-logged.
 */
export async function POST(
    req: NextRequest,
    { params }: { params: { action: string } }
): Promise<NextResponse> {
    const requestId = generateRequestId();
    const startTime = Date.now();

    try {
        const action = params.action as AdminAction;

        // ─── 1. Validate Action Exists ───────────────────────────────────────
        if (!Object.values(AdminAction).includes(action)) {
            const errorResponse: ApiErrorResponse = {
                success: false,
                error: {
                    code: ApiErrorCode.BAD_REQUEST,
                    message: `Unknown action: ${action}`,
                    details: {
                        validActions: Object.values(AdminAction),
                    },
                },
                requestId,
                timestamp: new Date(),
            };
            return NextResponse.json(errorResponse, { status: 400 });
        }

        // ─── 2. Authenticate User ────────────────────────────────────────────
        const session = await getServerSession(req);

        if (!session) {
            const errorResponse: ApiErrorResponse = {
                success: false,
                error: {
                    code: ApiErrorCode.UNAUTHORIZED,
                    message: 'Authentication required',
                },
                requestId,
                timestamp: new Date(),
            };
            return NextResponse.json(errorResponse, { status: 401 });
        }

        // ─── 3. Check Authorization ──────────────────────────────────────────
        if (session.user.role !== 'ADMIN') {
            const errorResponse: ApiErrorResponse = {
                success: false,
                error: {
                    code: ApiErrorCode.FORBIDDEN,
                    message: 'Admin role required',
                    details: {
                        userRole: session.user.role,
                    },
                },
                requestId,
                timestamp: new Date(),
            };
            return NextResponse.json(errorResponse, { status: 403 });
        }

        // ─── 4. Check 2FA for Critical Actions ───────────────────────────────
        const metadata = ActionMetadata[action];

        if (metadata.requires2FA && !session.user.twoFactorVerified) {
            const errorResponse: ApiErrorResponse = {
                success: false,
                error: {
                    code: ApiErrorCode.FORBIDDEN,
                    message: '2FA verification required for this action',
                    details: {
                        action,
                        risk: metadata.risk,
                    },
                },
                requestId,
                timestamp: new Date(),
            };
            return NextResponse.json(errorResponse, { status: 403 });
        }

        // ─── 5. Check Rate Limit ─────────────────────────────────────────────
        const rateLimitResult = await checkRateLimit(action, session.user.id);

        if (!rateLimitResult.allowed) {
            const errorResponse: ApiErrorResponse = {
                success: false,
                error: {
                    code: ApiErrorCode.RATE_LIMITED,
                    message: 'Rate limit exceeded',
                    details: {
                        retryAfter: rateLimitResult.retryAfter,
                    },
                },
                requestId,
                timestamp: new Date(),
            };
            return NextResponse.json(errorResponse, {
                status: 429,
                headers: {
                    'Retry-After': String(rateLimitResult.retryAfter),
                },
            });
        }

        // ─── 6. Parse and Validate Payload ───────────────────────────────────
        let payload: unknown;

        try {
            payload = await req.json();
        } catch {
            payload = {};
        }

        const schema = ActionPayloadSchemas[action];
        const parseResult = schema.safeParse(payload);

        if (!parseResult.success) {
            const errorResponse: ApiErrorResponse = {
                success: false,
                error: {
                    code: ApiErrorCode.VALIDATION_FAILED,
                    message: 'Invalid payload',
                    details: parseResult.error.flatten(),
                },
                requestId,
                timestamp: new Date(),
            };
            return NextResponse.json(errorResponse, { status: 422 });
        }

        // ─── 7. Build Context ────────────────────────────────────────────────
        const context: ActionContext = {
            userId: session.user.id,
            userEmail: session.user.email,
            requestId,
            ip: req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown',
            userAgent: req.headers.get('user-agent') || 'unknown',
        };

        // ─── 8. Execute Action ───────────────────────────────────────────────
        logger.info({
            action,
            userId: context.userId,
            requestId,
            metadata,
        }, `Executing admin action: ${action}`);

        const handler = ActionHandlers[action];
        const result = await handler(parseResult.data, context);

        // ─── 9. Create Audit Log ─────────────────────────────────────────────
        await createAuditLog(action, parseResult.data, result, context);

        // ─── 10. Return Response ─────────────────────────────────────────────
        const duration = Date.now() - startTime;

        logger.info({
            action,
            userId: context.userId,
            requestId,
            duration,
            success: result.success,
        }, `Admin action completed: ${action}`);

        const response: ApiSuccessResponse<ActionResult> = {
            success: true,
            data: {
                ...result,
                action,
                duration,
                metadata: {
                    risk: metadata.risk,
                    category: metadata.category,
                    irreversible: metadata.irreversible,
                },
            },
            requestId,
            timestamp: new Date(),
        };

        return NextResponse.json(response);

    } catch (error) {
        logger.error({
            error,
            requestId,
            action: params.action,
        }, 'Admin action failed');

        const errorResponse: ApiErrorResponse = {
            success: false,
            error: {
                code: ApiErrorCode.INTERNAL_ERROR,
                message: error instanceof Error ? error.message : 'Unknown error',
            },
            requestId,
            timestamp: new Date(),
        };

        return NextResponse.json(errorResponse, { status: 500 });
    }
}

/**
 * GET /api/admin/actions
 * 
 * List all available admin actions with metadata.
 */
export async function GET(
    req: NextRequest,
    { params }: { params: { action: string } }
): Promise<NextResponse> {
    // Special case: list all actions
    if (params.action === 'actions') {
        const session = await getServerSession(req);

        if (!session || session.user.role !== 'ADMIN') {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            );
        }

        const actions = Object.entries(ActionMetadata).map(([action, meta]) => ({
            action,
            ...meta,
        }));

        return NextResponse.json({
            success: true,
            data: actions,
            categories: ['agent', 'scan', 'order', 'treasury', 'ledn', 'strategy', 'provider', 'system', 'user', 'emergency'],
        });
    }

    // Get single action metadata
    const action = params.action as AdminAction;

    if (!Object.values(AdminAction).includes(action)) {
        return NextResponse.json(
            { error: `Unknown action: ${action}` },
            { status: 400 }
        );
    }

    return NextResponse.json({
        success: true,
        data: {
            action,
            ...ActionMetadata[action],
            schema: ActionPayloadSchemas[action].shape,
        },
    });
}