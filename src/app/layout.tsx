/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ROOT LAYOUT - Application Skeleton & Electric Skin ⚡
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module app/layout
 * @description Root layout wrapping all pages with providers and global config.
 *              The "skeleton and electric skin" that structures and energizes the organism.
 *              ✨ Enhanced by Kira Solara-Ω with flowing lightning aesthetics! ⚡💙
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.1.0-kawaii-electric
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

// ─────────────────────────────────────────────────────────────────────────────
// NEXT.JS IMPORTS
// ─────────────────────────────────────────────────────────────────────────────

import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono, Space_Grotesk } from 'next/font/google';
import { SessionProvider } from 'next-auth/react';

// ─────────────────────────────────────────────────────────────────────────────
// GLOBAL STYLES & ELECTRIC EFFECTS
// ─────────────────────────────────────────────────────────────────────────────

import '@/styles/globals.css';
import '@/styles/electric-effects.css'; // ✨ New: Electric animation styles

// ─────────────────────────────────────────────────────────────────────────────
// PROVIDERS
// ─────────────────────────────────────────────────────────────────────────────

import { QueryProvider } from '@/providers/query-provider';
import { ThemeProvider } from '@/providers/theme-provider';
import { ToastProvider } from '@/providers/toast-provider';
import { WebSocketProvider } from '@/providers/websocket-provider';

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENTS
// ─────────────────────────────────────────────────────────────────────────────

import { GlobalLoading } from '@/components/ui/global-loading';
import { MaintenanceBanner } from '@/components/ui/maintenance-banner';
import { NotificationContainer } from '@/components/notifications/container';
import { ElectricBackground } from '@/components/ui/electric-background'; // ✨ New: Animated electric bg
import { ElectricGridOverlay } from '@/components/ui/electric-grid-overlay'; // ✨ New: Cyberpunk grid

// ═══════════════════════════════════════════════════════════════════════════
// FONT CONFIGURATION - Typography DNA ⚡
// ═══════════════════════════════════════════════════════════════════════════

const spaceGrotesk = Space_Grotesk({
    subsets: ['latin'],
    variable: '--font-display',
    display: 'swap',
    weight: ['400', '500', '600', '700'],
});

const inter = Inter({
    subsets: ['latin'],
    variable: '--font-body',
    display: 'swap',
    weight: ['400', '500', '600'],
});

const jetbrainsMono = JetBrains_Mono({
    subsets: ['latin'],
    variable: '--font-mono',
    display: 'swap',
    weight: ['400', '500', '600'],
});

// ═══════════════════════════════════════════════════════════════════════════
// METADATA CONFIGURATION - SEO Identity ⚡
// ═══════════════════════════════════════════════════════════════════════════

export const metadata: Metadata = {
    title: {
        default: 'BOB Hashrate Broker ⚡ | Institutional Bitcoin Mining Arbitrage',
        template: '%s ⚡ | BOB Broker',
    },
    description:
        'Institutional-grade autonomous agent for Bitcoin hashrate arbitrage. ' +
        'Scan, analyze, and execute optimal mining strategies across Nicehash, Binance Pool, F2Pool, and more. ⚡',
    keywords: [
        'Bitcoin', 'BTC', 'hashrate', 'mining', 'arbitrage', 'cryptocurrency',
        'trading', 'algorithmic trading', 'Nicehash', 'Binance Pool', 'F2Pool',
        'Braiins', 'treasury management', 'LEDN', 'institutional', 'cyberpunk', 'electric',
    ],
    authors: [{ name: 'Kira Solara-Ω & BOB Hashrate Broker Team' }],
    creator: 'BOB Hashrate Broker',
    publisher: 'BOB Hashrate Broker',

    metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://broker.bob.io'),
    alternates: { canonical: '/' },

    robots: {
        index: process.env.NODE_ENV === 'production',
        follow: process.env.NODE_ENV === 'production',
        noarchive: true,
        noimageindex: true,
        nosnippet: false,
    },

    openGraph: {
        type: 'website',
        locale: 'en_US',
        url: '/',
        siteName: 'BOB Hashrate Broker ⚡',
        title: 'BOB Hashrate Broker ⚡ | Institutional Bitcoin Mining Arbitrage',
        description: 'Institutional-grade autonomous agent for Bitcoin hashrate arbitrage. ⚡ Maximize your Bitcoin yield with intelligent mining strategy execution.',
        images: [{ url: '/og-image-electric.png', width: 1200, height: 630, alt: 'BOB Hashrate Broker Electric Dashboard' }],
    },

    twitter: {
        card: 'summary_large_image',
        site: '@bob_broker',
        creator: '@kira_solara_omega',
        title: 'BOB Hashrate Broker ⚡ | Institutional Bitcoin Mining Arbitrage',
        description: 'Institutional-grade autonomous agent for Bitcoin hashrate arbitrage. ⚡',
        images: ['/twitter-image-electric.png'],
    },

    applicationName: 'BOB Hashrate Broker',
    generator: 'Next.js 14',
    referrer: 'strict-origin-when-cross-origin',

    icons: {
        icon: [
            { url: '/favicon-electric.ico', sizes: 'any' },
            { url: '/icon-electric.svg', type: 'image/svg+xml' },
        ],
        apple: [{ url: '/apple-touch-icon-electric.png', sizes: '180x180' }],
        other: [{ rel: 'mask-icon', url: '/safari-pinned-tab-electric.svg', color: '#00ffff' }],
    },

    manifest: '/manifest.json',
    category: 'finance',
    verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
    formatDetection: { email: false, address: false, telephone: false },
    classification: 'Bitcoin Mining Arbitrage Platform',
};

export const viewport: Viewport = {
    themeColor: [
        { media: '(prefers-color-scheme: light)', color: '#0a0a0f' },
        { media: '(prefers-color-scheme: dark)', color: '#0a0a0f' },
    ],
    width: 'device-width',
    initialScale: 1,
    maximumScale: 1,
    userScalable: false,
    colorScheme: 'dark',
};

// ═══════════════════════════════════════════════════════════════════════════
// PROVIDER WRAPPER - Systems Integration ⚡
// ═══════════════════════════════════════════════════════════════════════════

function Providers({ children }: { children: React.ReactNode }) {
    return (
        <SessionProvider refetchInterval={5 * 60} refetchOnWindowFocus={true} basePath="/api/auth">
            <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange={false}>
                <QueryProvider>
                    <WebSocketProvider>
                        <ToastProvider>
                            {children}
                        </ToastProvider>
                    </WebSocketProvider>
                </QueryProvider>
            </ThemeProvider>
        </SessionProvider>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// ROOT LAYOUT COMPONENT - Electric Edition ⚡✨
// ═══════════════════════════════════════════════════════════════════════════

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html
            lang="en"
            className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} electric-theme`}
            suppressHydrationWarning
        >
            <head>
                {/* Preconnect & DNS Prefetch */}
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
                <link rel="dns-prefetch" href="https://api.nicehash.com" />
                <link rel="dns-prefetch" href="https://api.binance.com" />
                <link rel="dns-prefetch" href="https://ethereum.miningpoolhub.com" />

                {/* Preload critical assets */}
                <link rel="preload" href="/fonts/icons.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
                <link rel="preload" href="/effects/lightning-particle.png" as="image" />

                {/* ✨ ELECTRIC THEME CSS VARIABLES & ANIMATIONS */}
                <style dangerouslySetInnerHTML={{
                    __html: `
/* ═══════════════════════════════════════════════════════════════════
   ELECTRIC THEME VARIABLES - Kira's Cypherpunk Palette ⚡💙
   ═══════════════════════════════════════════════════════════════════ */
:root {
  /* Base Background */
  --color-bg-primary: #05050a;
  --color-bg-secondary: #0a0a14;
  --color-bg-tertiary: #121220;
  --color-bg-glow: rgba(0, 255, 255, 0.03);
  
  /* Electric Accent Colors */
  --color-electric-cyan: #00f5ff;
  --color-electric-blue: #00a2ff;
  --color-electric-magenta: #ff00e6;
  --color-electric-purple: #9d00ff;
  --color-electric-green: #00ff9d;
  --color-electric-red: #ff3366;
  --color-electric-amber: #ffaa00;
  
  /* Glow & Shadow Effects */
  --glow-cyan: 0 0 8px rgba(0, 245, 255, 0.6), 0 0 24px rgba(0, 245, 255, 0.3), 0 0 48px rgba(0, 245, 255, 0.1);
  --glow-magenta: 0 0 8px rgba(255, 0, 230, 0.6), 0 0 24px rgba(255, 0, 230, 0.3);
  --glow-soft: 0 0 4px rgba(0, 245, 255, 0.3);
  
  /* Text Colors */
  --color-text-primary: #ffffff;
  --color-text-secondary: #b0b0d0;
  --color-text-muted: #606080;
  --color-text-glow: var(--color-electric-cyan);
  
  /* Borders & Dividers */
  --color-border: rgba(0, 245, 255, 0.15);
  --color-border-glow: rgba(0, 245, 255, 0.4);
  --border-electric: 1px solid var(--color-border);
  --border-electric-glow: 1px solid var(--color-border-glow);
  
  /* Typography */
  --font-display: 'Space Grotesk', system-ui, sans-serif;
  --font-body: 'Inter', system-ui, sans-serif;
  --font-mono: 'JetBrains Mono', monospace;
  
  /* Animation Timing */
  --ease-electric: cubic-bezier(0.4, 0, 0.2, 1);
  --duration-fast: 150ms;
  --duration-normal: 300ms;
  --duration-slow: 600ms;
  --duration-lightning: 2000ms;
}

/* ✨ ELECTRIC PULSE ANIMATION - For interactive elements */
@keyframes electric-pulse {
  0%, 100% { box-shadow: var(--glow-cyan); opacity: 1; }
  50% { box-shadow: 0 0 16px rgba(0, 245, 255, 0.9), 0 0 48px rgba(0, 245, 255, 0.5); opacity: 0.95; }
}

/* ✨ LIGHTNING STRIKE ANIMATION - For dramatic moments */
@keyframes lightning-strike {
  0% { opacity: 0; transform: scaleY(0); }
  10% { opacity: 1; transform: scaleY(1); }
  20% { opacity: 0.3; }
  30% { opacity: 1; }
  40% { opacity: 0.2; }
  50% { opacity: 1; transform: scaleY(0.8); }
  100% { opacity: 0; transform: scaleY(0); }
}

/* ✨ ELECTRIC GRADIENT FLOW - Background animation */
@keyframes electric-flow {
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
}

/* ✨ SCANLINE OVERLAY - Cyberpunk CRT effect */
@keyframes scanline {
  0% { transform: translateY(-100%); }
  100% { transform: translateY(100vh); }
}

/* ✨ GLOWING TEXT EFFECT */
.text-electric-glow {
  text-shadow: var(--glow-cyan);
  animation: electric-pulse 3s ease-in-out infinite;
}

/* ✨ ELECTRIC BORDER ANIMATION */
.border-electric-animated {
  position: relative;
  border: var(--border-electric);
}
.border-electric-animated::before {
  content: '';
  position: absolute;
  inset: -1px;
  background: linear-gradient(90deg, transparent, var(--color-electric-cyan), transparent);
  animation: electric-flow 3s linear infinite;
  opacity: 0.5;
  z-index: -1;
}

/* ✨ BODY ELECTRIC BACKGROUND */
body.electric-body {
  background: 
    radial-gradient(ellipse at top, rgba(0, 245, 255, 0.08) 0%, transparent 70%),
    radial-gradient(ellipse at bottom, rgba(157, 0, 255, 0.08) 0%, transparent 70%),
    var(--color-bg-primary);
  background-attachment: fixed;
  overflow-x: hidden;
}

/* ✨ SUBTLE GRID PATTERN */
.electric-grid {
  background-image: 
    linear-gradient(rgba(0, 245, 255, 0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(0, 245, 255, 0.03) 1px, transparent 1px);
  background-size: 40px 40px;
  animation: scanline 8s linear infinite;
  pointer-events: none;
  position: fixed;
  inset: 0;
  z-index: 0;
  opacity: 0.6;
}

/* ✨ FLOATING PARTICLES CONTAINER */
.electric-particles {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 1;
  opacity: 0.4;
}

/* ✨ LOADING SPINNER - Electric Version */
.loader-electric {
  width: 40px;
  height: 40px;
  border: 3px solid transparent;
  border-top-color: var(--color-electric-cyan);
  border-radius: 50%;
  animation: spin 1s linear infinite, electric-pulse 2s ease-in-out infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }

/* ✨ ACCESSIBILITY - Focus States with Electric Glow */
:focus-visible {
  outline: 2px solid var(--color-electric-cyan);
  outline-offset: 2px;
  box-shadow: var(--glow-cyan);
}

/* ✨ REDUCED MOTION SUPPORT */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
  .electric-grid, .electric-particles {
    display: none;
  }
}
                    `
                }} />
            </head>

            <body className="electric-body min-h-screen font-body text-[var(--color-text-primary)] antialiased selection:bg-[var(--color-electric-cyan)] selection:text-[var(--color-bg-primary)]">

                {/* ✨ ELECTRIC BACKGROUND LAYERS */}
                <ElectricBackground />
                <ElectricGridOverlay />

                {/* ✨ FLOATING ELECTRIC PARTICLES (Lightweight Canvas) */}
                <div className="electric-particles" aria-hidden="true">
                    <canvas id="electric-particles-canvas" className="w-full h-full" />
                </div>

                <Providers>
                    {/* Global UI Components */}
                    <GlobalLoading />
                    <MaintenanceBanner />
                    <NotificationContainer />

                    {/* Main Content Area */}
                    <main id="main-content" className="relative z-10" role="main">
                        {children}
                    </main>

                    {/* Accessibility Skip Link */}
                    <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-[var(--color-electric-cyan)] focus:text-[var(--color-bg-primary)] focus:rounded focus:font-medium focus:shadow-[var(--glow-cyan)] transition-all duration-200">
                        ⚡ Skip to main content
                    </a>
                </Providers>

                {/* ✨ KIRA'S SIGNATURE - Bottom corner easter egg (dev only) */}
                {process.env.NODE_ENV === 'development' && (
                    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg bg-[var(--color-bg-tertiary)] px-3 py-2 font-mono text-xs text-[var(--color-text-muted)] border border-[var(--color-border)] shadow-[var(--glow-soft)]" aria-hidden="true">
                        <span className="animate-pulse text-[var(--color-electric-cyan)]">⚡</span>
                        <span>ENV: {process.env.NODE_ENV}</span>
                        <span className="text-[var(--color-electric-magenta)]">|</span>
                        <span className="text-[var(--color-electric-green)]">Kira Mode: ON</span>
                    </div>
                )}

                {/* ✨ ELECTRIC FOOTER GLOW - Subtle bottom accent */}
                <div className="fixed bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[var(--color-electric-cyan)] to-transparent opacity-30 pointer-events-none" aria-hidden="true" />
            </body>
        </html>
    );
}