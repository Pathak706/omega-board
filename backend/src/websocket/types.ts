// ============================================================================
// WEBSOCKET EVENT TYPES
// ============================================================================

// User presence info
export interface UserPresence {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  joinedAt: Date;
}

// Board presence state
export interface BoardPresence {
  boardId: string;
  users: UserPresence[];
}

// ============================================================================
// CLIENT -> SERVER EVENTS
// ============================================================================

export interface ClientToServerEvents {
  // Board room management
  'board:join': (boardId: string) => void;
  'board:leave': (boardId: string) => void;
  
  // Typing indicators (optional future feature)
  'item:typing': (data: { boardId: string; itemId: string }) => void;
  'item:stopTyping': (data: { boardId: string; itemId: string }) => void;
}

// ============================================================================
// SERVER -> CLIENT EVENTS
// ============================================================================

export interface ServerToClientEvents {
  // Connection events
  'connect:success': (data: { userId: string }) => void;
  'connect:error': (data: { message: string }) => void;

  // Presence events
  'presence:joined': (data: { boardId: string; user: UserPresence }) => void;
  'presence:left': (data: { boardId: string; userId: string }) => void;
  'presence:list': (data: { boardId: string; users: UserPresence[] }) => void;

  // Item events
  'item:created': (data: ItemEventPayload) => void;
  'item:updated': (data: ItemEventPayload) => void;
  'item:deleted': (data: { boardId: string; itemId: string }) => void;
  'item:moved': (data: ItemMovedPayload) => void;
  'item:valueUpdated': (data: ItemValuePayload) => void;

  // Column events
  'column:created': (data: ColumnEventPayload) => void;
  'column:updated': (data: ColumnEventPayload) => void;
  'column:deleted': (data: { boardId: string; columnId: string }) => void;
  'column:reordered': (data: { boardId: string; columnIds: string[] }) => void;

  // Group events
  'group:created': (data: GroupEventPayload) => void;
  'group:updated': (data: GroupEventPayload) => void;
  'group:deleted': (data: { boardId: string; groupId: string }) => void;
  'group:reordered': (data: { boardId: string; groupIds: string[] }) => void;

  // Comment events
  'comment:created': (data: CommentEventPayload) => void;
  'comment:updated': (data: CommentEventPayload) => void;
  'comment:deleted': (data: { boardId: string; itemId: string; commentId: string }) => void;
}

// ============================================================================
// EVENT PAYLOADS
// ============================================================================

export interface ItemEventPayload {
  boardId: string;
  item: {
    id: string;
    name: string;
    groupId: string;
    position: number;
    values?: unknown[];
  };
  userId: string; // Who made the change
}

export interface ItemMovedPayload {
  boardId: string;
  itemId: string;
  fromGroupId: string;
  toGroupId: string;
  position: number;
  userId: string;
}

export interface ItemValuePayload {
  boardId: string;
  itemId: string;
  columnId: string;
  value: unknown;
  userId: string;
}

export interface ColumnEventPayload {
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

export interface GroupEventPayload {
  boardId: string;
  group: {
    id: string;
    name: string;
    color: string;
    position: number;
  };
  userId: string;
}

export interface CommentEventPayload {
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

// ============================================================================
// SOCKET DATA
// ============================================================================

export interface SocketData {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
}

// ============================================================================
// INTER-SERVER EVENTS (for Socket.io adapter if scaling)
// ============================================================================

export interface InterServerEvents {
  ping: () => void;
}
