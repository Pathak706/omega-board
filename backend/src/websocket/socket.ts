// ============================================================================
// WEBSOCKET SERVER - Socket.io Setup
// ============================================================================

import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { prisma } from '../config/database.js';
import {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
  UserPresence,
} from './types.js';

// Type-safe Socket.io server
type TypedServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

type TypedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

// Store for board presence (in-memory, would use Redis in production)
const boardPresence = new Map<string, Map<string, UserPresence>>();

// Singleton instance
let io: TypedServer | null = null;

// ============================================================================
// INITIALIZATION
// ============================================================================

export function initializeWebSocket(httpServer: HttpServer): TypedServer {
  io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, {
    cors: {
      origin: config.corsOrigin,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Authentication middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');
      
      if (!token) {
        return next(new Error('Authentication required'));
      }

      // Verify JWT
      const decoded = jwt.verify(token, config.jwt.accessSecret) as { userId: string };
      
      // Get user info from database
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          avatarUrl: true,
        },
      });

      if (!user) {
        return next(new Error('User not found'));
      }

      // Attach user data to socket
      socket.data.userId = user.id;
      socket.data.email = user.email;
      socket.data.firstName = user.firstName;
      socket.data.lastName = user.lastName;
      socket.data.avatarUrl = user.avatarUrl || undefined;

      next();
    } catch (error) {
      console.error('WebSocket auth error:', error);
      next(new Error('Invalid token'));
    }
  });

  // Engine-level error handler
  io.engine.on('connection_error', (err: Error) => {
    console.error('[WS] Engine connection error:', err.message);
  });

  // Connection handler
  io.on('connection', (socket: TypedSocket) => {
    console.log(`[WS] User connected: ${socket.data.userId}`);

    // Socket-level error handler
    socket.on('error', (err: Error) => {
      console.error(`[WS] Socket error for user ${socket.data.userId}:`, err.message);
    });

    // Send connection success
    socket.emit('connect:success', { userId: socket.data.userId });

    // Handle board join
    socket.on('board:join', async (boardId: string) => {
      try {
        await handleBoardJoin(socket, boardId);
      } catch (err) {
        console.error('[WS] board:join error:', err);
      }
    });

    // Handle board leave
    socket.on('board:leave', (boardId: string) => {
      handleBoardLeave(socket, boardId);
    });

    // Handle scan room join/leave
    socket.on('scan:join', (scanId: string) => {
      socket.join(`scan:${scanId}`);
      console.log(`[WS] User ${socket.data.userId} joined scan ${scanId}`);
    });

    socket.on('scan:leave', (scanId: string) => {
      socket.leave(`scan:${scanId}`);
      console.log(`[WS] User ${socket.data.userId} left scan ${scanId}`);
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      handleDisconnect(socket);
    });
  });

  console.log('[WS] WebSocket server initialized');
  return io;
}

// ============================================================================
// BOARD ROOM HANDLERS
// ============================================================================

async function handleBoardJoin(socket: TypedSocket, boardId: string) {
  try {
    // Verify user has access to this board
    const board = await prisma.board.findFirst({
      where: { id: boardId, deletedAt: null },
      select: { workspaceId: true },
    });

    if (!board) {
      socket.emit('connect:error', { message: 'Board not found' });
      return;
    }

    const member = await prisma.workspaceMember.findUnique({
      where: {
        userId_workspaceId: {
          userId: socket.data.userId,
          workspaceId: board.workspaceId,
        },
      },
    });

    if (!member) {
      socket.emit('connect:error', { message: 'Access denied' });
      return;
    }

    // Join the board room
    const roomName = `board:${boardId}`;
    socket.join(roomName);

    // Add to presence map
    if (!boardPresence.has(boardId)) {
      boardPresence.set(boardId, new Map());
    }

    const userPresence: UserPresence = {
      userId: socket.data.userId,
      email: socket.data.email,
      firstName: socket.data.firstName,
      lastName: socket.data.lastName,
      avatarUrl: socket.data.avatarUrl,
      joinedAt: new Date(),
    };

    boardPresence.get(boardId)!.set(socket.id, userPresence);

    // Send current presence list to the joining user
    const users = Array.from(boardPresence.get(boardId)!.values());
    socket.emit('presence:list', { boardId, users });

    // Broadcast to others that user joined
    socket.to(roomName).emit('presence:joined', { boardId, user: userPresence });

    console.log(`[WS] User ${socket.data.userId} joined board ${boardId}`);
  } catch (error) {
    console.error('[WS] Error joining board:', error);
    socket.emit('connect:error', { message: 'Failed to join board' });
  }
}

function handleBoardLeave(socket: TypedSocket, boardId: string) {
  const roomName = `board:${boardId}`;
  socket.leave(roomName);

  // Remove from presence
  if (boardPresence.has(boardId)) {
    boardPresence.get(boardId)!.delete(socket.id);
    
    // Cleanup empty boards
    if (boardPresence.get(boardId)!.size === 0) {
      boardPresence.delete(boardId);
    }
  }

  // Broadcast to others
  socket.to(roomName).emit('presence:left', { boardId, userId: socket.data.userId });

  console.log(`[WS] User ${socket.data.userId} left board ${boardId}`);
}

function handleDisconnect(socket: TypedSocket) {
  // Remove user from all board presence maps
  for (const [boardId, users] of boardPresence.entries()) {
    if (users.has(socket.id)) {
      users.delete(socket.id);
      
      // Broadcast to room
      const roomName = `board:${boardId}`;
      socket.to(roomName).emit('presence:left', { boardId, userId: socket.data.userId });

      // Cleanup empty boards
      if (users.size === 0) {
        boardPresence.delete(boardId);
      }
    }
  }

  console.log(`[WS] User disconnected: ${socket.data.userId}`);
}

// ============================================================================
// EVENT EMITTERS (called from REST handlers)
// ============================================================================

export function getIO(): TypedServer | null {
  return io;
}

export function emitToBoard(
  boardId: string,
  event: keyof ServerToClientEvents,
  data: unknown
) {
  if (!io) {
    console.warn('[WS] Socket.io not initialized');
    return;
  }
  
  const roomName = `board:${boardId}`;
  (io.to(roomName) as any).emit(event, data);
}

export function emitToBoardExcept(
  boardId: string,
  excludeUserId: string,
  event: keyof ServerToClientEvents,
  data: unknown
) {
  if (!io) {
    console.warn('[WS] Socket.io not initialized');
    return;
  }
  
  const roomName = `board:${boardId}`;
  
  // Get all sockets in the room except the excluded user
  const room = io.sockets.adapter.rooms.get(roomName);
  if (!room) return;

  for (const socketId of room) {
    const socket = io.sockets.sockets.get(socketId);
    if (socket && socket.data.userId !== excludeUserId) {
      (socket as any).emit(event, data);
    }
  }
}

// Emit to a specific user (across all their sockets)
export function emitToUser(
  userId: string,
  event: string,
  data: unknown
) {
  if (!io) return;
  // Find all sockets for this user and emit
  for (const [, socket] of io.sockets.sockets) {
    if (socket.data.userId === userId) {
      (socket as any).emit(event, data);
    }
  }
}

// Convenience methods for common events
export const boardEvents = {
  itemCreated: (boardId: string, item: any, userId: string) => {
    emitToBoardExcept(boardId, userId, 'item:created', { boardId, item, userId });
  },

  itemUpdated: (boardId: string, item: any, userId: string) => {
    emitToBoardExcept(boardId, userId, 'item:updated', { boardId, item, userId });
  },

  itemDeleted: (boardId: string, itemId: string, userId: string) => {
    emitToBoardExcept(boardId, userId, 'item:deleted', { boardId, itemId });
  },

  itemMoved: (boardId: string, itemId: string, fromGroupId: string, toGroupId: string, position: number, userId: string) => {
    emitToBoardExcept(boardId, userId, 'item:moved', { boardId, itemId, fromGroupId, toGroupId, position, userId });
  },

  itemValueUpdated: (boardId: string, itemId: string, columnId: string, value: unknown, userId: string) => {
    emitToBoardExcept(boardId, userId, 'item:valueUpdated', { boardId, itemId, columnId, value, userId });
  },

  columnCreated: (boardId: string, column: any, userId: string) => {
    emitToBoardExcept(boardId, userId, 'column:created', { boardId, column, userId });
  },

  columnUpdated: (boardId: string, column: any, userId: string) => {
    emitToBoardExcept(boardId, userId, 'column:updated', { boardId, column, userId });
  },

  columnDeleted: (boardId: string, columnId: string, userId: string) => {
    emitToBoardExcept(boardId, userId, 'column:deleted', { boardId, columnId });
  },

  columnReordered: (boardId: string, columnIds: string[], userId: string) => {
    emitToBoardExcept(boardId, userId, 'column:reordered', { boardId, columnIds });
  },

  groupCreated: (boardId: string, group: any, userId: string) => {
    emitToBoardExcept(boardId, userId, 'group:created', { boardId, group, userId });
  },

  groupUpdated: (boardId: string, group: any, userId: string) => {
    emitToBoardExcept(boardId, userId, 'group:updated', { boardId, group, userId });
  },

  groupDeleted: (boardId: string, groupId: string, userId: string) => {
    emitToBoardExcept(boardId, userId, 'group:deleted', { boardId, groupId });
  },

  commentCreated: (boardId: string, itemId: string, comment: any, userId: string) => {
    emitToBoardExcept(boardId, userId, 'comment:created', { boardId, itemId, comment, userId });
  },

  commentDeleted: (boardId: string, itemId: string, commentId: string, userId: string) => {
    emitToBoardExcept(boardId, userId, 'comment:deleted', { boardId, itemId, commentId });
  },
};

export function emitToScan(
  scanId: string,
  event: keyof ServerToClientEvents,
  data: unknown
) {
  if (!io) {
    console.warn('[WS] Socket.io not initialized');
    return;
  }

  const roomName = `scan:${scanId}`;
  (io.to(roomName) as any).emit(event, data);
}

export default { initializeWebSocket, getIO, emitToBoard, emitToBoardExcept, emitToUser, emitToScan, boardEvents };
