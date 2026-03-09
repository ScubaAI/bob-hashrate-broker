/**
 * ═══════════════════════════════════════════════════════════════════════════
 * TREASURY DASHBOARD - BTC Balance & Allocation Management
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/dashboard/treasury/page
 * @description Treasury management dashboard with balance overview,
 *              allocation controls, UTXO management, and transaction history.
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

interface TreasuryBalance {
    totalSats: bigint;
    confirmedSats: bigint;
    unconfirmedSats: bigint;
    totalBtc: number;
    confirmedBtc: number;
    unconfirmedBtc: number;
    usdValue: number;
}

interface Allocation {
    type: string;
    name: string;
    amountBtc: number;
    amountSats: bigint;
    percent: number;
    color: string;
    walletCount: number;
}

interface Wallet {
    id: string;
    name: string;
    address: string;
    walletType: 'HOT' | 'WARM' | 'COLD' | 'EXCHANGE';
    allocationType: string;
    balanceSats: bigint;
    unconfirmedSats: bigint;
    isActive: boolean;
    lastSynced: Date;
}

interface Utxo {
    id: string;
    txid: string;
    vout: number;
    amountSats: bigint;
    amountBtc: number;
    isConfirmed: boolean;
    confirmations: number;
    receivedAt: Date;
    label: string | null;
}

interface TreasuryTransaction {
    id: string;
    type: string;
    direction: 'INCOMING' | 'OUTGOING';
    amountSats: bigint;
    amountBtc: number;
    feeSats: bigint;
    status: string;
    txid: string | null;
    fromAddress: string | null;
    toAddress: string | null;
    label: string | null;
    createdAt: Date;
    confirmedAt: Date | null;
}

interface SweepHistory {
    id: string;
    txid: string;
    inputCount: number;
    totalSweptSats: bigint;
    feeSats: bigint;
    sourceWallets: string[];
    destinationWallet: string;
    createdAt: Date;
    status: string;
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
    balanceCard: {
        background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.2), rgba(244, 114, 182, 0.1))',
        border: '1px solid rgba(139, 92, 246, 0.3)',
        borderRadius: '0.75rem',
        padding: '2rem',
        marginBottom: '2rem',
    },
    balanceValue: {
        fontSize: '2.5rem',
        fontWeight: 700,
        color: '#f472b6',
        marginBottom: '0.5rem',
        fontFamily: 'monospace',
    },
    balanceUsd: {
        fontSize: '1.25rem',
        color: '#a78bfa',
        marginBottom: '1rem',
    },
    balanceDetails: {
        display: 'flex',
        gap: '2rem',
        flexWrap: 'wrap' as const,
    },
    balanceDetail: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
    },
    balanceDetailLabel: {
        fontSize: '0.875rem',
        color: '#9ca3af',
    },
    balanceDetailValue: {
        fontSize: '0.875rem',
        color: '#e0e0e0',
        fontFamily: 'monospace',
    },
    allocationChart: {
        display: 'flex',
        height: '24px',
        borderRadius: '12px',
        overflow: 'hidden',
        marginBottom: '1.5rem',
    },
    allocationBar: {
        height: '100%',
        transition: 'width 0.3s ease',
    },
    allocationLegend: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
        gap: '1rem',
    },
    allocationItem: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0.75rem',
        backgroundColor: '#0a0a0f',
        borderRadius: '0.5rem',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
    },
    allocationColor: {
        width: '12px',
        height: '12px',
        borderRadius: '3px',
    },
    allocationInfo: {
        flex: 1,
    },
    allocationName: {
        fontSize: '0.875rem',
        fontWeight: 500,
        color: '#e0e0e0',
    },
    allocationAmount: {
        fontSize: '0.75rem',
        color: '#6b7280',
    },
    allocationPercent: {
        fontSize: '0.875rem',
        fontWeight: 600,
        color: '#a78bfa',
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
    progressBar: {
        width: '100%',
        height: '6px',
        backgroundColor: '#1e1e2e',
        borderRadius: '3px',
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: '3px',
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
    formActions: {
        display: 'flex',
        gap: '0.75rem',
        marginTop: '1.5rem',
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
    walletBadge: {
        display: 'inline-flex',
        alignItems: 'center',
        padding: '0.25rem 0.5rem',
        borderRadius: '0.375rem',
        fontSize: '0.75rem',
        fontWeight: 500,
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
    Bitcoin: () => (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M9.5 9.5c0-.8.7-1.5 1.5-1.5h2c.8 0 1.5.7 1.5 1.5s-.7 1.5-1.5 1.5h-2c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5h2c.8 0 1.5-.7 1.5-1.5" />
            <line x1="12" y1="6" x2="12" y2="8" />
            <line x1="12" y1="16" x2="12" y2="18" />
        </svg>
    ),
    Wallet: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 12V8H6a2 2 0 0 1-2-2c0-1.1.9-2 2-2h12v4" />
            <path d="M4 6v12a2 2 0 0 0 2 2h14v-4" />
            <path d="M18 12a2 2 0 0 0 0 4h4v-4h-4z" />
        </svg>
    ),
    ArrowUp: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m18 15-6-6-6 6" />
        </svg>
    ),
    ArrowDown: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m6 9 6 6 6-6" />
        </svg>
    ),
    Refresh: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
        </svg>
    ),
    Sweep: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 6h18" />
            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
        </svg>
    ),
    Allocate: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
    ),
    Utxo: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="7" height="7" />
            <rect x="14" y="3" width="7" height="7" />
            <rect x="14" y="14" width="7" height="7" />
            <rect x="3" y="14" width="7" height="7" />
        </svg>
    ),
    History: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 3v5h5" />
            <path d="M3.05 13A9 9 0 1 0 6 5.3L3 8" />
        </svg>
    ),
    Check: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="20 6 9 17 4 12" />
        </svg>
    ),
    Clock: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
        </svg>
    ),
    Close: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
    ),
};

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

const formatBtc = (btc: number): string => {
    if (btc < 0.001) return `${(btc * 100_000_000).toFixed(0)} sats`;
    return `${btc.toFixed(8)} BTC`;
};

const formatSats = (sats: bigint): string => {
    const btc = Number(sats) / 100_000_000;
    return formatBtc(btc);
};

const formatUsd = (usd: number): string => {
    return `$${usd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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

const truncateAddress = (address: string): string => {
    if (address.length <= 16) return address;
    return `${address.slice(0, 8)}...${address.slice(-6)}`;
};

const truncateTxid = (txid: string): string => {
    if (txid.length <= 20) return txid;
    return `${txid.slice(0, 8)}...${txid.slice(-8)}`;
};

const getStatusColor = (status: string): { bg: string; color: string } => {
    switch (status.toUpperCase()) {
        case 'CONFIRMED':
        case 'COMPLETED':
            return { bg: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' };
        case 'PENDING':
            return { bg: 'rgba(234, 179, 8, 0.15)', color: '#eab308' };
        case 'FAILED':
        case 'CANCELLED':
            return { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' };
        default:
            return { bg: 'rgba(107, 114, 128, 0.15)', color: '#6b7280' };
    }
};

const getWalletTypeColor = (type: string): { bg: string; color: string } => {
    switch (type.toUpperCase()) {
        case 'HOT':
            return { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' };
        case 'WARM':
            return { bg: 'rgba(234, 179, 8, 0.15)', color: '#eab308' };
        case 'COLD':
            return { bg: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' };
        case 'EXCHANGE':
            return { bg: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6' };
        default:
            return { bg: 'rgba(107, 114, 128, 0.15)', color: '#6b7280' };
    }
};

const getAllocationColor = (type: string): string => {
    const colors: Record<string, string> = {
        RESERVE: '#22c55e',
        OPERATING: '#eab308',
        REINVESTMENT: '#8b5cf6',
        TRADING: '#f472b6',
        FEE_RESERVE: '#6b7280',
    };
    return colors[type] || '#6b7280';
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

export default function TreasuryPage() {
    // State
    const [balance, setBalance] = useState<TreasuryBalance | null>(null);
    const [allocations, setAllocations] = useState<Allocation[]>([]);
    const [wallets, setWallets] = useState<Wallet[]>([]);
    const [utxos, setUtxos] = useState<Utxo[]>([]);
    const [transactions, setTransactions] = useState<TreasuryTransaction[]>([]);
    const [sweepHistory, setSweepHistory] = useState<SweepHistory[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'wallets' | 'utxos' | 'transactions' | 'sweeps'>('wallets');
    const [showSweepModal, setShowSweepModal] = useState(false);
    const [showAllocateModal, setShowAllocateModal] = useState(false);
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    const [btcPrice] = useState(95000);

    // Sweep form
    const [sweepForm, setSweepForm] = useState({
        destinationWalletId: '',
        feeRate: 10,
    });

    // Allocation form
    const [allocateForm, setAllocateForm] = useState({
        amountSats: '',
        fromAllocation: 'OPERATING',
        toAllocation: 'RESERVE',
    });

    // Fetch data
    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            // TODO: Replace with actual API calls

            // Placeholder balance
            const totalSats = BigInt(12500000); // 0.125 BTC
            setBalance({
                totalSats,
                confirmedSats: BigInt(10000000),
                unconfirmedSats: BigInt(2500000),
                totalBtc: Number(totalSats) / 100_000_000,
                confirmedBtc: 0.1,
                unconfirmedBtc: 0.025,
                usdValue: (Number(totalSats) / 100_000_000) * btcPrice,
            });

            // Placeholder allocations
            setAllocations([
                {
                    type: 'RESERVE',
                    name: 'Cold Reserve',
                    amountBtc: 0.0625,
                    amountSats: BigInt(6250000),
                    percent: 50,
                    color: '#22c55e',
                    walletCount: 1,
                },
                {
                    type: 'OPERATING',
                    name: 'Operating Funds',
                    amountBtc: 0.01875,
                    amountSats: BigInt(1875000),
                    percent: 15,
                    color: '#eab308',
                    walletCount: 1,
                },
                {
                    type: 'REINVESTMENT',
                    name: 'Hashrate Capital',
                    amountBtc: 0.03125,
                    amountSats: BigInt(3125000),
                    percent: 25,
                    color: '#8b5cf6',
                    walletCount: 1,
                },
                {
                    type: 'TRADING',
                    name: 'Trading Capital',
                    amountBtc: 0.00625,
                    amountSats: BigInt(625000),
                    percent: 5,
                    color: '#f472b6',
                    walletCount: 0,
                },
                {
                    type: 'FEE_RESERVE',
                    name: 'Fee Reserve',
                    amountBtc: 0.00625,
                    amountSats: BigInt(625000),
                    percent: 5,
                    color: '#6b7280',
                    walletCount: 1,
                },
            ]);

            // Placeholder wallets
            setWallets([
                {
                    id: 'w1',
                    name: 'Hot Wallet',
                    address: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
                    walletType: 'HOT',
                    allocationType: 'OPERATING',
                    balanceSats: BigInt(1875000),
                    unconfirmedSats: BigInt(500000),
                    isActive: true,
                    lastSynced: new Date(),
                },
                {
                    id: 'w2',
                    name: 'Cold Storage',
                    address: 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq',
                    walletType: 'COLD',
                    allocationType: 'RESERVE',
                    balanceSats: BigInt(6250000),
                    unconfirmedSats: BigInt(0),
                    isActive: true,
                    lastSynced: new Date(Date.now() - 3600000),
                },
                {
                    id: 'w3',
                    name: 'Trading Wallet',
                    address: 'bc1qkt7edr5gz6sn9rtq8slyzvwdq3a0qrdyad5hdm',
                    walletType: 'WARM',
                    allocationType: 'REINVESTMENT',
                    balanceSats: BigInt(3125000),
                    unconfirmedSats: BigInt(0),
                    isActive: true,
                    lastSynced: new Date(Date.now() - 7200000),
                },
                {
                    id: 'w4',
                    name: 'Fee Wallet',
                    address: 'bc1qp59j5z0agv3z2t8k0w9q8n0n5wq7q3qh0zq8l',
                    walletType: 'HOT',
                    allocationType: 'FEE_RESERVE',
                    balanceSats: BigInt(625000),
                    unconfirmedSats: BigInt(0),
                    isActive: true,
                    lastSynced: new Date(Date.now() - 1800000),
                },
            ]);

            // Placeholder UTXOs
            setUtxos([
                {
                    id: 'u1',
                    txid: 'a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456',
                    vout: 0,
                    amountSats: BigInt(5000000),
                    amountBtc: 0.05,
                    isConfirmed: true,
                    confirmations: 42,
                    receivedAt: new Date(Date.now() - 86400000),
                    label: 'Mining revenue',
                },
                {
                    id: 'u2',
                    txid: 'b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456a',
                    vout: 1,
                    amountSats: BigInt(2500000),
                    amountBtc: 0.025,
                    isConfirmed: true,
                    confirmations: 18,
                    receivedAt: new Date(Date.now() - 43200000),
                    label: 'Order refund',
                },
                {
                    id: 'u3',
                    txid: 'c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456ab',
                    vout: 0,
                    amountSats: BigInt(1000000),
                    amountBtc: 0.01,
                    isConfirmed: false,
                    confirmations: 0,
                    receivedAt: new Date(Date.now() - 1800000),
                    label: null,
                },
                {
                    id: 'u4',
                    txid: 'd4e5f6789012345678901234567890abcdef1234567890abcdef123456abc',
                    vout: 0,
                    amountSats: BigInt(4000000),
                    amountBtc: 0.04,
                    isConfirmed: true,
                    confirmations: 156,
                    receivedAt: new Date(Date.now() - 172800000),
                    label: 'Deposit',
                },
            ]);

            // Placeholder transactions
            setTransactions([
                {
                    id: 't1',
                    type: 'DEPOSIT',
                    direction: 'INCOMING',
                    amountSats: BigInt(5000000),
                    amountBtc: 0.05,
                    feeSats: BigInt(0),
                    status: 'CONFIRMED',
                    txid: 'a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456',
                    fromAddress: null,
                    toAddress: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
                    label: 'Mining revenue',
                    createdAt: new Date(Date.now() - 86400000),
                    confirmedAt: new Date(Date.now() - 86000000),
                },
                {
                    id: 't2',
                    type: 'ORDER_PAYMENT',
                    direction: 'OUTGOING',
                    amountSats: BigInt(1000000),
                    amountBtc: 0.01,
                    feeSats: BigInt(500),
                    status: 'CONFIRMED',
                    txid: 'e5f6789012345678901234567890abcdef1234567890abcdef123456abcdef',
                    fromAddress: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
                    toAddress: 'bc1qp59j5z0agv3z2t8k0w9q8n0n5wq7q3qh0zq8l',
                    label: 'Braiins order payment',
                    createdAt: new Date(Date.now() - 172800000),
                    confirmedAt: new Date(Date.now() - 172000000),
                },
                {
                    id: 't3',
                    type: 'INTERNAL',
                    direction: 'OUTGOING',
                    amountSats: BigInt(2500000),
                    amountBtc: 0.025,
                    feeSats: BigInt(350),
                    status: 'PENDING',
                    txid: 'f6789012345678901234567890abcdef1234567890abcdef123456abcdef01',
                    fromAddress: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
                    toAddress: 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq',
                    label: 'Allocation to reserve',
                    createdAt: new Date(Date.now() - 3600000),
                    confirmedAt: null,
                },
            ]);

            // Placeholder sweep history
            setSweepHistory([
                {
                    id: 's1',
                    txid: 'sweep1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
                    inputCount: 3,
                    totalSweptSats: BigInt(7500000),
                    feeSats: BigInt(1200),
                    sourceWallets: ['Hot Wallet', 'Trading Wallet'],
                    destinationWallet: 'Cold Storage',
                    createdAt: new Date(Date.now() - 604800000),
                    status: 'COMPLETED',
                },
                {
                    id: 's2',
                    txid: 'sweep2345678901abcdef1234567890abcdef1234567890abcdef12345678901',
                    inputCount: 5,
                    totalSweptSats: BigInt(12000000),
                    feeSats: BigInt(1800),
                    sourceWallets: ['Hot Wallet'],
                    destinationWallet: 'Cold Storage',
                    createdAt: new Date(Date.now() - 1209600000),
                    status: 'COMPLETED',
                },
            ]);

        } catch (error) {
            console.error('Failed to fetch treasury data:', error);
        } finally {
            setLoading(false);
        }
    }, [btcPrice]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Handlers
    const handleSyncWallet = async (walletId: string) => {
        setActionLoading(`sync_${walletId}`);
        try {
            // TODO: Call actual API
            await new Promise((r) => setTimeout(r, 1500));
            setWallets((prev) =>
                prev.map((w) => (w.id === walletId ? { ...w, lastSynced: new Date() } : w))
            );
        } finally {
            setActionLoading(null);
        }
    };

    const handleSweep = async () => {
        setActionLoading('sweep');
        try {
            // TODO: Call actual API
            await new Promise((r) => setTimeout(r, 2000));
            setShowSweepModal(false);
            // Add to sweep history
            const newSweep: SweepHistory = {
                id: `s${Date.now()}`,
                txid: `new_sweep_${Date.now()}`,
                inputCount: utxos.filter((u) => u.isConfirmed).length,
                totalSweptSats: balance?.confirmedSats || BigInt(0),
                feeSats: BigInt(sweepForm.feeRate * 200),
                sourceWallets: ['Hot Wallet'],
                destinationWallet: wallets.find((w) => w.id === sweepForm.destinationWalletId)?.name || 'Cold Storage',
                createdAt: new Date(),
                status: 'PENDING',
            };
            setSweepHistory((prev) => [newSweep, ...prev]);
        } finally {
            setActionLoading(null);
        }
    };

    const handleAllocate = async () => {
        setActionLoading('allocate');
        try {
            // TODO: Call actual API
            await new Promise((r) => setTimeout(r, 1500));
            setShowAllocateModal(false);
        } finally {
            setActionLoading(null);
        }
    };

    // Calculate stats
    const totalUtxos = utxos.length;
    const confirmedUtxos = utxos.filter((u) => u.isConfirmed).length;
    const totalUtxoValue = utxos.reduce((sum, u) => sum + u.amountSats, BigInt(0));

    if (loading) {
        return (
            <div style={styles.container}>
                <div style={{ textAlign: 'center', padding: '3rem' }}>
                    Loading treasury data...
                </div>
            </div>
        );
    }

    return (
        <div style={styles.container}>
            {/* Header */}
            <div style={styles.header}>
                <div>
                    <h1 style={styles.title}>Treasury</h1>
                    <p style={styles.subtitle}>
                        Manage BTC balances, allocations, and on-chain operations
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <button
                        onClick={() => setShowAllocateModal(true)}
                        style={styles.buttonSecondary}
                    >
                        <Icons.Allocate />
                        Allocate
                    </button>
                    <button
                        onClick={() => setShowSweepModal(true)}
                        style={styles.buttonPrimary}
                    >
                        <Icons.Sweep />
                        Sweep UTXOs
                    </button>
                </div>
            </div>

            {/* Balance Card */}
            <div style={styles.balanceCard}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
                    <Icons.Bitcoin />
                    <span style={{ fontSize: '1rem', color: '#9ca3af' }}>Total Treasury Balance</span>
                </div>
                <div style={styles.balanceValue}>
                    {balance?.totalBtc.toFixed(8)} BTC
                </div>
                <div style={styles.balanceUsd}>
                    ≈ {formatUsd(balance?.usdValue || 0)} USD
                </div>
                <div style={styles.balanceDetails}>
                    <div style={styles.balanceDetail}>
                        <span style={{ ...styles.statusBadge, backgroundColor: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }}>
                            <Icons.Check />
                        </span>
                        <span style={styles.balanceDetailLabel}>Confirmed:</span>
                        <span style={styles.balanceDetailValue}>{formatBtc(balance?.confirmedBtc || 0)}</span>
                    </div>
                    <div style={styles.balanceDetail}>
                        <span style={{ ...styles.statusBadge, backgroundColor: 'rgba(234, 179, 8, 0.15)', color: '#eab308' }}>
                            <Icons.Clock />
                        </span>
                        <span style={styles.balanceDetailLabel}>Pending:</span>
                        <span style={styles.balanceDetailValue}>{formatBtc(balance?.unconfirmedBtc || 0)}</span>
                    </div>
                    <div style={styles.balanceDetail}>
                        <span style={{ ...styles.statusBadge, backgroundColor: 'rgba(139, 92, 246, 0.15)', color: '#a78bfa' }}>
                            <Icons.Utxo />
                        </span>
                        <span style={styles.balanceDetailLabel}>UTXOs:</span>
                        <span style={styles.balanceDetailValue}>{confirmedUtxos}/{totalUtxos} confirmed</span>
                    </div>
                </div>
            </div>

            {/* Allocation Section */}
            <div style={styles.card}>
                <div style={styles.cardHeader}>
                    <span style={styles.cardTitle}>
                        <Icons.Wallet />
                        Allocation Breakdown
                    </span>
                </div>
                <div style={styles.cardBody}>
                    {/* Allocation Chart */}
                    <div style={styles.allocationChart}>
                        {allocations.map((allocation) => (
                            <div
                                key={allocation.type}
                                style={{
                                    ...styles.allocationBar,
                                    width: `${allocation.percent}%`,
                                    backgroundColor: allocation.color,
                                }}
                                title={`${allocation.name}: ${allocation.percent}%`}
                            />
                        ))}
                    </div>

                    {/* Legend */}
                    <div style={styles.allocationLegend}>
                        {allocations.map((allocation) => (
                            <div key={allocation.type} style={styles.allocationItem}>
                                <div style={{ ...styles.allocationColor, backgroundColor: allocation.color }} />
                                <div style={styles.allocationInfo}>
                                    <div style={styles.allocationName}>{allocation.name}</div>
                                    <div style={styles.allocationAmount}>
                                        {formatBtc(allocation.amountBtc)} • {allocation.walletCount} wallet(s)
                                    </div>
                                </div>
                                <div style={styles.allocationPercent}>{allocation.percent}%</div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div style={styles.tabs}>
                <button
                    onClick={() => setActiveTab('wallets')}
                    style={{ ...styles.tab, ...(activeTab === 'wallets' ? styles.tabActive : {}) }}
                >
                    Wallets
                </button>
                <button
                    onClick={() => setActiveTab('utxos')}
                    style={{ ...styles.tab, ...(activeTab === 'utxos' ? styles.tabActive : {}) }}
                >
                    UTXOs
                </button>
                <button
                    onClick={() => setActiveTab('transactions')}
                    style={{ ...styles.tab, ...(activeTab === 'transactions' ? styles.tabActive : {}) }}
                >
                    Transactions
                </button>
                <button
                    onClick={() => setActiveTab('sweeps')}
                    style={{ ...styles.tab, ...(activeTab === 'sweeps' ? styles.tabActive : {}) }}
                >
                    Sweep History
                </button>
            </div>

            {/* Tab Content */}
            {activeTab === 'wallets' && (
                <div style={styles.card}>
                    <div style={styles.cardBody}>
                        <table style={styles.table}>
                            <thead>
                                <tr>
                                    <th style={styles.th}>Wallet</th>
                                    <th style={styles.th}>Type</th>
                                    <th style={styles.th}>Address</th>
                                    <th style={styles.th}>Balance</th>
                                    <th style={styles.th}>Pending</th>
                                    <th style={styles.th}>Last Sync</th>
                                    <th style={styles.th}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {wallets.map((wallet) => {
                                    const typeColors = getWalletTypeColor(wallet.walletType);
                                    return (
                                        <tr key={wallet.id}>
                                            <td style={styles.td}>
                                                <span style={{ fontWeight: 500 }}>{wallet.name}</span>
                                                <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                                    {wallet.allocationType}
                                                </div>
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{
                                                    ...styles.walletBadge,
                                                    backgroundColor: typeColors.bg,
                                                    color: typeColors.color,
                                                }}>
                                                    {wallet.walletType}
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                <code style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                                    {truncateAddress(wallet.address)}
                                                </code>
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{ fontFamily: 'monospace' }}>
                                                    {formatSats(wallet.balanceSats)}
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                {wallet.unconfirmedSats > BigInt(0) ? (
                                                    <span style={{ color: '#eab308', fontFamily: 'monospace' }}>
                                                        {formatSats(wallet.unconfirmedSats)}
                                                    </span>
                                                ) : (
                                                    <span style={{ color: '#6b7280' }}>—</span>
                                                )}
                                            </td>
                                            <td style={{ ...styles.td, color: '#6b7280' }}>
                                                {formatTimeAgo(wallet.lastSynced)}
                                            </td>
                                            <td style={styles.td}>
                                                <button
                                                    onClick={() => handleSyncWallet(wallet.id)}
                                                    style={styles.buttonSmall}
                                                    disabled={actionLoading === `sync_${wallet.id}`}
                                                >
                                                    {actionLoading === `sync_${wallet.id}` ? (
                                                        <span style={styles.loadingSpinner} />
                                                    ) : (
                                                        <Icons.Refresh />
                                                    )}
                                                    Sync
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {activeTab === 'utxos' && (
                <div style={styles.card}>
                    <div style={styles.cardBody}>
                        <table style={styles.table}>
                            <thead>
                                <tr>
                                    <th style={styles.th}>TXID</th>
                                    <th style={styles.th}>Amount</th>
                                    <th style={styles.th}>Confirmations</th>
                                    <th style={styles.th}>Status</th>
                                    <th style={styles.th}>Label</th>
                                    <th style={styles.th}>Received</th>
                                </tr>
                            </thead>
                            <tbody>
                                {utxos.map((utxo) => {
                                    const statusColors = utxo.isConfirmed
                                        ? { bg: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' }
                                        : { bg: 'rgba(234, 179, 8, 0.15)', color: '#eab308' };
                                    return (
                                        <tr key={utxo.id}>
                                            <td style={styles.td}>
                                                <code style={{ fontSize: '0.75rem' }}>
                                                    {truncateTxid(utxo.txid)}:{utxo.vout}
                                                </code>
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{ fontFamily: 'monospace', fontWeight: 500 }}>
                                                    {formatSats(utxo.amountSats)}
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                {utxo.confirmations}
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{
                                                    ...styles.statusBadge,
                                                    backgroundColor: statusColors.bg,
                                                    color: statusColors.color,
                                                }}>
                                                    {utxo.isConfirmed ? 'Confirmed' : 'Pending'}
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                {utxo.label || <span style={{ color: '#6b7280' }}>—</span>}
                                            </td>
                                            <td style={{ ...styles.td, color: '#6b7280' }}>
                                                {formatTimeAgo(utxo.receivedAt)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {activeTab === 'transactions' && (
                <div style={styles.card}>
                    <div style={styles.cardBody}>
                        <table style={styles.table}>
                            <thead>
                                <tr>
                                    <th style={styles.th}>Type</th>
                                    <th style={styles.th}>Direction</th>
                                    <th style={styles.th}>Amount</th>
                                    <th style={styles.th}>Fee</th>
                                    <th style={styles.th}>Status</th>
                                    <th style={styles.th}>TXID</th>
                                    <th style={styles.th}>Date</th>
                                </tr>
                            </thead>
                            <tbody>
                                {transactions.map((tx) => {
                                    const statusColors = getStatusColor(tx.status);
                                    return (
                                        <tr key={tx.id}>
                                            <td style={styles.td}>
                                                <span style={{ fontWeight: 500 }}>{tx.type}</span>
                                                {tx.label && (
                                                    <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                                        {tx.label}
                                                    </div>
                                                )}
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{
                                                    color: tx.direction === 'INCOMING' ? '#22c55e' : '#ef4444',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '0.25rem',
                                                }}>
                                                    {tx.direction === 'INCOMING' ? <Icons.ArrowDown /> : <Icons.ArrowUp />}
                                                    {tx.direction}
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{
                                                    fontFamily: 'monospace',
                                                    color: tx.direction === 'INCOMING' ? '#22c55e' : '#ef4444',
                                                }}>
                                                    {tx.direction === 'INCOMING' ? '+' : '-'}
                                                    {formatSats(tx.amountSats)}
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                {tx.feeSats > BigInt(0) ? formatSats(tx.feeSats) : '—'}
                                            </td>
                                            <td style={styles.td}>
                                                <span style={{
                                                    ...styles.statusBadge,
                                                    backgroundColor: statusColors.bg,
                                                    color: statusColors.color,
                                                }}>
                                                    {tx.status}
                                                </span>
                                            </td>
                                            <td style={styles.td}>
                                                {tx.txid ? (
                                                    <code style={{ fontSize: '0.75rem' }}>
                                                        {truncateTxid(tx.txid)}
                                                    </code>
                                                ) : (
                                                    <span style={{ color: '#6b7280' }}>—</span>
                                                )}
                                            </td>
                                            <td style={{ ...styles.td, color: '#6b7280' }}>
                                                {formatTimeAgo(tx.createdAt)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {activeTab === 'sweeps' && (
                <div style={styles.card}>
                    <div style={styles.cardBody}>
                        {sweepHistory.length > 0 ? (
                            <table style={styles.table}>
                                <thead>
                                    <tr>
                                        <th style={styles.th}>TXID</th>
                                        <th style={styles.th}>Inputs</th>
                                        <th style={styles.th}>Amount</th>
                                        <th style={styles.th}>Fee</th>
                                        <th style={styles.th}>Sources</th>
                                        <th style={styles.th}>Destination</th>
                                        <th style={styles.th}>Status</th>
                                        <th style={styles.th}>Date</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {sweepHistory.map((sweep) => {
                                        const statusColors = getStatusColor(sweep.status);
                                        return (
                                            <tr key={sweep.id}>
                                                <td style={styles.td}>
                                                    <code style={{ fontSize: '0.75rem' }}>
                                                        {truncateTxid(sweep.txid)}
                                                    </code>
                                                </td>
                                                <td style={styles.td}>{sweep.inputCount}</td>
                                                <td style={styles.td}>
                                                    <span style={{ fontFamily: 'monospace', fontWeight: 500 }}>
                                                        {formatSats(sweep.totalSweptSats)}
                                                    </span>
                                                </td>
                                                <td style={styles.td}>
                                                    {formatSats(sweep.feeSats)}
                                                </td>
                                                <td style={styles.td}>
                                                    <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                                                        {sweep.sourceWallets.map((s, i) => (
                                                            <span key={i} style={{
                                                                ...styles.walletBadge,
                                                                backgroundColor: 'rgba(139, 92, 246, 0.15)',
                                                                color: '#a78bfa',
                                                            }}>
                                                                {s}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </td>
                                                <td style={styles.td}>{sweep.destinationWallet}</td>
                                                <td style={styles.td}>
                                                    <span style={{
                                                        ...styles.statusBadge,
                                                        backgroundColor: statusColors.bg,
                                                        color: statusColors.color,
                                                    }}>
                                                        {sweep.status}
                                                    </span>
                                                </td>
                                                <td style={{ ...styles.td, color: '#6b7280' }}>
                                                    {formatTimeAgo(sweep.createdAt)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        ) : (
                            <div style={styles.emptyState}>
                                <div style={{ fontSize: '2rem', marginBottom: '1rem' }}>🧹</div>
                                <p>No sweep history</p>
                                <p style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>
                                    Sweep UTXOs to consolidate and move funds to cold storage
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Sweep Modal */}
            <Modal
                isOpen={showSweepModal}
                onClose={() => setShowSweepModal(false)}
                title="Sweep UTXOs"
            >
                <div style={{ marginBottom: '1rem', padding: '1rem', backgroundColor: '#0a0a0f', borderRadius: '0.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                        <span style={{ color: '#9ca3af' }}>Confirmed UTXOs</span>
                        <span>{confirmedUtxos}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                        <span style={{ color: '#9ca3af' }}>Total Value</span>
                        <span style={{ fontFamily: 'monospace' }}>{formatSats(balance?.confirmedSats || BigInt(0))}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#9ca3af' }}>Est. Fee</span>
                        <span style={{ fontFamily: 'monospace' }}>{formatBtc((sweepForm.feeRate * 200) / 100_000_000)}</span>
                    </div>
                </div>

                <div style={styles.formGroup}>
                    <label style={styles.label}>Destination Wallet</label>
                    <select
                        style={styles.select}
                        value={sweepForm.destinationWalletId}
                        onChange={(e) => setSweepForm({ ...sweepForm, destinationWalletId: e.target.value })}
                    >
                        <option value="">Select wallet...</option>
                        {wallets
                            .filter((w) => w.walletType === 'COLD')
                            .map((w) => (
                                <option key={w.id} value={w.id}>
                                    {w.name} ({truncateAddress(w.address)})
                                </option>
                            ))}
                    </select>
                </div>

                <div style={styles.formGroup}>
                    <label style={styles.label}>Fee Rate (sat/vByte)</label>
                    <input
                        type="number"
                        style={styles.input}
                        value={sweepForm.feeRate}
                        onChange={(e) => setSweepForm({ ...sweepForm, feeRate: Number(e.target.value) })}
                        min="1"
                        max="100"
                    />
                    <div style={styles.helperText}>
                        Higher fee = faster confirmation. Current recommended: 10-20 sat/vByte
                    </div>
                </div>

                <div style={styles.formActions}>
                    <button
                        onClick={() => setShowSweepModal(false)}
                        style={{ ...styles.buttonSecondary, flex: 1 }}
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSweep}
                        style={{ ...styles.buttonPrimary, flex: 1 }}
                        disabled={actionLoading === 'sweep' || !sweepForm.destinationWalletId}
                    >
                        {actionLoading === 'sweep' ? 'Sweeping...' : 'Execute Sweep'}
                    </button>
                </div>
            </Modal>

            {/* Allocate Modal */}
            <Modal
                isOpen={showAllocateModal}
                onClose={() => setShowAllocateModal(false)}
                title="Allocate Funds"
            >
                <div style={styles.formGroup}>
                    <label style={styles.label}>Amount (sats)</label>
                    <input
                        type="number"
                        style={styles.input}
                        value={allocateForm.amountSats}
                        onChange={(e) => setAllocateForm({ ...allocateForm, amountSats: e.target.value })}
                        placeholder="1000000"
                    />
                    <div style={styles.helperText}>
                        Available: {formatSats(balance?.confirmedSats || BigInt(0))}
                    </div>
                </div>

                <div style={styles.formGroup}>
                    <label style={styles.label}>From Allocation</label>
                    <select
                        style={styles.select}
                        value={allocateForm.fromAllocation}
                        onChange={(e) => setAllocateForm({ ...allocateForm, fromAllocation: e.target.value })}
                    >
                        {allocations.map((a) => (
                            <option key={a.type} value={a.type}>
                                {a.name} ({formatBtc(a.amountBtc)})
                            </option>
                        ))}
                    </select>
                </div>

                <div style={styles.formGroup}>
                    <label style={styles.label}>To Allocation</label>
                    <select
                        style={styles.select}
                        value={allocateForm.toAllocation}
                        onChange={(e) => setAllocateForm({ ...allocateForm, toAllocation: e.target.value })}
                    >
                        {allocations.map((a) => (
                            <option key={a.type} value={a.type}>
                                {a.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div style={styles.formActions}>
                    <button
                        onClick={() => setShowAllocateModal(false)}
                        style={{ ...styles.buttonSecondary, flex: 1 }}
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleAllocate}
                        style={{ ...styles.buttonPrimary, flex: 1 }}
                        disabled={actionLoading === 'allocate' || !allocateForm.amountSats}
                    >
                        {actionLoading === 'allocate' ? 'Allocating...' : 'Allocate'}
                    </button>
                </div>
            </Modal>
        </div>
    );
}