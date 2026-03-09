'use client';

import { Toaster } from 'sonner';
import { useTheme } from 'next-themes';
import { type ReactNode } from 'react';

/**
 * Toast Provider - Notification System
 * Uses Sonner for premium-feel, non-blocking notifications.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
    const { theme } = useTheme();

    return (
        <>
            {children}
            <Toaster
                theme={theme === 'dark' ? 'dark' : 'light'}
                richColors
                closeButton
                position="top-right"
                toastOptions={{
                    style: {
                        background: 'var(--color-bg-tertiary)',
                        color: 'var(--color-text-primary)',
                        border: '1px solid var(--color-border)',
                        borderRadius: '8px',
                    },
                }}
            />
        </>
    );
}
