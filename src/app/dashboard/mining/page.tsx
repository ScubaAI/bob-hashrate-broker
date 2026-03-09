/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MINING DASHBOARD - Hashrate Orders & Market Scanner
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/dashboard/mining/page
 * @description Mining operations dashboard with hashrate offers,
 *              active orders, and scan management.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';

// ═══════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════

interface HashrateOffer {
    id: string;
    provider: string;
    algorithm: string;
    hashrateTH: number;
    pricePerTHPerDayBtc: number;
    pricePerTHPerDayUsd: number;
    minOrderSizeBtc: number;
    maxOrderSizeBtc: number;
    reliabilityScore: number;
    riskLevel: string;
    expiresAt: Date;
    scannedAt: Date;
}

interface ActiveOrder {
    id: string;
    provider: string;
    algorithm: string;
    hashrateTH: number;
    durationDays: number;
    pricePerTHPerDayBtc: number;
    totalCostBtc: number;
    status: string;
    placedAt: Date;
    expiresAt: Date | null;
    activatedAt: Date | null;
    revenueBtc: number | null;
    actualHashrate: number | null;
    poolUrl: string;
    workerName: string | null;
}

interface ScanJob {
    id: string;
    providers: string[];
    status: string;
    totalOffers: number;
    totalHashrateTH: number;
    bestPricePerTH: number | null;
    startedAt: Date | null;
    completedAt: Date | null;
    createdAt: Date;
}

interface ExecuteOrderForm {
    provider: string;
    offerId: string;
    hashrateTH: number;
    amountBtc: number;
    poolUrl: string;
    workerName: string;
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
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '1rem',
        marginBottom: '2rem',
    },
    card: {
        backgroundColor: '#12121a',
        border: '1px solid #1e1e2e',
        borderRadius: '0.75rem',
        padding: '1.5rem',
    },
    cardHeader: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '1rem',
    },
    cardTitle: {
        fontSize: '1rem',
        fontWeight: 600,
        color: '#e0e0e0',
    },
    cardValue: {
        fontSize: '1.5rem',
        fontWeight: 700,
        color: '#f472b6',
    },
    section: {
        marginBottom: '2rem',
    },
    sectionHeader: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '1rem',
    },
    sectionTitle: {
        fontSize: '1.125rem',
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
    providerBadge: {
        display: 'inline-flex',
        alignItems: 'center',
        padding: '0.25rem 0.5rem',
        borderRadius: '0.375rem',
        fontSize: '0.75rem',
        fontWeight: 500,
        backgroundColor: 'rgba(139, 92, 246, 0.15)',
        color: '#a78bfa',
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
        backgroundColor: '#8b5cf6',
        borderRadius: '3px',
        transition: 'width 0.3s ease',
    },
    emptyState: {
        textAlign: 'center' as const,
        padding: '3rem',
        color: '#6b7280',
    },
    emptyIcon: {
        fontSize: '3rem',
        marginBottom: '1rem',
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
    Scan: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
        </svg>
    ),
    Plus: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
    ),
    Close: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
    ),
    Refresh: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 2v6h-6" />
            <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
            <path d="M3 22v-6h6" />
            <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
        </svg>
    ),
    Clock: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
        </svg>
    ),
    Hashrate: () => (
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
    History: () => (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 3v5h5" />
            <path d="M3.05 13A9 9 0 1 0 6 5.3L3 8" />
        </svg>
    ),
};

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

const formatBtc = (btc: number): string => {
    if (btc < 0.001) return `${(btc * 100_000_000).toFixed(0)} sats`;
    return `${btc.toFixed(6)} BTC`;
};

const formatUsd = (usd: number): string => {
    return `$${usd.toFixed(2)}`;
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

const formatDuration = (startDate: Date, endDate: Date | null): string => {
    if (!endDate) return '—';
    const diff = new Date(endDate).getTime() - new Date(startDate).getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    return `${days}d`;
};

const getStatusColor = (status: string): { bg: string; color: string } => {
    switch (status.toUpperCase()) {
        case 'ACTIVE':
            return { bg: 'rgba(34, 197, 94, 0.15)', color: '#22c55e' };
        case 'PENDING':
            return { bg: 'rgba(234, 179, 8, 0.15)', color: '#eab308' };
        case 'COMPLETED':
            return { bg: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6' };
        case 'FAILED':
        case 'CANCELLED':
            return { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' };
        default:
            return { bg: 'rgba(107, 114, 128, 0.15)', color: '#6b7280' };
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

// ═══════════════════════════════════════════════════════════════════════════
// MODAL COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

function Modal({
    isOpen,
    onClose,
    title,
    children
}: {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    children: React.ReactNode;
}) {
    if (!isOpen) return null;

    return (
        <div style={styles.modal} onClick={onClose}>
            <div
                style={styles.modalContent}
                onClick={(e) => e.stopPropagation()}
            >
                <div style={styles.modalHeader}>
                    <h2 style={styles.modalTitle}>{title}</h2>
                    <button
                        onClick={onClose}
                        style={{
                            ...styles.buttonSecondary,
                            padding: '0.5rem',
                            border: 'none',
                        }}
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
// EXECUTE ORDER MODAL
// ═══════════════════════════════════════════════════════════════════════════

function ExecuteOrderModal({
    isOpen,
    onClose,
    offer,
    onExecute,
    isExecuting,
}: {
    isOpen: boolean;
    onClose: () => void;
    offer: HashrateOffer | null;
    onExecute: (form: ExecuteOrderForm) => Promise<void>;
    isExecuting: boolean;
}) {
    const [form, setForm] = useState<ExecuteOrderForm>({
        provider: offer?.provider || '',
        offerId: offer?.id || '',
        hashrateTH: 10,
        amountBtc: 0.001,
        poolUrl: 'stratum+tcp://braiins.pool:3333',
        workerName: 'worker1',
    });

    useEffect(() => {
        if (offer) {
            const defaultAmount = offer.minOrderSizeBtc || 0.001;
            const defaultHashrate = defaultAmount / offer.pricePerTHPerDayBtc;
            setForm({
                provider: offer.provider,
                offerId: offer.id,
                hashrateTH: Math.round(defaultHashrate),
                amountBtc: defaultAmount,
                poolUrl: 'stratum+tcp://braiins.pool:3333',
                workerName: 'worker1',
            });
        }
    }, [offer]);

    const handleSubmit = async () => {
        await onExecute(form);
    };

    const estimatedCost = form.hashrateTH * (offer?.pricePerTHPerDayBtc || 0);

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Execute Order">
            {offer && (
                <>
                    {/* Offer Summary */}
                    <div style={{
                        backgroundColor: '#0a0a0f',
                        padding: '1rem',
                        borderRadius: '0.5rem',
                        marginBottom: '1rem',
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                            <span style={{ color: '#9ca3af' }}>Provider</span>
                            <span style={styles.providerBadge}>{offer.provider}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                            <span style={{ color: '#9ca3af' }}>Price</span>
                            <span>{formatBtc(offer.pricePerTHPerDayBtc)}/TH/day</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: '#9ca3af' }}>Reliability</span>
                            <span style={{ color: '#22c55e' }}>
                                {(offer.reliabilityScore * 100).toFixed(0)}%
                            </span>
                        </div>
                    </div>

                    {/* Form */}
                    <div style={styles.formGroup}>
                        <label style={styles.label}>Hashrate (TH/s)</label>
                        <input
                            type="number"
                            style={styles.input}
                            value={form.hashrateTH}
                            onChange={(e) => setForm({ ...form, hashrateTH: Number(e.target.value) })}
                            min={1}
                        />
                    </div>

                    <div style={styles.formGroup}>
                        <label style={styles.label}>Pool URL</label>
                        <input
                            type="text"
                            style={styles.input}
                            value={form.poolUrl}
                            onChange={(e) => setForm({ ...form, poolUrl: e.target.value })}
                            placeholder="stratum+tcp://pool:port"
                        />
                    </div>

                    <div style={styles.formGroup}>
                        <label style={styles.label}>Worker Name</label>
                        <input
                            type="text"
                            style={styles.input}
                            value={form.workerName}
                            onChange={(e) => setForm({ ...form, workerName: e.target.value })}
                            placeholder="worker1"
                        />
                    </div>

                    {/* Cost Estimate */}
                    <div style={{
                        backgroundColor: 'rgba(139, 92, 246, 0.1)',
                        padding: '1rem',
                        borderRadius: '0.5rem',
                        marginBottom: '1rem',
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                            <span style={{ color: '#9ca3af' }}>Estimated Cost</span>
                            <span style={{ color: '#a78bfa', fontWeight: 600 }}>
                                {formatBtc(estimatedCost)}
                            </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: '#9ca3af' }}>USD Equivalent</span>
                            <span>{formatUsd(estimatedCost * 95000)}</span>
                        </div>
                    </div>

                    {/* Actions */}
                    <div style={styles.formActions}>
                        <button
                            onClick={onClose}
                            style={{ ...styles.buttonSecondary, flex: 1 }}
                            disabled={isExecuting}
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleSubmit}
                            style={{ ...styles.buttonPrimary, flex: 1 }}
                            disabled={isExecuting}
                        >
                            {isExecuting ? (
                                <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <span style={styles.loadingSpinner} />
                                    Executing...
                                </span>
                            ) : (
                                <>
                                    <Icons.Check />
                                    Execute Order
                                </>
                            )}
                        </button>
                    </div>
                </>
            )}
        </Modal>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

export default function MiningPage() {
    const [activeTab, setActiveTab] = useState<'offers' | 'orders' | 'history'>('offers');
    const [offers, setOffers] = useState<HashrateOffer[]>([]);
    const [orders, setOrders] = useState<ActiveOrder[]>([]);
    const [scanJobs, setScanJobs] = useState<ScanJob[]>([]);
    const [loading, setLoading] = useState(true);
    const [scanning, setScanning] = useState(false);
    const [selectedOffer, setSelectedOffer] = useState<HashrateOffer | null>(null);
    const [showOrderModal, setShowOrderModal] = useState(false);
    const [executing, setExecuting] = useState(false);

    // Fetch data
    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            // TODO: Replace with actual API calls
            // const [offersRes, ordersRes, scansRes] = await Promise.all([
            //     fetch('/api/mining/offers'),
            //     fetch('/api/mining/orders'),
            //     fetch('/api/mining/scans'),
            // ]);

            // Placeholder data
            setOffers([
                {
                    id: '1',
                    provider: 'BRAIINS',
                    algorithm: 'SHA256',
                    hashrateTH: 500,
                    pricePerTHPerDayBtc: 0.0000008,
                    pricePerTHPerDayUsd: 0.076,
                    minOrderSizeBtc: 0.001,
                    maxOrderSizeBtc: 0.1,
                    reliabilityScore: 0.98,
                    riskLevel: 'LOW',
                    expiresAt: new Date(Date.now() + 3600000),
                    scannedAt: new Date(),
                },
                {
                    id: '2',
                    provider: 'NICEHASH',
                    algorithm: 'SHA256',
                    hashrateTH: 1200,
                    pricePerTHPerDayBtc: 0.00000075,
                    pricePerTHPerDayUsd: 0.071,
                    minOrderSizeBtc: 0.0005,
                    maxOrderSizeBtc: 0.2,
                    reliabilityScore: 0.95,
                    riskLevel: 'LOW',
                    expiresAt: new Date(Date.now() + 7200000),
                    scannedAt: new Date(Date.now() - 600000),
                },
                {
                    id: '3',
                    provider: 'F2POOL',
                    algorithm: 'SHA256',
                    hashrateTH: 300,
                    pricePerTHPerDayBtc: 0.00000072,
                    pricePerTHPerDayUsd: 0.068,
                    minOrderSizeBtc: 0.002,
                    maxOrderSizeBtc: 0.15,
                    reliabilityScore: 0.92,
                    riskLevel: 'MEDIUM',
                    expiresAt: new Date(Date.now() + 1800000),
                    scannedAt: new Date(Date.now() - 1200000),
                },
            ]);

            setOrders([
                {
                    id: 'ord_1',
                    provider: 'BRAIINS',
                    algorithm: 'SHA256',
                    hashrateTH: 50,
                    durationDays: 1,
                    pricePerTHPerDayBtc: 0.0000008,
                    totalCostBtc: 0.00004,
                    status: 'ACTIVE',
                    placedAt: new Date(Date.now() - 3600000),
                    expiresAt: new Date(Date.now() + 82800000),
                    activatedAt: new Date(Date.now() - 3000000),
                    revenueBtc: 0.00001,
                    actualHashrate: 48.5,
                    poolUrl: 'stratum+tcp://braiins.pool:3333',
                    workerName: 'worker1',
                },
                {
                    id: 'ord_2',
                    provider: 'NICEHASH',
                    algorithm: 'SHA256',
                    hashrateTH: 100,
                    durationDays: 3,
                    pricePerTHPerDayBtc: 0.00000075,
                    totalCostBtc: 0.000225,
                    status: 'ACTIVE',
                    placedAt: new Date(Date.now() - 86400000),
                    expiresAt: new Date(Date.now() + 172800000),
                    activatedAt: new Date(Date.now() - 86000000),
                    revenueBtc: 0.00008,
                    actualHashrate: 99.2,
                    poolUrl: 'stratum+tcp://nicehash.pool:3333',
                    workerName: 'worker2',
                },
            ]);

            setScanJobs([
                {
                    id: 'scan_1',
                    providers: ['BRAIINS', 'NICEHASH'],
                    status: 'COMPLETED',
                    totalOffers: 2,
                    totalHashrateTH: 1700,
                    bestPricePerTH: 0.00000072,
                    startedAt: new Date(Date.now() - 3600000),
                    completedAt: new Date(Date.now() - 3000000),
                    createdAt: new Date(Date.now() - 3600000),
                },
                {
                    id: 'scan_2',
                    providers: ['BRAIINS'],
                    status: 'COMPLETED',
                    totalOffers: 1,
                    totalHashrateTH: 500,
                    bestPricePerTH: 0.0000008,
                    startedAt: new Date(Date.now() - 7200000),
                    completedAt: new Date(Date.now() - 6800000),
                    createdAt: new Date(Date.now() - 7200000),
                },
            ]);
        } catch (error) {
            console.error('Failed to fetch mining data:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Trigger scan
    const handleScan = async () => {
        setScanning(true);
        try {
            // TODO: Call actual scan API
            // await fetch('/api/mining/scan', { method: 'POST' });
            await new Promise((r) => setTimeout(r, 2000)); // Simulate
            await fetchData();
        } catch (error) {
            console.error('Scan failed:', error);
        } finally {
            setScanning(false);
        }
    };

    // Execute order
    const handleExecuteOrder = async (form: ExecuteOrderForm) => {
        setExecuting(true);
        try {
            // TODO: Call actual execute API
            // await fetch('/api/mining/execute', {
            //     method: 'POST',
            //     body: JSON.stringify(form),
            // });
            await new Promise((r) => setTimeout(r, 1500)); // Simulate
            setShowOrderModal(false);
            setSelectedOffer(null);
            await fetchData();
        } catch (error) {
            console.error('Order execution failed:', error);
        } finally {
            setExecuting(false);
        }
    };

    // Cancel order
    const handleCancelOrder = async (orderId: string) => {
        try {
            // TODO: Call actual cancel API
            // await fetch(`/api/mining/orders/${orderId}/cancel`, { method: 'POST' });
            await fetchData();
        } catch (error) {
            console.error('Order cancellation failed:', error);
        }
    };

    // Stats
    const stats = {
        totalOffers: offers.length,
        totalHashrateTH: offers.reduce((sum, o) => sum + o.hashrateTH, 0),
        activeOrders: orders.filter(o => o.status === 'ACTIVE').length,
        activeHashrateTH: orders
            .filter(o => o.status === 'ACTIVE')
            .reduce((sum, o) => sum + o.hashrateTH, 0),
    };

    return (
        <div style={styles.container}>
            {/* Header */}
            <div style={styles.header}>
                <div>
                    <h1 style={styles.title}>Mining</h1>
                    <p style={styles.subtitle}>
                        Manage hashrate orders and scan market offers
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <button
                        onClick={handleScan}
                        style={styles.buttonSecondary}
                        disabled={scanning}
                    >
                        {scanning ? (
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <span style={styles.loadingSpinner} />
                                Scanning...
                            </span>
                        ) : (
                            <>
                                <Icons.Scan />
                                Scan Markets
                            </>
                        )}
                    </button>
                    <button
                        onClick={() => {
                            setSelectedOffer(null);
                            setShowOrderModal(true);
                        }}
                        style={styles.buttonPrimary}
                    >
                        <Icons.Plus />
                        New Order
                    </button>
                </div>
            </div>

            {/* Stats Grid */}
            <div style={styles.grid}>
                <div style={styles.card}>
                    <div style={styles.cardHeader}>
                        <span style={styles.cardTitle}>Available Offers</span>
                        <span style={{ color: '#22c55e' }}>●</span>
                    </div>
                    <div style={styles.cardValue}>{stats.totalOffers}</div>
                    <div style={{ color: '#9ca3af', fontSize: '0.875rem' }}>
                        {stats.totalHashrateTH.toLocaleString()} TH/s total
                    </div>
                </div>

                <div style={styles.card}>
                    <div style={styles.cardHeader}>
                        <span style={styles.cardTitle}>Active Orders</span>
                        <span style={{ color: '#8b5cf6' }}>●</span>
                    </div>
                    <div style={styles.cardValue}>{stats.activeOrders}</div>
                    <div style={{ color: '#9ca3af', fontSize: '0.875rem' }}>
                        {stats.activeHashrateTH.toLocaleString()} TH/s mining
                    </div>
                </div>

                <div style={styles.card}>
                    <div style={styles.cardHeader}>
                        <span style={styles.cardTitle}>Best Price</span>
                        <Icons.Hashrate />
                    </div>
                    <div style={styles.cardValue}>
                        {offers.length > 0
                            ? formatBtc(Math.min(...offers.map(o => o.pricePerTHPerDayBtc)))
                            : '—'}
                    </div>
                    <div style={{ color: '#9ca3af', fontSize: '0.875rem' }}>
                        per TH/day
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div style={styles.tabs}>
                <button
                    onClick={() => setActiveTab('offers')}
                    style={{
                        ...styles.tab,
                        ...(activeTab === 'offers' ? styles.tabActive : {}),
                    }}
                >
                    Market Offers
                </button>
                <button
                    onClick={() => setActiveTab('orders')}
                    style={{
                        ...styles.tab,
                        ...(activeTab === 'orders' ? styles.tabActive : {}),
                    }}
                >
                    Active Orders
                </button>
                <button
                    onClick={() => setActiveTab('history')}
                    style={{
                        ...styles.tab,
                        ...(activeTab === 'history' ? styles.tabActive : {}),
                    }}
                >
                    Scan History
                </button>
            </div>

            {/* Content based on tab */}
            {activeTab === 'offers' && (
                <div style={styles.section}>
                    <div style={styles.card}>
                        {offers.length > 0 ? (
                            <table style={styles.table}>
                                <thead>
                                    <tr>
                                        <th style={styles.th}>Provider</th>
                                        <th style={styles.th}>Hashrate</th>
                                        <th style={styles.th}>Price/TH/day</th>
                                        <th style={styles.th}>Reliability</th>
                                        <th style={styles.th}>Risk</th>
                                        <th style={styles.th}>Scanned</th>
                                        <th style={styles.th}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {offers.map((offer) => {
                                        const riskColors = getRiskColor(offer.riskLevel);
                                        return (
                                            <tr key={offer.id}>
                                                <td style={styles.td}>
                                                    <span style={styles.providerBadge}>
                                                        {offer.provider}
                                                    </span>
                                                </td>
                                                <td style={styles.td}>
                                                    {offer.hashrateTH.toLocaleString()} TH/s
                                                </td>
                                                <td style={styles.td}>
                                                    <div>{formatBtc(offer.pricePerTHPerDayBtc)}</div>
                                                    <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                                        {formatUsd(offer.pricePerTHPerDayUsd)}
                                                    </div>
                                                </td>
                                                <td style={styles.td}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                        <div style={styles.progressBar}>
                                                            <div
                                                                style={{
                                                                    ...styles.progressFill,
                                                                    width: `${offer.reliabilityScore * 100}%`,
                                                                    backgroundColor:
                                                                        offer.reliabilityScore >= 0.95 ? '#22c55e' :
                                                                            offer.reliabilityScore >= 0.9 ? '#eab308' : '#ef4444',
                                                                }}
                                                            />
                                                        </div>
                                                        <span style={{ fontSize: '0.75rem' }}>
                                                            {(offer.reliabilityScore * 100).toFixed(0)}%
                                                        </span>
                                                    </div>
                                                </td>
                                                <td style={styles.td}>
                                                    <span style={{
                                                        ...styles.statusBadge,
                                                        backgroundColor: riskColors.bg,
                                                        color: riskColors.color,
                                                    }}>
                                                        {offer.riskLevel}
                                                    </span>
                                                </td>
                                                <td style={{ ...styles.td, color: '#6b7280' }}>
                                                    {formatTimeAgo(offer.scannedAt)}
                                                </td>
                                                <td style={styles.td}>
                                                    <button
                                                        onClick={() => {
                                                            setSelectedOffer(offer);
                                                            setShowOrderModal(true);
                                                        }}
                                                        style={styles.buttonSmall}
                                                    >
                                                        <Icons.Plus />
                                                        Order
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        ) : (
                            <div style={styles.emptyState}>
                                <div style={styles.emptyIcon}>📊</div>
                                <p>No offers available</p>
                                <p style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>
                                    Run a market scan to fetch latest hashrate offers
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {activeTab === 'orders' && (
                <div style={styles.section}>
                    <div style={styles.card}>
                        {orders.length > 0 ? (
                            <table style={styles.table}>
                                <thead>
                                    <tr>
                                        <th style={styles.th}>Order ID</th>
                                        <th style={styles.th}>Provider</th>
                                        <th style={styles.th}>Hashrate</th>
                                        <th style={styles.th}>Cost</th>
                                        <th style={styles.th}>Status</th>
                                        <th style={styles.th}>Duration</th>
                                        <th style={styles.th}>Revenue</th>
                                        <th style={styles.th}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {orders.map((order) => {
                                        const statusColors = getStatusColor(order.status);
                                        const timeRemaining = order.expiresAt
                                            ? Math.max(0, new Date(order.expiresAt).getTime() - Date.now())
                                            : 0;
                                        const progressPercent = order.activatedAt && order.expiresAt
                                            ? Math.min(100,
                                                ((Date.now() - new Date(order.activatedAt).getTime()) /
                                                    (new Date(order.expiresAt).getTime() - new Date(order.activatedAt).getTime())) * 100)
                                            : 0;

                                        return (
                                            <tr key={order.id}>
                                                <td style={styles.td}>
                                                    <span style={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>
                                                        {order.id.slice(0, 12)}...
                                                    </span>
                                                </td>
                                                <td style={styles.td}>
                                                    <span style={styles.providerBadge}>
                                                        {order.provider}
                                                    </span>
                                                </td>
                                                <td style={styles.td}>
                                                    <div>{order.hashrateTH} TH/s</div>
                                                    {order.actualHashrate && (
                                                        <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                                            Actual: {order.actualHashrate.toFixed(1)} TH/s
                                                        </div>
                                                    )}
                                                </td>
                                                <td style={styles.td}>
                                                    {formatBtc(order.totalCostBtc)}
                                                </td>
                                                <td style={styles.td}>
                                                    <span style={{
                                                        ...styles.statusBadge,
                                                        backgroundColor: statusColors.bg,
                                                        color: statusColors.color,
                                                    }}>
                                                        {order.status}
                                                    </span>
                                                </td>
                                                <td style={styles.td}>
                                                    {order.status === 'ACTIVE' ? (
                                                        <div>
                                                            <div style={{ marginBottom: '0.25rem' }}>
                                                                {Math.floor(timeRemaining / (1000 * 60 * 60))}h remaining
                                                            </div>
                                                            <div style={styles.progressBar}>
                                                                <div
                                                                    style={{
                                                                        ...styles.progressFill,
                                                                        width: `${progressPercent}%`,
                                                                    }}
                                                                />
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        formatDuration(order.placedAt, order.expiresAt)
                                                    )}
                                                </td>
                                                <td style={styles.td}>
                                                    {order.revenueBtc
                                                        ? formatBtc(order.revenueBtc)
                                                        : '—'}
                                                </td>
                                                <td style={styles.td}>
                                                    {order.status === 'ACTIVE' && (
                                                        <button
                                                            onClick={() => handleCancelOrder(order.id)}
                                                            style={styles.buttonDanger}
                                                        >
                                                            <Icons.X />
                                                            Cancel
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        ) : (
                            <div style={styles.emptyState}>
                                <div style={styles.emptyIcon}>⚡</div>
                                <p>No active orders</p>
                                <p style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>
                                    Select an offer to place your first hashrate order
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {activeTab === 'history' && (
                <div style={styles.section}>
                    <div style={styles.card}>
                        {scanJobs.length > 0 ? (
                            <table style={styles.table}>
                                <thead>
                                    <tr>
                                        <th style={styles.th}>Scan ID</th>
                                        <th style={styles.th}>Providers</th>
                                        <th style={styles.th}>Status</th>
                                        <th style={styles.th}>Offers Found</th>
                                        <th style={styles.th}>Total Hashrate</th>
                                        <th style={styles.th}>Best Price</th>
                                        <th style={styles.th}>Started</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {scanJobs.map((job) => {
                                        const statusColors = getStatusColor(job.status);
                                        return (
                                            <tr key={job.id}>
                                                <td style={styles.td}>
                                                    <span style={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>
                                                        {job.id.slice(0, 12)}...
                                                    </span>
                                                </td>
                                                <td style={styles.td}>
                                                    <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                                                        {job.providers.map((p) => (
                                                            <span key={p} style={styles.providerBadge}>
                                                                {p}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </td>
                                                <td style={styles.td}>
                                                    <span style={{
                                                        ...styles.statusBadge,
                                                        backgroundColor: statusColors.bg,
                                                        color: statusColors.color,
                                                    }}>
                                                        {job.status}
                                                    </span>
                                                </td>
                                                <td style={styles.td}>{job.totalOffers}</td>
                                                <td style={styles.td}>
                                                    {job.totalHashrateTH.toLocaleString()} TH/s
                                                </td>
                                                <td style={styles.td}>
                                                    {job.bestPricePerTH
                                                        ? formatBtc(job.bestPricePerTH)
                                                        : '—'}
                                                </td>
                                                <td style={{ ...styles.td, color: '#6b7280' }}>
                                                    {job.startedAt
                                                        ? formatTimeAgo(job.startedAt)
                                                        : '—'}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        ) : (
                            <div style={styles.emptyState}>
                                <div style={styles.emptyIcon}>🔍</div>
                                <p>No scan history</p>
                                <p style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>
                                    Run your first market scan to see results here
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Execute Order Modal */}
            <ExecuteOrderModal
                isOpen={showOrderModal}
                onClose={() => {
                    setShowOrderModal(false);
                    setSelectedOffer(null);
                }}
                offer={selectedOffer}
                onExecute={handleExecuteOrder}
                isExecuting={executing}
            />

            {/* Loading overlay */}
            {loading && (
                <div style={{
                    position: 'fixed',
                    inset: 0,
                    backgroundColor: 'rgba(0, 0, 0, 0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 50,
                }}>
                    <div style={styles.loadingSpinner} />
                </div>
            )}
        </div>
    );
}