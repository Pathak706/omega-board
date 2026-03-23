// ============================================================================
// REAL-TIME BOARD COLLABORATION HOOK
// ============================================================================

import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

// Types matching backend
interface UserPresence {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  joinedAt: Date;
}

interface ServerToClientEvents {
  'connect:success': (data: { userId: string }) => void;
  'connect:error': (data: { message: string }) => void;
  'presence:joined': (data: { boardId: string; user: UserPresence }) => void;
  'presence:left': (data: { boardId: string; userId: string }) => void;
  'presence:list': (data: { boardId: string; users: UserPresence[] }) => void;
  'item:created': (data: ItemEventPayload) => void;
  'item:updated': (data: ItemEventPayload) => void;
  'item:deleted': (data: { boardId: string; itemId: string }) => void;
  'item:moved': (data: ItemMovedPayload) => void;
  'item:valueUpdated': (data: ItemValuePayload) => void;
  'column:created': (data: ColumnEventPayload) => void;
  'column:updated': (data: ColumnEventPayload) => void;
  'column:deleted': (data: { boardId: string; columnId: string }) => void;
  'column:reordered': (data: { boardId: string; columnIds: string[] }) => void;
  'group:created': (data: GroupEventPayload) => void;
  'group:updated': (data: GroupEventPayload) => void;
  'group:deleted': (data: { boardId: string; groupId: string }) => void;
  'group:reordered': (data: { boardId: string; groupIds: string[] }) => void;
  'comment:created': (data: CommentEventPayload) => void;
  'comment:deleted': (data: { boardId: string; itemId: string; commentId: string }) => void;
}

interface ClientToServerEvents {
  'board:join': (boardId: string) => void;
  'board:leave': (boardId: string) => void;
}

interface ItemEventPayload {
  boardId: string;
  item: {
    id: string;
    name: string;
    groupId: string;
    position: number;
    values?: unknown[];
  };
  userId: string;
}

interface ItemMovedPayload {
  boardId: string;
  itemId: string;
  fromGroupId: string;
  toGroupId: string;
  position: number;
  userId: string;
}

interface ItemValuePayload {
  boardId: string;
  itemId: string;
  columnId: string;
  value: unknown;
  userId: string;
}

interface ColumnEventPayload {
  boardId: string;
  column: {
    id: string;
    title: string;
    type: string;
    position: number;
    settings?: unknown;
  };
  userId: string;
}

interface GroupEventPayload {
  boardId: string;
  group: {
    id: string;
    name: string;
    color: string;
    position: number;
  };
  userId: string;
}

interface CommentEventPayload {
  boardId: string;
  itemId: string;
  comment: {
    id: string;
    content: string;
    createdAt: Date;
    user: {
      id: string;
      firstName: string;
      lastName: string;
      avatarUrl?: string;
    };
  };
  userId: string;
}

type TypedSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

// Event handlers type
interface RealtimeEventHandlers {
  onItemCreated?: (item: ItemEventPayload['item']) => void;
  onItemUpdated?: (item: ItemEventPayload['item']) => void;
  onItemDeleted?: (itemId: string) => void;
  onItemMoved?: (data: ItemMovedPayload) => void;
  onItemValueUpdated?: (data: ItemValuePayload) => void;
  onColumnCreated?: (column: ColumnEventPayload['column']) => void;
  onColumnUpdated?: (column: ColumnEventPayload['column']) => void;
  onColumnDeleted?: (columnId: string) => void;
  onColumnReordered?: (columnIds: string[]) => void;
  onGroupCreated?: (group: GroupEventPayload['group']) => void;
  onGroupUpdated?: (group: GroupEventPayload['group']) => void;
  onGroupDeleted?: (groupId: string) => void;
  onGroupReordered?: (groupIds: string[]) => void;
  onCommentCreated?: (data: CommentEventPayload) => void;
  onCommentDeleted?: (data: { itemId: string; commentId: string }) => void;
}

interface UseBoardRealtimeOptions {
  boardId: string;
  enabled?: boolean;
  handlers?: RealtimeEventHandlers;
}

interface UseBoardRealtimeReturn {
  isConnected: boolean;
  activeUsers: UserPresence[];
  connectionError: string | null;
}

// Get WebSocket URL from current location
function getSocketUrl(): string {
  if (import.meta.env.VITE_WS_URL) {
    return import.meta.env.VITE_WS_URL;
  }
  // Default to same origin
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}`;
}

export function useBoardRealtime({
  boardId,
  enabled = true,
  handlers = {},
}: UseBoardRealtimeOptions): UseBoardRealtimeReturn {
  const socketRef = useRef<TypedSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [activeUsers, setActiveUsers] = useState<UserPresence[]>([]);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // Get auth token from Zustand persisted store
  const getToken = useCallback(() => {
    try {
      const stored = localStorage.getItem('auth-storage');
      if (stored) {
        const parsed = JSON.parse(stored);
        return parsed?.state?.accessToken || '';
      }
    } catch { /* fallback */ }
    return localStorage.getItem('accessToken') || '';
  }, []);

  useEffect(() => {
    if (!enabled || !boardId) return;

    const token = getToken();
    if (!token) {
      setConnectionError('No authentication token');
      return;
    }

    // Create socket connection
    const socket: TypedSocket = io(getSocketUrl(), {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    // Connection events
    socket.on('connect', () => {
      console.log('[WS] Connected to server');
      setIsConnected(true);
      setConnectionError(null);
      
      // Join the board room
      socket.emit('board:join', boardId);
    });

    socket.on('disconnect', () => {
      console.log('[WS] Disconnected from server');
      setIsConnected(false);
    });

    socket.on('connect_error', (error) => {
      console.error('[WS] Connection error:', error.message);
      setConnectionError(error.message);
      setIsConnected(false);
    });

    // Server events
    socket.on('connect:success', (data) => {
      console.log('[WS] Auth successful:', data.userId);
    });

    socket.on('connect:error', (data) => {
      console.error('[WS] Server error:', data.message);
      setConnectionError(data.message);
    });

    // Presence events
    socket.on('presence:list', (data) => {
      if (data.boardId === boardId) {
        setActiveUsers(data.users);
      }
    });

    socket.on('presence:joined', (data) => {
      if (data.boardId === boardId) {
        setActiveUsers((prev) => {
          // Don't add if already exists
          if (prev.some((u) => u.userId === data.user.userId)) {
            return prev;
          }
          return [...prev, data.user];
        });
      }
    });

    socket.on('presence:left', (data) => {
      if (data.boardId === boardId) {
        setActiveUsers((prev) => prev.filter((u) => u.userId !== data.userId));
      }
    });

    // Item events
    socket.on('item:created', (data) => {
      if (data.boardId === boardId) {
        handlers.onItemCreated?.(data.item);
      }
    });

    socket.on('item:updated', (data) => {
      if (data.boardId === boardId) {
        handlers.onItemUpdated?.(data.item);
      }
    });

    socket.on('item:deleted', (data) => {
      if (data.boardId === boardId) {
        handlers.onItemDeleted?.(data.itemId);
      }
    });

    socket.on('item:moved', (data) => {
      if (data.boardId === boardId) {
        handlers.onItemMoved?.(data);
      }
    });

    socket.on('item:valueUpdated', (data) => {
      if (data.boardId === boardId) {
        handlers.onItemValueUpdated?.(data);
      }
    });

    // Column events
    socket.on('column:created', (data) => {
      if (data.boardId === boardId) {
        handlers.onColumnCreated?.(data.column);
      }
    });

    socket.on('column:updated', (data) => {
      if (data.boardId === boardId) {
        handlers.onColumnUpdated?.(data.column);
      }
    });

    socket.on('column:deleted', (data) => {
      if (data.boardId === boardId) {
        handlers.onColumnDeleted?.(data.columnId);
      }
    });

    socket.on('column:reordered', (data) => {
      if (data.boardId === boardId) {
        handlers.onColumnReordered?.(data.columnIds);
      }
    });

    // Group events
    socket.on('group:created', (data) => {
      if (data.boardId === boardId) {
        handlers.onGroupCreated?.(data.group);
      }
    });

    socket.on('group:updated', (data) => {
      if (data.boardId === boardId) {
        handlers.onGroupUpdated?.(data.group);
      }
    });

    socket.on('group:deleted', (data) => {
      if (data.boardId === boardId) {
        handlers.onGroupDeleted?.(data.groupId);
      }
    });

    socket.on('group:reordered', (data) => {
      if (data.boardId === boardId) {
        handlers.onGroupReordered?.(data.groupIds);
      }
    });

    // Comment events
    socket.on('comment:created', (data) => {
      if (data.boardId === boardId) {
        handlers.onCommentCreated?.(data);
      }
    });

    socket.on('comment:deleted', (data) => {
      if (data.boardId === boardId) {
        handlers.onCommentDeleted?.({ itemId: data.itemId, commentId: data.commentId });
      }
    });

    // Cleanup
    return () => {
      if (socket.connected) {
        socket.emit('board:leave', boardId);
      }
      socket.disconnect();
      socketRef.current = null;
      setIsConnected(false);
      setActiveUsers([]);
    };
  }, [boardId, enabled, getToken]); // Note: handlers intentionally excluded to avoid reconnects

  return {
    isConnected,
    activeUsers,
    connectionError,
  };
}

export default useBoardRealtime;
