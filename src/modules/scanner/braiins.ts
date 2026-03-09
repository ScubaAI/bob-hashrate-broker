/**
 * ═══════════════════════════════════════════════════════════════════════════
 * BRAIINS SCANNER - Hashpower Marketplace Scanner
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module scanner/braiins
 * @description Scanner for Braiins Hashpower marketplace.
 *              Reads orderbook to find available hashrate ASKs.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { BaseScanner, ScanOptions } from './base-scanner';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';

import {
    Provider,
    MiningAlgorithm,
    HashrateUnit,
    RiskLevel,
    HashrateOffer,
} from '@/types/mining';

// ═══════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

const SATS_PER_BTC = 100_000_000;
const PH_TO_TH = 1000; // 1 PH = 1000 TH

// ═══════════════════════════════════════════════════════════════════════════
// BRAIINS API TYPES
// ═══════════════════════════════════════════════════════════════════════════

interface BraiinsOrderbook {
    bids: {
        price_sat: number;
        amount_sat: number;
        hr_matched_ph: number;
        speed_limit_ph: number;
    }[];
    asks: {
        price_sat: number;
        hr_matched_ph: number;
        hr_available_ph: number;
    }[];
}

interface BraiinsTicker {
    status: string;
    volume_24h_m: number;
    best_bid_sat: number;
    best_ask_sat: number;
    last_avg_price_sat: number;
    hash_rate_matched_10m_ph: number;
    hash_rate_available_10m_ph: number;
}

// ═══════════════════════════════════════════════════════════════════════════
// BRAIINS SCANNER CLASS
// ═══════════════════════════════════════════════════════════════════════════

export class BraiinsScanner extends BaseScanner {
    readonly provider = Provider.BRAIINS;
    readonly supportedAlgorithms = [MiningAlgorithm.SHA256];

    constructor(config: { apiKey: string; baseUrl?: string }) {
        super({
            provider: Provider.BRAIINS,
            baseUrl: config.baseUrl || 'https://hashpower.braiins.com/api/v1',
            apiKey: config.apiKey,
            rateLimitPerMinute: 120, // Braiins allows higher limits
            cacheTtlSeconds: 30,
        });
    }

    // ════════════════════════════════════════════════════════════════════════
    // IMPLEMENTATION METHODS
    // ════════════════════════════════════════════════════════════════════════

    protected async fetchOffers(_options: ScanOptions): Promise<unknown[]> {
        const response = await this.client.get<BraiinsOrderbook>('/orderbook');
        return response.data.asks;
    }

    protected transformOffer(rawOffer: any): HashrateOffer | null {
        const ask = rawOffer as BraiinsOrderbook['asks'][0];
        const index = Math.random().toString(36).substring(7); // Temporary ID suffix

        // Convert price from satoshis to BTC per PH/day
        const priceBtcPerPH = ask.price_sat / SATS_PER_BTC;
        const priceBtcPerTH = priceBtcPerPH / PH_TO_TH;

        // Convert hashrate from PH to TH
        const hashrateTH = ask.hr_available_ph * PH_TO_TH;

        return {
            id: `braiins-ask-${index}-${Date.now()}`,
            provider: this.provider,
            algorithm: MiningAlgorithm.SHA256,

            hashrateAmount: ask.hr_available_ph,
            hashrateUnit: HashrateUnit.PH_S,
            hashrateNormalized: hashrateTH,

            pricePerUnitPerDay: priceBtcPerTH,
            priceCurrency: 'BTC',

            durationDays: 1, // Default 1 day
            availableFrom: new Date(),
            availableUntil: new Date(Date.now() + 86400000),

            minOrderSize: 0.1,
            maxOrderSize: ask.hr_available_ph,

            riskLevel: RiskLevel.LOW,
            reliabilityScore: 0.97,

            scannedAt: new Date(),
        };
    }

    // ════════════════════════════════════════════════════════════════════════
    // SPECIFIC METHODS
    // ════════════════════════════════════════════════════════════════════════

    async getTicker(): Promise<BraiinsTicker | null> {
        try {
            const response = await this.apiRequest<BraiinsTicker>('GET', '/ticker');
            return response.data;
        } catch {
            return null;
        }
    }

    protected async performHealthCheck(): Promise<boolean> {
        try {
            const ticker = await this.getTicker();
            return ticker !== null && ticker.status === 'OK';
        } catch {
            return false;
        }
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// FACTORY
// ═══════════════════════════════════════════════════════════════════════════

export async function createBraiinsScanner(): Promise<BraiinsScanner | null> {
    const config = await prisma.providerConfig.findUnique({
        where: { provider: Provider.BRAIINS },
    });

    if (!config?.isEnabled) return null;

    const apiKey = config.apiKey || process.env.BRAIINS_API_TOKEN;
    if (!apiKey) return null;

    return new BraiinsScanner({ apiKey });
}

export default BraiinsScanner;
