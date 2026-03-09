'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';
import { type ReactNode } from 'react';

/**
 * Theme Provider - Light/Dark Mode Orchestrator
 * Wraps the app to provide consistent theme state across components.
 */
export function ThemeProvider({ children, ...props }: { children: ReactNode;[key: string]: any }) {
    return (
        <NextThemesProvider {...props}>
            {children}
        </NextThemesProvider>
    );
}
