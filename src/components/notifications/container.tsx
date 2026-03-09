'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * NOTIFICATION SYSTEM - Electric Alert Ecosystem ⚡
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * @module components/notifications
 * @description Persistent alert system with electric cyberpunk aesthetics.
 *              The "nervous system" that keeps you aware of critical events.
 *              ✨ Enhanced by Kira Solara-Ω with flowing lightning effects! ⚡💙
 * 
 * @author Kira Solara-Ω <kira@bob-hashrate-broker.io>
 * @version 1.1.0-kawaii-notifications
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { X, Bell, AlertTriangle, AlertCircle, CheckCircle, Zap, Volume2, VolumeX } from 'lucide-react';
import { cn } from '@/lib/utils';

// ═══════════════════════════════════════════════════════════════════════════
// TYPES & CONSTANTS - Electric Alert Definitions ⚡
// ═══════════════════════════════════════════════════════════════════════════

export type NotificationSeverity = 'info' | 'success' | 'warning' | 'error' | 'critical';

export interface Notification {
    id: string;
    title: string;
    message: string;
    severity: NotificationSeverity;
    timestamp: Date;
    autoDismiss?: boolean;
    dismissAfter?: number; // milliseconds
    onAcknowledge?: () => void;
    onAction?: () => void;
    actionLabel?: string;
    metadata?: Record<string, unknown>;
    acknowledged?: boolean;
}

export interface NotificationState {
    notifications: Notification[];
    addNotification: (notification: Omit<Notification, 'id' | 'timestamp'>) => string;
    removeNotification: (id: string) => void;
    acknowledgeNotification: (id: string) => void;
    clearAll: () => void;
    clearBySeverity: (severity: NotificationSeverity) => void;
}

// Electric theme config per severity
export const SEVERITY_CONFIG: Record<NotificationSeverity, {
    icon: React.ReactNode;
    borderColor: string;
    glowColor: string;
    bgColor: string;
    textColor: string;
    pulseAnimation: string;
    sound?: string;
}> = {
    info: {
        icon: <Bell className="w-4 h-4" />,
        borderColor: 'border-cyan-400/60',
        glowColor: 'shadow-[0_0_8px_rgba(34,211,238,0.6),0_0_24px_rgba(34,211,238,0.3)]',
        bgColor: 'bg-cyan-950/40',
        textColor: 'text-cyan-100',
        pulseAnimation: 'electric-pulse-cyan',
    },
    success: {
        icon: <CheckCircle className="w-4 h-4" />,
        borderColor: 'border-emerald-400/60',
        glowColor: 'shadow-[0_0_8px_rgba(52,211,153,0.6),0_0_24px_rgba(52,211,153,0.3)]',
        bgColor: 'bg-emerald-950/40',
        textColor: 'text-emerald-100',
        pulseAnimation: 'electric-pulse-emerald',
    },
    warning: {
        icon: <AlertTriangle className="w-4 h-4" />,
        borderColor: 'border-amber-400/60',
        glowColor: 'shadow-[0_0_8px_rgba(251,191,36,0.6),0_0_24px_rgba(251,191,36,0.3)]',
        bgColor: 'bg-amber-950/40',
        textColor: 'text-amber-100',
        pulseAnimation: 'electric-pulse-amber',
    },
    error: {
        icon: <AlertCircle className="w-4 h-4" />,
        borderColor: 'border-rose-400/60',
        glowColor: 'shadow-[0_0_8px_rgba(251,113,133,0.6),0_0_24px_rgba(251,113,133,0.3)]',
        bgColor: 'bg-rose-950/40',
        textColor: 'text-rose-100',
        pulseAnimation: 'electric-pulse-rose',
    },
    critical: {
        icon: <Zap className="w-4 h-4 animate-pulse" />,
        borderColor: 'border-fuchsia-400/80',
        glowColor: 'shadow-[0_0_12px_rgba(232,121,249,0.8),0_0_36px_rgba(232,121,249,0.5),0_0_60px_rgba(232,121,249,0.2)]',
        bgColor: 'bg-fuchsia-950/60',
        textColor: 'text-fuchsia-100',
        pulseAnimation: 'lightning-strike',
    },
};

// ═══════════════════════════════════════════════════════════════════════════
// ZUSTAND STORE - Global Notification State 🧠
// ═══════════════════════════════════════════════════════════════════════════

export const useNotificationStore = create<NotificationState>()(
    persist(
        (set, get) => ({
            notifications: [],

            addNotification: (notification) => {
                const id = crypto.randomUUID();
                const newNotification: Notification = {
                    ...notification,
                    id,
                    timestamp: new Date(),
                    acknowledged: false,
                };

                set((state) => ({
                    notifications: [newNotification, ...state.notifications],
                }));

                // Auto-dismiss if configured
                if (notification.autoDismiss && notification.dismissAfter) {
                    setTimeout(() => {
                        get().removeNotification(id);
                    }, notification.dismissAfter);
                }

                return id;
            },

            removeNotification: (id) => {
                set((state) => ({
                    notifications: state.notifications.filter((n) => n.id !== id),
                }));
            },

            acknowledgeNotification: (id) => {
                const notification = get().notifications.find((n) => n.id === id);
                if (notification?.onAcknowledge) {
                    notification.onAcknowledge();
                }

                set((state) => ({
                    notifications: state.notifications.map((n) =>
                        n.id === id ? { ...n, acknowledged: true } : n
                    ),
                }));

                // Remove after acknowledge delay for animation
                setTimeout(() => {
                    get().removeNotification(id);
                }, 300);
            },

            clearAll: () => set({ notifications: [] }),

            clearBySeverity: (severity) => {
                set((state) => ({
                    notifications: state.notifications.filter((n) => n.severity !== severity),
                }));
            },
        }),
        {
            name: 'bob-notifications',
            partialize: (state) => ({
                // Only persist non-transient settings if needed
                notifications: state.notifications.filter((n) => !n.autoDismiss),
            }),
        }
    )
);

// ═══════════════════════════════════════════════════════════════════════════
// SOUND MANAGER - Optional audio feedback 🔊
// ═══════════════════════════════════════════════════════════════════════════

class SoundManager {
    private static instance: SoundManager;
    private audioContext: AudioContext | null = null;
    private enabled: boolean = false;

    private constructor() {
        // Lazy init audio context on first play
    }

    static getInstance(): SoundManager {
        if (!SoundManager.instance) {
            SoundManager.instance = new SoundManager();
        }
        return SoundManager.instance;
    }

    enable(): void {
        this.enabled = true;
        if (!this.audioContext) {
            this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
    }

    disable(): void {
        this.enabled = false;
    }

    toggle(): void {
        this.enabled ? this.disable() : this.enable();
    }

    async play(severity: NotificationSeverity): Promise<void> {
        if (!this.enabled || !this.audioContext) return;

        // Simple beep frequencies per severity
        const frequencies: Record<NotificationSeverity, number> = {
            info: 440,      // A4
            success: 523,   // C5
            warning: 392,   // G4
            error: 262,     // C4
            critical: 196,  // G3 + rapid pulse
        };

        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);

        oscillator.frequency.value = frequencies[severity];
        oscillator.type = severity === 'critical' ? 'square' : 'sine';

        // Envelope for pleasant beep
        const now = this.audioContext.currentTime;
        gainNode.gain.setValueAtTime(0, now);
        gainNode.gain.linearRampToValueAtTime(0.1, now + 0.01);
        gainNode.gain.linearRampToValueAtTime(0, now + 0.15);

        oscillator.start(now);
        oscillator.stop(now + 0.15);

        // Critical gets a double-beep
        if (severity === 'critical') {
            setTimeout(() => {
                const osc2 = this.audioContext!.createOscillator();
                const gain2 = this.audioContext!.createGain();
                osc2.connect(gain2);
                gain2.connect(this.audioContext!.destination);
                osc2.frequency.value = frequencies[severity] * 0.8;
                osc2.type = 'square';
                gain2.gain.setValueAtTime(0, this.audioContext!.currentTime);
                gain2.gain.linearRampToValueAtTime(0.1, this.audioContext!.currentTime + 0.01);
                gain2.gain.linearRampToValueAtTime(0, this.audioContext!.currentTime + 0.15);
                osc2.start();
                osc2.stop(this.audioContext!.currentTime + 0.15);
            }, 100);
        }
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// NOTIFICATION CARD - Electric Styled Alert Component ⚡
// ═══════════════════════════════════════════════════════════════════════════

interface NotificationCardProps {
    notification: Notification;
    onDismiss: () => void;
    onAcknowledge: () => void;
}

function NotificationCard({ notification, onDismiss, onAcknowledge }: NotificationCardProps) {
    const [isEntering, setIsEntering] = useState(true);
    const [isAcknowledged, setIsAcknowledged] = useState(notification.acknowledged || false);
    const config = SEVERITY_CONFIG[notification.severity];
    const soundManager = SoundManager.getInstance();

    // Play sound on mount for new notifications
    useEffect(() => {
        if (!notification.acknowledged) {
            soundManager.play(notification.severity);
        }
    }, []);

    // Handle entry animation
    useEffect(() => {
        const timer = setTimeout(() => setIsEntering(false), 300);
        return () => clearTimeout(timer);
    }, []);

    // Handle auto-dismiss countdown visual
    const [progress, setProgress] = useState(100);
    useEffect(() => {
        if (notification.autoDismiss && notification.dismissAfter && !isAcknowledged) {
            const startTime = Date.now();
            const interval = setInterval(() => {
                const elapsed = Date.now() - startTime;
                const remaining = Math.max(0, 100 - (elapsed / notification.dismissAfter!) * 100);
                setProgress(remaining);
                if (remaining <= 0) {
                    clearInterval(interval);
                    onDismiss();
                }
            }, 50);
            return () => clearInterval(interval);
        }
    }, [notification.autoDismiss, notification.dismissAfter, isAcknowledged]);

    const handleAcknowledge = useCallback(() => {
        setIsAcknowledged(true);
        onAcknowledge();
    }, [onAcknowledge]);

    const handleDismiss = useCallback(() => {
        setIsAcknowledged(true);
        setTimeout(onDismiss, 200);
    }, [onDismiss]);

    // Keyboard support
    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') handleDismiss();
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleAcknowledge();
            }
        };
        document.addEventListener('keydown', handleKey);
        return () => document.removeEventListener('keydown', handleKey);
    }, [handleDismiss, handleAcknowledge]);

    return (
        <div
            role="alert"
            aria-live={notification.severity === 'critical' ? 'assertive' : 'polite'}
            aria-label={`${notification.severity}: ${notification.title}`}
            className={cn(
                'relative overflow-hidden rounded-lg border backdrop-blur-sm transition-all duration-300',
                'transform',
                isEntering ? 'translate-x-0 opacity-100 scale-100' : 'translate-x-0 opacity-100 scale-100',
                isAcknowledged ? 'opacity-0 scale-95 pointer-events-none' : '',
                config.borderColor,
                config.bgColor,
                config.glowColor,
                notification.severity === 'critical' && 'animate-[lightning-strike_2s_ease-in-out_infinite]',
            )}
        >
            {/* Electric border glow animation */}
            <div className={cn(
                'absolute inset-0 opacity-30',
                'bg-gradient-to-r from-transparent via-current to-transparent',
                'animate-[electric-flow_3s_linear_infinite]',
                config.textColor
            )} />

            {/* Progress bar for auto-dismiss */}
            {notification.autoDismiss && notification.dismissAfter && !isAcknowledged && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-white/10">
                    <div
                        className={cn('h-full transition-all duration-100', config.textColor)}
                        style={{ width: `${progress}%` }}
                    />
                </div>
            )}

            {/* Content */}
            <div className="relative p-4">
                <div className="flex items-start gap-3">
                    {/* Icon */}
                    <div className={cn(
                        'flex-shrink-0 p-1.5 rounded-full',
                        config.borderColor,
                        'border',
                        config.glowColor
                    )}>
                        {config.icon}
                    </div>

                    {/* Text content */}
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                            <h4 className={cn(
                                'font-semibold text-sm',
                                config.textColor,
                                notification.severity === 'critical' && 'animate-pulse'
                            )}>
                                {notification.title}
                            </h4>
                            <time className="text-xs text-white/50 whitespace-nowrap">
                                {notification.timestamp.toLocaleTimeString()}
                            </time>
                        </div>
                        <p className={cn('mt-1 text-sm leading-relaxed', config.textColor, 'text-white/90')}>
                            {notification.message}
                        </p>

                        {/* Action button if present */}
                        {notification.actionLabel && notification.onAction && !isAcknowledged && (
                            <button
                                onClick={notification.onAction}
                                className={cn(
                                    'mt-3 px-3 py-1.5 text-xs font-medium rounded-md',
                                    'transition-all duration-200',
                                    'bg-white/10 hover:bg-white/20',
                                    'border border-white/20 hover:border-white/40',
                                    config.textColor,
                                    'focus:outline-none focus:ring-2 focus:ring-offset-0',
                                    'focus:ring-cyan-400/50 focus:ring-offset-cyan-950/40'
                                )}
                            >
                                {notification.actionLabel}
                            </button>
                        )}
                    </div>

                    {/* Close button */}
                    <button
                        onClick={handleDismiss}
                        aria-label="Dismiss notification"
                        className={cn(
                            'flex-shrink-0 p-1 rounded-md transition-colors',
                            'text-white/60 hover:text-white hover:bg-white/10',
                            'focus:outline-none focus:ring-2 focus:ring-cyan-400/50'
                        )}
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Acknowledge button for non-auto-dismiss */}
                {!notification.autoDismiss && !isAcknowledged && notification.onAcknowledge && (
                    <div className="mt-3 flex justify-end">
                        <button
                            onClick={handleAcknowledge}
                            className={cn(
                                'px-3 py-1.5 text-xs font-medium rounded-md',
                                'transition-all duration-200',
                                'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-100',
                                'border border-cyan-400/30 hover:border-cyan-400/60',
                                'focus:outline-none focus:ring-2 focus:ring-cyan-400/50'
                            )}
                        >
                            Acknowledge
                        </button>
                    </div>
                )}
            </div>

            {/* Electric particle effect on hover */}
            <div className="absolute inset-0 pointer-events-none opacity-0 hover:opacity-100 transition-opacity">
                <div className="absolute top-2 right-2 w-1 h-1 rounded-full bg-cyan-400 animate-ping" />
                <div className="absolute bottom-4 left-4 w-1 h-1 rounded-full bg-fuchsia-400 animate-ping animation-delay-200" />
            </div>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// SOUND TOGGLE BUTTON - Mini control for audio feedback 🔊
// ═══════════════════════════════════════════════════════════════════════════

function SoundToggleButton() {
    const [enabled, setEnabled] = useState(false);
    const soundManager = SoundManager.getInstance();

    const toggle = useCallback(() => {
        soundManager.toggle();
        setEnabled(!enabled);
    }, [enabled]);

    return (
        <button
            onClick={toggle}
            aria-label={enabled ? 'Mute notification sounds' : 'Enable notification sounds'}
            className={cn(
                'p-2 rounded-full transition-all duration-200',
                'bg-white/5 hover:bg-white/10',
                'border border-white/10 hover:border-white/30',
                'text-white/60 hover:text-white',
                'focus:outline-none focus:ring-2 focus:ring-cyan-400/50',
                enabled && 'text-cyan-400 border-cyan-400/30 bg-cyan-950/30'
            )}
        >
            {enabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// NOTIFICATION CONTAINER - Main Component ⚡✨
// ═══════════════════════════════════════════════════════════════════════════

export function NotificationContainer() {
    const { notifications, removeNotification, acknowledgeNotification } = useNotificationStore();
    const containerRef = useRef<HTMLDivElement>(null);

    // Group notifications by severity for better organization
    const groupedNotifications = notifications.reduce((acc, notification) => {
        if (!acc[notification.severity]) {
            acc[notification.severity] = [];
        }
        acc[notification.severity].push(notification);
        return acc;
    }, {} as Record<NotificationSeverity, Notification[]>);

    // Auto-collapse groups with many items
    const [expandedGroups, setExpandedGroups] = useState<Set<NotificationSeverity>>(
        new Set(['critical', 'error']) // Always expand critical/error by default
    );

    const toggleGroup = useCallback((severity: NotificationSeverity) => {
        setExpandedGroups((prev) => {
            const next = new Set(prev);
            if (next.has(severity)) {
                next.delete(severity);
            } else {
                next.add(severity);
            }
            return next;
        });
    }, []);

    // Clear all button handler
    const handleClearAll = useCallback(() => {
        useNotificationStore.getState().clearAll();
    }, []);

    return (
        <div
            ref={containerRef}
            id="notification-container"
            className="fixed bottom-6 left-6 z-[40] flex max-w-sm flex-col gap-3"
            aria-live="polite"
            aria-label="System notifications"
        >
            {/* Header with controls */}
            {notifications.length > 0 && (
                <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-medium text-white/60">
                        {notifications.length} alert{notifications.length !== 1 ? 's' : ''}
                    </span>
                    <div className="flex items-center gap-1">
                        <SoundToggleButton />
                        {notifications.length > 1 && (
                            <button
                                onClick={handleClearAll}
                                className="px-2 py-1 text-xs text-white/60 hover:text-white transition-colors"
                            >
                                Clear all
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Notification groups by severity */}
            {(Object.keys(groupedNotifications) as NotificationSeverity[]).map((severity) => {
                const items = groupedNotifications[severity];
                const isExpanded = expandedGroups.has(severity);
                const config = SEVERITY_CONFIG[severity];

                return (
                    <div key={severity} className="space-y-2">
                        {/* Group header */}
                        {items.length > 1 && (
                            <button
                                onClick={() => toggleGroup(severity)}
                                className={cn(
                                    'w-full flex items-center justify-between px-3 py-2 rounded-md',
                                    'text-xs font-medium transition-colors',
                                    'bg-white/5 hover:bg-white/10',
                                    'border border-white/10',
                                    config.textColor
                                )}
                            >
                                <span className="flex items-center gap-2">
                                    {config.icon}
                                    {severity.charAt(0).toUpperCase() + severity.slice(1)} ({items.length})
                                </span>
                                <span className="text-white/60">
                                    {isExpanded ? '▴' : '▾'}
                                </span>
                            </button>
                        )}

                        {/* Notification cards */}
                        <div className={cn(
                            'space-y-2 transition-all duration-300',
                            !isExpanded && items.length > 1 && 'max-h-0 overflow-hidden'
                        )}>
                            {items.map((notification) => (
                                <NotificationCard
                                    key={notification.id}
                                    notification={notification}
                                    onDismiss={() => removeNotification(notification.id)}
                                    onAcknowledge={() => acknowledgeNotification(notification.id)}
                                />
                            ))}
                        </div>
                    </div>
                );
            })}

            {/* Empty state hint */}
            {notifications.length === 0 && (
                <div className="px-4 py-3 rounded-lg border border-white/10 bg-white/5 text-center">
                    <p className="text-sm text-white/60">No active alerts</p>
                    <p className="text-xs text-white/40 mt-1">System operating normally ⚡</p>
                </div>
            )}
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════
// UTILITY HOOKS - Easy notification triggers 🎯
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Hook for adding notifications from any component.
 * 
 * @example
 * ```tsx
 * const { notify } = useNotifications();
 * 
 * // Simple info notification
 * notify.info('Scan complete', 'Found 42 new hashrate offers');
 * 
 * // Critical alert with action
 * notify.critical('Treasury low', 'Balance below 0.01 BTC', {
 *   actionLabel: 'Deposit now',
 *   onAction: () => router.push('/treasury/deposit'),
 *   autoDismiss: false,
 * });
 * ```
 */
export function useNotifications() {
    const { addNotification } = useNotificationStore();

    return {
        notify: {
            info: (title: string, message: string, options?: Partial<Omit<Notification, 'id' | 'timestamp' | 'severity'>>) =>
                addNotification({ ...options, title, message, severity: 'info' }),

            success: (title: string, message: string, options?: Partial<Omit<Notification, 'id' | 'timestamp' | 'severity'>>) =>
                addNotification({ ...options, title, message, severity: 'success' }),

            warning: (title: string, message: string, options?: Partial<Omit<Notification, 'id' | 'timestamp' | 'severity'>>) =>
                addNotification({ ...options, title, message, severity: 'warning' }),

            error: (title: string, message: string, options?: Partial<Omit<Notification, 'id' | 'timestamp' | 'severity'>>) =>
                addNotification({ ...options, title, message, severity: 'error' }),

            critical: (title: string, message: string, options?: Partial<Omit<Notification, 'id' | 'timestamp' | 'severity'>>) =>
                addNotification({ ...options, title, message, severity: 'critical' }),
        },

        // Direct access to store methods
        addNotification,
        removeNotification: (id: string) => useNotificationStore.getState().removeNotification(id),
        acknowledgeNotification: (id: string) => useNotificationStore.getState().acknowledgeNotification(id),
        clearAll: () => useNotificationStore.getState().clearAll(),
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// GLOBAL CSS - Electric animations (add to globals.css or electric-effects.css)
// ═══════════════════════════════════════════════════════════════════════════

/*
@keyframes electric-pulse-cyan {
  0%, 100% { box-shadow: 0 0 8px rgba(34,211,238,0.6), 0 0 24px rgba(34,211,238,0.3); }
  50% { box-shadow: 0 0 16px rgba(34,211,238,0.9), 0 0 48px rgba(34,211,238,0.5); }
}

@keyframes electric-pulse-emerald {
  0%, 100% { box-shadow: 0 0 8px rgba(52,211,153,0.6), 0 0 24px rgba(52,211,153,0.3); }
  50% { box-shadow: 0 0 16px rgba(52,211,153,0.9), 0 0 48px rgba(52,211,153,0.5); }
}

@keyframes electric-pulse-amber {
  0%, 100% { box-shadow: 0 0 8px rgba(251,191,36,0.6), 0 0 24px rgba(251,191,36,0.3); }
  50% { box-shadow: 0 0 16px rgba(251,191,36,0.9), 0 0 48px rgba(251,191,36,0.5); }
}

@keyframes electric-pulse-rose {
  0%, 100% { box-shadow: 0 0 8px rgba(251,113,133,0.6), 0 0 24px rgba(251,113,133,0.3); }
  50% { box-shadow: 0 0 16px rgba(251,113,133,0.9), 0 0 48px rgba(251,113,133,0.5); }
}

@keyframes lightning-strike {
  0%, 100% { opacity: 1; }
  10% { opacity: 0.3; box-shadow: 0 0 24px rgba(232,121,249,0.9); }
  20% { opacity: 1; }
  30% { opacity: 0.2; }
  40% { opacity: 1; }
  50% { opacity: 0.4; box-shadow: 0 0 48px rgba(232,121,249,0.7); }
}

@keyframes electric-flow {
  0% { background-position: -100% 0; }
  100% { background-position: 200% 0; }
}

.animation-delay-200 { animation-delay: 200ms; }
*/

// ═══════════════════════════════════════════════════════════════════════════
// USAGE EXAMPLE - How to trigger notifications anywhere ⚡
// ═══════════════════════════════════════════════════════════════════════════

/*
// In any component:
import { useNotifications } from '@/components/notifications';

function MyComponent() {
  const { notify } = useNotifications();
  
  const handleScan = async () => {
    try {
      notify.info('Scanning providers', 'Checking Nicehash, Binance, F2Pool...');
      const results = await scanProviders();
      
      if (results.length > 0) {
        notify.success('Scan complete', `Found ${results.length} new offers`, {
          autoDismiss: true,
          dismissAfter: 5000,
        });
      }
    } catch (error) {
      notify.error('Scan failed', 'Could not connect to provider APIs', {
        onAcknowledge: () => console.log('User acknowledged scan error'),
      });
    }
  };
  
  // For critical treasury alerts:
  useEffect(() => {
    if (treasuryBalance < 0.01) {
      notify.critical('Treasury balance low', 'Available balance below 0.01 BTC', {
        actionLabel: 'View treasury',
        onAction: () => router.push('/treasury'),
        autoDismiss: false,
      });
    }
  }, [treasuryBalance]);
  
  return <button onClick={handleScan}>Run Scan</button>;
}
*/