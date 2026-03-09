/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DASHBOARD LAYOUT - Main Layout with Sidebar & Auth Guard
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/dashboard/layout
 * @description Shared layout for all dashboard pages with sidebar navigation,
 *              top bar, and authentication guard.
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.0.0
 * ═══════════════════════════════════════════════════════════════════════════
 */

'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

// ═══════════════════════════════════════════════════════════════════════════
// ICONS (using simple SVG icons - can be replaced with lucide-react)
// ═══════════════════════════════════════════════════════════════════════════

const Icons = {
    Dashboard: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
            <rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
    ),
    Mining: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
    ),
    Treasury: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="12" y1="1" x2="12" y2="23" />
            <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
    ),
    Voltage: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
    ),
    Strategy: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 6v6l4 2" />
        </svg>
    ),
    Settings: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
    ),
    Bell: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
    ),
    User: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
        </svg>
    ),
    Logout: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
    ),
    Menu: () => (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
    ),
    Close: () => (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
    ),
    Bitcoin: () => (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M9.5 9.5c0-.8.7-1.5 1.5-1.5h2c.8 0 1.5.7 1.5 1.5s-.7 1.5-1.5 1.5h-2c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5h2c.8 0 1.5-.7 1.5-1.5" />
            <line x1="12" y1="6" x2="12" y2="8" />
            <line x1="12" y1="16" x2="12" y2="18" />
        </svg>
    ),
};

// ═══════════════════════════════════════════════════════════════════════════
// NAVIGATION ITEMS
// ═══════════════════════════════════════════════════════════════════════════

const navItems = [
    { name: 'Dashboard', href: '/dashboard', icon: Icons.Dashboard },
    { name: 'Mining', href: '/dashboard/mining', icon: Icons.Mining },
    { name: 'Treasury', href: '/dashboard/treasury', icon: Icons.Treasury },
    { name: 'Voltage', href: '/dashboard/voltage', icon: Icons.Voltage },
    { name: 'Strategy', href: '/dashboard/strategy', icon: Icons.Strategy },
    { name: 'Settings', href: '/dashboard/settings', icon: Icons.Settings },
];

// ═══════════════════════════════════════════════════════════════════════════
// STYLES
// ═══════════════════════════════════════════════════════════════════════════

const styles = {
    layout: {
        display: 'flex',
        minHeight: '100vh',
        backgroundColor: '#0a0a0f',
        color: '#e0e0e0',
    },
    sidebar: {
        width: '260px',
        backgroundColor: '#12121a',
        borderRight: '1px solid #1e1e2e',
        display: 'flex',
        flexDirection: 'column' as const,
        transition: 'transform 0.3s ease, width 0.3s ease',
    },
    sidebarCollapsed: {
        transform: 'translateX(-100%)',
        position: 'absolute' as const,
        height: '100vh',
        zIndex: 50,
    },
    logo: {
        padding: '1.5rem',
        borderBottom: '1px solid #1e1e2e',
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
    },
    logoText: {
        fontSize: '1.25rem',
        fontWeight: 700,
        background: 'linear-gradient(135deg, #f472b6, #8b5cf6)',
        WebkitBackgroundClip: 'text' as const,
        WebkitTextFillColor: 'transparent' as const,
    },
    nav: {
        flex: 1,
        padding: '1rem 0.75rem',
        overflowY: 'auto' as const,
    },
    navItem: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0.75rem 1rem',
        borderRadius: '0.5rem',
        marginBottom: '0.25rem',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        color: '#9ca3af',
        textDecoration: 'none',
    },
    navItemActive: {
        backgroundColor: 'rgba(139, 92, 246, 0.15)',
        color: '#a78bfa',
    },
    main: {
        flex: 1,
        display: 'flex',
        flexDirection: 'column' as const,
        overflow: 'hidden',
    },
    topBar: {
        height: '64px',
        backgroundColor: '#12121a',
        borderBottom: '1px solid #1e1e2e',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 1.5rem',
    },
    content: {
        flex: 1,
        padding: '1.5rem',
        overflowY: 'auto' as const,
    },
    userInfo: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
    },
    avatar: {
        width: '36px',
        height: '36px',
        borderRadius: '50%',
        backgroundColor: 'linear-gradient(135deg, #f472b6, #8b5cf6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '0.875rem',
        fontWeight: 600,
    },
    statusBadge: {
        padding: '0.25rem 0.75rem',
        borderRadius: '9999px',
        fontSize: '0.75rem',
        fontWeight: 500,
        backgroundColor: 'rgba(34, 197, 94, 0.15)',
        color: '#22c55e',
    },
    button: {
        padding: '0.5rem',
        borderRadius: '0.5rem',
        backgroundColor: 'transparent',
        border: 'none',
        color: '#9ca3af',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'all 0.2s ease',
    },
    dropdown: {
        position: 'relative' as const,
    },
    dropdownMenu: {
        position: 'absolute' as const,
        top: '100%',
        right: 0,
        marginTop: '0.5rem',
        backgroundColor: '#1a1a2e',
        border: '1px solid #2a2a3e',
        borderRadius: '0.5rem',
        padding: '0.5rem',
        minWidth: '180px',
        zIndex: 100,
    },
    dropdownItem: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.5rem 0.75rem',
        borderRadius: '0.375rem',
        cursor: 'pointer',
        color: '#9ca3af',
        transition: 'all 0.2s ease',
        border: 'none',
        backgroundColor: 'transparent',
        width: '100%',
        textAlign: 'left' as const,
    },
    loadingContainer: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        backgroundColor: '#0a0a0f',
    },
    spinner: {
        width: '40px',
        height: '40px',
        border: '3px solid #1e1e2e',
        borderTopColor: '#a78bfa',
        borderRadius: '50%',
        animation: 'spin 1s linear infinite',
    },
    btcPrice: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.5rem 1rem',
        backgroundColor: 'rgba(247, 114, 182, 0.1)',
        borderRadius: '0.5rem',
        fontSize: '0.875rem',
    },
};

// ═══════════════════════════════════════════════════════════════════════════
// SIDEBAR COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

function Sidebar({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
    const pathname = usePathname();

    return (
        <aside
            style={{
                ...styles.sidebar,
                ...(isOpen ? {} : styles.sidebarCollapsed),
            }}
        >
            {/* Logo */}
            <div style={styles.logo}>
                <span style={{ fontSize: '1.75rem' }}>⚡</span>
                <span style={styles.logoText}>BOB Broker</span>
            </div>

            {/* Navigation */}
            <nav style={styles.nav}>
                {navItems.map((item) => {
                    const isActive = pathname === item.href ||
                        (item.href !== '/dashboard' && pathname.startsWith(item.href));
                    const Icon = item.icon;

                    return (
                        <Link
                            key={item.name}
                            href={item.href}
                            onClick={onClose}
                            style={{
                                ...styles.navItem,
                                ...(isActive ? styles.navItemActive : {}),
                            }}
                        >
                            <Icon />
                            <span>{item.name}</span>
                        </Link>
                    );
                })}
            </nav>

            {/* Footer */}
            <div style={{
                padding: '1rem',
                borderTop: '1px solid #1e1e2e',
                fontSize: '0.75rem',
                color: '#6b7280',
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                    <span style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        backgroundColor: '#22c55e'
                    }} />
                    <span>System Online</span>
                </div>
                <div>v1.0.0 • Kira Solara-Ω</div>
            </div>
        </aside>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// TOP BAR COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

function TopBar({
    onMenuClick,
    user
}: {
    onMenuClick: () => void;
    user: { name?: string | null; email?: string | null; role?: string } | null;
}) {
    const [showUserMenu, setShowUserMenu] = useState(false);
    const [showNotifications, setShowNotifications] = useState(false);
    const [btcPrice, setBtcPrice] = useState<number | null>(null);

    // Fetch BTC price
    useEffect(() => {
        const fetchBtcPrice = async () => {
            try {
                // Placeholder - integrate with real price API
                setBtcPrice(95000);
            } catch {
                // Silent fail
            }
        };
        fetchBtcPrice();
        const interval = setInterval(fetchBtcPrice, 60000);
        return () => clearInterval(interval);
    }, []);

    return (
        <header style={styles.topBar}>
            {/* Left side */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <button
                    onClick={onMenuClick}
                    style={styles.button}
                    aria-label="Toggle menu"
                >
                    <Icons.Menu />
                </button>

                {/* BTC Price */}
                {btcPrice && (
                    <div style={styles.btcPrice}>
                        <Icons.Bitcoin />
                        <span style={{ color: '#f472b6', fontWeight: 600 }}>
                            ${btcPrice.toLocaleString()}
                        </span>
                    </div>
                )}
            </div>

            {/* Right side */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                {/* Status Badge */}
                <div style={styles.statusBadge}>
                    ● Active
                </div>

                {/* Notifications */}
                <div style={styles.dropdown}>
                    <button
                        onClick={() => setShowNotifications(!showNotifications)}
                        style={styles.button}
                        aria-label="Notifications"
                    >
                        <Icons.Bell />
                    </button>
                    {showNotifications && (
                        <div style={{ ...styles.dropdownMenu, minWidth: '280px' }}>
                            <div style={{
                                padding: '0.5rem 0.75rem',
                                fontWeight: 600,
                                borderBottom: '1px solid #2a2a3e',
                                marginBottom: '0.5rem',
                            }}>
                                Notifications
                            </div>
                            <div style={{
                                padding: '1rem',
                                textAlign: 'center',
                                color: '#6b7280',
                                fontSize: '0.875rem',
                            }}>
                                No new notifications
                            </div>
                        </div>
                    )}
                </div>

                {/* User Menu */}
                <div style={styles.dropdown}>
                    <button
                        onClick={() => setShowUserMenu(!showUserMenu)}
                        style={{
                            ...styles.button,
                            ...styles.userInfo,
                        }}
                    >
                        <div style={{
                            ...styles.avatar,
                            background: 'linear-gradient(135deg, #f472b6, #8b5cf6)',
                        }}>
                            {user?.name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'U'}
                        </div>
                        <span style={{ fontSize: '0.875rem' }}>
                            {user?.name || user?.email?.split('@')[0] || 'User'}
                        </span>
                    </button>
                    {showUserMenu && (
                        <div style={styles.dropdownMenu}>
                            <div style={{
                                padding: '0.5rem 0.75rem',
                                fontSize: '0.75rem',
                                color: '#6b7280',
                                borderBottom: '1px solid #2a2a3e',
                                marginBottom: '0.5rem',
                            }}>
                                {user?.email}
                            </div>
                            <Link
                                href="/dashboard/settings"
                                onClick={() => setShowUserMenu(false)}
                                style={styles.dropdownItem}
                            >
                                <Icons.User />
                                Profile
                            </Link>
                            <button
                                onClick={() => {
                                    // Handle logout
                                    setShowUserMenu(false);
                                }}
                                style={styles.dropdownItem}
                            >
                                <Icons.Logout />
                                Sign Out
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// LOADING SPINNER
// ═══════════════════════════════════════════════════════════════════════════

function LoadingSpinner() {
    return (
        <div style={styles.loadingContainer}>
            <style>
                {`
                    @keyframes spin {
                        to { transform: rotate(360deg); }
                    }
                `}
            </style>
            <div style={styles.spinner} />
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// MAIN LAYOUT COMPONENT
// ═══════════════════════════════════════════════════════════════════════════

export default function DashboardLayout({
    children
}: {
    children: React.ReactNode
}) {
    const { data: session, status } = useSession();
    const router = useRouter();
    const [sidebarOpen, setSidebarOpen] = useState(true);

    // Auth guard
    useEffect(() => {
        if (status === 'unauthenticated') {
            router.push('/login');
        }
    }, [status, router]);

    // Close dropdowns on outside click
    useEffect(() => {
        const handleClickOutside = () => {
            // Close any open dropdowns
        };
        document.addEventListener('click', handleClickOutside);
        return () => document.removeEventListener('click', handleClickOutside);
    }, []);

    // Show loading while checking auth
    if (status === 'loading') {
        return <LoadingSpinner />;
    }

    // Don't render if not authenticated
    if (status === 'unauthenticated' || !session) {
        return <LoadingSpinner />;
    }

    const user = {
        name: session.user?.name,
        email: session.user?.email,
        role: 'ADMIN',
    };

    return (
        <div style={styles.layout}>
            {/* Mobile overlay */}
            {sidebarOpen && (
                <div
                    onClick={() => setSidebarOpen(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(0, 0, 0, 0.5)',
                        zIndex: 40,
                        display: 'none', // Show only on mobile via CSS
                    }}
                />
            )}

            {/* Sidebar */}
            <Sidebar
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
            />

            {/* Main content */}
            <div style={styles.main}>
                <TopBar
                    onMenuClick={() => setSidebarOpen(!sidebarOpen)}
                    user={user}
                />
                <main style={styles.content}>
                    {children}
                </main>
            </div>

            {/* Global styles */}
            <style jsx global>{`
                * {
                    margin: 0;
                    padding: 0;
                    box-sizing: border-box;
                }
                
                body {
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
                    background-color: #0a0a0f;
                    color: #e0e0e0;
                }

                /* Scrollbar styling */
                ::-webkit-scrollbar {
                    width: 8px;
                    height: 8px;
                }
                ::-webkit-scrollbar-track {
                    background: #12121a;
                }
                ::-webkit-scrollbar-thumb {
                    background: #2a2a3e;
                    border-radius: 4px;
                }
                ::-webkit-scrollbar-thumb:hover {
                    background: #3a3a4e;
                }

                /* Focus styles */
                button:focus, a:focus {
                    outline: 2px solid #a78bfa;
                    outline-offset: 2px;
                }

                /* Hover effects */
                button:hover, a:hover {
                    opacity: 0.9;
                }

                @media (max-width: 768px) {
                    aside {
                        position: fixed;
                        height: 100vh;
                        z-index: 50;
                    }
                }
            `}</style>
        </div>
    );
}