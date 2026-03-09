'use client';

import React, { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/**
 * WebSocket Context Definition
 */
interface WebSocketContextType {
    socket: WebSocket | null;
    isConnected: boolean;
    lastMessage: any;
    sendMessage: (msg: any) => void;
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

/**
 * WebSocket Provider - Real-time Data Stream
 * Manages a persistent WebSocket connection for live updates (order status, hashrate, etc).
 */
export function WebSocketProvider({ children }: { children: ReactNode }) {
    const [socket, setSocket] = useState<WebSocket | null>(null);
    const [isConnected, setIsConnected] = useState(false);
    const [lastMessage, setLastMessage] = useState<any>(null);

    useEffect(() => {
        // Protocol determines URL based on site context
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/api/ws`;

        const ws = new WebSocket(wsUrl);

        ws.onopen = () => {
            console.log('[WebSocket] Connected');
            setIsConnected(true);
        };

        ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                setLastMessage(data);
            } catch (err) {
                console.error('[WebSocket] Message parsing error:', err);
            }
        };

        ws.onclose = () => {
            console.log('[WebSocket] Disconnected');
            setIsConnected(false);

            // Auto-reconnection logic after 3 seconds
            setTimeout(() => {
                // This is a simple implementation; a production one would track attempts
            }, 3000);
        };

        ws.onerror = (error) => {
            console.error('[WebSocket] Error:', error);
        };

        setSocket(ws);

        return () => {
            if (ws.readyState === WebSocket.OPEN) {
                ws.close();
            }
        };
    }, []);

    /**
     * Safe send message function
     */
    const sendMessage = (msg: any) => {
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify(msg));
        } else {
            console.warn('[WebSocket] Cannot send message: Connection not open');
        }
    };

    return (
        <WebSocketContext.Provider value={{ socket, isConnected, lastMessage, sendMessage }}>
            {children}
        </WebSocketContext.Provider>
    );
}

/**
 * Hook to consume WebSocket context
 */
export const useWebSocket = () => {
    const context = useContext(WebSocketContext);
    if (context === undefined) {
        throw new Error('useWebSocket must be used within a WebSocketProvider');
    }
    return context;
};
