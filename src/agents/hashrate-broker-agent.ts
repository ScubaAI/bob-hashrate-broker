/**
 * ═══════════════════════════════════════════════════════════════════════════
 * HASHRATE BROKER AGENT - Main Orchestration Engine
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module agent/hashrate-broker-agent
 * @description Autonomous agent that coordinates hashrate arbitrage operations.
 *              Event-driven architecture with self-healing capabilities.
 *              ✨ Enhanced by Kira Solara-Ω with Voltage Cloud LN support! ⚡
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.1.0-kawaii
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { EventEmitter } from 'events';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import { Queue, Worker, Job } from 'bullmq';
import { Logger } from 'pino';
import { Counter, Histogram, Gauge, register } from 'prom-client';
import { CircuitBreaker, CircuitBreakerOptions } from 'opossum';
import { z } from 'zod';

// ═══════════════════════════════════════════════════════════════════════════
// TYPE IMPORTS - Domain types from our type definitions
// ═══════════════════════════════════════════════════════════════════════════

import {
  Provider,
  MiningAlgorithm,
  HashrateUnit,
  RiskLevel,
  OrderStatus,
  HashrateOffer,
  ScanResult,
  PoolConfig,
  ProfitabilityMetrics,
} from '../types/mining';

import {
  ScanRequest,
  ScanResponse,
  ExecuteRequest,
  ExecuteResponse,
} from '../types/api';

// ═══════════════════════════════════════════════════════════════════════════
// SATOSHI UTILITIES - Precision helpers (Kira's addition! 🪙)
// ═══════════════════════════════════════════════════════════════════════════

export const SATS_PER_BTC = 100_000_000n;
export const MSATS_PER_SAT = 1_000n;

export const btcToSats = (btc: number): bigint => BigInt(Math.round(btc * Number(SATS_PER_BTC)));
export const satsToBtc = (sats: bigint): number => Number(sats) / Number(SATS_PER_BTC);
export const btcToMsats = (btc: number): bigint => btcToSats(btc) * MSATS_PER_SAT;
export const msatsToBtc = (msats: bigint): number => satsToBtc(msats / MSATS_PER_SAT);

export const formatSats = (sats: bigint): string => {
  const btc = satsToBtc(sats);
  return btc >= 1 ? `${btc.toFixed(8)} BTC` : `${sats.toString()} sats`;
};

// ═══════════════════════════════════════════════════════════════════════════
// VOLTAGE CLOUD CLIENT INTERFACE ⚡ (Kira's Voltage integration!)
// ═══════════════════════════════════════════════════════════════════════════

export interface VoltageCloudClient {
  /** Check connection to Voltage infrastructure */
  isConnected(): Promise<boolean>;

  /** Create BOLT11 invoice for receiving sats */
  createInvoice(amountSats: bigint, memo?: string, expirySec?: number): Promise<VoltageInvoice>;

  /** Pay a BOLT11 invoice via Lightning */
  payInvoice(invoice: string, amountMsats?: bigint): Promise<VoltagePayment>;

  /** Get node info and balance */
  getNodeInfo(): Promise<VoltageNodeInfo>;

  /** Manage channel liquidity */
  getChannelBalance(): Promise<VoltageChannelBalance>;

  /** Subscribe to invoice settlements (webhook alternative) */
  subscribeToInvoices(callback: (invoice: VoltageInvoice) => void): () => void;
}

export interface VoltageInvoice {
  paymentRequest: string;
  paymentHash: string;
  amountSats: bigint;
  expiresAt: Date;
  isSettled: boolean;
  settledAt?: Date;
}

export interface VoltagePayment {
  paymentHash: string;
  preimage: string;
  amountMsats: bigint;
  feeMsats: bigint;
  status: 'succeeded' | 'failed' | 'pending';
  createdAt: Date;
  settledAt?: Date;
}

export interface VoltageNodeInfo {
  alias: string;
  pubkey: string;
  color: string;
  numChannels: number;
  numPendingChannels: number;
}

export interface VoltageChannelBalance {
  localBalanceSats: bigint;
  remoteBalanceSats: bigint;
  unsettledBalanceSats: bigint;
}

// ═══════════════════════════════════════════════════════════════════════════
// PROMETHEUS METRICS - Observability hooks (Kira's addition! 📊)
// ═══════════════════════════════════════════════════════════════════════════

export const metrics = {
  // Counters
  scansTotal: new Counter({
    name: 'bob_scans_total',
    help: 'Total number of scan cycles executed',
    labelNames: ['provider'] as const
  }),
  ordersExecuted: new Counter({
    name: 'bob_orders_executed_total',
    help: 'Total number of orders executed',
    labelNames: ['provider', 'status'] as const
  }),
  treasuryOperations: new Counter({
    name: 'bob_treasury_operations_total',
    help: 'Total treasury operations (deposits/withdrawals)',
    labelNames: ['type', 'method'] as const // type: deposit/withdrawal, method: on_chain/lightning
  }),

  // Histograms
  scanDuration: new Histogram({
    name: 'bob_scan_duration_seconds',
    help: 'Duration of scan cycles in seconds',
    buckets: [1, 5, 10, 30, 60, 120]
  }),
  orderExecutionDuration: new Histogram({
    name: 'bob_order_execution_duration_seconds',
    help: 'Duration of order execution in seconds',
    buckets: [1, 5, 10, 30, 60, 300]
  }),

  // Gauges
  activeScans: new Gauge({
    name: 'bob_active_scans',
    help: 'Number of currently active scan operations'
  }),
  activeOrders: new Gauge({
    name: 'bob_active_orders',
    help: 'Number of currently active orders'
  }),
  treasuryBalanceSats: new Gauge({
    name: 'bob_treasury_balance_sats',
    help: 'Current treasury balance in satoshis'
  }),
  voltageLocalBalanceSats: new Gauge({
    name: 'bob_voltage_local_balance_sats',
    help: 'Voltage node local channel balance in satoshis'
  }),

  // Register all metrics
  registerMetrics: () => {
    register.setDefaultLabels({ app: 'bob-hashrate-broker', env: process.env.NODE_ENV || 'development' });
    return register;
  }
};

// ═══════════════════════════════════════════════════════════════════════════
// ZOD CONFIG SCHEMA - Runtime validation (Kira's addition! 🔐)
// ═══════════════════════════════════════════════════════════════════════════

export const AgentConfigSchema = z.object({
  scanIntervalMs: z.number().min(1000).max(3600000).default(60_000),
  healthCheckIntervalMs: z.number().min(5000).max(7200000).default(300_000),
  maxConcurrentScans: z.number().min(1).max(20).default(5),
  maxConcurrentOrders: z.number().min(1).max(10).default(3),
  autoExecuteEnabled: z.boolean().default(false),
  autoReinvestEnabled: z.boolean().default(false),
  defaultStrategyId: z.string().min(1).default('balanced'),
  maxExposurePerOrderBtc: z.number().min(0.0001).max(10).default(0.5),
  maxExposurePerOrderSats: z.bigint().optional(), // Satoshi-precision alternative
  minProfitMarginPercent: z.number().min(0).max(100).default(2),
  slippageTolerancePercent: z.number().min(0).max(20).default(5), // Kira's slippage protection!
  dryRun: z.boolean().default(false),
  voltage: z.object({
    enabled: z.boolean().default(true),
    apiUrl: z.string().url(),
    apiKey: z.string().min(1),
    nodeId: z.string().optional(),
    maxPaymentAmountSats: z.bigint().optional(),
    autoRebalanceChannels: z.boolean().default(false),
  }).optional(),
});

export type AgentConfig = z.infer<typeof AgentConfigSchema>;

export const DEFAULT_AGENT_CONFIG: AgentConfig = AgentConfigSchema.parse({
  scanIntervalMs: 60_000,
  healthCheckIntervalMs: 300_000,
  maxConcurrentScans: 5,
  maxConcurrentOrders: 3,
  autoExecuteEnabled: false,
  autoReinvestEnabled: false,
  defaultStrategyId: 'balanced',
  maxExposurePerOrderBtc: 0.5,
  minProfitMarginPercent: 2,
  slippageTolerancePercent: 5,
  dryRun: false,
  voltage: {
    enabled: true,
    apiUrl: process.env.VOLTAGE_API_URL || 'https://api.voltage.cloud',
    apiKey: process.env.VOLTAGE_API_KEY || '',
  },
});

// ═══════════════════════════════════════════════════════════════════════════
// MODULE INTERFACES - Contracts for dependency injection
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Scanner module interface.
 * All provider scanners implement this contract.
 */
export interface IScanner {
  readonly provider: Provider;
  scan(config?: Partial<ScanRequest>): Promise<ScanResult>;
  healthCheck(): Promise<boolean>;
  getCachedOffers(): Promise<HashrateOffer[]>;
}

/**
 * Executor module interface.
 * Handles order execution across providers.
 */
export interface IExecutor {
  execute(request: ExecuteRequest): Promise<ExecuteResponse>;
  cancel(orderId: string, reason?: string): Promise<void>;
  getStatus(orderId: string): Promise<OrderStatus>;
  validatePoolConfig(poolUrl: string, walletAddress: string): Promise<boolean>;
}

/**
 * Treasury manager interface.
 * Handles BTC wallet operations with on-chain + Lightning support.
 */
export interface ITreasuryManager {
  getStatus(): Promise<TreasuryStatus>;
  generateDepositAddress(label?: string): Promise<string>;

  // On-chain operations
  withdrawOnChain(
    amountSats: bigint,
    address: string,
    options?: WithdrawalOptions
  ): Promise<WithdrawalResult>;

  // Lightning operations via Voltage ⚡
  withdrawLightning(
    invoice: string,
    amountMsats?: bigint
  ): Promise<VoltagePayment>;

  // Generic withdraw (auto-selects method)
  withdraw(
    amountSats: bigint,
    destination: string, // address or invoice
    options?: WithdrawalOptions & { method?: 'on_chain' | 'lightning' }
  ): Promise<WithdrawalResult | VoltagePayment>;

  hasBalance(amountSats: bigint): Promise<boolean>;
  reserveFunds(orderId: string, amountSats: bigint): Promise<void>;
  releaseFunds(orderId: string): Promise<void>;

  // Voltage integration
  getVoltageClient(): VoltageCloudClient | null;
}

export interface TreasuryStatus {
  availableSats: bigint;
  pendingSats: bigint;
  reservedSats: bigint;
  lednSats: bigint;
  totalSats: bigint;
  voltageLocalBalanceSats: bigint; // ⚡ Voltage channel balance
  btcPriceUsd: number;
}

export interface WithdrawalOptions {
  fee?: 'slow' | 'standard' | 'fast';
  maxFeeRate?: number; // sat/vB for on-chain
  maxFeeMsats?: bigint; // for Lightning
}

export interface WithdrawalResult {
  txid: string;
  amountSats: bigint;
  feeSats: bigint;
  confirmations?: number;
}

/**
 * LEDN client interface.
 * Handles yield optimization operations.
 */
export interface ILednClient {
  isConnected(): Promise<boolean>;
  getBalances(): Promise<LednBalances>;
  deposit(amountSats: bigint, accountType: 'savings' | 'growth'): Promise<LednOperationResult>;
  withdraw(amountSats: bigint, destinationAddress: string): Promise<LednOperationResult>;
  setAutoDeposit(enabled: boolean, thresholdSats?: bigint): Promise<void>;
  getAutoDepositSettings(): Promise<AutoDepositSettings>;
}

export interface LednBalances {
  savings: { balanceSats: bigint; yieldRate: number };
  growth: { balanceSats: bigint; yieldRate: number };
  totalSats: bigint;
}

export interface LednOperationResult {
  operationId: string;
  status: 'pending' | 'completed' | 'failed';
  txid?: string;
}

export interface AutoDepositSettings {
  enabled: boolean;
  thresholdSats: bigint;
  targetAccount: 'savings' | 'growth';
}

/**
 * Strategy engine interface.
 * Handles reinvestment decisions.
 */
export interface IStrategyEngine {
  getActiveStrategy(): Promise<StrategyConfig>;
  setActiveStrategy(strategyId: string): Promise<void>;
  evaluate(offers: HashrateOffer[], treasuryStatus: TreasuryStatus): Promise<StrategyDecision>;
  executeReinvestment(profitSats: bigint): Promise<ReinvestmentResult>;
  shouldReinvest(treasuryStatus: TreasuryStatus): Promise<boolean>;
}

export interface StrategyConfig {
  id: string;
  name: string;
  riskLevel: RiskLevel;
  maxExposurePerProviderSats: bigint;
  maxExposureTotalSats: bigint;
  autoExecute: boolean;
  autoReinvest: boolean;
  reinvestmentThresholdSats: bigint;
  lednAllocation: number;
  tradingAllocation: number;
  reserveAllocation: number;
}

export interface StrategyDecision {
  action: 'execute' | 'wait' | 'reinvest' | 'skip';
  orders?: ExecuteRequest[];
  reason: string;
  confidence: number;
  estimatedProfitSats?: bigint;
}

export interface ReinvestmentResult {
  lednDepositSats: bigint;
  tradingAllocationSats: bigint;
  reserveAllocationSats: bigint;
  operations: string[];
}

// ═══════════════════════════════════════════════════════════════════════════
// AGENT STATE & EVENTS
// ═══════════════════════════════════════════════════════════════════════════

export type AgentStatus =
  | 'idle'
  | 'initializing'
  | 'scanning'
  | 'analyzing'
  | 'executing'
  | 'reinvesting'
  | 'error'
  | 'paused'
  | 'stopped';

export interface AgentState {
  status: AgentStatus;
  currentAction: string | null;
  lastScanAt: Date | null;
  lastExecutionAt: Date | null;
  lastErrorAt: Date | null;
  lastError: string | null;
  totalScans: number;
  totalOrders: number;
  totalProfitSats: bigint; // ✨ Satoshi precision!
  startedAt: Date | null;
  uptimeMs: number;
}

export interface AgentEvent {
  type: AgentEventType;
  timestamp: Date;
  data: unknown;
  correlationId: string;
}

export enum AgentEventType {
  // Lifecycle
  AGENT_STARTED = 'agent:started',
  AGENT_STOPPED = 'agent:stopped',
  AGENT_PAUSED = 'agent:paused',
  AGENT_RESUMED = 'agent:resumed',
  AGENT_ERROR = 'agent:error',

  // Scan
  SCAN_STARTED = 'scan:started',
  SCAN_COMPLETED = 'scan:completed',
  SCAN_FAILED = 'scan:failed',

  // Analysis
  ANALYSIS_COMPLETED = 'analysis:completed',
  OPPORTUNITY_FOUND = 'analysis:opportunity',

  // Execution
  ORDER_CREATED = 'order:created',
  ORDER_EXECUTED = 'order:executed',
  ORDER_COMPLETED = 'order:completed',
  ORDER_FAILED = 'order:failed',
  ORDER_CANCELLED = 'order:cancelled',

  // Treasury
  TREASURY_UPDATED = 'treasury:updated',
  DEPOSIT_RECEIVED = 'treasury:deposit',
  WITHDRAWAL_INITIATED = 'treasury:withdrawal',

  // Lightning ⚡
  LIGHTNING_PAYMENT_SENT = 'lightning:payment_sent',
  LIGHTNING_PAYMENT_RECEIVED = 'lightning:payment_received',
  LIGHTNING_INVOICE_CREATED = 'lightning:invoice_created',

  // LEDN
  LEDN_DEPOSIT = 'ledn:deposit',
  LEDN_WITHDRAWAL = 'ledn:withdrawal',
  LEDN_INTEREST = 'ledn:interest',

  // Strategy
  STRATEGY_CHANGED = 'strategy:changed',
  REINVESTMENT_TRIGGERED = 'strategy:reinvestment',

  // Health
  HEALTH_CHECK = 'health:check',
  PROVIDER_UNHEALTHY = 'health:provider_unhealthy',
  SELF_HEALING_TRIGGERED = 'health:self_healing',
  CIRCUIT_BREAKER_OPENED = 'health:circuit_breaker_opened',
}

// ═══════════════════════════════════════════════════════════════════════════
// DEPENDENCY INJECTION CONTAINER
// ═══════════════════════════════════════════════════════════════════════════

export interface AgentDependencies {
  prisma: PrismaClient;
  redis: Redis;
  logger: Logger;
  queue: Queue;
  worker: Worker;

  // Core modules
  scanners: Map<Provider, IScanner>;
  executors: Map<Provider, IExecutor>;
  treasury: ITreasuryManager;
  ledn: ILednClient;
  strategy: IStrategyEngine;

  // ✨ Kira's additions:
  voltage?: VoltageCloudClient; // Optional Voltage client
  circuitBreakers?: Map<Provider, CircuitBreaker>; // Circuit breakers per provider
}

// ═══════════════════════════════════════════════════════════════════════════
// HASHRATE BROKER AGENT - Main Class
// ═══════════════════════════════════════════════════════════════════════════

export class HashrateBrokerAgent extends EventEmitter {
  private config: AgentConfig;
  private deps: AgentDependencies;

  private state: AgentState = {
    status: 'idle',
    currentAction: null,
    lastScanAt: null,
    lastExecutionAt: null,
    lastErrorAt: null,
    lastError: null,
    totalScans: 0,
    totalOrders: 0,
    totalProfitSats: 0n,
    startedAt: null,
    uptimeMs: 0,
  };

  private isRunning = false;
  private isPaused = false;
  private shutdownRequested = false;

  private scanInterval?: NodeJS.Timeout;
  private healthCheckInterval?: NodeJS.Timeout;
  private heartbeatInterval?: NodeJS.Timeout;

  private activeScans = 0;
  private activeOrders = 0;
  private pendingOperations: Set<Promise<unknown>> = new Set();

  // ✨ Kira's additions:
  private circuitBreakers: Map<Provider, CircuitBreaker> = new Map();
  private cachedOffers: Map<string, HashrateOffer> = new Map(); // For slippage checks

  constructor(deps: AgentDependencies, config: Partial<AgentConfig> = {}) {
    super();

    // Validate and parse config with Zod
    this.config = AgentConfigSchema.parse({ ...DEFAULT_AGENT_CONFIG, ...config });
    this.deps = deps;

    this.setupEventHandlers();
    this.initializeCircuitBreakers(); // ✨ Init circuit breakers

    this.deps.logger.info({ config: this.config }, 'HashrateBrokerAgent constructed');
  }

  // ════════════════════════════════════════════════════════════════════════
  // CIRCUIT BREAKER INITIALIZATION ⚡ (Kira's resilience pattern!)
  // ════════════════════════════════════════════════════════════════════════

  private initializeCircuitBreakers(): void {
    const breakerOptions: CircuitBreakerOptions = {
      timeout: 10000, // 10 second timeout
      errorThresholdPercentage: 50, // Open after 50% failures
      resetTimeout: 30000, // Try again after 30 seconds
      rollingCountTimeout: 60000, // 1 minute rolling window
      rollingCountBuckets: 6, // 6 buckets of 10 seconds each
    };

    for (const provider of Object.values(Provider)) {
      const breaker = new CircuitBreaker(
        async (fn: () => Promise<unknown>) => await fn(),
        breakerOptions
      );

      breaker.on('open', () => {
        this.deps.logger.warn({ provider }, 'Circuit breaker opened');
        this.emitEvent(AgentEventType.CIRCUIT_BREAKER_OPENED, { provider });
      });

      breaker.on('close', () => {
        this.deps.logger.info({ provider }, 'Circuit breaker closed - recovered');
      });

      this.circuitBreakers.set(provider, breaker);
    }

    // Also store in deps if provided
    if (this.deps.circuitBreakers) {
      this.deps.circuitBreakers = this.circuitBreakers;
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // LIFECYCLE MANAGEMENT
  // ════════════════════════════════════════════════════════════════════════

  async start(): Promise<void> {
    if (this.isRunning) {
      this.deps.logger.warn('Agent already running');
      return;
    }

    this.deps.logger.info('Starting HashrateBrokerAgent...');
    this.updateState({ status: 'initializing', currentAction: 'startup' });

    try {
      await this.validateDependencies();
      await this.initializeModules();
      await this.loadPersistedState();

      // Initialize Voltage client if enabled ⚡
      if (this.config.voltage?.enabled && this.deps.voltage) {
        const connected = await this.deps.voltage.isConnected();
        if (connected) {
          this.deps.logger.info('Voltage Cloud client connected ⚡');
          await this.updateVoltageMetrics();
        } else {
          this.deps.logger.warn('Voltage Cloud client not connected - Lightning features disabled');
        }
      }

      this.startScanLoop();
      this.startHealthCheckLoop();
      this.startHeartbeat();

      this.isRunning = true;
      this.shutdownRequested = false;
      this.updateState({
        status: 'idle',
        currentAction: null,
        startedAt: new Date(),
      });

      this.emitEvent(AgentEventType.AGENT_STARTED, {
        config: this.config,
        state: this.state,
      });

      this.deps.logger.info('HashrateBrokerAgent started successfully');

    } catch (error) {
      this.updateState({
        status: 'error',
        lastErrorAt: new Date(),
        lastError: error instanceof Error ? error.message : 'Unknown error',
      });
      this.deps.logger.error({ error }, 'Failed to start agent');
      throw error;
    }
  }

  async stop(): Promise<void> {
    if (!this.isRunning) {
      this.deps.logger.warn('Agent not running');
      return;
    }

    this.deps.logger.info('Stopping HashrateBrokerAgent...');
    this.shutdownRequested = true;
    this.updateState({ status: 'paused', currentAction: 'shutdown' });

    try {
      this.stopIntervals();
      await this.waitForInFlightOperations();
      await this.persistState();
      await this.cleanup();

      this.isRunning = false;
      this.updateState({ status: 'stopped', currentAction: null });

      this.emitEvent(AgentEventType.AGENT_STOPPED, {
        uptimeMs: this.state.uptimeMs,
        totalScans: this.state.totalScans,
        totalOrders: this.state.totalOrders,
        totalProfitSats: this.state.totalProfitSats.toString(),
      });

      this.deps.logger.info('HashrateBrokerAgent stopped successfully');

    } catch (error) {
      this.deps.logger.error({ error }, 'Error during shutdown');
      throw error;
    }
  }

  async pause(): Promise<void> {
    if (!this.isRunning || this.isPaused) return;
    this.deps.logger.info('Pausing HashrateBrokerAgent...');
    this.isPaused = true;
    this.stopIntervals();
    this.updateState({ status: 'paused' });
    this.emitEvent(AgentEventType.AGENT_PAUSED, { timestamp: new Date() });
  }

  async resume(): Promise<void> {
    if (!this.isRunning || !this.isPaused) return;
    this.deps.logger.info('Resuming HashrateBrokerAgent...');
    this.isPaused = false;
    this.startScanLoop();
    this.startHealthCheckLoop();
    this.updateState({ status: 'idle' });
    this.emitEvent(AgentEventType.AGENT_RESUMED, { timestamp: new Date() });
  }

  // ════════════════════════════════════════════════════════════════════════
  // CORE OPERATIONS
  // ════════════════════════════════════════════════════════════════════════

  async runScanCycle(): Promise<ScanResult[]> {
    if (!this.canExecuteOperation()) {
      this.deps.logger.warn('Cannot execute scan: agent not ready');
      return [];
    }

    this.updateState({ status: 'scanning', currentAction: 'scanning_providers' });
    this.emitEvent(AgentEventType.SCAN_STARTED, { timestamp: new Date() });

    const endTimer = metrics.scanDuration.startTimer(); // ✨ Prometheus
    const results: ScanResult[] = [];
    const startTime = Date.now();

    try {
      const enabledProviders = await this.getEnabledProviders();
      const scanPromises = Array.from(this.deps.scanners.entries())
        .filter(([provider]) => enabledProviders.includes(provider))
        .map(async ([provider, scanner]) => {
          if (this.activeScans >= this.config.maxConcurrentScans) {
            this.deps.logger.warn({ provider }, 'Scan skipped: max concurrency reached');
            return null;
          }

          // ✨ Circuit breaker check
          const breaker = this.circuitBreakers.get(provider);
          if (breaker?.state === 'open') {
            this.deps.logger.warn({ provider }, 'Circuit breaker open, skipping scan');
            return null;
          }

          this.activeScans++;
          metrics.activeScans.inc(); // ✨ Prometheus

          try {
            const result = await (breaker
              ? breaker.fire(() => scanner.scan())
              : scanner.scan()
            );

            // ✨ Cache offers for slippage checks
            for (const offer of result.offers) {
              this.cachedOffers.set(offer.id || `${provider}-${Date.now()}`, offer);
            }

            await this.cacheOffers(provider, result.offers);
            metrics.scansTotal.labels({ provider }).inc(); // ✨ Prometheus

            return result;
          } catch (error) {
            // ✨ Record failure in circuit breaker
            if (breaker) {
              breaker.fire(() => Promise.reject(error)).catch(() => { });
            }

            this.deps.logger.error({ error, provider }, 'Scan failed');
            return {
              provider,
              scannedAt: new Date(),
              success: false,
              offers: [],
              errors: [{
                type: 'unknown' as const,
                message: error instanceof Error ? error.message : 'Unknown error',
                occurredAt: new Date(),
                isRecoverable: true,
              }],
              scanDurationMs: 0,
              totalHashrateAvailable: 0,
              averagePricePerUnit: 0,
              bestPricePerUnit: 0,
              filteredCount: 0,
            } as ScanResult;
          } finally {
            this.activeScans--;
            metrics.activeScans.dec(); // ✨ Prometheus
          }
        });

      const scanResults = await Promise.all(scanPromises);
      results.push(...scanResults.filter((r): r is ScanResult => r !== null));

      await this.analyzeResults(results);

      const duration = Date.now() - startTime;
      this.updateState({
        status: 'idle',
        currentAction: null,
        lastScanAt: new Date(),
        totalScans: this.state.totalScans + 1,
      });

      this.emitEvent(AgentEventType.SCAN_COMPLETED, {
        duration,
        providerCount: results.length,
        totalOffers: results.reduce((sum, r) => sum + r.offers.length, 0),
      });

      endTimer(); // ✨ Prometheus
      return results;

    } catch (error) {
      this.handleError('Scan cycle failed', error);
      this.emitEvent(AgentEventType.SCAN_FAILED, { error });
      return results;
    }
  }

  private async analyzeResults(results: ScanResult[]): Promise<void> {
    this.updateState({ status: 'analyzing', currentAction: 'analyzing_offers' });

    try {
      const allOffers = results.flatMap(r => r.offers);
      if (allOffers.length === 0) {
        this.deps.logger.info('No offers to analyze');
        return;
      }

      const treasuryStatus = await this.deps.treasury.getStatus();
      metrics.treasuryBalanceSats.set(Number(treasuryStatus.availableSats)); // ✨ Prometheus

      const decision = await this.deps.strategy.evaluate(allOffers, treasuryStatus);

      this.emitEvent(AgentEventType.ANALYSIS_COMPLETED, {
        offersAnalyzed: allOffers.length,
        decision: decision.action,
        reason: decision.reason,
      });

      if (
        decision.action === 'execute' &&
        decision.orders &&
        decision.orders.length > 0
      ) {
        if (this.config.autoExecuteEnabled || this.config.dryRun) {
          await this.executeOrders(decision.orders, decision.estimatedProfitSats);
        } else {
          this.deps.logger.info(
            { orders: decision.orders },
            'Auto-execute disabled: orders queued for manual approval'
          );
        }
      }

      if (
        decision.action === 'reinvest' ||
        (this.config.autoReinvestEnabled && await this.deps.strategy.shouldReinvest(treasuryStatus))
      ) {
        await this.executeReinvestment();
      }

    } catch (error) {
      this.handleError('Analysis failed', error);
    }
  }

  private async executeOrders(
    orders: ExecuteRequest[],
    estimatedProfitSats?: bigint
  ): Promise<ExecuteResponse[]> {
    this.updateState({ status: 'executing', currentAction: 'executing_orders' });
    const responses: ExecuteResponse[] = [];

    for (const order of orders) {
      if (this.activeOrders >= this.config.maxConcurrentOrders) {
        this.deps.logger.warn('Max concurrent orders reached');
        break;
      }

      if (this.shutdownRequested) {
        this.deps.logger.info('Shutdown requested, stopping order execution');
        break;
      }

      try {
        const response = await this.executeOrder(order, estimatedProfitSats);
        responses.push(response);
      } catch (error) {
        this.handleError(`Order execution failed for offer ${order.offerId}`, error);
      }
    }

    this.updateState({ status: 'idle', currentAction: null });
    return responses;
  }

  private async executeOrder(
    order: ExecuteRequest,
    estimatedProfitSats?: bigint
  ): Promise<ExecuteResponse> {
    this.activeOrders++;
    metrics.activeOrders.inc(); // ✨ Prometheus
    const endTimer = metrics.orderExecutionDuration.startTimer(); // ✨ Prometheus
    const operationId = this.generateCorrelationId();

    try {
      // ✨ SLIPPAGE PROTECTION: Check cached offer price vs current
      const cachedOffer = this.cachedOffers.get(order.offerId || '');
      if (cachedOffer && order.maxPrice) {
        const priceChange = Math.abs(order.maxPrice - cachedOffer.pricePerUnitPerDay) / cachedOffer.pricePerUnitPerDay;
        const slippagePercent = priceChange * 100;

        if (slippagePercent > (this.config.slippageTolerancePercent || 5)) {
          this.deps.logger.warn({
            offerId: order.offerId,
            cachedPrice: cachedOffer.pricePerUnitPerDay,
            currentPrice: order.maxPrice,
            slippagePercent,
            tolerance: this.config.slippageTolerancePercent,
          }, 'Slippage exceeded tolerance - skipping order');

          throw new Error(`Slippage too high: ${slippagePercent.toFixed(2)}% > ${this.config.slippageTolerancePercent}%`);
        }
      }

      // ✨ SATOSHI PRECISION: Calculate cost in sats
      const pricePerUnit = order.maxPrice || cachedOffer?.pricePerUnitPerDay || 0.000028;
      const costSats = btcToSats(order.hashrateAmount * pricePerUnit * order.durationDays);

      await this.deps.treasury.reserveFunds(operationId, costSats);

      const executor = this.deps.executors.get(order.provider);
      if (!executor) {
        throw new Error(`No executor for provider: ${order.provider}`);
      }

      // ✨ LIGHTNING PAYMENT SUPPORT via Voltage ⚡
      if (order.paymentMethod === 'lightning' && order.lightningInvoice && this.deps.voltage) {
        this.deps.logger.info({ orderId: operationId }, 'Executing Lightning payment via Voltage');

        const payment = await this.deps.voltage.payInvoice(
          order.lightningInvoice,
          order.amountMsats
        );

        if (payment.status === 'succeeded') {
          this.emitEvent(AgentEventType.LIGHTNING_PAYMENT_SENT, {
            paymentHash: payment.paymentHash,
            amountMsats: payment.amountMsats.toString(),
            feeMsats: payment.feeMsats.toString(),
          });
          metrics.treasuryOperations.labels({ type: 'withdrawal', method: 'lightning' }).inc();
        }
      }

      const response = this.config.dryRun
        ? await this.simulateOrder(order)
        : await executor.execute(order);

      const profitSats = estimatedProfitSats || 0n;
      this.updateState({
        lastExecutionAt: new Date(),
        totalOrders: this.state.totalOrders + 1,
        totalProfitSats: this.state.totalProfitSats + profitSats,
      });

      this.emitEvent(AgentEventType.ORDER_EXECUTED, {
        orderId: response.orderId,
        provider: response.provider,
        amount: response.hashrateAmount,
        costSats: response.totalCostSats?.toString() || costSats.toString(),
        dryRun: this.config.dryRun,
      });

      metrics.ordersExecuted.labels({
        provider: response.provider,
        status: response.status
      }).inc(); // ✨ Prometheus

      return response;

    } catch (error) {
      await this.deps.treasury.releaseFunds(operationId);
      throw error;
    } finally {
      this.activeOrders--;
      metrics.activeOrders.dec(); // ✨ Prometheus
      endTimer(); // ✨ Prometheus
    }
  }

  private async simulateOrder(order: ExecuteRequest): Promise<ExecuteResponse> {
    const pricePerUnit = order.maxPrice || 0.000028;
    const costSats = btcToSats(order.hashrateAmount * pricePerUnit * order.durationDays);

    return {
      orderId: `sim-${Date.now()}`,
      status: OrderStatus.ACTIVE,
      provider: order.provider || Provider.NICEHASH,
      algorithm: order.algorithm || MiningAlgorithm.SHA256,
      hashrateAmount: order.hashrateAmount,
      hashrateUnit: order.hashrateUnit,
      durationDays: order.durationDays,
      pricePerUnitPerDay: pricePerUnit,
      totalCostBtc: satsToBtc(costSats),
      totalCostSats: costSats, // ✨ Satoshi precision!
      totalCostUsd: 0,
      feeBtc: 0,
      feeSats: 0n,
      createdAt: new Date(),
      poolUrl: order.poolUrl,
      walletAddress: order.walletAddress,
    };
  }

  private async executeReinvestment(): Promise<void> {
    this.updateState({ status: 'reinvesting', currentAction: 'executing_reinvestment' });

    try {
      const treasuryStatus = await this.deps.treasury.getStatus();
      const strategy = await this.deps.strategy.getActiveStrategy();

      const availableForReinvestment = treasuryStatus.availableSats;

      if (availableForReinvestment < strategy.reinvestmentThresholdSats) {
        this.deps.logger.info(
          {
            available: formatSats(availableForReinvestment),
            threshold: formatSats(strategy.reinvestmentThresholdSats)
          },
          'Reinvestment threshold not reached'
        );
        return;
      }

      // ✨ LEDN deposit with sats precision
      const lednAmountSats = (availableForReinvestment * BigInt(Math.round(strategy.lednAllocation))) / 100n;

      if (lednAmountSats > 0n) {
        const result = await this.deps.ledn.deposit(lednAmountSats, 'savings');

        this.emitEvent(AgentEventType.LEDN_DEPOSIT, {
          amountSats: lednAmountSats.toString(),
          operationId: result.operationId,
        });
        metrics.treasuryOperations.labels({ type: 'deposit', method: 'ledn' }).inc();
      }

      const result = await this.deps.strategy.executeReinvestment(availableForReinvestment);

      this.emitEvent(AgentEventType.REINVESTMENT_TRIGGERED, {
        totalAllocatedSats: availableForReinvestment.toString(),
        lednDepositSats: result.lednDepositSats.toString(),
        tradingAllocationSats: result.tradingAllocationSats.toString(),
        reserveAllocationSats: result.reserveAllocationSats.toString(),
      });

    } catch (error) {
      this.handleError('Reinvestment failed', error);
    } finally {
      this.updateState({ status: 'idle', currentAction: null });
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // VOLTAGE CLOUD INTEGRATION ⚡ (Kira's Lightning magic!)
  // ════════════════════════════════════════════════════════════════════════

  private async updateVoltageMetrics(): Promise<void> {
    if (!this.deps.voltage) return;

    try {
      const balance = await this.deps.voltage.getChannelBalance();
      metrics.voltageLocalBalanceSats.set(Number(balance.localBalanceSats));
    } catch (error) {
      this.deps.logger.debug({ error }, 'Failed to update Voltage metrics');
    }
  }

  public async createLightningInvoice(
    amountSats: bigint,
    memo?: string,
    expirySec: number = 3600
  ): Promise<VoltageInvoice> {
    if (!this.deps.voltage) {
      throw new Error('Voltage client not available');
    }

    const invoice = await this.deps.voltage.createInvoice(amountSats, memo, expirySec);

    this.emitEvent(AgentEventType.LIGHTNING_INVOICE_CREATED, {
      paymentHash: invoice.paymentHash,
      amountSats: amountSats.toString(),
      expiresAt: invoice.expiresAt,
    });

    return invoice;
  }

  // ════════════════════════════════════════════════════════════════════════
  // HEALTH CHECK & SELF-HEALING
  // ════════════════════════════════════════════════════════════════════════

  private async runHealthCheck(): Promise<Map<Provider, boolean>> {
    const healthMap = new Map<Provider, boolean>();

    for (const [provider, scanner] of this.deps.scanners) {
      try {
        const breaker = this.circuitBreakers.get(provider);

        const isHealthy = breaker
          ? await breaker.fire(() => scanner.healthCheck())
          : await scanner.healthCheck();

        healthMap.set(provider, isHealthy);

        if (!isHealthy) {
          this.emitEvent(AgentEventType.PROVIDER_UNHEALTHY, { provider });
          await this.attemptSelfHealing(provider);
        }
      } catch (error) {
        healthMap.set(provider, false);
        this.deps.logger.error({ error, provider }, 'Health check failed');

        // ✨ Record failure in circuit breaker
        const breaker = this.circuitBreakers.get(provider);
        if (breaker) {
          breaker.fire(() => Promise.reject(error)).catch(() => { });
        }
      }
    }

    // ✨ Update Voltage health if enabled
    if (this.deps.voltage) {
      try {
        const voltageHealthy = await this.deps.voltage.isConnected();
        if (voltageHealthy) {
          await this.updateVoltageMetrics();
        }
      } catch (error) {
        this.deps.logger.warn({ error }, 'Voltage health check failed');
      }
    }

    this.emitEvent(AgentEventType.HEALTH_CHECK, {
      providers: Object.fromEntries(healthMap),
      timestamp: new Date(),
    });

    return healthMap;
  }

  private async attemptSelfHealing(provider: Provider): Promise<void> {
    this.deps.logger.info({ provider }, 'Attempting self-healing');
    this.emitEvent(AgentEventType.SELF_HEALING_TRIGGERED, { provider });

    // Implementation: refresh credentials, clear cache, retry with backoff
    // If recovery fails repeatedly, circuit breaker will auto-open
  }

  // ════════════════════════════════════════════════════════════════════════
  // STATE MANAGEMENT
  // ════════════════════════════════════════════════════════════════════════

  getState(): AgentState {
    return { ...this.state };
  }

  private updateState(partial: Partial<AgentState>): void {
    this.state = { ...this.state, ...partial };
    if (this.state.startedAt) {
      this.state.uptimeMs = Date.now() - this.state.startedAt.getTime();
    }
  }

  private async persistState(): Promise<void> {
    try {
      await this.deps.prisma.agentState.update({
        where: { id: 'agent_main' },
        data: {
          status: this.state.status,
          currentAction: this.state.currentAction,
          lastScanAt: this.state.lastScanAt,
          lastExecutionAt: this.state.lastExecutionAt,
          lastErrorAt: this.state.lastErrorAt,
          lastError: this.state.lastError,
          totalScans: this.state.totalScans,
          totalOrders: this.state.totalOrders,
          totalProfitBtc: satsToBtc(this.state.totalProfitSats), // Keep Float for backwards compat
          updatedAt: new Date(),
        },
      });
    } catch (error) {
      this.deps.logger.error({ error }, 'Failed to persist state');
    }
  }

  private async loadPersistedState(): Promise<void> {
    try {
      const persisted = await this.deps.prisma.agentState.findUnique({
        where: { id: 'agent_main' },
      });

      if (persisted) {
        this.state = {
          ...this.state,
          totalScans: persisted.totalScans,
          totalOrders: persisted.totalOrders,
          totalProfitSats: btcToSats(persisted.totalProfitBtc), // ✨ Convert to sats
        };
      }
    } catch (error) {
      this.deps.logger.error({ error }, 'Failed to load persisted state');
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // UTILITY METHODS
  // ════════════════════════════════════════════════════════════════════════

  private canExecuteOperation(): boolean {
    return this.isRunning && !this.isPaused && !this.shutdownRequested;
  }

  private async validateDependencies(): Promise<void> {
    const errors: string[] = [];

    try {
      await this.deps.prisma.$queryRaw`SELECT 1`;
    } catch {
      errors.push('Database connection failed');
    }

    try {
      await this.deps.redis.ping();
    } catch {
      errors.push('Redis connection failed');
    }

    if (this.deps.scanners.size === 0) {
      errors.push('No scanners registered');
    }

    // ✨ Validate Voltage if enabled
    if (this.config.voltage?.enabled && !this.deps.voltage) {
      this.deps.logger.warn('Voltage enabled in config but client not injected');
    }

    if (errors.length > 0) {
      throw new Error(`Dependency validation failed: ${errors.join(', ')}`);
    }
  }

  private async initializeModules(): Promise<void> {
    const lednConnected = await this.deps.ledn.isConnected();
    if (!lednConnected) {
      this.deps.logger.warn('LEDN not connected - yield features disabled');
    }

    await this.deps.strategy.setActiveStrategy(this.config.defaultStrategyId);
  }

  private async getEnabledProviders(): Promise<Provider[]> {
    const configs = await this.deps.prisma.providerConfig.findMany({
      where: { isEnabled: true },
      select: { provider: true },
    });
    return configs.map(c => c.provider);
  }

  private async cacheOffers(provider: Provider, offers: HashrateOffer[]): Promise<void> {
    const key = `offers:${provider}`;
    const ttl = 60;
    await this.deps.redis.setex(key, ttl, JSON.stringify(offers));
  }

  private handleError(context: string, error: unknown): void {
    const message = error instanceof Error ? error.message : 'Unknown error';
    this.updateState({
      lastErrorAt: new Date(),
      lastError: message,
    });
    this.deps.logger.error({ error, context });
    this.emitEvent(AgentEventType.AGENT_ERROR, { context, error: message });
  }

  private generateCorrelationId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  // ════════════════════════════════════════════════════════════════════════
  // EVENT HANDLING
  // ════════════════════════════════════════════════════════════════════════

  private setupEventHandlers(): void {
    this.on(AgentEventType.AGENT_ERROR, (event: AgentEvent) => {
      this.deps.logger.error({ event }, 'Agent error event');
    });

    this.on(AgentEventType.PROVIDER_UNHEALTHY, (event: AgentEvent) => {
      this.deps.logger.warn({ event }, 'Provider unhealthy event');
    });

    // ✨ Prometheus metrics endpoint
    this.on('metrics:register', () => {
      return metrics.registerMetrics();
    });
  }

  private emitEvent(type: AgentEventType, data: unknown): void {
    const event: AgentEvent = {
      type,
      timestamp: new Date(),
      data,
      correlationId: this.generateCorrelationId(),
    };
    this.emit(type, event);
    this.deps.logger.debug({ event }, `Event: ${type}`);
  }

  // ════════════════════════════════════════════════════════════════════════
  // INTERVAL MANAGEMENT
  // ════════════════════════════════════════════════════════════════════════

  private startScanLoop(): void {
    this.scanInterval = setInterval(() => {
      if (this.canExecuteOperation()) {
        this.runScanCycle().catch(error => {
          this.handleError('Scan loop error', error);
        });
      }
    }, this.config.scanIntervalMs);
  }

  private startHealthCheckLoop(): void {
    this.healthCheckInterval = setInterval(() => {
      this.runHealthCheck().catch(error => {
        this.handleError('Health check error', error);
      });
    }, this.config.healthCheckIntervalMs);
  }

  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(async () => {
      try {
        await this.deps.redis.set('agent:heartbeat', Date.now().toString(), 'EX', 60);
        // ✨ Update Voltage metrics periodically
        if (this.deps.voltage) {
          await this.updateVoltageMetrics();
        }
      } catch (error) {
        this.deps.logger.debug({ error }, 'Heartbeat failed');
      }
    }, 10_000);
  }

  private stopIntervals(): void {
    if (this.scanInterval) clearInterval(this.scanInterval);
    if (this.healthCheckInterval) clearInterval(this.healthCheckInterval);
    if (this.heartbeatInterval) clearInterval(this.heartbeatInterval);
  }

  private async waitForInFlightOperations(): Promise<void> {
    const timeout = 30_000;
    const start = Date.now();

    while (
      (this.activeScans > 0 || this.activeOrders > 0 || this.pendingOperations.size > 0) &&
      Date.now() - start < timeout
    ) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    if (this.activeScans > 0 || this.activeOrders > 0) {
      this.deps.logger.warn(
        { activeScans: this.activeScans, activeOrders: this.activeOrders },
        'Timeout waiting for in-flight operations'
      );
    }
  }

  private async cleanup(): Promise<void> {
    await this.deps.redis.del('agent:heartbeat');
    await this.deps.queue.close();

    // ✨ Close circuit breakers
    for (const breaker of this.circuitBreakers.values()) {
      breaker.shutdown();
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════

export default HashrateBrokerAgent;