import { BaseScanner } from './base-scanner';
import { Provider, MiningAlgorithm, HashrateOffer } from '@/types/mining';

export class MiningRigsScanner extends BaseScanner {
    readonly provider = Provider.MINING_RIGS;
    readonly supportedAlgorithms = [MiningAlgorithm.SHA256];

    constructor() {
        super({ provider: Provider.MINING_RIGS });
    }

    protected async fetchOffers(): Promise<unknown[]> {
        throw new Error('Not implemented');
    }

    protected transformOffer(): HashrateOffer | null {
        throw new Error('Not implemented');
    }
}
