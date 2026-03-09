import { BaseScanner } from './base-scanner';
import { Provider, MiningAlgorithm, HashrateOffer } from '@/types/mining';

export class F2PoolScanner extends BaseScanner {
    readonly provider = Provider.F2POOL;
    readonly supportedAlgorithms = [MiningAlgorithm.SHA256];

    constructor() {
        super({ provider: Provider.F2POOL });
    }

    protected async fetchOffers(): Promise<unknown[]> {
        throw new Error('Not implemented');
    }

    protected transformOffer(): HashrateOffer | null {
        throw new Error('Not implemented');
    }
}
