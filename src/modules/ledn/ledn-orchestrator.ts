/**
 * LednOrchestrator
 *
 * Coordinates LEDN lending operations: deposit, withdraw, interest tracking.
 * Uses PlaywrightAutomation for web UI interactions and EmailService for
 * OTP/2FA code extraction.
 *
 * TODO: Implement deposit flow (trigger Playwright, confirm via email OTP)
 * TODO: Implement withdrawal flow
 * TODO: Implement interest accrual tracking and reporting
 * TODO: Handle LEDN account state machine (idle, pending, active, failed)
 */

export class LednOrchestrator {
    constructor() {
        // TODO: inject PlaywrightAutomation and EmailService
    }

    async deposit(amountSats: bigint): Promise<void> {
        // TODO: orchestrate LEDN deposit via Playwright + email OTP
        throw new Error('Not implemented');
    }

    async withdraw(amountSats: bigint): Promise<void> {
        // TODO: orchestrate LEDN withdrawal
        throw new Error('Not implemented');
    }

    async getBalance(): Promise<unknown> {
        // TODO: scrape or call LEDN API for current balance
        throw new Error('Not implemented');
    }
}
