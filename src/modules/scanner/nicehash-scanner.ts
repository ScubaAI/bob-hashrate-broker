import { BaseScanner } from './base-scanner';
import { Provider, MiningAlgorithm, HashrateOffer } from '@/types/mining';

export class NiceHashScanner extends BaseScanner {
    readonly provider = Provider.NICEHASH;
    readonly supportedAlgorithms = [MiningAlgorithm.SHA256];

    constructor() {
        super({ provider: Provider.NICEHASH });
    }

    protected async fetchOffers(): Promise<unknown[]> {
        throw new Error('Not implemented');
    }

    protected transformOffer(): HashrateOffer | null {
        throw new Error('Not implemented');
    }
}
