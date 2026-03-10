// ============================================================================
// PERMISSIONS CONTROLLER
// ============================================================================

import { Request, Response } from 'express';
import { prisma } from '../../config/database.js';
import { sendSuccess, sendForbidden, sendUnauthorized, sendNotFound, sendBadRequest, sendConflict, sendInternalError } from '../../utils/response.js';
import { getEffectivePermissions, canAssignRole, canModifyMember } from '../../lib/permissions.js';

/**
 * GET /api/v1/workspaces/:workspaceId/me/role
 */
export const getMyWorkspaceRole = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { workspaceId } = req.params;

    if (!userId) {
      return sendUnauthorized(res, 'Authentication required');
    }

    if (!workspaceId) {
      return sendBadRequest(res, 'Workspace ID required');
    }

    const membership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      select: { id: true, role: true, createdAt: true },
    });

    if (!membership) {
      return sendForbidden(res, 'You are not a member of this workspace');
    }

    const permissions = getEffectivePermissions(membership.role as any);

    return sendSuccess(res, {
      membership: {
        id: membership.id,
        role: membership.role,
        createdAt: membership.createdAt,
      },
      permissions,
    });
  } catch (error) {
    console.error('Error fetching workspace role:', error);
    return sendInternalError(res, 'Failed to fetch workspace role');
  }
};

/**
 * GET /api/v1/boards/:boardId/me/role
 */
export const getMyBoardRole = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { boardId } = req.params;

    if (!userId) {
      return sendUnauthorized(res, 'Authentication required');
    }

    const board = await prisma.board.findUnique({
      where: { id: boardId, deletedAt: null },
      select: { id: true, workspaceId: true },
    });

    if (!board) {
      return sendNotFound(res, 'Board');
    }

    const workspaceMembership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: board.workspaceId } },
      select: { role: true },
    });

    if (!boardId) {
      return sendBadRequest(res, 'Board ID required');
    }

    const boardPermission = await prisma.boardPermission.findUnique({
      where: { boardId_userId: { boardId, userId } },
      select: { role: true, expiresAt: true },
    });

    if (boardPermission?.expiresAt && boardPermission.expiresAt < new Date()) {
      return sendForbidden(res, 'Your access has expired');
    }

    if (!workspaceMembership && !boardPermission) {
      return sendForbidden(res, 'You do not have access to this board');
    }

    const permissions = getEffectivePermissions(
      (workspaceMembership?.role as any) || null,
      (boardPermission?.role as any) || null
    );

    return sendSuccess(res, {
      workspaceRole: workspaceMembership?.role || null,
      boardRole: boardPermission?.role || null,
      permissions,
    });
  } catch (error) {
    console.error('Error fetching board role:', error);
    return sendInternalError(res, 'Failed to fetch board role');
  }
};

/**
 * GET /api/v1/workspaces/:workspaceId/users/search
 * Search for users to invite (excludes existing members)
 */
export const searchUsersToInvite = async (req: Request, res: Response) => {
  try {
    const { workspaceId } = req.params;
    const { q } = req.query;

    if (!q || typeof q !== 'string' || q.length < 2) {
      return sendSuccess(res, { users: [] });
    }

    // Get existing member IDs
    const existingMembers = await prisma.workspaceMember.findMany({
      where: { workspaceId },
      select: { userId: true },
    });
    const existingMemberIds = existingMembers.map((m) => m.userId);

    // Search for users not already members
    const users = await prisma.user.findMany({
      where: {
        deletedAt: null,
        id: { notIn: existingMemberIds },
        OR: [
          { email: { contains: q, mode: 'insensitive' } },
          { firstName: { contains: q, mode: 'insensitive' } },
          { lastName: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
      },
      take: 10,
    });

    return sendSuccess(res, { users });
  } catch (error) {
    console.error('Error searching users:', error);
    return sendInternalError(res, 'Failed to search users');
  }
};

/**
 * GET /api/v1/workspaces/:workspaceId/members
 */
export const listWorkspaceMembers = async (req: Request, res: Response) => {
  try {
    const { workspaceId } = req.params;

    const members = await prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    });

    return sendSuccess(res, { members });
  } catch (error) {
    console.error('Error listing members:', error);
    return sendInternalError(res, 'Failed to list members');
  }
};

/**
 * POST /api/v1/workspaces/:workspaceId/members
 */
export const inviteMember = async (req: Request, res: Response) => {
  try {
    const inviterId = req.user?.userId;
    const { workspaceId } = req.params;
    const { email, role = 'EDITOR' } = req.body;

    if (!inviterId) {
      return sendUnauthorized(res, 'Authentication required');
    }

    if (!email) {
      return sendBadRequest(res, 'Email is required');
    }

    const validRoles = ['OWNER', 'ADMIN', 'EDITOR', 'VIEWER'];
    if (!validRoles.includes(role)) {
      return sendBadRequest(res, 'Invalid role');
    }

    if (!workspaceId) {
      return sendBadRequest(res, 'Workspace ID required');
    }

    const inviterMembership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId: inviterId, workspaceId } },
      select: { role: true },
    });

    if (!inviterMembership) {
      return sendForbidden(res, 'You are not a member');
    }

    if (!canAssignRole(inviterMembership.role as any, role as any)) {
      return sendForbidden(res, `Cannot assign ${role} role`);
    }

    const userToInvite = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (!userToInvite) {
      return sendNotFound(res, 'User');
    }

    const existing = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId: userToInvite.id, workspaceId } },
    });

    if (existing) {
      return sendConflict(res, 'User is already a member');
    }

    const membership = await prisma.workspaceMember.create({
      data: {
        userId: userToInvite.id,
        workspaceId,
        role: role as any,
      },
      include: {
        user: {
          select: { id: true, email: true, firstName: true, lastName: true, avatarUrl: true },
        },
      },
    });

    return sendSuccess(res, { member: membership }, 201);
  } catch (error) {
    console.error('Error inviting member:', error);
    return sendInternalError(res, 'Failed to invite member');
  }
};

/**
 * PATCH /api/v1/workspaces/:workspaceId/members/:userId
 */
export const updateMemberRole = async (req: Request, res: Response) => {
  try {
    const modifierId = req.user?.userId;
    const { workspaceId, userId: targetUserId } = req.params;
    const { role: newRole } = req.body;

    if (!modifierId) {
      return sendUnauthorized(res, 'Authentication required');
    }

    const validRoles = ['OWNER', 'ADMIN', 'EDITOR', 'VIEWER'];
    if (!validRoles.includes(newRole)) {
      return sendBadRequest(res, 'Invalid role');
    }

    if (!workspaceId || !targetUserId) {
      return sendBadRequest(res, 'Workspace ID and user ID required');
    }

    const modifierMembership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId: modifierId, workspaceId } },
      select: { role: true },
    });

    if (!modifierMembership) {
      return sendForbidden(res, 'You are not a member');
    }

    const targetMembership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId: targetUserId, workspaceId } },
      select: { id: true, role: true },
    });

    if (!targetMembership) {
      return sendNotFound(res, 'Target member');
    }

    const isSelf = modifierId === targetUserId;

    if (!canModifyMember(modifierMembership.role as any, targetMembership.role as any, isSelf)) {
      return sendForbidden(res, 'Cannot modify this member');
    }

    if (!canAssignRole(modifierMembership.role as any, newRole as any)) {
      return sendForbidden(res, `Cannot assign ${newRole} role`);
    }

    // Handle ownership transfer
    if (newRole === 'OWNER' && modifierMembership.role === 'OWNER') {
      await prisma.$transaction([
        prisma.workspaceMember.update({
          where: { id: targetMembership.id },
          data: { role: 'OWNER' },
        }),
        prisma.workspaceMember.update({
          where: { userId_workspaceId: { userId: modifierId, workspaceId } },
          data: { role: 'ADMIN' },
        }),
      ]);
      return sendSuccess(res, { message: 'Ownership transferred' });
    }

    const updated = await prisma.workspaceMember.update({
      where: { id: targetMembership.id },
      data: { role: newRole as any },
      include: {
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
      },
    });

    return sendSuccess(res, { member: updated });
  } catch (error) {
    console.error('Error updating role:', error);
    return sendInternalError(res, 'Failed to update role');
  }
};

/**
 * DELETE /api/v1/workspaces/:workspaceId/members/:userId
 */
export const removeMember = async (req: Request, res: Response) => {
  try {
    const removerId = req.user?.userId;
    const { workspaceId, userId: targetUserId } = req.params;

    if (!removerId) {
      return sendUnauthorized(res, 'Authentication required');
    }

    if (!workspaceId || !targetUserId) {
      return sendBadRequest(res, 'Workspace ID and user ID required');
    }

    const removerMembership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId: removerId, workspaceId } },
      select: { role: true },
    });

    if (!removerMembership) {
      return sendForbidden(res, 'You are not a member');
    }

    const targetMembership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId: targetUserId, workspaceId } },
      select: { id: true, role: true },
    });

    if (!targetMembership) {
      return sendNotFound(res, 'Target member');
    }

    if (targetMembership.role === 'OWNER') {
      return sendForbidden(res, 'Cannot remove the owner');
    }

    const isSelf = removerId === targetUserId;

    if (!isSelf && !canModifyMember(removerMembership.role as any, targetMembership.role as any, false)) {
      return sendForbidden(res, 'Cannot remove this member');
    }

    await prisma.workspaceMember.delete({
      where: { id: targetMembership.id },
    });

    return sendSuccess(res, { message: 'Member removed' });
  } catch (error) {
    console.error('Error removing member:', error);
    return sendInternalError(res, 'Failed to remove member');
  }
};
