import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

// ============================================================================
// TYPES (matching backend scan events)
// ============================================================================

export type ScanAgentStage =
  | 'extracting'
  | 'matching'
  | 'creating_contacts'
  | 'creating_activity'
  | 'creating_investments'
  | 'creating_tasks'
  | 'creating_deals'
  | 'complete'
  | 'error';

export interface ScanAgentStatusPayload {
  scanId: string;
  stage: ScanAgentStage;
  message: string;
  progress: number;
}

export interface ScanEntityCreatedPayload {
  scanId: string;
  entityType: 'contact' | 'activity' | 'investment' | 'serviceTask' | 'deal';
  entity: { id: string; label: string; detail?: string };
}

export interface ScanDecisionPayload {
  id: string;
  entityType: string;
  reason: string;
  options: any;
  extractedData: any;
}

export interface ScanDecisionsNeededPayload {
  scanId: string;
  decisions: ScanDecisionPayload[];
  autoCreatedSummary: {
    contacts: number;
    activities: number;
    investments: number;
    serviceTasks: number;
    deals: number;
  };
}

export interface ScanCompletePayload {
  scanId: string;
  summary: {
    totalCreated: number;
    breakdown: {
      contacts: number;
      activities: number;
      investments: number;
      serviceTasks: number;
      deals: number;
    };
  };
}

// ============================================================================
// HOOK
// ============================================================================

interface UseScanRealtimeOptions {
  scanId: string | null;
  enabled?: boolean;
  onAgentStatus?: (data: ScanAgentStatusPayload) => void;
  onEntityCreated?: (data: ScanEntityCreatedPayload) => void;
  onDecisionsNeeded?: (data: ScanDecisionsNeededPayload) => void;
  onComplete?: (data: ScanCompletePayload) => void;
}

function getSocketUrl(): string {
  if (import.meta.env.VITE_WS_URL) {
    return import.meta.env.VITE_WS_URL;
  }
  // Use API URL base (strip /api/v1)
  const apiUrl = import.meta.env.VITE_API_URL || '';
  if (apiUrl) {
    const base = apiUrl.replace(/\/api\/v1\/?$/, '');
    return base;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}`;
}

export function useScanRealtime({
  scanId,
  enabled = true,
  onAgentStatus,
  onEntityCreated,
  onDecisionsNeeded,
  onComplete,
}: UseScanRealtimeOptions) {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const handlersRef = useRef({ onAgentStatus, onEntityCreated, onDecisionsNeeded, onComplete });
  handlersRef.current = { onAgentStatus, onEntityCreated, onDecisionsNeeded, onComplete };

  const getToken = useCallback(() => {
    return localStorage.getItem('accessToken') || '';
  }, []);

  useEffect(() => {
    if (!enabled || !scanId) return;

    const token = getToken();
    if (!token) return;

    const socket = io(getSocketUrl(), {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
      socket.emit('scan:join', scanId);
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    // Scan agent events
    socket.on('scan:agentStatus', (data: ScanAgentStatusPayload) => {
      if (data.scanId === scanId) {
        handlersRef.current.onAgentStatus?.(data);
      }
    });

    socket.on('scan:entityCreated', (data: ScanEntityCreatedPayload) => {
      if (data.scanId === scanId) {
        handlersRef.current.onEntityCreated?.(data);
      }
    });

    socket.on('scan:decisionsNeeded', (data: ScanDecisionsNeededPayload) => {
      if (data.scanId === scanId) {
        handlersRef.current.onDecisionsNeeded?.(data);
      }
    });

    socket.on('scan:complete', (data: ScanCompletePayload) => {
      if (data.scanId === scanId) {
        handlersRef.current.onComplete?.(data);
      }
    });

    return () => {
      if (socket.connected) {
        socket.emit('scan:leave', scanId);
      }
      socket.disconnect();
      socketRef.current = null;
      setIsConnected(false);
    };
  }, [scanId, enabled, getToken]);

  return { isConnected };
}
