/**
 * ═══════════════════════════════════════════════════════════════════════════
 * VOLTAGE DASHBOARD - Lightning Credit & Payment Management
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/dashboard/voltage/page
 * @description Voltage Cloud integration dashboard with credit management,
 *              Lightning payments, and repayment tracking.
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

interface CreditSummary {
    totalLimitUsd: number;
    usedUsd: number;
    availableUsd: number;
    usedThisPeriodUsd: number;
    periodStartDate: Date;
    periodEndDate: Date;
    nextPaymentDue: Date;
    utilizationPercent: number;
}

interface CreditUsage {
    id: string;
    amountUsd: number;
    amountMsats: bigint;
    amountBtc: number;
    quoteId: string;
    paymentId: string;
    orderId: string | null;
    createdAt: Date;
    repaidAt: Date | null;
}

interface Payment {
    id: string;
    type: 'bolt11' | 'onchain';
    status: 'pending' | 'processing' | 'completed' | 'failed' | 'expired';
    amountMsats: bigint;
    amountUsd: number;
    amountBtc: number;
    feeMsats: bigint;
    rate: number;
    quoteId: string;
    destination: string;
    orderId: string | null;
    createdAt: Date;
    completedAt: Date | null;
}

interface Repayment {
    id: string;
    repaymentId: string;
    amountUsd: number;
    sourceWalletId: string | null;
    repaidAt: Date;
    createdAt: Date;
}

interface HealthStatus {
    available: boolean;
    configured: boolean;
    creditAvailable: boolean;
    error?: string;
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
    creditCard: {
        background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.3), rgba(244, 114, 182, 0.2))',
        border: '1px solid rgba(139, 92, 246, 0.4)',
        borderRadius: '0.75rem',
        padding: '2rem',
        marginBottom: '2rem',
    },
    creditValue: {
        fontSize: '2.5rem',
        fontWeight: 700,
        color: '#22c55e',
        marginBottom: '0.5rem',
        fontFamily: 'monospace',
    },
    creditLabel: {
        fontSize: '0.875rem',
        color: '#9ca3af',
        marginBottom: '1rem',
    },
    creditDetails: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
        gap: '1.5rem',
    },
    creditDetail: {
        textAlign: 'center' as const,
    },
    creditDetailValue: {
        fontSize: '1.25rem',
        fontWeight: 700,
        color: '#e0e0e0',
        fontFamily: 'monospace',
    },
    creditDetailLabel: {
        fontSize: '0.75rem',
        color: '#6b7280',
        marginTop: '0.25rem',
    },
    progressBar: {
        width: '100%',
        height: '12px',
        backgroundColor: '#1e1e2e',
        borderRadius: '6px',
        overflow: 'hidden',
        marginBottom: '1rem',
    },
    progressFill: {
        height: '100%',
        borderRadius: '6px',
        transition: 'width 0.3s ease',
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
        maxWidth: '500px',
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
    formActions: {
        display: 'flex',
        gap: '0.75rem',
        marginTop: '1.5rem',
    },
    helperText: {
        fontSize: '0.75rem',
        color: '#6b7280',
        marginTop: '0.25rem',
    },
    divider: {
        height: '1px',
        backgroundColor: '#1e1e2e',
        margin: '1.5rem 0',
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
    healthIndicator: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.75rem 1rem',
        borderRadius: '0.5rem',
        marginBottom: '1rem',
    },
    loadingSpinner: {
        width: '20px',
        height: '20px',
        border: '2px solid #1e1e2e',
        borderTopColor: '#a78bfa',
        borderRadius: '50%',
        animation: 'spin 1s linear infinite',
    },
};

// ═══════════════════════════════════════════════════════════════════════════
// ICONS
// ═══════════════════════════════════════════════════════════════════════════

const Icons = {
    Lightning: () => (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
    ),
    Credit: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
            <line x1="1" y1="10" x2="23" y2="10" />
        </svg>
    ),
    Payment: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="12" y1="1" x2="12" y2="23" />
            <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
    ),
    Repay: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="17 1 21 5 17 9" />
            <path d="M3 11V9a4 4 0 0 1 4-4h14" />
            <polyline points="7 23 3 19 7 15" />
            <path d="M21 13v2a4 4 0 0 1-4 4H3" />
        </svg>
    ),
    Health: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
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
    Clock: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
        </svg>
    ),
    Refresh: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
        </svg>
    ),
    Calendar: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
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
    return `${btc.toFixed(8)} BTC`;
};

const formatMsats = (msats: bigint): string => {
    const sats = Number(msats) / 1000;
    return `${sats.toLocaleString()} sats`;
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

const formatDate = (date: Date): string => {
    return new Date(date).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
};

const getStatusColor = (status: string): { bg: string; color: string } => {
    switch (status.toLowerCase()) {
        case 'completed':
        case 'confirmed':
            return { bg: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' };
        case 'pending':
        case 'processing':
            return { bg: 'rgba(234, 179, 8, 0.15)', color: '#eab308' };
        case 'failed':
        case 'expired':
            return { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' };
        default:
            return { bg: 'rgba(107, 114, 128, 0.15)', color: '#6b7280' };
    }
};

const getUtilizationColor = (percent: number): string => {
    if (percent < 50) return '#22c55e';
    if (percent < 75) return '#eab308';
    return '#ef4444';
};

const truncateString = (str: string, len: number): string => {
    if (str.length <= len) return str;
    return `${str.slice(0, len / 2)}...${str.slice(-len / 2)}`;
};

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

export default function VoltagePage() {
    // State
    const [creditSummary, setCreditSummary] = useState<CreditSummary | null>(null);
    const [creditUsage, setCreditUsage] = useState<CreditUsage[]>([]);
    const [payments, setPayments] = useState<Payment[]>([]);
    const [repayments, setRepayments] = useState<Repayment[]>([]);
    const [health, setHealth] = useState<HealthStatus | null>(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'usage' | 'payments' | 'repayments'>('usage');
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [showRepayModal, setShowRepayModal] = useState(false);
    const [actionLoading, setActionLoading] = useState<string | null>(null);

    // Payment form
    const [paymentForm, setPaymentForm] = useState({
        type: 'bolt11' as 'bolt11' | 'onchain',
        destination: '',
        amountSats: '',
    });

    // Repay form
    const [repayForm, setRepayForm] = useState({
        amountUsd: '',
    });

    // Fetch data
    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            // TODO: Replace with actual API calls

            // Placeholder credit summary
            setCreditSummary({
                totalLimitUsd: 10000,
                usedUsd: 1250.50,
                availableUsd: 8749.50,
                usedThisPeriodUsd: 450.25,
                periodStartDate: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
                periodEndDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
                nextPaymentDue: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                utilizationPercent: 12.5,
            });

            // Placeholder credit usage
            setCreditUsage([
                {
                    id: 'u1',
                    amountUsd: 47.50,
                    amountMsats: BigInt(50000000),
                    amountBtc: 0.0005,
                    quoteId: 'q_abc123',
                    paymentId: 'p_xyz789',
                    orderId: 'ord_001',
                    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
                    repaidAt: null,
                },
                {
                    id: 'u2',
                    amountUsd: 95.00,
                    amountMsats: BigInt(100000000),
                    amountBtc: 0.001,
                    quoteId: 'q_def456',
                    paymentId: 'p_uvw456',
                    orderId: 'ord_002',
                    createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
                    repaidAt: null,
                },
                {
                    id: 'u3',
                    amountUsd: 237.50,
                    amountMsats: BigInt(250000000),
                    amountBtc: 0.0025,
                    quoteId: 'q_ghi789',
                    paymentId: 'p_rst123',
                    orderId: 'ord_003',
                    createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
                    repaidAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
                },
            ]);

            // Placeholder payments
            setPayments([
                {
                    id: 'pay1',
                    type: 'bolt11',
                    status: 'completed',
                    amountMsats: BigInt(50000000),
                    amountUsd: 47.50,
                    amountBtc: 0.0005,
                    feeMsats: BigInt(5000),
                    rate: 95000,
                    quoteId: 'q_abc123',
                    destination: 'lnbc15u1p3xnhl2pp5jptserfk3zk4qy42...',
                    orderId: 'ord_001',
                    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
                    completedAt: new Date(Date.now() - 2 * 60 * 60 * 1000 + 5000),
                },
                {
                    id: 'pay2',
                    type: 'bolt11',
                    status: 'completed',
                    amountMsats: BigInt(100000000),
                    amountUsd: 95.00,
                    amountBtc: 0.001,
                    feeMsats: BigInt(8000),
                    rate: 95000,
                    quoteId: 'q_def456',
                    destination: 'lnbc1u1ps5sj2pp5jptserfk3zk4qy...',
                    orderId: 'ord_002',
                    createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
                    completedAt: new Date(Date.now() - 24 * 60 * 60 * 1000 + 3000),
                },
                {
                    id: 'pay3',
                    type: 'onchain',
                    status: 'pending',
                    amountMsats: BigInt(250000000),
                    amountUsd: 237.50,
                    amountBtc: 0.0025,
                    feeMsats: BigInt(50000),
                    rate: 95000,
                    quoteId: 'q_jkl012',
                    destination: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
                    orderId: null,
                    createdAt: new Date(Date.now() - 30 * 60 * 1000),
                    completedAt: null,
                },
            ]);

            // Placeholder repayments
            setRepayments([
                {
                    id: 'rep1',
                    repaymentId: 'rep_abc123',
                    amountUsd: 500.00,
                    sourceWalletId: 'w_cold',
                    repaidAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                    createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
                },
                {
                    id: 'rep2',
                    repaymentId: 'rep_def456',
                    amountUsd: 237.50,
                    sourceWalletId: 'w_cold',
                    repaidAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
                    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
                },
            ]);

            // Health status
            setHealth({
                available: true,
                configured: true,
                creditAvailable: true,
            });

        } catch (error) {
            console.error('Failed to fetch Voltage data:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Handlers
    const handlePayment = async () => {
        setActionLoading('payment');
        try {
            // TODO: Call actual API
            await new Promise((r) => setTimeout(r, 2000));
            setShowPaymentModal(false);
            setPaymentForm({ type: 'bolt11', destination: '', amountSats: '' });
        } finally {
            setActionLoading(null);
        }
    };

    const handleRepay = async () => {
        setActionLoading('repay');
        try {
            // TODO: Call actual API
            await new Promise((r) => setTimeout(r, 1500));
            setShowRepayModal(false);
            setRepayForm({ amountUsd: '' });
        } finally {
            setActionLoading(null);
        }
    };

    // Calculate stats
    const totalUsed = creditUsage
        .filter((u) => !u.repaidAt)
        .reduce((sum, u) => sum + u.amountUsd, 0);

    const pendingPayments = payments.filter((p) => p.status === 'pending' || p.status === 'processing').length;

    if (loading) {
        return (
            <div style={styles.container}>
                <div style={{ textAlign: 'center', padding: '3rem' }}>
                    Loading Voltage data...
                </div>
            </div>
        );
    }

    return (
        <div style={styles.container}>
            {/* Header */}
            <div style={styles.header}>
                <div>
                    <h1 style={styles.title}>Voltage</h1>
                    <p style={styles.subtitle}>
                        Lightning payments and USD credit line management
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <button
                        onClick={() => setShowRepayModal(true)}
                        style={styles.buttonSecondary}
                    >
                        <Icons.Repay />
                        Repay Credit
                    </button>
                    <button
                        onClick={() => setShowPaymentModal(true)}
                        style={styles.buttonPrimary}
                    >
                        <Icons.Lightning />
                        New Payment
                    </button>
                </div>
            </div>

            {/* Health Status */}
            {health && (
                <div
                    style={{
                        ...styles.healthIndicator,
                        backgroundColor: health.available
                            ? 'rgba(34, 197, 94, 0.1)'
                            : 'rgba(239, 68, 68, 0.1)',
                        border: `1px solid ${health.available ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                    }}
                >
                    <span
                        style={{
                            width: '10px',
                            height: '10px',
                            borderRadius: '50%',
                            backgroundColor: health.available ? '#22c55e' : '#ef4444',
                        }}
                    />
                    <span style={{ color: health.available ? '#22c55e' : '#ef4444', fontWeight: 500 }}>
                        {health.available ? 'Voltage API Connected' : 'Voltage API Disconnected'}
                    </span>
                    {!health.configured && (
                        <span style={{ color: '#eab308', marginLeft: 'auto' }}>
                            ⚠️ Not configured
                        </span>
                    )}
                    {!health.creditAvailable && (
                        <span style={{ color: '#ef4444', marginLeft: 'auto' }}>
                            ⚠️ No credit available
                        </span>
                    )}
                </div>
            )}

            {/* Credit Summary Card */}
            {creditSummary && (
                <div style={styles.creditCard}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                        <Icons.Credit />
                        <span style={{ fontSize: '0.875rem', color: '#9ca3af' }}>Available Credit</span>
                    </div>
                    <div style={styles.creditValue}>
                        {formatUsd(creditSummary.availableUsd)}
                    </div>
                    <div style={styles.creditLabel}>
                        of {formatUsd(creditSummary.totalLimitUsd)} total limit
                    </div>

                    {/* Progress Bar */}
                    <div style={styles.progressBar}>
                        <div
                            style={{
                                ...styles.progressFill,
                                width: `${creditSummary.utilizationPercent}%`,
                                backgroundColor: getUtilizationColor(creditSummary.utilizationPercent),
                            }}
                        />
                    </div>

                    {/* Credit Details */}
                    <div style={styles.creditDetails}>
                        <div style={styles.creditDetail}>
                            <div style={{ ...styles.creditDetailValue, color: '#ef4444' }}>
                                {formatUsd(creditSummary.usedUsd)}
                            </div>
                            <div style={styles.creditDetailLabel}>Used Total</div>
                        </div>
                        <div style={styles.creditDetail}>
                            <div style={{ ...styles.creditDetailValue, color: '#eab308' }}>
                                {formatUsd(creditSummary.usedThisPeriodUsd)}
                            </div>
                            <div style={styles.creditDetailLabel}>This Period</div>
                        </div>
                        <div style={styles.creditDetail}>
                            <div style={styles.creditDetailValue}>
                                {creditSummary.utilizationPercent.toFixed(1)}%
                            </div>
                            <div style={styles.creditDetailLabel}>Utilization</div>
                        </div>
                        <div style={styles.creditDetail}>
                            <div style={{ ...styles.creditDetailValue, color: '#a78bfa' }}>
                                {formatDate(creditSummary.nextPaymentDue)}
                            </div>
                            <div style={styles.creditDetailLabel}>Next Payment Due</div>
                        </div>
                    </div>
                </div>
            )}

            {/* Stats Grid */}
            <div style={styles.grid}>
                <div style={styles.card}>
                    <div style={styles.cardHeader}>
                        <span style={styles.cardTitle}>
                            <Icons.Payment />
                            Pending Payments
                        </span>
                    </div>
                    <div style={styles.cardBody}>
                        <div style={{ fontSize: '2rem', fontWeight: 700, color: pendingPayments > 0 ? '#eab308' : '#22c55e' }}>
                            {pendingPayments}
                        </div>
                        <div style={{ fontSize: '0.875rem', color: '#6b7280' }}>
                            {pendingPayments > 0 ? 'Processing' : 'All settled'}
                        </div>
                    </div>
                </div>

                <div style={styles.card}>
                    <div style={styles.cardHeader}>
                        <span style={styles.cardTitle}>
                            <Icons.Credit />
                            Outstanding Balance
                        </span>
                    </div>
                    <div style={styles.cardBody}>
                        <div style={{ fontSize: '2rem', fontWeight: 700, color: '#f472b6' }}>
                            {formatUsd(totalUsed)}
                        </div>
                        <div style={{ fontSize: '0.875rem', color: '#6b7280' }}>
                            {creditUsage.filter((u) => !u.repaidAt).length} unpaid transactions
                        </div>
                    </div>
                </div>

                <div style={styles.card}>
                    <div style={styles.cardHeader}>
                        <span style={styles.cardTitle}>
                            <Icons.Repay />
                            Total Repaid
                        </span>
                    </div>
                    <div style={styles.cardBody}>
                        <div style={{ fontSize: '2rem', fontWeight: 700, color: '#22c55e' }}>
                            {formatUsd(repayments.reduce((sum, r) => sum + r.amountUsd, 0))}
                        </div>
                        <div style={{ fontSize: '0.875rem', color: '#6b7280' }}>
                            {repayments.length} repayments made
                        </div>
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div style={styles.tabs}>
                <button
                    onClick={() => setActiveTab('usage')}
                    style={{ ...styles.tab, ...(activeTab === 'usage' ? styles.tabActive : {}) }}
                >
                    Credit Usage
                </button>
                <button
                    onClick={() => setActiveTab('payments')}
                    style={{ ...styles.tab, ...(activeTab === 'payments' ? styles.tabActive : {}) }}
                >
                    Payments
                </button>
                <button
                    onClick={() => setActiveTab('repayments')}
                    style={{ ...styles.tab, ...(activeTab === 'repayments' ? styles.tabActive : {}) }}
                >
                    Repayments
                </button>
            </div>

            {/* Tab Content */}
            {activeTab === 'usage' && (
                <div style={styles.card}>
                    <div style={styles.cardBody}>
                        {creditUsage.length > 0 ? (
                            <table style={styles.table}>
                                <thead>
                                    <tr>
                                        <th style={styles.th}>Date</th>
                                        <th style={styles.th}>Amount (USD)</th>
                                        <th style={styles.th}>Amount (BTC)</th>
                                        <th style={styles.th}>Quote ID</th>
                                        <th style={styles.th}>Order</th>
                                        <th style={styles.th}>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {creditUsage.map((usage) => (
                                        <tr key={usage.id}>
                                            <td style={styles.td}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                    <Icons.Clock />
                                                    {formatTimeAgo(usage.createdAt)}
                                                </div>
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{ fontWeight: 600, color: '#f472b6' }}>
                                                    {formatUsd(usage.amountUsd)}
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{ fontFamily: 'monospace' }}>
                                                    {formatBtc(usage.amountBtc)}
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                <code style={{ fontSize: '0.75rem' }}>
                                                    {truncateString(usage.quoteId, 12)}
                                                </code>
                                            </td>
                                            <td style={styles.td}>
                                                {usage.orderId ? (
                                                    <code style={{ fontSize: '0.75rem' }}>
                                                        {truncateString(usage.orderId, 12)}
                                                    </code>
                                                ) : (
                                                    <span style={{ color: '#6b7280' }}>—</span>
                                                )}
                                            </td>
                                            <td style={styles.td}>
                                                <span
                                                    style={{
                                                        ...styles.statusBadge,
                                                        backgroundColor: usage.repaidAt
                                                            ? 'rgba(34, 197, 94, 0.15)'
                                                            : 'rgba(234, 179, 8, 0.15)',
                                                        color: usage.repaidAt ? '#22c55e' : '#eab308',
                                                    }}
                                                >
                                                    {usage.repaidAt ? (
                                                        <>
                                                            <Icons.Check /> Repaid
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Icons.Clock /> Outstanding
                                                        </>
                                                    )}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : (
                            <div style={styles.emptyState}>
                                <div style={{ fontSize: '2rem', marginBottom: '1rem' }}>💳</div>
                                <p>No credit usage yet</p>
                                <p style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>
                                    Credit usage will appear here when you make payments
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {activeTab === 'payments' && (
                <div style={styles.card}>
                    <div style={styles.cardBody}>
                        {payments.length > 0 ? (
                            <table style={styles.table}>
                                <thead>
                                    <tr>
                                        <th style={styles.th}>Type</th>
                                        <th style={styles.th}>Status</th>
                                        <th style={styles.th}>Amount</th>
                                        <th style={styles.th}>Fee</th>
                                        <th style={styles.th}>Destination</th>
                                        <th style={styles.th}>Date</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {payments.map((payment) => {
                                        const statusColors = getStatusColor(payment.status);
                                        return (
                                            <tr key={payment.id}>
                                                <td style={styles.td}>
                                                    <span
                                                        style={{
                                                            ...styles.statusBadge,
                                                            backgroundColor:
                                                                payment.type === 'bolt11'
                                                                    ? 'rgba(139, 92, 246, 0.15)'
                                                                    : 'rgba(59, 130, 246, 0.15)',
                                                            color:
                                                                payment.type === 'bolt11' ? '#a78bfa' : '#3b82f6',
                                                        }}
                                                    >
                                                        {payment.type === 'bolt11' ? '⚡ Lightning' : '🔗 On-chain'}
                                                    </span>
                                                </td>
                                                <td style={styles.td}>
                                                    <span
                                                        style={{
                                                            ...styles.statusBadge,
                                                            backgroundColor: statusColors.bg,
                                                            color: statusColors.color,
                                                        }}
                                                    >
                                                        {payment.status}
                                                    </span>
                                                </td>
                                                <td style={styles.td}>
                                                    <div style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                                                        {formatUsd(payment.amountUsd)}
                                                    </div>
                                                    <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                                        {formatMsats(payment.amountMsats)}
                                                    </div>
                                                </td>
                                                <td style={styles.td}>
                                                    <span style={{ fontFamily: 'monospace' }}>
                                                        {formatMsats(payment.feeMsats)}
                                                    </span>
                                                </td>
                                                <td style={styles.td}>
                                                    <code style={{ fontSize: '0.75rem' }}>
                                                        {truncateString(payment.destination, 20)}
                                                    </code>
                                                </td>
                                                <td style={{ ...styles.td, color: '#6b7280' }}>
                                                    {formatTimeAgo(payment.createdAt)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        ) : (
                            <div style={styles.emptyState}>
                                <div style={{ fontSize: '2rem', marginBottom: '1rem' }}>⚡</div>
                                <p>No payments yet</p>
                                <p style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>
                                    Make your first Lightning or on-chain payment
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {activeTab === 'repayments' && (
                <div style={styles.card}>
                    <div style={styles.cardBody}>
                        {repayments.length > 0 ? (
                            <table style={styles.table}>
                                <thead>
                                    <tr>
                                        <th style={styles.th}>Date</th>
                                        <th style={styles.th}>Amount</th>
                                        <th style={styles.th}>Repayment ID</th>
                                        <th style={styles.th}>Source</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {repayments.map((repayment) => (
                                        <tr key={repayment.id}>
                                            <td style={styles.td}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                    <Icons.Calendar />
                                                    {formatDate(repayment.repaidAt)}
                                                </div>
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{ fontWeight: 600, color: '#22c55e' }}>
                                                    {formatUsd(repayment.amountUsd)}
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                <code style={{ fontSize: '0.75rem' }}>
                                                    {truncateString(repayment.repaymentId, 16)}
                                                </code>
                                            </td>
                                            <td style={styles.td}>
                                                {repayment.sourceWalletId ? (
                                                    <span style={{ ...styles.statusBadge, backgroundColor: 'rgba(139, 92, 246, 0.15)', color: '#a78bfa' }}>
                                                        Treasury
                                                    </span>
                                                ) : (
                                                    <span style={{ color: '#6b7280' }}>External</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : (
                            <div style={styles.emptyState}>
                                <div style={{ fontSize: '2rem', marginBottom: '1rem' }}>💰</div>
                                <p>No repayments yet</p>
                                <p style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>
                                    Repayment history will appear here
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Payment Modal */}
            <Modal isOpen={showPaymentModal} onClose={() => setShowPaymentModal(false)} title="New Payment">
                <div style={styles.formGroup}>
                    <label style={styles.label}>Payment Type</label>
                    <select
                        style={styles.select}
                        value={paymentForm.type}
                        onChange={(e) =>
                            setPaymentForm({ ...paymentForm, type: e.target.value as 'bolt11' | 'onchain' })
                        }
                    >
                        <option value="bolt11">⚡ Lightning (BOLT11 Invoice)</option>
                        <option value="onchain">🔗 On-chain (Bitcoin Address)</option>
                    </select>
                </div>

                <div style={styles.formGroup}>
                    <label style={styles.label}>
                        {paymentForm.type === 'bolt11' ? 'Lightning Invoice' : 'Bitcoin Address'}
                    </label>
                    {paymentForm.type === 'bolt11' ? (
                        <textarea
                            style={styles.textarea}
                            value={paymentForm.destination}
                            onChange={(e) => setPaymentForm({ ...paymentForm, destination: e.target.value })}
                            placeholder="lnbc15u1p3xnhl2pp5jptserfk3zk4qy42tlxc6xv3k5hzsmpq34s6h2v4mak937y..."
                        />
                    ) : (
                        <input
                            type="text"
                            style={styles.input}
                            value={paymentForm.destination}
                            onChange={(e) => setPaymentForm({ ...paymentForm, destination: e.target.value })}
                            placeholder="bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh"
                        />
                    )}
                </div>

                <div style={styles.formGroup}>
                    <label style={styles.label}>Amount (sats)</label>
                    <input
                        type="number"
                        style={styles.input}
                        value={paymentForm.amountSats}
                        onChange={(e) => setPaymentForm({ ...paymentForm, amountSats: e.target.value })}
                        placeholder="100000"
                    />
                    <div style={styles.helperText}>
                        Available credit: {creditSummary ? formatUsd(creditSummary.availableUsd) : '$0'}
                    </div>
                </div>

                <div
                    style={{
                        backgroundColor: 'rgba(139, 92, 246, 0.1)',
                        padding: '0.75rem',
                        borderRadius: '0.5rem',
                        marginBottom: '1rem',
                    }}
                >
                    <div style={{ fontSize: '0.75rem', color: '#a78bfa' }}>
                        ℹ️ Payment will use your Voltage credit line. A quote will be generated automatically.
                    </div>
                </div>

                <div style={styles.formActions}>
                    <button
                        onClick={() => setShowPaymentModal(false)}
                        style={{ ...styles.buttonSecondary, flex: 1 }}
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handlePayment}
                        style={{ ...styles.buttonPrimary, flex: 1 }}
                        disabled={actionLoading === 'payment' || !paymentForm.destination || !paymentForm.amountSats}
                    >
                        {actionLoading === 'payment' ? 'Processing...' : 'Send Payment'}
                    </button>
                </div>
            </Modal>

            {/* Repay Modal */}
            <Modal isOpen={showRepayModal} onClose={() => setShowRepayModal(false)} title="Repay Credit">
                <div style={{ marginBottom: '1rem', padding: '1rem', backgroundColor: '#0a0a0f', borderRadius: '0.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                        <span style={{ color: '#9ca3af' }}>Outstanding Balance</span>
                        <span style={{ fontWeight: 600, color: '#f472b6' }}>{formatUsd(totalUsed)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#9ca3af' }}>Next Payment Due</span>
                        <span>{creditSummary ? formatDate(creditSummary.nextPaymentDue) : '—'}</span>
                    </div>
                </div>

                <div style={styles.formGroup}>
                    <label style={styles.label}>Repayment Amount (USD)</label>
                    <input
                        type="number"
                        style={styles.input}
                        value={repayForm.amountUsd}
                        onChange={(e) => setRepayForm({ ...repayForm, amountUsd: e.target.value })}
                        placeholder="500.00"
                    />
                    <div style={styles.helperText}>
                        Enter the amount you want to repay towards your credit line
                    </div>
                </div>

                <div style={styles.formActions}>
                    <button
                        onClick={() => setShowRepayModal(false)}
                        style={{ ...styles.buttonSecondary, flex: 1 }}
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleRepay}
                        style={{ ...styles.buttonPrimary, flex: 1 }}
                        disabled={actionLoading === 'repay' || !repayForm.amountUsd}
                    >
                        {actionLoading === 'repay' ? 'Processing...' : 'Record Repayment'}
                    </button>
                </div>
            </Modal>
        </div>
    );
}
