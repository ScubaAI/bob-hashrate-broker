/**
 * ═══════════════════════════════════════════════════════════════════════════
 * STRATEGY DASHBOARD - Investment Strategy & Execution Engine
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/dashboard/strategy/page
 * @description Strategy management dashboard with market signals,
 *              allocation recommendations, rules engine, and execution history.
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

interface MarketSignals {
    btcPriceUsd: number;
    btcPriceChange24h: number;
    networkDifficulty: number;
    difficultyChangePercent: number;
    blockRewardBtc: number;
    hashpriceUsd: number;
    hashpriceBtc: number;
    marketSentiment: 'bullish' | 'bearish' | 'neutral';
    timestamp: Date;
}

interface Allocation {
    hashrate: number;
    lending: number;
    reserve: number;
    operating: number;
    trading: number;
}

interface HashrateAllocation {
    provider: string;
    amountBtc: number;
    hashrateTH: number;
    expectedRoiPercent: number;
    riskLevel: string;
    reasoning: string;
}

interface StrategyRecommendation {
    id: string;
    timestamp: Date;
    availableCapitalBtc: number;
    availableCapitalUsd: number;
    allocation: Allocation;
    hashrateAllocations: HashrateAllocation[];
    lendingAmountBtc: number;
    reserveAmountBtc: number;
    expectedDailyRevenueBtc: number;
    expectedRoiPercent: number;
    weightedRiskLevel: string;
    confidenceScore: number;
    reasoning: string;
    autoExecutable: boolean;
}

interface StrategyRule {
    id: string;
    name: string;
    description: string;
    priority: number;
    enabled: boolean;
    lastTriggered: Date | null;
    triggerCount: number;
}

interface StrategyExecution {
    id: string;
    strategyId: string;
    strategyName: string;
    status: 'PENDING' | 'EXECUTING' | 'COMPLETED' | 'FAILED' | 'ROLLED_BACK';
    triggerReason: string;
    totalAllocatedBtc: number;
    ordersCreated: number;
    ledDeposits: number;
    startedAt: Date;
    completedAt: Date | null;
    errorMessage: string | null;
}

interface ActiveStrategy {
    id: string;
    name: string;
    description: string | null;
    riskLevel: string;
    autoExecute: boolean;
    minProfitMargin: number;
    maxDurationDays: number;
    autoReinvest: boolean;
    reinvestmentThreshold: number;
    preferredProviders: string[];
    blockedProviders: string[];
}

// ═══════════════════════════════════════════════════════════════════════════
// STYLES
// ═══════════════════════════════════════════════════════════════════════════

const styles = {
    container: {
        maxWidth: '1400px',
        margin: '0 auto',
    },
    header: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: '2rem',
        flexWrap: 'wrap' as const,
        gap: '1rem',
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
    buttonPrimary: {
        display: 'inline-flex',
        alignItems: 'center',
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
    buttonDanger: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.25rem',
        padding: '0.5rem 0.75rem',
        backgroundColor: 'rgba(239, 68, 68, 0.15)',
        color: '#ef4444',
        border: 'none',
        borderRadius: '0.375rem',
        fontSize: '0.75rem',
        fontWeight: 500,
        cursor: 'pointer',
    },
    buttonSuccess: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.25rem',
        padding: '0.5rem 0.75rem',
        backgroundColor: 'rgba(34, 197, 94, 0.15)',
        color: '#22c55e',
        border: 'none',
        borderRadius: '0.375rem',
        fontSize: '0.75rem',
        fontWeight: 500,
        cursor: 'pointer',
    },
    grid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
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
    signalsCard: {
        background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.2), rgba(59, 130, 246, 0.1))',
        border: '1px solid rgba(139, 92, 246, 0.3)',
        borderRadius: '0.75rem',
        padding: '1.5rem',
        marginBottom: '2rem',
    },
    signalGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: '1rem',
    },
    signalItem: {
        textAlign: 'center' as const,
        padding: '1rem',
        backgroundColor: 'rgba(0, 0, 0, 0.3)',
        borderRadius: '0.5rem',
    },
    signalValue: {
        fontSize: '1.5rem',
        fontWeight: 700,
        color: '#f472b6',
        fontFamily: 'monospace',
    },
    signalLabel: {
        fontSize: '0.75rem',
        color: '#9ca3af',
        marginTop: '0.25rem',
    },
    signalChange: {
        fontSize: '0.75rem',
        marginTop: '0.25rem',
    },
    allocationChart: {
        display: 'flex',
        height: '32px',
        borderRadius: '8px',
        overflow: 'hidden',
        marginBottom: '1.5rem',
    },
    allocationBar: {
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '0.75rem',
        fontWeight: 600,
        color: '#fff',
        transition: 'width 0.3s ease',
    },
    allocationLegend: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
        gap: '0.75rem',
    },
    legendItem: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.5rem',
        backgroundColor: '#0a0a0f',
        borderRadius: '0.375rem',
    },
    legendColor: {
        width: '12px',
        height: '12px',
        borderRadius: '3px',
    },
    legendText: {
        flex: 1,
        fontSize: '0.75rem',
    },
    legendPercent: {
        fontSize: '0.875rem',
        fontWeight: 600,
        color: '#e0e0e0',
    },
    table: {
        width: '100%',
        borderCollapse: 'collapse' as const,
    },
    th: {
        textAlign: 'left' as const,
        padding: '0.75rem 1rem',
        backgroundColor: '#0a0a0f',
        fontSize: '0.75rem',
        color: '#6b7280',
        textTransform: 'uppercase' as const,
        letterSpacing: '0.05em',
        borderBottom: '1px solid #1e1e2e',
    },
    td: {
        padding: '0.875rem 1rem',
        borderBottom: '1px solid #1e1e2e',
        fontSize: '0.875rem',
        color: '#e0e0e0',
    },
    statusBadge: {
        display: 'inline-flex',
        alignItems: 'center',
        padding: '0.25rem 0.75rem',
        borderRadius: '9999px',
        fontSize: '0.75rem',
        fontWeight: 500,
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
    progressBar: {
        width: '100%',
        height: '8px',
        backgroundColor: '#1e1e2e',
        borderRadius: '4px',
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: '4px',
        transition: 'width 0.3s ease',
    },
    confidenceMeter: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
    },
    confidenceBar: {
        flex: 1,
        height: '8px',
        backgroundColor: '#1e1e2e',
        borderRadius: '4px',
        overflow: 'hidden',
    },
    confidenceFill: {
        height: '100%',
        borderRadius: '4px',
        transition: 'width 0.3s ease',
    },
    emptyState: {
        textAlign: 'center' as const,
        padding: '3rem',
        color: '#6b7280',
    },
    modal: {
        position: 'fixed' as const,
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        zIndex: 100,
    },
    modalContent: {
        backgroundColor: '#12121a',
        border: '1px solid #1e1e2e',
        borderRadius: '0.75rem',
        padding: '1.5rem',
        width: '100%',
        maxWidth: '600px',
        maxHeight: '90vh',
        overflowY: 'auto' as const,
    },
    modalHeader: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '1.5rem',
    },
    modalTitle: {
        fontSize: '1.25rem',
        fontWeight: 600,
        color: '#e0e0e0',
    },
    tabs: {
        display: 'flex',
        gap: '0.25rem',
        backgroundColor: '#0a0a0f',
        padding: '0.25rem',
        borderRadius: '0.5rem',
        marginBottom: '1rem',
    },
    tab: {
        padding: '0.5rem 1rem',
        backgroundColor: 'transparent',
        border: 'none',
        borderRadius: '0.375rem',
        color: '#9ca3af',
        fontSize: '0.875rem',
        fontWeight: 500,
        cursor: 'pointer',
        transition: 'all 0.2s ease',
    },
    tabActive: {
        backgroundColor: '#8b5cf6',
        color: '#fff',
    },
    reasoning: {
        padding: '1rem',
        backgroundColor: 'rgba(139, 92, 246, 0.1)',
        border: '1px solid rgba(139, 92, 246, 0.2)',
        borderRadius: '0.5rem',
        fontSize: '0.875rem',
        color: '#e0e0e0',
        lineHeight: 1.6,
    },
    loadingSpinner: {
        width: '20px',
        height: '20px',
        border: '2px solid #1e1e2e',
        borderTopColor: '#a78bfa',
        borderRadius: '50%',
        animation: 'spin 1s linear infinite',
    },
    divider: {
        height: '1px',
        backgroundColor: '#1e1e2e',
        margin: '1rem 0',
    },
};

// ═══════════════════════════════════════════════════════════════════════════
// ICONS
// ═══════════════════════════════════════════════════════════════════════════

const Icons = {
    Brain: () => (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-2.54" />
            <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-2.54" />
        </svg>
    ),
    Signal: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M2 20h.01" />
            <path d="M7 20v-4" />
            <path d="M12 20v-8" />
            <path d="M17 20V8" />
            <path d="M22 4v16" />
        </svg>
    ),
    PieChart: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
            <path d="M22 12A10 10 0 0 0 12 2v10z" />
        </svg>
    ),
    Rules: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" x2="8" y1="13" y2="13" />
            <line x1="16" x2="8" y1="17" y2="17" />
            <line x1="10" x2="8" y1="9" y2="9" />
        </svg>
    ),
    History: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 3v5h5" />
            <path d="M3.05 13A9 9 0 1 0 6 5.3L3 8" />
        </svg>
    ),
    Play: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="5 3 19 12 5 21 5 3" />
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
    X: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
    ),
    Close: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
    ),
    TrendUp: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
            <polyline points="16 7 22 7 22 13" />
        </svg>
    ),
    TrendDown: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="22 17 13.5 8.5 8.5 13.5 2 7" />
            <polyline points="16 17 22 17 22 11" />
        </svg>
    ),
    Clock: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
        </svg>
    ),
    Zap: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
    ),
};

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

const formatUsd = (usd: number): string => {
    return `$${usd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatBtc = (btc: number): string => {
    if (btc < 0.001) return `${(btc * 100_000_000).toFixed(0)} sats`;
    return `${btc.toFixed(6)} BTC`;
};

const formatPercent = (percent: number): string => {
    const sign = percent >= 0 ? '+' : '';
    return `${sign}${percent.toFixed(2)}%`;
};

const formatTimeAgo = (date: Date): string => {
    const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
};

const getStatusColor = (status: string): { bg: string; color: string } => {
    switch (status.toUpperCase()) {
        case 'COMPLETED':
            return { bg: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' };
        case 'EXECUTING':
        case 'PENDING':
            return { bg: 'rgba(234, 179, 8, 0.15)', color: '#eab308' };
        case 'FAILED':
        case 'ROLLED_BACK':
            return { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' };
        default:
            return { bg: 'rgba(107, 114, 128, 0.15)', color: '#6b7280' };
    }
};

const getSentimentColor = (sentiment: string): { bg: string; color: string } => {
    switch (sentiment.toLowerCase()) {
        case 'bullish':
            return { bg: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' };
        case 'bearish':
            return { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' };
        default:
            return { bg: 'rgba(234, 179, 8, 0.15)', color: '#eab308' };
    }
};

const getRiskColor = (risk: string): { bg: string; color: string } => {
    switch (risk.toUpperCase()) {
        case 'LOW':
            return { bg: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' };
        case 'MEDIUM':
            return { bg: 'rgba(234, 179, 8, 0.15)', color: '#eab308' };
        case 'HIGH':
            return { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' };
        default:
            return { bg: 'rgba(107, 114, 128, 0.15)', color: '#6b7280' };
    }
};

const getAllocationColors = (): Record<string, string> => ({
    hashrate: '#8b5cf6',
    lending: '#3b82f6',
    reserve: '#22c55e',
    operating: '#eab308',
    trading: '#f472b6',
});

// ═══════════════════════════════════════════════════════════════════════════
// TOGGLE COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

function Toggle({
    checked,
    onChange,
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
            <div
                style={{
                    ...styles.toggleKnob,
                    ...(checked ? styles.toggleKnobActive : {}),
                }}
            />
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// MODAL COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

function Modal({
    isOpen,
    onClose,
    title,
    children,
}: {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    children: React.ReactNode;
}) {
    if (!isOpen) return null;

    return (
        <div style={styles.modal} onClick={onClose}>
            <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                <div style={styles.modalHeader}>
                    <h2 style={styles.modalTitle}>{title}</h2>
                    <button
                        onClick={onClose}
                        style={{ ...styles.buttonSecondary, padding: '0.5rem', border: 'none' }}
                    >
                        <Icons.Close />
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

export default function StrategyPage() {
    // State
    const [signals, setSignals] = useState<MarketSignals | null>(null);
    const [recommendation, setRecommendation] = useState<StrategyRecommendation | null>(null);
    const [activeStrategy, setActiveStrategy] = useState<ActiveStrategy | null>(null);
    const [rules, setRules] = useState<StrategyRule[]>([]);
    const [executions, setExecutions] = useState<StrategyExecution[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'recommendation' | 'rules' | 'history'>('recommendation');
    const [showExecuteModal, setShowExecuteModal] = useState(false);
    const [actionLoading, setActionLoading] = useState<string | null>(null);

    // Fetch data
    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            // TODO: Replace with actual API calls

            // Placeholder market signals
            setSignals({
                btcPriceUsd: 95847.32,
                btcPriceChange24h: 2.34,
                networkDifficulty: 7.23e14,
                difficultyChangePercent: 1.8,
                blockRewardBtc: 3.125,
                hashpriceUsd: 0.0923,
                hashpriceBtc: 0.00000096,
                marketSentiment: 'bullish',
                timestamp: new Date(),
            });

            // Placeholder recommendation
            setRecommendation({
                id: 'rec_12345',
                timestamp: new Date(),
                availableCapitalBtc: 0.085,
                availableCapitalUsd: 8147.01,
                allocation: {
                    hashrate: 40,
                    lending: 25,
                    reserve: 20,
                    operating: 10,
                    trading: 5,
                },
                hashrateAllocations: [
                    {
                        provider: 'BRAIINS',
                        amountBtc: 0.025,
                        hashrateTH: 31.25,
                        expectedRoiPercent: 8.5,
                        riskLevel: 'LOW',
                        reasoning: 'Best price at 0.0008 BTC/TH/day, 98% reliability',
                    },
                    {
                        provider: 'NICEHASH',
                        amountBtc: 0.009,
                        hashrateTH: 12.0,
                        expectedRoiPercent: 6.2,
                        riskLevel: 'LOW',
                        reasoning: 'Competitive pricing, good for diversification',
                    },
                ],
                lendingAmountBtc: 0.02125,
                reserveAmountBtc: 0.017,
                expectedDailyRevenueBtc: 0.00032,
                expectedRoiPercent: 0.38,
                weightedRiskLevel: 'LOW',
                confidenceScore: 0.87,
                reasoning: 'Market sentiment is bullish with hashprice at $0.092/TH/day. Recommended allocation favors hashrate purchases to capitalize on positive momentum. Braiins offers the best risk-adjusted returns with 98% reliability. Reserve 20% for operational flexibility.',
                autoExecutable: true,
            });

            // Placeholder active strategy
            setActiveStrategy({
                id: 'strat_balanced',
                name: 'Balanced Growth',
                description: 'Medium risk strategy with balanced allocation across hashrate and lending',
                riskLevel: 'MEDIUM',
                autoExecute: false,
                minProfitMargin: 2,
                maxDurationDays: 7,
                autoReinvest: true,
                reinvestmentThreshold: 0.01,
                preferredProviders: ['BRAIINS', 'NICEHASH'],
                blockedProviders: [],
            });

            // Placeholder rules
            setRules([
                {
                    id: 'rule_low_hashprice',
                    name: 'Low Hashprice Accumulation',
                    description: 'Accumulate hashrate when hashprice drops below $0.08/TH/day',
                    priority: 100,
                    enabled: true,
                    lastTriggered: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
                    triggerCount: 12,
                },
                {
                    id: 'rule_high_hashprice',
                    name: 'High Hashprice Capitalization',
                    description: 'Capitalize on revenue when hashprice exceeds $0.15/TH/day',
                    priority: 100,
                    enabled: true,
                    lastTriggered: null,
                    triggerCount: 3,
                },
                {
                    id: 'rule_bullish',
                    name: 'Bull Market Aggression',
                    description: 'Increase hashrate allocation during bullish market sentiment',
                    priority: 80,
                    enabled: true,
                    lastTriggered: new Date(Date.now() - 6 * 60 * 60 * 1000),
                    triggerCount: 28,
                },
                {
                    id: 'rule_bearish',
                    name: 'Bear Market Conservation',
                    description: 'Increase reserve allocation during bearish sentiment',
                    priority: 80,
                    enabled: true,
                    lastTriggered: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
                    triggerCount: 15,
                },
                {
                    id: 'rule_difficulty_drop',
                    name: 'Difficulty Adjustment Play',
                    description: 'Buy hashrate before difficulty drops more than 5%',
                    priority: 90,
                    enabled: true,
                    lastTriggered: null,
                    triggerCount: 5,
                },
                {
                    id: 'rule_default',
                    name: 'Default Balanced Allocation',
                    description: 'Fallback to balanced allocation when no other rules match',
                    priority: 1,
                    enabled: true,
                    lastTriggered: new Date(Date.now() - 24 * 60 * 60 * 1000),
                    triggerCount: 156,
                },
            ]);

            // Placeholder executions
            setExecutions([
                {
                    id: 'exec_001',
                    strategyId: 'strat_balanced',
                    strategyName: 'Balanced Growth',
                    status: 'COMPLETED',
                    triggerReason: 'manual',
                    totalAllocatedBtc: 0.05,
                    ordersCreated: 2,
                    ledDeposits: 0,
                    startedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
                    completedAt: new Date(Date.now() - 1.5 * 60 * 60 * 1000),
                    errorMessage: null,
                },
                {
                    id: 'exec_002',
                    strategyId: 'strat_balanced',
                    strategyName: 'Balanced Growth',
                    status: 'COMPLETED',
                    triggerReason: 'scheduled',
                    totalAllocatedBtc: 0.03,
                    ordersCreated: 1,
                    ledDeposits: 1,
                    startedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
                    completedAt: new Date(Date.now() - 23.5 * 60 * 60 * 1000),
                    errorMessage: null,
                },
                {
                    id: 'exec_003',
                    strategyId: 'strat_aggressive',
                    strategyName: 'Aggressive Growth',
                    status: 'FAILED',
                    triggerReason: 'threshold_reached',
                    totalAllocatedBtc: 0,
                    ordersCreated: 0,
                    ledDeposits: 0,
                    startedAt: new Date(Date.now() - 48 * 60 * 60 * 1000),
                    completedAt: new Date(Date.now() - 47.5 * 60 * 60 * 1000),
                    errorMessage: 'Insufficient credit available on Voltage',
                },
            ]);

        } catch (error) {
            console.error('Failed to fetch strategy data:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Handlers
    const handleEvaluate = async () => {
        setActionLoading('evaluate');
        try {
            // TODO: Call actual API
            await new Promise((r) => setTimeout(r, 1500));
            // Refresh recommendation
        } finally {
            setActionLoading(null);
        }
    };

    const handleExecute = async () => {
        setActionLoading('execute');
        try {
            // TODO: Call actual API
            await new Promise((r) => setTimeout(r, 2000));
            setShowExecuteModal(false);
        } finally {
            setActionLoading(null);
        }
    };

    const handleToggleRule = async (ruleId: string, enabled: boolean) => {
        setRules((prev) =>
            prev.map((r) => (r.id === ruleId ? { ...r, enabled } : r))
        );
        // TODO: Call API to persist
    };

    // Calculate allocation colors
    const allocationColors = getAllocationColors();

    if (loading) {
        return (
            <div style={styles.container}>
                <div style={{ textAlign: 'center', padding: '3rem' }}>
                    Loading strategy data...
                </div>
            </div>
        );
    }

    return (
        <div style={styles.container}>
            {/* Header */}
            <div style={styles.header}>
                <div>
                    <h1 style={styles.title}>Strategy</h1>
                    <p style={styles.subtitle}>
                        AI-powered investment allocation and execution engine
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <button
                        onClick={handleEvaluate}
                        style={styles.buttonSecondary}
                        disabled={actionLoading === 'evaluate'}
                    >
                        {actionLoading === 'evaluate' ? (
                            <span style={styles.loadingSpinner} />
                        ) : (
                            <Icons.Refresh />
                        )}
                        Re-evaluate
                    </button>
                    <button
                        onClick={() => setShowExecuteModal(true)}
                        style={styles.buttonPrimary}
                        disabled={!recommendation}
                    >
                        <Icons.Play />
                        Execute Strategy
                    </button>
                </div>
            </div>

            {/* Market Signals */}
            {signals && (
                <div style={styles.signalsCard}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                        <Icons.Signal />
                        <span style={{ fontSize: '1rem', fontWeight: 600, color: '#e0e0e0' }}>
                            Live Market Signals
                        </span>
                        <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: '#6b7280' }}>
                            Updated {formatTimeAgo(signals.timestamp)}
                        </span>
                    </div>
                    <div style={styles.signalGrid}>
                        <div style={styles.signalItem}>
                            <div style={styles.signalValue}>
                                {formatUsd(signals.btcPriceUsd)}
                            </div>
                            <div style={styles.signalLabel}>BTC Price</div>
                            <div style={{
                                ...styles.signalChange,
                                color: signals.btcPriceChange24h >= 0 ? '#22c55e' : '#ef4444',
                            }}>
                                {signals.btcPriceChange24h >= 0 ? <Icons.TrendUp /> : <Icons.TrendDown />}
                                {formatPercent(signals.btcPriceChange24h)} 24h
                            </div>
                        </div>
                        <div style={styles.signalItem}>
                            <div style={styles.signalValue}>
                                ${signals.hashpriceUsd.toFixed(3)}
                            </div>
                            <div style={styles.signalLabel}>Hashprice</div>
                            <div style={{ ...styles.signalChange, color: '#9ca3af' }}>
                                per TH/day
                            </div>
                        </div>
                        <div style={styles.signalItem}>
                            <div style={styles.signalValue}>
                                {formatPercent(signals.difficultyChangePercent)}
                            </div>
                            <div style={styles.signalLabel}>Difficulty Change</div>
                            <div style={{ ...styles.signalChange, color: '#9ca3af' }}>
                                Next adjustment
                            </div>
                        </div>
                        <div style={styles.signalItem}>
                            <div style={styles.signalValue}>
                                <span style={{
                                    ...styles.statusBadge,
                                    backgroundColor: getSentimentColor(signals.marketSentiment).bg,
                                    color: getSentimentColor(signals.marketSentiment).color,
                                    fontSize: '0.875rem',
                                    padding: '0.5rem 1rem',
                                }}>
                                    {signals.marketSentiment.toUpperCase()}
                                </span>
                            </div>
                            <div style={styles.signalLabel}>Market Sentiment</div>
                        </div>
                    </div>
                </div>
            )}

            {/* Tabs */}
            <div style={styles.tabs}>
                <button
                    onClick={() => setActiveTab('recommendation')}
                    style={{ ...styles.tab, ...(activeTab === 'recommendation' ? styles.tabActive : {}) }}
                >
                    Current Recommendation
                </button>
                <button
                    onClick={() => setActiveTab('rules')}
                    style={{ ...styles.tab, ...(activeTab === 'rules' ? styles.tabActive : {}) }}
                >
                    Strategy Rules
                </button>
                <button
                    onClick={() => setActiveTab('history')}
                    style={{ ...styles.tab, ...(activeTab === 'history' ? styles.tabActive : {}) }}
                >
                    Execution History
                </button>
            </div>

            {/* Tab Content */}
            {activeTab === 'recommendation' && recommendation && (
                <div style={styles.grid}>
                    {/* Allocation Card */}
                    <div style={styles.card}>
                        <div style={styles.cardHeader}>
                            <span style={styles.cardTitle}>
                                <Icons.PieChart />
                                Recommended Allocation
                            </span>
                        </div>
                        <div style={styles.cardBody}>
                            {/* Allocation Chart */}
                            <div style={styles.allocationChart}>
                                {Object.entries(recommendation.allocation).map(([key, value]) => {
                                    if (value <= 0) return null;
                                    return (
                                        <div
                                            key={key}
                                            style={{
                                                ...styles.allocationBar,
                                                width: `${value}%`,
                                                backgroundColor: allocationColors[key],
                                            }}
                                        >
                                            {value >= 10 ? `${value}%` : ''}
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Legend */}
                            <div style={styles.allocationLegend}>
                                {Object.entries(recommendation.allocation).map(([key, value]) => (
                                    <div key={key} style={styles.legendItem}>
                                        <div style={{
                                            ...styles.legendColor,
                                            backgroundColor: allocationColors[key],
                                        }} />
                                        <div style={styles.legendText}>
                                            {key.charAt(0).toUpperCase() + key.slice(1)}
                                        </div>
                                        <div style={styles.legendPercent}>{value}%</div>
                                    </div>
                                ))}
                            </div>

                            <div style={styles.divider} />

                            {/* Capital */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                <span style={{ color: '#9ca3af' }}>Available Capital</span>
                                <span style={{ fontWeight: 600 }}>
                                    {formatBtc(recommendation.availableCapitalBtc)}
                                </span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <span style={{ color: '#9ca3af' }}>USD Equivalent</span>
                                <span>{formatUsd(recommendation.availableCapitalUsd)}</span>
                            </div>
                        </div>
                    </div>

                    {/* Expected Outcomes Card */}
                    <div style={styles.card}>
                        <div style={styles.cardHeader}>
                            <span style={styles.cardTitle}>
                                <Icons.TrendUp />
                                Expected Outcomes
                            </span>
                        </div>
                        <div style={styles.cardBody}>
                            <div style={{ marginBottom: '1.5rem' }}>
                                <div style={{ fontSize: '0.875rem', color: '#9ca3af', marginBottom: '0.5rem' }}>
                                    Daily Revenue
                                </div>
                                <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#22c55e' }}>
                                    {formatBtc(recommendation.expectedDailyRevenueBtc)}
                                </div>
                                <div style={{ fontSize: '0.875rem', color: '#6b7280' }}>
                                    ≈ {formatUsd(recommendation.expectedDailyRevenueBtc * (signals?.btcPriceUsd || 95000))}/day
                                </div>
                            </div>

                            <div style={{ marginBottom: '1.5rem' }}>
                                <div style={{ fontSize: '0.875rem', color: '#9ca3af', marginBottom: '0.5rem' }}>
                                    Expected ROI
                                </div>
                                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#a78bfa' }}>
                                    {recommendation.expectedRoiPercent.toFixed(2)}% daily
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem' }}>
                                <div style={{ flex: 1 }}>
                                    <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>Risk Level</div>
                                    <span style={{
                                        ...styles.statusBadge,
                                        ...getRiskColor(recommendation.weightedRiskLevel),
                                    }}>
                                        {recommendation.weightedRiskLevel}
                                    </span>
                                </div>
                                <div style={{ flex: 1 }}>
                                    <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>Auto-Executable</div>
                                    <span style={{
                                        ...styles.statusBadge,
                                        backgroundColor: recommendation.autoExecutable
                                            ? 'rgba(34, 197, 94, 0.15)'
                                            : 'rgba(239, 68, 68, 0.15)',
                                        color: recommendation.autoExecutable ? '#22c55e' : '#ef4444',
                                    }}>
                                        {recommendation.autoExecutable ? 'Yes' : 'No'}
                                    </span>
                                </div>
                            </div>

                            {/* Confidence */}
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                    <span style={{ fontSize: '0.875rem', color: '#9ca3af' }}>Confidence Score</span>
                                    <span style={{ fontWeight: 600 }}>
                                        {(recommendation.confidenceScore * 100).toFixed(0)}%
                                    </span>
                                </div>
                                <div style={styles.confidenceMeter}>
                                    <div style={styles.confidenceBar}>
                                        <div
                                            style={{
                                                ...styles.confidenceFill,
                                                width: `${recommendation.confidenceScore * 100}%`,
                                                backgroundColor:
                                                    recommendation.confidenceScore >= 0.8
                                                        ? '#22c55e'
                                                        : recommendation.confidenceScore >= 0.6
                                                            ? '#eab308'
                                                            : '#ef4444',
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Hashrate Allocations Card */}
                    <div style={{ ...styles.card, gridColumn: '1 / -1' }}>
                        <div style={styles.cardHeader}>
                            <span style={styles.cardTitle}>
                                <Icons.Zap />
                                Hashrate Allocations
                            </span>
                        </div>
                        <div style={styles.cardBody}>
                            <table style={styles.table}>
                                <thead>
                                    <tr>
                                        <th style={styles.th}>Provider</th>
                                        <th style={styles.th}>Amount</th>
                                        <th style={styles.th}>Hashrate</th>
                                        <th style={styles.th}>Expected ROI</th>
                                        <th style={styles.th}>Risk</th>
                                        <th style={styles.th}>Reasoning</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {recommendation.hashrateAllocations.map((alloc, idx) => (
                                        <tr key={idx}>
                                            <td style={styles.td}>
                                                <span style={{
                                                    ...styles.statusBadge,
                                                    backgroundColor: 'rgba(139, 92, 246, 0.15)',
                                                    color: '#a78bfa',
                                                }}>
                                                    {alloc.provider}
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{ fontFamily: 'monospace' }}>
                                                    {formatBtc(alloc.amountBtc)}
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                {alloc.hashrateTH.toFixed(2)} TH/s
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{ color: '#22c55e', fontWeight: 600 }}>
                                                    +{alloc.expectedRoiPercent.toFixed(1)}%
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{
                                                    ...styles.statusBadge,
                                                    ...getRiskColor(alloc.riskLevel),
                                                }}>
                                                    {alloc.riskLevel}
                                                </span>
                                            </td>
                                            <td style={{ ...styles.td, fontSize: '0.75rem', color: '#9ca3af' }}>
                                                {alloc.reasoning}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Reasoning Card */}
                    <div style={{ ...styles.card, gridColumn: '1 / -1' }}>
                        <div style={styles.cardHeader}>
                            <span style={styles.cardTitle}>
                                <Icons.Brain />
                                Strategy Reasoning
                            </span>
                        </div>
                        <div style={styles.cardBody}>
                            <div style={styles.reasoning}>
                                {recommendation.reasoning}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'rules' && (
                <div style={styles.card}>
                    <div style={styles.cardBody}>
                        <table style={styles.table}>
                            <thead>
                                <tr>
                                    <th style={styles.th}>Priority</th>
                                    <th style={styles.th}>Rule Name</th>
                                    <th style={styles.th}>Description</th>
                                    <th style={styles.th}>Triggers</th>
                                    <th style={styles.th}>Last Triggered</th>
                                    <th style={styles.th}>Enabled</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rules
                                    .sort((a, b) => b.priority - a.priority)
                                    .map((rule) => (
                                        <tr key={rule.id}>
                                            <td style={styles.td}>
                                                <span style={{
                                                    ...styles.statusBadge,
                                                    backgroundColor: rule.priority >= 90
                                                        ? 'rgba(139, 92, 246, 0.15)'
                                                        : 'rgba(107, 114, 128, 0.15)',
                                                    color: rule.priority >= 90 ? '#a78bfa' : '#6b7280',
                                                }}>
                                                    P{rule.priority}
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{ fontWeight: 500 }}>{rule.name}</span>
                                            </td>
                                            <td style={{ ...styles.td, fontSize: '0.875rem', color: '#9ca3af' }}>
                                                {rule.description}
                                            </td>
                                            <td style={styles.td}>
                                                {rule.triggerCount}
                                            </td>
                                            <td style={styles.td}>
                                                {rule.lastTriggered ? (
                                                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                                        <Icons.Clock />
                                                        {formatTimeAgo(rule.lastTriggered)}
                                                    </span>
                                                ) : (
                                                    <span style={{ color: '#6b7280' }}>Never</span>
                                                )}
                                            </td>
                                            <td style={styles.td}>
                                                <Toggle
                                                    checked={rule.enabled}
                                                    onChange={(enabled) => handleToggleRule(rule.id, enabled)}
                                                />
                                            </td>
                                        </tr>
                                    ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {activeTab === 'history' && (
                <div style={styles.card}>
                    <div style={styles.cardBody}>
                        {executions.length > 0 ? (
                            <table style={styles.table}>
                                <thead>
                                    <tr>
                                        <th style={styles.th}>Execution ID</th>
                                        <th style={styles.th}>Strategy</th>
                                        <th style={styles.th}>Status</th>
                                        <th style={styles.th}>Trigger</th>
                                        <th style={styles.th}>Allocated</th>
                                        <th style={styles.th}>Orders</th>
                                        <th style={styles.th}>Started</th>
                                        <th style={styles.th}>Duration</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {executions.map((exec) => {
                                        const statusColors = getStatusColor(exec.status);
                                        const duration = exec.completedAt
                                            ? Math.floor(
                                                (new Date(exec.completedAt).getTime() -
                                                    new Date(exec.startedAt).getTime()) /
                                                1000
                                            )
                                            : null;
                                        return (
                                            <tr key={exec.id}>
                                                <td style={styles.td}>
                                                    <code style={{ fontSize: '0.75rem' }}>
                                                        {exec.id.slice(0, 12)}...
                                                    </code>
                                                </td>
                                                <td style={styles.td}>{exec.strategyName}</td>
                                                <td style={styles.td}>
                                                    <span style={{
                                                        ...styles.statusBadge,
                                                        backgroundColor: statusColors.bg,
                                                        color: statusColors.color,
                                                    }}>
                                                        {exec.status}
                                                    </span>
                                                </td>
                                                <td style={styles.td}>
                                                    <span style={{ textTransform: 'capitalize' }}>
                                                        {exec.triggerReason}
                                                    </span>
                                                </td>
                                                <td style={styles.td}>
                                                    {exec.totalAllocatedBtc > 0
                                                        ? formatBtc(exec.totalAllocatedBtc)
                                                        : '—'}
                                                </td>
                                                <td style={styles.td}>{exec.ordersCreated}</td>
                                                <td style={styles.td}>
                                                    {formatTimeAgo(exec.startedAt)}
                                                </td>
                                                <td style={styles.td}>
                                                    {duration !== null ? `${duration}s` : '—'}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        ) : (
                            <div style={styles.emptyState}>
                                <div style={{ fontSize: '2rem', marginBottom: '1rem' }}>📊</div>
                                <p>No execution history</p>
                                <p style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>
                                    Strategy executions will appear here
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Execute Modal */}
            <Modal isOpen={showExecuteModal} onClose={() => setShowExecuteModal(false)} title="Execute Strategy">
                {recommendation && activeStrategy && (
                    <>
                        <div style={{ marginBottom: '1rem', padding: '1rem', backgroundColor: '#0a0a0f', borderRadius: '0.5rem' }}>
                            <div style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                                Active Strategy: {activeStrategy.name}
                            </div>
                            <div style={{ fontSize: '0.875rem', color: '#9ca3af' }}>
                                {activeStrategy.description}
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                            <div style={{ padding: '1rem', backgroundColor: '#0a0a0f', borderRadius: '0.5rem', textAlign: 'center' }}>
                                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>Total to Allocate</div>
                                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#f472b6' }}>
                                    {formatBtc(recommendation.availableCapitalBtc)}
                                </div>
                            </div>
                            <div style={{ padding: '1rem', backgroundColor: '#0a0a0f', borderRadius: '0.5rem', textAlign: 'center' }}>
                                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>Hashrate Orders</div>
                                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#a78bfa' }}>
                                    {recommendation.hashrateAllocations.length}
                                </div>
                            </div>
                        </div>

                        <div style={{ marginBottom: '1rem' }}>
                            <div style={{ fontSize: '0.875rem', color: '#9ca3af', marginBottom: '0.5rem' }}>
                                Actions to perform:
                            </div>
                            <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.875rem' }}>
                                {recommendation.hashrateAllocations.map((alloc, idx) => (
                                    <li key={idx} style={{ marginBottom: '0.25rem' }}>
                                        Create {alloc.provider} order: {formatBtc(alloc.amountBtc)} ({alloc.hashrateTH.toFixed(1)} TH/s)
                                    </li>
                                ))}
                                {recommendation.lendingAmountBtc > 0 && (
                                    <li style={{ marginBottom: '0.25rem' }}>
                                        Deposit to lending: {formatBtc(recommendation.lendingAmountBtc)}
                                    </li>
                                )}
                                {recommendation.reserveAmountBtc > 0 && (
                                    <li style={{ marginBottom: '0.25rem' }}>
                                        Allocate to reserve: {formatBtc(recommendation.reserveAmountBtc)}
                                    </li>
                                )}
                            </ul>
                        </div>

                        {!activeStrategy.autoExecute && (
                            <div style={{
                                padding: '0.75rem',
                                backgroundColor: 'rgba(234, 179, 8, 0.1)',
                                border: '1px solid rgba(234, 179, 8, 0.2)',
                                borderRadius: '0.5rem',
                                fontSize: '0.875rem',
                                color: '#eab308',
                                marginBottom: '1rem',
                            }}>
                                ⚠️ Auto-execute is disabled for this strategy. Manual confirmation required.
                            </div>
                        )}

                        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                            <button
                                onClick={() => setShowExecuteModal(false)}
                                style={styles.buttonSecondary}
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleExecute}
                                style={styles.buttonPrimary}
                                disabled={actionLoading === 'execute'}
                            >
                                {actionLoading === 'execute' ? (
                                    <>
                                        <span style={styles.loadingSpinner} />
                                        Executing...
                                    </>
                                ) : (
                                    <>
                                        <Icons.Check />
                                        Confirm & Execute
                                    </>
                                )}
                            </button>
                        </div>
                    </>
                )}
            </Modal>
        </div>
    );
}
