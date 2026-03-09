'use client';

import { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Global Loading Component
 * Visual feedback for route transitions and heavy operations.
 * Designed with a cyber-industrial aesthetic for BOB.
 */
export function GlobalLoading() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        // Basic route transition detection placeholder
        // In a real app, this would be tied to specialized router events if available
        setLoading(false);
    }, [pathname, searchParams]);

    if (!loading) return null;

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[var(--color-bg-primary)]/80 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-6">
                {/* Orbital Spinner */}
                <div className="relative flex h-20 w-20 items-center justify-center">
                    <div className="absolute inset-0 animate-spin rounded-full border-2 border-[var(--color-accent-cyan)]/20 border-t-[var(--color-accent-cyan)] shadow-[0_0_20px_rgba(0,255,255,0.2)]"></div>
                    <div className="absolute inset-2 animate-spin-slow rounded-full border border-[var(--color-accent-magenta)]/20 border-b-[var(--color-accent-magenta)]"></div>
                    <div className="h-2 w-2 rounded-full bg-[var(--color-accent-cyan)] shadow-[0_0_10px_#00ffff]"></div>
                </div>

                <div className="flex flex-col items-center gap-1">
                    <p className="font-display text-xs font-bold tracking-[0.3em] text-[var(--color-accent-cyan)] uppercase animate-pulse">
                        Synchronizing Hub
                    </p>
                    <div className="h-px w-32 bg-gradient-to-r from-transparent via-[var(--color-accent-cyan)] to-transparent opacity-30"></div>
                </div>
            </div>
        </div>
    );
}
