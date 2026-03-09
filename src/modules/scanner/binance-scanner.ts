import { BaseScanner } from './base-scanner';
import { Provider, MiningAlgorithm, HashrateOffer } from '@/types/mining';

export class BinanceScanner extends BaseScanner {
    readonly provider = Provider.BINANCE;
    readonly supportedAlgorithms = [MiningAlgorithm.SHA256];

    constructor() {
        super({ provider: Provider.BINANCE });
    }

    protected async fetchOffers(): Promise<unknown[]> {
        throw new Error('Not implemented');
    }

    protected transformOffer(): HashrateOffer | null {
        throw new Error('Not implemented');
    }
}
