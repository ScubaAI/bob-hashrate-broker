/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SETTINGS DASHBOARD - Configuration & Preferences
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/dashboard/settings/page
 * @description Settings page for provider credentials, strategies,
 *              alerts, notifications, and agent controls.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

'use client';

import { useEffect, useState, useCallback } from 'react';

// ═══════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════

interface ProviderConfig {
    id: string;
    provider: string;
    isEnabled: boolean;
    hasApiKey: boolean;
    apiEndpoint: string | null;
    priority: number;
    maxExposureBtc: number | null;
    lastSyncAt: Date | null;
    notes: string | null;
}

interface Strategy {
    id: string;
    name: string;
    description: string | null;
    isActive: boolean;
    isDefault: boolean;
    riskLevel: string;
    autoExecute: boolean;
    minProfitMargin: number;
    maxDurationDays: number;
    autoReinvest: boolean;
    reinvestmentThreshold: number;
    lednAllocation: number;
    tradingAllocation: number;
    reserveAllocation: number;
}

interface AlertSettings {
    minBalanceBtc: number;
    minBalanceUsd: number;
    orderFailureNotify: boolean;
    orderSuccessNotify: boolean;
    treasuryChangeNotify: boolean;
    voltageLowCreditNotify: boolean;
    voltageLowCreditThreshold: number;
    emailNotifications: boolean;
    email: string;
}

interface AgentStatus {
    isEnabled: boolean;
    status: string;
    currentAction: string | null;
    lastScanAt: Date | null;
    lastExecutionAt: Date | null;
    scanIntervalMs: number;
    activeStrategyId: string | null;
    totalScans: number;
    totalOrders: number;
    totalProfitBtc: number;
}

interface CredentialForm {
    apiKey: string;
    apiSecret: string;
    organizationId?: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// STYLES
// ═══════════════════════════════════════════════════════════════════════════

const styles = {
    container: {
        maxWidth: '1200px',
        margin: '0 auto',
    },
    header: {
        marginBottom: '2rem',
    },
    title: {
        fontSize: '1.875rem',
        fontWeight: 700,
        marginBottom: '0.25rem',
        background: 'linear-gradient(135deg, #f472b6, #8b5cf6)',
        WebkitBackgroundClip: 'text' as const,
        WebkitTextFillColor: 'transparent' as const,
    },
    subtitle: {
        color: '#9ca3af',
        fontSize: '0.875rem',
    },
    grid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))',
        gap: '1.5rem',
        marginBottom: '2rem',
    },
    card: {
        backgroundColor: '#12121a',
        border: '1px solid #1e1e2e',
        borderRadius: '0.75rem',
        overflow: 'hidden',
    },
    cardHeader: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '1rem 1.5rem',
        borderBottom: '1px solid #1e1e2e',
        backgroundColor: '#0a0a0f',
    },
    cardTitle: {
        fontSize: '1rem',
        fontWeight: 600,
        color: '#e0e0e0',
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
    },
    cardBody: {
        padding: '1.5rem',
    },
    formGroup: {
        marginBottom: '1rem',
    },
    label: {
        display: 'block',
        fontSize: '0.875rem',
        fontWeight: 500,
        color: '#9ca3af',
        marginBottom: '0.5rem',
    },
    input: {
        width: '100%',
        padding: '0.75rem 1rem',
        backgroundColor: '#0a0a0f',
        border: '1px solid #1e1e2e',
        borderRadius: '0.5rem',
        color: '#e0e0e0',
        fontSize: '0.875rem',
        transition: 'border-color 0.2s ease',
    },
    inputFocus: {
        borderColor: '#8b5cf6',
        outline: 'none',
    },
    select: {
        width: '100%',
        padding: '0.75rem 1rem',
        backgroundColor: '#0a0a0f',
        border: '1px solid #1e1e2e',
        borderRadius: '0.5rem',
        color: '#e0e0e0',
        fontSize: '0.875rem',
        cursor: 'pointer',
    },
    textarea: {
        width: '100%',
        padding: '0.75rem 1rem',
        backgroundColor: '#0a0a0f',
        border: '1px solid #1e1e2e',
        borderRadius: '0.5rem',
        color: '#e0e0e0',
        fontSize: '0.875rem',
        resize: 'vertical' as const,
        minHeight: '80px',
    },
    buttonPrimary: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.5rem',
        padding: '0.75rem 1.5rem',
        backgroundColor: '#8b5cf6',
        color: '#fff',
        border: 'none',
        borderRadius: '0.5rem',
        fontSize: '0.875rem',
        fontWeight: 500,
        cursor: 'pointer',
        transition: 'all 0.2s ease',
    },
    buttonSecondary: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.5rem',
        padding: '0.75rem 1.5rem',
        backgroundColor: 'transparent',
        color: '#a78bfa',
        border: '1px solid #8b5cf6',
        borderRadius: '0.5rem',
        fontSize: '0.875rem',
        fontWeight: 500,
        cursor: 'pointer',
        transition: 'all 0.2s ease',
    },
    buttonDanger: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.5rem',
        padding: '0.75rem 1.5rem',
        backgroundColor: 'rgba(239, 68, 68, 0.15)',
        color: '#ef4444',
        border: '1px solid #ef4444',
        borderRadius: '0.5rem',
        fontSize: '0.875rem',
        fontWeight: 500,
        cursor: 'pointer',
        transition: 'all 0.2s ease',
    },
    buttonSuccess: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.5rem',
        padding: '0.75rem 1.5rem',
        backgroundColor: 'rgba(34, 197, 94, 0.15)',
        color: '#22c55e',
        border: '1px solid #22c55e',
        borderRadius: '0.5rem',
        fontSize: '0.875rem',
        fontWeight: 500,
        cursor: 'pointer',
        transition: 'all 0.2s ease',
    },
    buttonSmall: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.25rem',
        padding: '0.5rem 0.75rem',
        backgroundColor: 'rgba(139, 92, 246, 0.15)',
        color: '#a78bfa',
        border: 'none',
        borderRadius: '0.375rem',
        fontSize: '0.75rem',
        fontWeight: 500,
        cursor: 'pointer',
    },
    toggle: {
        position: 'relative' as const,
        width: '44px',
        height: '24px',
        backgroundColor: '#1e1e2e',
        borderRadius: '12px',
        cursor: 'pointer',
        transition: 'background-color 0.2s ease',
    },
    toggleActive: {
        backgroundColor: '#8b5cf6',
    },
    toggleKnob: {
        position: 'absolute' as const,
        top: '2px',
        left: '2px',
        width: '20px',
        height: '20px',
        backgroundColor: '#fff',
        borderRadius: '50%',
        transition: 'transform 0.2s ease',
    },
    toggleKnobActive: {
        transform: 'translateX(20px)',
    },
    statusBadge: {
        display: 'inline-flex',
        alignItems: 'center',
        padding: '0.25rem 0.75rem',
        borderRadius: '9999px',
        fontSize: '0.75rem',
        fontWeight: 500,
    },
    providerItem: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '1rem',
        backgroundColor: '#0a0a0f',
        borderRadius: '0.5rem',
        marginBottom: '0.75rem',
    },
    providerInfo: {
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
    },
    providerIcon: {
        width: '40px',
        height: '40px',
        borderRadius: '0.5rem',
        backgroundColor: 'rgba(139, 92, 246, 0.15)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '1.25rem',
    },
    providerName: {
        fontWeight: 600,
        color: '#e0e0e0',
        marginBottom: '0.125rem',
    },
    providerMeta: {
        fontSize: '0.75rem',
        color: '#6b7280',
    },
    strategyCard: {
        padding: '1rem',
        backgroundColor: '#0a0a0f',
        borderRadius: '0.5rem',
        border: '2px solid transparent',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        marginBottom: '0.75rem',
    },
    strategyCardActive: {
        borderColor: '#8b5cf6',
        backgroundColor: 'rgba(139, 92, 246, 0.1)',
    },
    agentStatus: {
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
        padding: '1rem',
        backgroundColor: '#0a0a0f',
        borderRadius: '0.5rem',
        marginBottom: '1rem',
    },
    agentIndicator: {
        width: '12px',
        height: '12px',
        borderRadius: '50%',
    },
    formActions: {
        display: 'flex',
        gap: '0.75rem',
        marginTop: '1rem',
    },
    divider: {
        height: '1px',
        backgroundColor: '#1e1e2e',
        margin: '1rem 0',
    },
    helperText: {
        fontSize: '0.75rem',
        color: '#6b7280',
        marginTop: '0.25rem',
    },
    errorText: {
        fontSize: '0.75rem',
        color: '#ef4444',
        marginTop: '0.25rem',
    },
    successText: {
        fontSize: '0.75rem',
        color: '#22c55e',
        marginTop: '0.25rem',
    },
    slider: {
        width: '100%',
        height: '6px',
        borderRadius: '3px',
        backgroundColor: '#1e1e2e',
        appearance: 'none' as const,
        cursor: 'pointer',
    },
    sliderValue: {
        display: 'flex',
        justifyContent: 'space-between',
        fontSize: '0.75rem',
        color: '#6b7280',
        marginBottom: '0.5rem',
    },
};

// ═══════════════════════════════════════════════════════════════════════════
// ICONS
// ═══════════════════════════════════════════════════════════════════════════

const Icons = {
    Key: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m21 2-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4" />
        </svg>
    ),
    Strategy: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
        </svg>
    ),
    Bell: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
    ),
    Bot: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect width="18" height="10" x="3" y="11" rx="2" />
            <circle cx="12" cy="5" r="2" />
            <path d="M12 7v4" />
            <line x1="8" x2="8" y1="16" y2="16" />
            <line x1="16" x2="16" y1="16" y2="16" />
        </svg>
    ),
    Play: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="5 3 19 12 5 21 5 3" />
        </svg>
    ),
    Pause: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="6" y="4" width="4" height="16" />
            <rect x="14" y="4" width="4" height="16" />
        </svg>
    ),
    Refresh: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
        </svg>
    ),
    Check: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="20 6 9 17 4 12" />
        </svg>
    ),
    Save: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
            <polyline points="17 21 17 13 7 13 7 21" />
            <polyline points="7 3 7 8 15 8" />
        </svg>
    ),
    Eye: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
        </svg>
    ),
    EyeOff: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
            <line x1="1" y1="1" x2="23" y2="23" />
        </svg>
    ),
    Shield: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
    ),
    Email: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
            <polyline points="22,6 12,13 2,6" />
        </svg>
    ),
};

// ═══════════════════════════════════════════════════════════════════════════
// TOGGLE COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

function Toggle({
    checked,
    onChange
}: {
    checked: boolean;
    onChange: (checked: boolean) => void;
}) {
    return (
        <div
            style={{
                ...styles.toggle,
                ...(checked ? styles.toggleActive : {}),
            }}
            onClick={() => onChange(!checked)}
        >
            <div style={{
                ...styles.toggleKnob,
                ...(checked ? styles.toggleKnobActive : {}),
            }} />
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// PROVIDER CONFIGURATION CARD
// ═══════════════════════════════════════════════════════════════════════════

function ProviderConfigCard({
    provider,
    onConfigure,
    onToggle,
    isConfiguring,
}: {
    provider: ProviderConfig;
    onConfigure: (providerId: string) => void;
    onToggle: (providerId: string, enabled: boolean) => void;
    isConfiguring: boolean;
}) {
    const providerIcons: Record<string, string> = {
        BRAIINS: '🧠',
        NICEHASH: '⚡',
        F2POOL: '🐟',
        VIABTC: '🔗',
        BINANCE: '💹',
        MINING_RIGS: '🖥️',
    };

    return (
        <div style={styles.providerItem}>
            <div style={styles.providerInfo}>
                <div style={styles.providerIcon}>
                    {providerIcons[provider.provider] || '⚙️'}
                </div>
                <div>
                    <div style={styles.providerName}>{provider.provider}</div>
                    <div style={styles.providerMeta}>
                        {provider.hasApiKey ? (
                            <span style={{ color: '#22c55e' }}>● API Key Set</span>
                        ) : (
                            <span style={{ color: '#eab308' }}>● Not Configured</span>
                        )}
                        {provider.lastSyncAt && (
                            <span style={{ marginLeft: '0.75rem' }}>
                                Last sync: {new Date(provider.lastSyncAt).toLocaleDateString()}
                            </span>
                        )}
                    </div>
                </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <button
                    onClick={() => onConfigure(provider.id)}
                    style={styles.buttonSmall}
                    disabled={isConfiguring}
                >
                    {isConfiguring ? '...' : 'Configure'}
                </button>
                <Toggle
                    checked={provider.isEnabled}
                    onChange={(checked) => onToggle(provider.id, checked)}
                />
            </div>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// CREDENTIAL MODAL
// ═══════════════════════════════════════════════════════════════════════════

function CredentialModal({
    isOpen,
    onClose,
    provider,
    onSave,
    isSaving,
}: {
    isOpen: boolean;
    onClose: () => void;
    provider: ProviderConfig | null;
    onSave: (providerId: string, credentials: CredentialForm) => Promise<void>;
    isSaving: boolean;
}) {
    const [form, setForm] = useState<CredentialForm>({
        apiKey: '',
        apiSecret: '',
        organizationId: '',
    });
    const [showApiKey, setShowApiKey] = useState(false);
    const [showApiSecret, setShowApiSecret] = useState(false);

    useEffect(() => {
        if (provider) {
            setForm({
                apiKey: '',
                apiSecret: '',
                organizationId: '',
            });
        }
    }, [provider]);

    if (!isOpen || !provider) return null;

    const handleSubmit = async () => {
        await onSave(provider.id, form);
        onClose();
    };

    return (
        <div style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            zIndex: 100,
        }} onClick={onClose}>
            <div
                style={{
                    backgroundColor: '#12121a',
                    border: '1px solid #1e1e2e',
                    borderRadius: '0.75rem',
                    padding: '1.5rem',
                    width: '100%',
                    maxWidth: '450px',
                }}
                onClick={(e) => e.stopPropagation()}
            >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
                    <h2 style={{ fontSize: '1.25rem', fontWeight: 600, color: '#e0e0e0' }}>
                        Configure {provider.provider}
                    </h2>
                    <button
                        onClick={onClose}
                        style={{ ...styles.buttonSecondary, padding: '0.5rem', border: 'none' }}
                    >
                        ✕
                    </button>
                </div>

                <div style={styles.formGroup}>
                    <label style={styles.label}>API Key</label>
                    <div style={{ position: 'relative' }}>
                        <input
                            type={showApiKey ? 'text' : 'password'}
                            style={{ ...styles.input, paddingRight: '2.5rem' }}
                            value={form.apiKey}
                            onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                            placeholder="Enter your API key"
                        />
                        <button
                            onClick={() => setShowApiKey(!showApiKey)}
                            style={{
                                position: 'absolute',
                                right: '0.75rem',
                                top: '50%',
                                transform: 'translateY(-50%)',
                                background: 'none',
                                border: 'none',
                                color: '#6b7280',
                                cursor: 'pointer',
                            }}
                        >
                            {showApiKey ? <Icons.EyeOff /> : <Icons.Eye />}
                        </button>
                    </div>
                </div>

                <div style={styles.formGroup}>
                    <label style={styles.label}>API Secret</label>
                    <div style={{ position: 'relative' }}>
                        <input
                            type={showApiSecret ? 'text' : 'password'}
                            style={{ ...styles.input, paddingRight: '2.5rem' }}
                            value={form.apiSecret}
                            onChange={(e) => setForm({ ...form, apiSecret: e.target.value })}
                            placeholder="Enter your API secret"
                        />
                        <button
                            onClick={() => setShowApiSecret(!showApiSecret)}
                            style={{
                                position: 'absolute',
                                right: '0.75rem',
                                top: '50%',
                                transform: 'translateY(-50%)',
                                background: 'none',
                                border: 'none',
                                color: '#6b7280',
                                cursor: 'pointer',
                            }}
                        >
                            {showApiSecret ? <Icons.EyeOff /> : <Icons.Eye />}
                        </button>
                    </div>
                </div>

                {provider.provider === 'NICEHASH' && (
                    <div style={styles.formGroup}>
                        <label style={styles.label}>Organization ID</label>
                        <input
                            type="text"
                            style={styles.input}
                            value={form.organizationId}
                            onChange={(e) => setForm({ ...form, organizationId: e.target.value })}
                            placeholder="Enter organization ID"
                        />
                    </div>
                )}

                <div style={{
                    backgroundColor: 'rgba(139, 92, 246, 0.1)',
                    padding: '0.75rem',
                    borderRadius: '0.5rem',
                    marginBottom: '1rem',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.5rem',
                }}>
                    <Icons.Shield />
                    <div style={{ fontSize: '0.75rem', color: '#9ca3af' }}>
                        Credentials are encrypted before storage. Never share your API keys.
                    </div>
                </div>

                <div style={styles.formActions}>
                    <button
                        onClick={onClose}
                        style={{ ...styles.buttonSecondary, flex: 1 }}
                        disabled={isSaving}
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSubmit}
                        style={{ ...styles.buttonPrimary, flex: 1 }}
                        disabled={isSaving || !form.apiKey}
                    >
                        {isSaving ? (
                            <span>Saving...</span>
                        ) : (
                            <>
                                <Icons.Save />
                                Save Credentials
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// STRATEGY CARD
// ═══════════════════════════════════════════════════════════════════════════

function StrategyCard({
    strategy,
    isSelected,
    onSelect,
}: {
    strategy: Strategy;
    isSelected: boolean;
    onSelect: () => void;
}) {
    const riskColors: Record<string, string> = {
        LOW: '#22c55e',
        MEDIUM: '#eab308',
        HIGH: '#ef4444',
    };

    return (
        <div
            style={{
                ...styles.strategyCard,
                ...(isSelected ? styles.strategyCardActive : {}),
            }}
            onClick={onSelect}
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <span style={{ fontWeight: 600, color: '#e0e0e0' }}>{strategy.name}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {strategy.isDefault && (
                        <span style={{ fontSize: '0.625rem', color: '#6b7280' }}>DEFAULT</span>
                    )}
                    <span style={{
                        ...styles.statusBadge,
                        backgroundColor: `${riskColors[strategy.riskLevel]}20`,
                        color: riskColors[strategy.riskLevel],
                    }}>
                        {strategy.riskLevel}
                    </span>
                </div>
            </div>
            {strategy.description && (
                <p style={{ fontSize: '0.75rem', color: '#6b7280', marginBottom: '0.75rem' }}>
                    {strategy.description}
                </p>
            )}
            <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem', color: '#9ca3af' }}>
                <span>Auto: {strategy.autoExecute ? '✓' : '✗'}</span>
                <span>Margin: {strategy.minProfitMargin}%</span>
                <span>Max: {strategy.maxDurationDays}d</span>
            </div>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

export default function SettingsPage() {
    // State
    const [providers, setProviders] = useState<ProviderConfig[]>([]);
    const [strategies, setStrategies] = useState<Strategy[]>([]);
    const [alertSettings, setAlertSettings] = useState<AlertSettings>({
        minBalanceBtc: 0.01,
        minBalanceUsd: 1000,
        orderFailureNotify: true,
        orderSuccessNotify: true,
        treasuryChangeNotify: true,
        voltageLowCreditNotify: true,
        voltageLowCreditThreshold: 1000,
        emailNotifications: true,
        email: '',
    });
    const [agent, setAgent] = useState<AgentStatus>({
        isEnabled: false,
        status: 'idle',
        currentAction: null,
        lastScanAt: null,
        lastExecutionAt: null,
        scanIntervalMs: 60000,
        activeStrategyId: null,
        totalScans: 0,
        totalOrders: 0,
        totalProfitBtc: 0,
    });

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState<string | null>(null);
    const [configuringProvider, setConfiguringProvider] = useState<string | null>(null);
    const [showCredentialModal, setShowCredentialModal] = useState(false);
    const [selectedProvider, setSelectedProvider] = useState<ProviderConfig | null>(null);
    const [selectedStrategyId, setSelectedStrategyId] = useState<string | null>(null);
    const [saveMessage, setSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    // Fetch data
    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            // TODO: Replace with actual API calls

            // Placeholder data
            setProviders([
                {
                    id: 'p1',
                    provider: 'BRAIINS',
                    isEnabled: true,
                    hasApiKey: true,
                    apiEndpoint: 'https://hashpower.braiins.com/api/v1',
                    priority: 1,
                    maxExposureBtc: 0.5,
                    lastSyncAt: new Date(),
                    notes: 'Primary provider',
                },
                {
                    id: 'p2',
                    provider: 'NICEHASH',
                    isEnabled: false,
                    hasApiKey: false,
                    apiEndpoint: 'https://api2.nicehash.com',
                    priority: 2,
                    maxExposureBtc: 0.3,
                    lastSyncAt: null,
                    notes: null,
                },
                {
                    id: 'p3',
                    provider: 'F2POOL',
                    isEnabled: false,
                    hasApiKey: false,
                    apiEndpoint: null,
                    priority: 3,
                    maxExposureBtc: null,
                    lastSyncAt: null,
                    notes: null,
                },
            ]);

            setStrategies([
                {
                    id: 's1',
                    name: 'Conservative',
                    description: 'Low risk, stable returns. Focus on established providers.',
                    isActive: false,
                    isDefault: false,
                    riskLevel: 'LOW',
                    autoExecute: false,
                    minProfitMargin: 5,
                    maxDurationDays: 3,
                    autoReinvest: false,
                    reinvestmentThreshold: 0.05,
                    lednAllocation: 40,
                    tradingAllocation: 30,
                    reserveAllocation: 30,
                },
                {
                    id: 's2',
                    name: 'Balanced',
                    description: 'Medium risk, balanced allocation across hashrate and lending.',
                    isActive: true,
                    isDefault: true,
                    riskLevel: 'MEDIUM',
                    autoExecute: false,
                    minProfitMargin: 2,
                    maxDurationDays: 7,
                    autoReinvest: true,
                    reinvestmentThreshold: 0.01,
                    lednAllocation: 30,
                    tradingAllocation: 50,
                    reserveAllocation: 20,
                },
                {
                    id: 's3',
                    name: 'Aggressive',
                    description: 'High risk, maximum hashrate allocation for peak returns.',
                    isActive: false,
                    isDefault: false,
                    riskLevel: 'HIGH',
                    autoExecute: true,
                    minProfitMargin: 1,
                    maxDurationDays: 14,
                    autoReinvest: true,
                    reinvestmentThreshold: 0.005,
                    lednAllocation: 10,
                    tradingAllocation: 70,
                    reserveAllocation: 20,
                },
            ]);

            setSelectedStrategyId('s2');

            setAgent({
                isEnabled: false,
                status: 'idle',
                currentAction: null,
                lastScanAt: null,
                lastExecutionAt: null,
                scanIntervalMs: 60000,
                activeStrategyId: 's2',
                totalScans: 0,
                totalOrders: 0,
                totalProfitBtc: 0,
            });

        } catch (error) {
            console.error('Failed to fetch settings:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Save handlers
    const handleSaveAlertSettings = async () => {
        setSaving('alerts');
        try {
            // TODO: Call actual API
            await new Promise((r) => setTimeout(r, 1000));
            setSaveMessage({ type: 'success', text: 'Alert settings saved!' });
            setTimeout(() => setSaveMessage(null), 3000);
        } catch (error) {
            setSaveMessage({ type: 'error', text: 'Failed to save settings' });
        } finally {
            setSaving(null);
        }
    };

    const handleProviderToggle = async (providerId: string, enabled: boolean) => {
        setProviders((prev) =>
            prev.map((p) => (p.id === providerId ? { ...p, isEnabled: enabled } : p))
        );
        // TODO: Call API to persist
    };

    const handleConfigureProvider = (providerId: string) => {
        const provider = providers.find((p) => p.id === providerId);
        if (provider) {
            setSelectedProvider(provider);
            setShowCredentialModal(true);
        }
    };

    const handleSaveCredentials = async (providerId: string, credentials: CredentialForm) => {
        setConfiguringProvider(providerId);
        try {
            // TODO: Call actual API
            await new Promise((r) => setTimeout(r, 1500));
            setProviders((prev) =>
                prev.map((p) => (p.id === providerId ? { ...p, hasApiKey: true } : p))
            );
        } finally {
            setConfiguringProvider(null);
        }
    };

    const handleStrategySelect = async (strategyId: string) => {
        setSelectedStrategyId(strategyId);
        // TODO: Call API to persist
    };

    const handleAgentToggle = async () => {
        const newEnabled = !agent.isEnabled;
        setAgent((prev) => ({
            ...prev,
            isEnabled: newEnabled,
            status: newEnabled ? 'starting' : 'stopping',
        }));
        // TODO: Call API
        setTimeout(() => {
            setAgent((prev) => ({
                ...prev,
                status: newEnabled ? 'idle' : 'idle',
            }));
        }, 1000);
    };

    const handleAgentScan = async () => {
        setAgent((prev) => ({ ...prev, status: 'scanning' }));
        // TODO: Call API
        setTimeout(() => {
            setAgent((prev) => ({
                ...prev,
                status: 'idle',
                lastScanAt: new Date(),
                totalScans: prev.totalScans + 1,
            }));
        }, 2000);
    };

    const statusColors: Record<string, string> = {
        idle: '#22c55e',
        scanning: '#eab308',
        executing: '#8b5cf6',
        error: '#ef4444',
        starting: '#eab308',
        stopping: '#eab308',
    };

    if (loading) {
        return (
            <div style={styles.container}>
                <div style={{ textAlign: 'center', padding: '3rem' }}>
                    Loading settings...
                </div>
            </div>
        );
    }

    return (
        <div style={styles.container}>
            {/* Header */}
            <div style={styles.header}>
                <h1 style={styles.title}>Settings</h1>
                <p style={styles.subtitle}>
                    Configure providers, strategies, alerts, and automation
                </p>
            </div>

            {/* Grid */}
            <div style={styles.grid}>
                {/* Provider Credentials */}
                <div style={styles.card}>
                    <div style={styles.cardHeader}>
                        <span style={styles.cardTitle}>
                            <Icons.Key />
                            Provider Credentials
                        </span>
                    </div>
                    <div style={styles.cardBody}>
                        {providers.map((provider) => (
                            <ProviderConfigCard
                                key={provider.id}
                                provider={provider}
                                onConfigure={handleConfigureProvider}
                                onToggle={handleProviderToggle}
                                isConfiguring={configuringProvider === provider.id}
                            />
                        ))}
                    </div>
                </div>

                {/* Strategy Selection */}
                <div style={styles.card}>
                    <div style={styles.cardHeader}>
                        <span style={styles.cardTitle}>
                            <Icons.Strategy />
                            Active Strategy
                        </span>
                    </div>
                    <div style={styles.cardBody}>
                        {strategies.map((strategy) => (
                            <StrategyCard
                                key={strategy.id}
                                strategy={strategy}
                                isSelected={selectedStrategyId === strategy.id}
                                onSelect={() => handleStrategySelect(strategy.id)}
                            />
                        ))}
                    </div>
                </div>

                {/* Agent Control */}
                <div style={styles.card}>
                    <div style={styles.cardHeader}>
                        <span style={styles.cardTitle}>
                            <Icons.Bot />
                            Agent Control
                        </span>
                    </div>
                    <div style={styles.cardBody}>
                        <div style={styles.agentStatus}>
                            <div
                                style={{
                                    ...styles.agentIndicator,
                                    backgroundColor: statusColors[agent.status],
                                }}
                            />
                            <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 600, color: '#e0e0e0', marginBottom: '0.25rem' }}>
                                    Status: {agent.status.toUpperCase()}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                    {agent.currentAction || 'No active operation'}
                                </div>
                            </div>
                            <Toggle
                                checked={agent.isEnabled}
                                onChange={handleAgentToggle}
                            />
                        </div>

                        {/* Agent Stats */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginBottom: '1rem' }}>
                            <div style={{ textAlign: 'center', padding: '0.75rem', backgroundColor: '#0a0a0f', borderRadius: '0.5rem' }}>
                                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#a78bfa' }}>
                                    {agent.totalScans}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>Scans</div>
                            </div>
                            <div style={{ textAlign: 'center', padding: '0.75rem', backgroundColor: '#0a0a0f', borderRadius: '0.5rem' }}>
                                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#f472b6' }}>
                                    {agent.totalOrders}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>Orders</div>
                            </div>
                            <div style={{ textAlign: 'center', padding: '0.75rem', backgroundColor: '#0a0a0f', borderRadius: '0.5rem' }}>
                                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#22c55e' }}>
                                    {agent.totalProfitBtc.toFixed(6)}
                                </div>
                                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>BTC Profit</div>
                            </div>
                        </div>

                        {/* Scan Interval */}
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Scan Interval</label>
                            <select
                                style={styles.select}
                                value={agent.scanIntervalMs}
                                onChange={(e) => setAgent((prev) => ({ ...prev, scanIntervalMs: Number(e.target.value) }))}
                            >
                                <option value={30000}>30 seconds</option>
                                <option value={60000}>1 minute</option>
                                <option value={300000}>5 minutes</option>
                                <option value={600000}>10 minutes</option>
                            </select>
                        </div>

                        <div style={styles.formActions}>
                            <button
                                onClick={handleAgentScan}
                                style={styles.buttonSecondary}
                                disabled={!agent.isEnabled || agent.status === 'scanning'}
                            >
                                <Icons.Refresh />
                                Scan Now
                            </button>
                        </div>
                    </div>
                </div>

                {/* Alert Settings */}
                <div style={styles.card}>
                    <div style={styles.cardHeader}>
                        <span style={styles.cardTitle}>
                            <Icons.Bell />
                            Alert Settings
                        </span>
                    </div>
                    <div style={styles.cardBody}>
                        {/* Min Balance Alerts */}
                        <div style={styles.formGroup}>
                            <label style={styles.label}>Minimum Balance Alert (BTC)</label>
                            <input
                                type="number"
                                style={styles.input}
                                value={alertSettings.minBalanceBtc}
                                onChange={(e) =>
                                    setAlertSettings((prev) => ({
                                        ...prev,
                                        minBalanceBtc: Number(e.target.value),
                                    }))
                                }
                                step="0.001"
                                min="0"
                            />
                            <div style={styles.helperText}>
                                Alert when treasury balance falls below this amount
                            </div>
                        </div>

                        <div style={styles.formGroup}>
                            <label style={styles.label}>Voltage Low Credit Threshold (USD)</label>
                            <input
                                type="number"
                                style={styles.input}
                                value={alertSettings.voltageLowCreditThreshold}
                                onChange={(e) =>
                                    setAlertSettings((prev) => ({
                                        ...prev,
                                        voltageLowCreditThreshold: Number(e.target.value),
                                    }))
                                }
                                step="100"
                                min="0"
                            />
                            <div style={styles.helperText}>
                                Alert when available credit falls below this amount
                            </div>
                        </div>

                        <div style={styles.divider} />

                        {/* Notification Toggles */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                            <span style={{ fontSize: '0.875rem' }}>Order Failure Notifications</span>
                            <Toggle
                                checked={alertSettings.orderFailureNotify}
                                onChange={(checked) =>
                                    setAlertSettings((prev) => ({ ...prev, orderFailureNotify: checked }))
                                }
                            />
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                            <span style={{ fontSize: '0.875rem' }}>Order Success Notifications</span>
                            <Toggle
                                checked={alertSettings.orderSuccessNotify}
                                onChange={(checked) =>
                                    setAlertSettings((prev) => ({ ...prev, orderSuccessNotify: checked }))
                                }
                            />
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                            <span style={{ fontSize: '0.875rem' }}>Treasury Change Notifications</span>
                            <Toggle
                                checked={alertSettings.treasuryChangeNotify}
                                onChange={(checked) =>
                                    setAlertSettings((prev) => ({ ...prev, treasuryChangeNotify: checked }))
                                }
                            />
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                            <span style={{ fontSize: '0.875rem' }}>Voltage Low Credit Alert</span>
                            <Toggle
                                checked={alertSettings.voltageLowCreditNotify}
                                onChange={(checked) =>
                                    setAlertSettings((prev) => ({ ...prev, voltageLowCreditNotify: checked }))
                                }
                            />
                        </div>

                        <div style={styles.divider} />

                        {/* Email Settings */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                            <span style={{ fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <Icons.Email />
                                Email Notifications
                            </span>
                            <Toggle
                                checked={alertSettings.emailNotifications}
                                onChange={(checked) =>
                                    setAlertSettings((prev) => ({ ...prev, emailNotifications: checked }))
                                }
                            />
                        </div>

                        {alertSettings.emailNotifications && (
                            <div style={styles.formGroup}>
                                <label style={styles.label}>Email Address</label>
                                <input
                                    type="email"
                                    style={styles.input}
                                    value={alertSettings.email}
                                    onChange={(e) =>
                                        setAlertSettings((prev) => ({ ...prev, email: e.target.value }))
                                    }
                                    placeholder="alerts@example.com"
                                />
                            </div>
                        )}

                        <div style={styles.formActions}>
                            <button
                                onClick={handleSaveAlertSettings}
                                style={styles.buttonPrimary}
                                disabled={saving === 'alerts'}
                            >
                                {saving === 'alerts' ? (
                                    'Saving...'
                                ) : (
                                    <>
                                        <Icons.Save />
                                        Save Settings
                                    </>
                                )}
                            </button>
                        </div>

                        {saveMessage && (
                            <div
                                style={{
                                    ...styles.helperText,
                                    color: saveMessage.type === 'success' ? '#22c55e' : '#ef4444',
                                    textAlign: 'center',
                                }}
                            >
                                {saveMessage.text}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Credential Modal */}
            <CredentialModal
                isOpen={showCredentialModal}
                onClose={() => {
                    setShowCredentialModal(false);
                    setSelectedProvider(null);
                }}
                provider={selectedProvider}
                onSave={handleSaveCredentials}
                isSaving={configuringProvider !== null}
            />
        </div>
    );
}