/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DASHBOARD HOME - Main Overview Page
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/dashboard/page
 * @description Main dashboard overview with key metrics and quick actions.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

// ═══════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════

interface DashboardStats {
    treasury: {
        totalBtc: number;
        availableBtc: number;
        usdValue: number;
    };
    activeOrders: {
        count: number;
        totalHashrateTH: number;
        dailyRevenueBtc: number;
    };
    voltage: {
        usedUsd: number;
        availableUsd: number;
    };
    recentActivity: {
        id: string;
        type: string;
        description: string;
        timestamp: Date;
    }[];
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
        marginBottom: '2rem',
    },
    title: {
        fontSize: '1.875rem',
        fontWeight: 700,
        marginBottom: '0.5rem',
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
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '1.5rem',
        marginBottom: '2rem',
    },
    card: {
        backgroundColor: '#12121a',
        border: '1px solid #1e1e2e',
        borderRadius: '0.75rem',
        padding: '1.5rem',
        transition: 'all 0.3s ease',
    },
    cardHover: {
        borderColor: '#2a2a4e',
    },
    cardHeader: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '1rem',
    },
    cardTitle: {
        fontSize: '0.875rem',
        color: '#9ca3af',
        fontWeight: 500,
    },
    cardValue: {
        fontSize: '2rem',
        fontWeight: 700,
        marginBottom: '0.5rem',
    },
    cardChange: {
        fontSize: '0.875rem',
        display: 'flex',
        alignItems: 'center',
        gap: '0.25rem',
    },
    positive: {
        color: '#22c55e',
    },
    negative: {
        color: '#ef4444',
    },
    section: {
        marginBottom: '2rem',
    },
    sectionTitle: {
        fontSize: '1.25rem',
        fontWeight: 600,
        marginBottom: '1rem',
        color: '#e0e0e0',
    },
    quickActions: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '1rem',
    },
    actionButton: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '1rem 1.5rem',
        backgroundColor: '#1a1a2e',
        border: '1px solid #2a2a3e',
        borderRadius: '0.5rem',
        color: '#e0e0e0',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        textDecoration: 'none',
    },
    table: {
        width: '100%',
        borderCollapse: 'collapse' as const,
    },
    th: {
        textAlign: 'left' as const,
        padding: '0.75rem 1rem',
        borderBottom: '1px solid #1e1e2e',
        fontSize: '0.75rem',
        color: '#6b7280',
        textTransform: 'uppercase' as const,
        letterSpacing: '0.05em',
    },
    td: {
        padding: '0.75rem 1rem',
        borderBottom: '1px solid #1e1e2e',
        fontSize: '0.875rem',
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
};

// ═══════════════════════════════════════════════════════════════════════════
// METRIC CARD COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

function MetricCard({
    title,
    value,
    subtitle,
    icon,
    trend,
    trendValue,
}: {
    title: string;
    value: string;
    subtitle?: string;
    icon: React.ReactNode;
    trend?: 'up' | 'down' | 'neutral';
    trendValue?: string;
}) {
    return (
        <div style={styles.card}>
            <div style={styles.cardHeader}>
                <span style={styles.cardTitle}>{title}</span>
                <span style={{ opacity: 0.7 }}>{icon}</span>
            </div>
            <div style={styles.cardValue}>{value}</div>
            {subtitle && (
                <div style={{ fontSize: '0.875rem', color: '#6b7280' }}>
                    {subtitle}
                </div>
            )}
            {trend && trendValue && (
                <div style={{
                    ...styles.cardChange,
                    ...(trend === 'up' ? styles.positive : styles.negative),
                }}>
                    {trend === 'up' ? '↑' : '↓'} {trendValue}
                </div>
            )}
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// ICONS
// ═══════════════════════════════════════════════════════════════════════════

const Icons = {
    Treasury: () => (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="12" y1="1" x2="12" y2="23" />
            <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
    ),
    Mining: () => (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="2" y="7" width="20" height="14" rx="2" />
            <path d="M16 7V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v3" />
        </svg>
    ),
    Voltage: () => (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
    ),
    Scan: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
        </svg>
    ),
    Order: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
        </svg>
    ),
    Strategy: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
        </svg>
    ),
};

// ═══════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

export default function DashboardPage() {
    const [stats, setStats] = useState<DashboardStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [btcPrice] = useState(95000);

    useEffect(() => {
        // Fetch dashboard stats
        const fetchStats = async () => {
            try {
                // TODO: Replace with actual API call
                // const response = await fetch('/api/dashboard/stats');
                // const data = await response.json();

                // Placeholder data
                setStats({
                    treasury: {
                        totalBtc: 0.125,
                        availableBtc: 0.08,
                        usdValue: 0.125 * btcPrice,
                    },
                    activeOrders: {
                        count: 3,
                        totalHashrateTH: 150,
                        dailyRevenueBtc: 0.0012,
                    },
                    voltage: {
                        usedUsd: 250,
                        availableUsd: 9750,
                    },
                    recentActivity: [
                        {
                            id: '1',
                            type: 'order',
                            description: 'Hashrate order placed on Braiins',
                            timestamp: new Date(),
                        },
                        {
                            id: '2',
                            type: 'payment',
                            description: 'Lightning payment sent via Voltage',
                            timestamp: new Date(Date.now() - 3600000),
                        },
                    ],
                });
            } catch (error) {
                console.error('Failed to fetch dashboard stats:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchStats();
    }, [btcPrice]);

    if (loading) {
        return (
            <div style={styles.container}>
                <div style={{ textAlign: 'center', padding: '3rem' }}>
                    Loading dashboard...
                </div>
            </div>
        );
    }

    return (
        <div style={styles.container}>
            {/* Header */}
            <div style={styles.header}>
                <h1 style={styles.title}>Dashboard</h1>
                <p style={styles.subtitle}>
                    Welcome back! Here&apos;s your hashrate broker overview.
                </p>
            </div>

            {/* Metric Cards */}
            <div style={styles.grid}>
                <MetricCard
                    title="Treasury Balance"
                    value={`${stats?.treasury.totalBtc.toFixed(4)} BTC`}
                    subtitle={`$${stats?.treasury.usdValue.toLocaleString()} USD`}
                    icon={<Icons.Treasury />}
                    trend="up"
                    trendValue="2.5% this week"
                />
                <MetricCard
                    title="Active Orders"
                    value={stats?.activeOrders.count.toString() || '0'}
                    subtitle={`${stats?.activeOrders.totalHashrateTH} TH/s total`}
                    icon={<Icons.Mining />}
                />
                <MetricCard
                    title="Daily Revenue"
                    value={`${stats?.activeOrders.dailyRevenueBtc.toFixed(6)} BTC`}
                    subtitle={`$${(stats?.activeOrders.dailyRevenueBtc || 0) * btcPrice} USD`}
                    icon={<Icons.Strategy />}
                    trend="up"
                    trendValue="12% vs yesterday"
                />
                <MetricCard
                    title="Voltage Credit"
                    value={`$${stats?.voltage.availableUsd.toLocaleString()}`}
                    subtitle={`$${stats?.voltage.usedUsd} used this period`}
                    icon={<Icons.Voltage />}
                />
            </div>

            {/* Quick Actions */}
            <div style={styles.section}>
                <h2 style={styles.sectionTitle}>Quick Actions</h2>
                <div style={styles.quickActions}>
                    <Link href="/dashboard/mining?action=scan" style={styles.actionButton}>
                        <Icons.Scan />
                        <span>Scan Markets</span>
                    </Link>
                    <Link href="/dashboard/mining?action=order" style={styles.actionButton}>
                        <Icons.Order />
                        <span>New Order</span>
                    </Link>
                    <Link href="/dashboard/strategy" style={styles.actionButton}>
                        <Icons.Strategy />
                        <span>Run Strategy</span>
                    </Link>
                </div>
            </div>

            {/* Recent Activity */}
            <div style={styles.section}>
                <h2 style={styles.sectionTitle}>Recent Activity</h2>
                <div style={styles.card}>
                    {stats?.recentActivity && stats.recentActivity.length > 0 ? (
                        <table style={styles.table}>
                            <thead>
                                <tr>
                                    <th style={styles.th}>Type</th>
                                    <th style={styles.th}>Description</th>
                                    <th style={styles.th}>Time</th>
                                </tr>
                            </thead>
                            <tbody>
                                {stats.recentActivity.map((activity) => (
                                    <tr key={activity.id}>
                                        <td style={styles.td}>
                                            <span style={{
                                                ...styles.statusBadge,
                                                backgroundColor: activity.type === 'order'
                                                    ? 'rgba(139, 92, 246, 0.15)'
                                                    : 'rgba(34, 197, 94, 0.15)',
                                                color: activity.type === 'order'
                                                    ? '#a78bfa'
                                                    : '#22c55e',
                                            }}>
                                                {activity.type}
                                            </span>
                                        </td>
                                        <td style={styles.td}>{activity.description}</td>
                                        <td style={{ ...styles.td, color: '#6b7280' }}>
                                            {new Date(activity.timestamp).toLocaleString()}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <div style={styles.emptyState}>
                            No recent activity to display
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}