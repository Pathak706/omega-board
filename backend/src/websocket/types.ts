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

  // Scan room management
  'scan:join': (scanId: string) => void;
  'scan:leave': (scanId: string) => void;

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

  // Notification events
  'notification:new': (data: unknown) => void;
  'notification:unreadCount': (data: { count: number }) => void;

  // Diary Scan agent events
  'scan:agentStatus': (data: ScanAgentStatusPayload) => void;
  'scan:entityCreated': (data: ScanEntityCreatedPayload) => void;
  'scan:decisionsNeeded': (data: ScanDecisionsNeededPayload) => void;
  'scan:complete': (data: ScanCompletePayload) => void;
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
// SCAN EVENT PAYLOADS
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

export interface ScanDecisionsNeededPayload {
  scanId: string;
  decisions: Array<{
    id: string;
    entityType: string;
    reason: string;
    options: unknown;
    extractedData: unknown;
  }>;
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
