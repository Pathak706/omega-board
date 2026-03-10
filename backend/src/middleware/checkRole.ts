/**
 * Role-based access control middleware and helpers
 * Enforces workspace/board level permissions for Editor/Viewer restrictions
 */

import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database.js';
import { sendForbidden, sendNotFound } from '../utils/response.js';

// Permission levels (higher = more permissions)
const ROLE_LEVELS = {
  OWNER: 4,
  ADMIN: 3,
  EDITOR: 2,
  VIEWER: 1,
} as const;

type RoleType = keyof typeof ROLE_LEVELS;

/**
 * Get user's effective role for a workspace
 * Checks workspace membership and system admin status
 */
export async function getWorkspaceRole(
  userId: string,
  workspaceId: string
): Promise<RoleType | null> {
  // System admins have OWNER-level access
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true },
  });

  if (user?.isAdmin) {
    return 'OWNER';
  }

  // Check workspace membership
  const membership = await prisma.workspaceMember.findUnique({
    where: {
      userId_workspaceId: { userId, workspaceId },
    },
    select: { role: true },
  });

  return membership?.role as RoleType | null;
}

/**
 * Get user's effective role for a board
 * Checks board-specific permissions, then falls back to workspace role
 */
export async function getBoardRole(
  userId: string,
  boardId: string
): Promise<{ role: RoleType | null; workspaceId: string | null }> {
  // Get board and its workspace
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    select: { workspaceId: true },
  });

  if (!board) {
    return { role: null, workspaceId: null };
  }

  // System admins have OWNER-level access
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true },
  });

  if (user?.isAdmin) {
    return { role: 'OWNER', workspaceId: board.workspaceId };
  }

  // Check board-specific permission first
  const boardPermission = await prisma.boardPermission.findUnique({
    where: {
      boardId_userId: { boardId, userId },
    },
    select: { role: true },
  });

  if (boardPermission) {
    return { role: boardPermission.role as RoleType, workspaceId: board.workspaceId };
  }

  // Fall back to workspace role
  const workspaceRole = await getWorkspaceRole(userId, board.workspaceId);
  return { role: workspaceRole, workspaceId: board.workspaceId };
}

/**
 * Check if a role has at least the required permission level
 */
export function hasPermission(userRole: RoleType | null, requiredRole: RoleType): boolean {
  if (!userRole) return false;
  return ROLE_LEVELS[userRole] >= ROLE_LEVELS[requiredRole];
}

/**
 * Middleware factory for workspace role checks
 */
export function requireWorkspaceRole(minRole: RoleType) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const userId = req.user?.userId;
    const workspaceId = req.params.workspaceId || req.body.workspaceId;

    if (!userId) {
      sendForbidden(res, 'Authentication required');
      return;
    }

    if (!workspaceId) {
      sendNotFound(res, 'Workspace not specified');
      return;
    }

    const role = await getWorkspaceRole(userId, workspaceId);

    if (!hasPermission(role, minRole)) {
      const roleMessage = minRole === 'EDITOR' 
        ? 'You need Editor access to make changes'
        : `You need ${minRole} access for this action`;
      sendForbidden(res, roleMessage);
      return;
    }

    // Attach role to request for downstream use
    req.userRole = role;
    next();
  };
}

/**
 * Middleware factory for board role checks
 * Handles both direct boardId params and item-based lookups
 */
export function requireBoardRole(minRole: RoleType) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const userId = req.user?.userId;
    let boardId = req.params.boardId || req.body.boardId;

    if (!userId) {
      sendForbidden(res, 'Authentication required');
      return;
    }

    // If no direct boardId, check if we have an ID that could be a board, item, or column
    if (!boardId && req.params.id) {
      // First check if the ID is a board ID itself (for board routes like PATCH/DELETE /boards/:id)
      const board = await prisma.board.findUnique({
        where: { id: req.params.id },
        select: { id: true },
      });
      if (board) {
        boardId = board.id;
      } else {
        // Check if it's an item ID
        const item = await prisma.item.findUnique({
          where: { id: req.params.id },
          select: { boardId: true },
        });
        if (item) {
          boardId = item.boardId;
        } else {
          // Some routes use :id for other resources (e.g. columns). Attempt to
          // resolve boardId from columnId as well.
          const column = await prisma.column.findUnique({
            where: { id: req.params.id },
            select: { boardId: true },
          });
          if (column) {
            boardId = column.boardId;
          }
        }
      }
    }

    if (!boardId) {
      sendNotFound(res, 'Board not specified');
      return;
    }

    const { role, workspaceId } = await getBoardRole(userId, boardId);

    if (!hasPermission(role, minRole)) {
      const roleMessage = minRole === 'EDITOR'
        ? 'You need Editor access to make changes'
        : `You need ${minRole} access for this action`;
      sendForbidden(res, roleMessage);
      return;
    }

    // Attach role and workspaceId to request for downstream use
    req.userRole = role;
    req.workspaceId = workspaceId;
    next();
  };
}

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      userRole?: RoleType | null;
      workspaceId?: string | null;
    }
  }
}
