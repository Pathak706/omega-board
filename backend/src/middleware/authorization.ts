// ============================================================================
// AUTHORIZATION MIDDLEWARE
// ============================================================================

import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database.js';
import { sendForbidden, sendUnauthorized, sendBadRequest, sendNotFound, sendInternalError } from '../utils/response.js';
import { getEffectivePermissions, hasWorkspaceRoleLevel, EffectivePermissions } from '../lib/permissions.js';

declare global {
  namespace Express {
    interface Request {
      workspaceMembership?: { id: string; role: string; workspaceId: string };
      boardPermission?: { id: string; role: string; boardId: string };
      permissions?: EffectivePermissions;
    }
  }
}

export async function loadWorkspaceMembership(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user?.userId;
    const workspaceId = req.params.workspaceId;
    if (!userId) { sendUnauthorized(res, 'Authentication required'); return; }
    if (!workspaceId) { sendBadRequest(res, 'Workspace ID required'); return; }
    const membership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      select: { id: true, role: true, workspaceId: true },
    });
    if (!membership) { sendForbidden(res, 'You are not a member of this workspace'); return; }
    req.workspaceMembership = membership;
    req.permissions = getEffectivePermissions(membership.role as any, null);
    next();
  } catch (error) {
    console.error('Error loading workspace membership:', error);
    sendInternalError(res, 'Failed to verify workspace access');
  }
}

export async function loadBoardPermission(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user?.userId;
    const boardId = req.params.boardId;
    if (!userId) { sendUnauthorized(res, 'Authentication required'); return; }
    if (!boardId) { sendBadRequest(res, 'Board ID required'); return; }
    const board = await prisma.board.findUnique({ where: { id: boardId, deletedAt: null }, select: { id: true, workspaceId: true } });
    if (!board) { sendNotFound(res, 'Board'); return; }
    const workspaceMembership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: board.workspaceId } },
      select: { id: true, role: true, workspaceId: true },
    });
    let boardPermission = null;
    if (!workspaceMembership) {
      boardPermission = await prisma.boardPermission.findUnique({
        where: { boardId_userId: { boardId, userId } },
        select: { id: true, role: true, boardId: true, expiresAt: true },
      });
      if (boardPermission?.expiresAt && boardPermission.expiresAt < new Date()) {
        sendForbidden(res, 'Your access has expired'); return;
      }
    }
    if (!workspaceMembership && !boardPermission) { sendForbidden(res, 'No access to this board'); return; }
    req.workspaceMembership = workspaceMembership || undefined;
    req.boardPermission = boardPermission ? { id: boardPermission.id, role: boardPermission.role, boardId: boardPermission.boardId } : undefined;
    req.permissions = getEffectivePermissions((workspaceMembership?.role as any) || null, (boardPermission?.role as any) || null);
    next();
  } catch (error) {
    console.error('Error loading board permission:', error);
    sendInternalError(res, 'Failed to verify board access');
  }
}

export function requireWorkspaceRole(minRole: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const membership = req.workspaceMembership;
    if (!membership) { sendInternalError(res, 'Workspace membership not loaded'); return; }
    if (!hasWorkspaceRoleLevel(membership.role as any, minRole)) {
      sendForbidden(res, `This action requires ${minRole} role or higher`); return;
    }
    next();
  };
}

export const requireWorkspaceViewer = requireWorkspaceRole('VIEWER');
export const requireWorkspaceEditor = requireWorkspaceRole('EDITOR');
export const requireWorkspaceAdmin = requireWorkspaceRole('ADMIN');
export const requireWorkspaceOwner = requireWorkspaceRole('OWNER');
