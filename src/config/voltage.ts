/**
 * ═══════════════════════════════════════════════════════════════════════════
 * VOLTAGE CONFIGURATION
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module config/voltage
 * @description Configuration for Voltage Cloud API integration.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

export const voltageConfig = {
    apiKey: process.env.VOLTAGE_API_KEY ?? '',
    lineOfCreditId: process.env.VOLTAGE_LINE_OF_CREDIT_ID ?? '',
    usdWalletId: process.env.VOLTAGE_USD_WALLET_ID ?? '',
    baseUrl: process.env.VOLTAGE_BASE_URL ?? 'https://api.voltageapi.com/v1',
    network: (process.env.VOLTAGE_NETWORK ?? 'testnet') as 'mainnet' | 'testnet',
} as const;

export const voltageCreditConfig = {
    // Total credit limit in USD (manual config)
    totalCreditLimitUsd: parseFloat(process.env.VOLTAGE_CREDIT_LIMIT_USD ?? '10000'),
    // Billing cycle start day (1-28)
    billingCycleDay: parseInt(process.env.VOLTAGE_BILLING_DAY ?? '1'),
    // Grace period days before repayment required
    gracePeriodDays: 30,
} as const;

export function isVoltageConfigured(): boolean {
    return !!voltageConfig.apiKey && !!voltageConfig.lineOfCreditId;
}
