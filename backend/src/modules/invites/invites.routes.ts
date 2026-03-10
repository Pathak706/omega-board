// ============================================================================
// INVITE ROUTES (Public)
// ============================================================================

import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database.js';
import { sendSuccess, sendBadRequest, sendNotFound, sendInternalError, sendConflict } from '../../utils/response.js';
import { authenticate } from '../../middleware/authenticate.js';
import bcrypt from 'bcryptjs';

const router = Router();
const SALT_ROUNDS = 12;

/**
 * GET /api/v1/invites/:token
 * Get invite details by token (public)
 */
router.get('/:token', async (req: Request, res: Response) => {
  try {
    const { token } = req.params;

    const invite = await prisma.invite.findUnique({
      where: { token },
      include: {
        workspace: {
          select: { id: true, name: true },
        },
        invitedBy: {
          select: { firstName: true, lastName: true },
        },
      },
    });

    if (!invite) {
      return sendNotFound(res, 'Invitation not found');
    }

    // Check if expired
    if (new Date(invite.expiresAt) < new Date() && invite.status === 'PENDING') {
      await prisma.invite.update({
        where: { id: invite.id },
        data: { status: 'EXPIRED' },
      });
      invite.status = 'EXPIRED';
    }

    return sendSuccess(res, {
      invite: {
        id: invite.id,
        email: invite.email,
        role: invite.role,
        status: invite.status,
        workspace: invite.workspace,
        invitedBy: invite.invitedBy,
        expiresAt: invite.expiresAt,
      },
    });
  } catch (error) {
    console.error('Error fetching invite:', error);
    return sendInternalError(res, 'Failed to fetch invite');
  }
});

/**
 * POST /api/v1/invites/:token/accept
 * Accept an invite (requires authentication or creates new account)
 */
router.post('/:token/accept', authenticate, async (req: Request, res: Response) => {
  try {
    const { token } = req.params;
    const userId = req.user?.userId;

    if (!userId) {
      return sendBadRequest(res, 'Authentication required');
    }

    const invite = await prisma.invite.findUnique({
      where: { token },
      include: {
        workspace: true,
      },
    });

    if (!invite) {
      return sendNotFound(res, 'Invitation not found');
    }

    if (invite.status !== 'PENDING') {
      return sendBadRequest(res, `Invitation has already been ${invite.status.toLowerCase()}`);
    }

    if (new Date(invite.expiresAt) < new Date()) {
      await prisma.invite.update({
        where: { id: invite.id },
        data: { status: 'EXPIRED' },
      });
      return sendBadRequest(res, 'Invitation has expired');
    }

    // Add user to workspace if specified
    if (invite.workspaceId) {
      // Check if already a member
      const existingMember = await prisma.workspaceMember.findUnique({
        where: {
          userId_workspaceId: {
            userId,
            workspaceId: invite.workspaceId,
          },
        },
      });

      if (!existingMember) {
        await prisma.workspaceMember.create({
          data: {
            userId,
            workspaceId: invite.workspaceId,
            role: invite.role,
            invitedBy: invite.invitedById,
          },
        });
      }
    }

    // Mark invite as accepted
    await prisma.invite.update({
      where: { id: invite.id },
      data: {
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      },
    });

    return sendSuccess(res, {
      message: 'Invitation accepted',
      workspace: invite.workspace ? {
        id: invite.workspace.id,
        name: invite.workspace.name,
      } : null,
    });
  } catch (error) {
    console.error('Error accepting invite:', error);
    return sendInternalError(res, 'Failed to accept invite');
  }
});

/**
 * POST /api/v1/invites/:token/register
 * Accept invite and create new account
 */
router.post('/:token/register', async (req: Request, res: Response) => {
  try {
    const { token } = req.params;
    const { firstName, lastName, password } = req.body;

    if (!firstName || !lastName || !password) {
      return sendBadRequest(res, 'First name, last name, and password are required');
    }

    if (password.length < 8) {
      return sendBadRequest(res, 'Password must be at least 8 characters');
    }

    const invite = await prisma.invite.findUnique({
      where: { token },
    });

    if (!invite) {
      return sendNotFound(res, 'Invitation not found');
    }

    if (invite.status !== 'PENDING') {
      return sendBadRequest(res, `Invitation has already been ${invite.status.toLowerCase()}`);
    }

    if (new Date(invite.expiresAt) < new Date()) {
      await prisma.invite.update({
        where: { id: invite.id },
        data: { status: 'EXPIRED' },
      });
      return sendBadRequest(res, 'Invitation has expired');
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: invite.email },
    });

    if (existingUser) {
      return sendConflict(res, 'An account with this email already exists. Please sign in instead.');
    }

    // Create user
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await prisma.user.create({
      data: {
        email: invite.email,
        firstName,
        lastName,
        passwordHash,
      },
    });

    // Add to workspace if specified
    if (invite.workspaceId) {
      await prisma.workspaceMember.create({
        data: {
          userId: user.id,
          workspaceId: invite.workspaceId,
          role: invite.role,
          invitedBy: invite.invitedById,
        },
      });
    }

    // Mark invite as accepted
    await prisma.invite.update({
      where: { id: invite.id },
      data: {
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      },
    });

    return sendSuccess(res, {
      message: 'Account created and invitation accepted',
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    });
  } catch (error) {
    console.error('Error registering from invite:', error);
    return sendInternalError(res, 'Failed to create account');
  }
});

export default router;
