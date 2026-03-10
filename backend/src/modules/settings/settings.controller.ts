// ============================================================================
// WORKSPACE SETTINGS CONTROLLER
// ============================================================================
// Handles workspace settings: view and update (Owner/Admin only)

import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { sendSuccess, sendBadRequest, sendForbidden, sendNotFound, sendInternalError } from '../../utils/response.js';

// ============================================================================
// VALIDATION SCHEMAS
// ============================================================================

const updateWorkspaceSettingsSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100).optional(),
  description: z.string().max(500).nullable().optional(),
  logoUrl: z.string().url().max(500).nullable().optional(),
  defaultMemberRole: z.enum(['EDITOR', 'VIEWER']).optional(),
});

// ============================================================================
// GET /api/v1/workspaces/:workspaceId/settings
// ============================================================================

export const getWorkspaceSettings = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { workspaceId } = req.params;

    if (!userId || !workspaceId) {
      return sendBadRequest(res, 'Invalid request');
    }

    // Check user is member
    const membership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      select: { role: true },
    });

    if (!membership) {
      return sendForbidden(res, 'You are not a member of this workspace');
    }

    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId, deletedAt: null },
      select: {
        id: true,
        name: true,
        description: true,
        logoUrl: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            members: true,
            boards: { where: { deletedAt: null } },
          },
        },
      },
    });

    if (!workspace) {
      return sendNotFound(res, 'Workspace');
    }

    // Get owner info
    const owner = await prisma.workspaceMember.findFirst({
      where: { workspaceId, role: 'OWNER' },
      include: {
        user: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
      },
    });

    return sendSuccess(res, {
      settings: {
        id: workspace.id,
        name: workspace.name,
        description: workspace.description,
        logoUrl: workspace.logoUrl,
        createdAt: workspace.createdAt,
        updatedAt: workspace.updatedAt,
        memberCount: workspace._count.members,
        boardCount: workspace._count.boards,
        owner: owner?.user || null,
      },
      userRole: membership.role,
      canEdit: membership.role === 'OWNER' || membership.role === 'ADMIN',
      canDelete: membership.role === 'OWNER',
      canTransferOwnership: membership.role === 'OWNER',
    });
  } catch (error) {
    console.error('Error fetching workspace settings:', error);
    return sendInternalError(res, 'Failed to fetch workspace settings');
  }
};

// ============================================================================
// PUT /api/v1/workspaces/:workspaceId/settings
// ============================================================================

export const updateWorkspaceSettings = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { workspaceId } = req.params;

    if (!userId || !workspaceId) {
      return sendBadRequest(res, 'Invalid request');
    }

    // Check user has permission (Owner or Admin)
    const membership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      select: { role: true },
    });

    if (!membership) {
      return sendForbidden(res, 'You are not a member of this workspace');
    }

    if (membership.role !== 'OWNER' && membership.role !== 'ADMIN') {
      return sendForbidden(res, 'Only Owner or Admin can update workspace settings');
    }

    const parseResult = updateWorkspaceSettingsSchema.safeParse(req.body);
    if (!parseResult.success) {
      const errors: Record<string, string[]> = {};
      parseResult.error.errors.forEach((err) => {
        const field = err.path.join('.');
        if (!errors[field]) errors[field] = [];
        errors[field].push(err.message);
      });
      return sendBadRequest(res, 'Validation failed', errors);
    }

    const data = parseResult.data;

    // Check workspace exists
    const existingWorkspace = await prisma.workspace.findUnique({
      where: { id: workspaceId, deletedAt: null },
    });

    if (!existingWorkspace) {
      return sendNotFound(res, 'Workspace');
    }

    const updatedWorkspace = await prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.description !== undefined && { description: data.description }),
        ...(data.logoUrl !== undefined && { logoUrl: data.logoUrl }),
      },
      select: {
        id: true,
        name: true,
        description: true,
        logoUrl: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return sendSuccess(res, { workspace: updatedWorkspace });
  } catch (error) {
    console.error('Error updating workspace settings:', error);
    return sendInternalError(res, 'Failed to update workspace settings');
  }
};

// ============================================================================
// DELETE /api/v1/workspaces/:workspaceId - Delete workspace (Owner only)
// ============================================================================

export const deleteWorkspace = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { workspaceId } = req.params;

    if (!userId || !workspaceId) {
      return sendBadRequest(res, 'Invalid request');
    }

    // Check user is owner
    const membership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      select: { role: true },
    });

    if (!membership) {
      return sendForbidden(res, 'You are not a member of this workspace');
    }

    if (membership.role !== 'OWNER') {
      return sendForbidden(res, 'Only the Owner can delete the workspace');
    }

    // Soft delete workspace
    await prisma.workspace.update({
      where: { id: workspaceId },
      data: { deletedAt: new Date() },
    });

    return sendSuccess(res, { message: 'Workspace deleted successfully' });
  } catch (error) {
    console.error('Error deleting workspace:', error);
    return sendInternalError(res, 'Failed to delete workspace');
  }
};

// ============================================================================
// POST /api/v1/workspaces/:workspaceId/transfer-ownership
// ============================================================================

export const transferOwnership = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { workspaceId } = req.params;
    const { newOwnerId } = req.body;

    if (!userId || !workspaceId) {
      return sendBadRequest(res, 'Invalid request');
    }

    if (!newOwnerId) {
      return sendBadRequest(res, 'New owner ID is required');
    }

    // Check current user is owner
    const currentMembership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      select: { id: true, role: true },
    });

    if (!currentMembership || currentMembership.role !== 'OWNER') {
      return sendForbidden(res, 'Only the Owner can transfer ownership');
    }

    // Check new owner is a member
    const newOwnerMembership = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId: newOwnerId, workspaceId } },
      select: { id: true },
    });

    if (!newOwnerMembership) {
      return sendBadRequest(res, 'New owner must be a member of the workspace');
    }

    // Transfer ownership in a transaction
    await prisma.$transaction([
      // Demote current owner to Admin
      prisma.workspaceMember.update({
        where: { id: currentMembership.id },
        data: { role: 'ADMIN' },
      }),
      // Promote new owner
      prisma.workspaceMember.update({
        where: { id: newOwnerMembership.id },
        data: { role: 'OWNER' },
      }),
    ]);

    return sendSuccess(res, { message: 'Ownership transferred successfully' });
  } catch (error) {
    console.error('Error transferring ownership:', error);
    return sendInternalError(res, 'Failed to transfer ownership');
  }
};
