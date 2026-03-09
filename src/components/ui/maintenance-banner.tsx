'use client';

/**
 * Maintenance Banner Component
 * Displays system status alerts at the top of the viewport.
 * High visibility red for emergency/maintenance states.
 */
export function MaintenanceBanner() {
    // Logic to determine maintenance status would go here (e.g., config fetch)
    const isMaintenanceMode = false;

    if (!isMaintenanceMode) return null;

    return (
        <div className="relative z-[9999] w-full border-b border-[var(--color-accent-red)]/30 bg-[var(--color-accent-red)]/10 py-2.5 backdrop-blur-md">
            <div className="container mx-auto flex items-center justify-center gap-6 px-4">
                <div className="flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--color-accent-red)] opacity-75"></span>
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--color-accent-red)]"></span>
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-widest text-[var(--color-accent-red)]">
                        System Alert: Maintenance Mode
                    </span>
                </div>

                <div className="hidden h-4 w-px bg-[var(--color-accent-red)]/30 md:block"></div>

                <p className="hidden text-[11px] font-medium text-[var(--color-text-secondary)] md:block">
                    Our automated agents are currently performing database optimization. Order execution is temporarily queued.
                </p>
            </div>
        </div>
    );
}
