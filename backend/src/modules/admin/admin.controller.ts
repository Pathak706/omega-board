// ============================================================================
// ADMIN CONTROLLER
// ============================================================================

import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/database.js';
import { sendSuccess, sendBadRequest, sendUnauthorized, sendInternalError, sendConflict, sendNotFound } from '../../utils/response.js';
import { sendInviteEmail } from '../../services/email.service.js';

const SALT_ROUNDS = 12;

// Default admin emails (always have admin access)
const DEFAULT_ADMIN_EMAILS = ['admin@omegaboard.com', 'mbeldar94@gmail.com', 'mayur.beldar@techconsulting.net','mabeldar@enhanceit.com'];

/**
 * Check if user is system admin (async - checks database)
 */
export const checkIsSystemAdminAsync = async (email: string): Promise<boolean> => {
  // Check default admins first
  if (DEFAULT_ADMIN_EMAILS.includes(email.toLowerCase())) {
    return true;
  }
  
  // Check database isAdmin flag
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    select: { isAdmin: true },
  });
  
  return user?.isAdmin === true;
};

/**
 * Sync check for system admin (for middleware - checks defaults + cached)
 */
export const checkIsSystemAdmin = (email: string, dbIsAdmin?: boolean): boolean => {
  if (DEFAULT_ADMIN_EMAILS.includes(email.toLowerCase())) {
    return true;
  }
  return dbIsAdmin === true;
};

/**
 * Middleware to check if user is system admin
 */
export const requireSystemAdmin = async (req: Request, res: Response, next: Function) => {
  const userEmail = req.user?.email;
  
  if (!userEmail) {
    return sendUnauthorized(res, 'System admin access required');
  }
  
  const isAdmin = await checkIsSystemAdminAsync(userEmail);
  if (!isAdmin) {
    return sendUnauthorized(res, 'System admin access required');
  }
  
  return next();
};

/**
 * GET /api/v1/admin/users
 * List all users in the system with their workspace memberships
 */
export const listAllUsers = async (req: Request, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
        timezone: true,
        isAdmin: true,
        systemRole: true as any,
        createdAt: true,
        workspaces: {
          select: {
            id: true,
            role: true,
            workspace: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Transform data to include workspace count and admin status
    const usersWithStats = users.map(user => {
      const isDefaultAdmin = DEFAULT_ADMIN_EMAILS.includes(user.email.toLowerCase());
      const isAdmin = isDefaultAdmin || user.isAdmin === true;
      // Use actual systemRole from DB, fallback to derived value for backwards compatibility
      const systemRole = (user as any).systemRole || (isAdmin ? 'ADMIN' : 'VIEWER');
      return {
        ...user,
        workspaceCount: user.workspaces.length,
        isAdmin,
        systemRole,
      };
    });

    return sendSuccess(res, { users: usersWithStats });
  } catch (error) {
    console.error('Error listing users:', error);
    return sendInternalError(res, 'Failed to list users');
  }
};

/**
 * GET /api/v1/admin/users/search
 * Search users for autocomplete (returns up to 20 results)
 */
export const searchUsers = async (req: Request, res: Response) => {
  try {
    const query = String(req.query.q || '');
    
    if (query.length < 2) {
      return sendSuccess(res, []);
    }

    const users = await prisma.user.findMany({
      where: {
        deletedAt: null,
        OR: [
          { firstName: { contains: query, mode: 'insensitive' } },
          { lastName: { contains: query, mode: 'insensitive' } },
          { email: { contains: query, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
      },
      take: 20,
      orderBy: { firstName: 'asc' },
    });

    return sendSuccess(res, users);
  } catch (error) {
    console.error('Error searching users:', error);
    return sendInternalError(res, 'Failed to search users');
  }
};

/**
 * POST /api/v1/admin/users
 * Create a new user (admin only)
 */
export const createUser = async (req: Request, res: Response) => {
  try {
    const { email, password, firstName, lastName, timezone } = req.body;

    if (!email || !password || !firstName || !lastName) {
      return sendBadRequest(res, 'Email, password, firstName, and lastName are required');
    }

    if (password.length < 8) {
      return sendBadRequest(res, 'Password must be at least 8 characters');
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existingUser) {
      return sendConflict(res, 'User with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        passwordHash,
        firstName,
        lastName,
        timezone: timezone || 'UTC',
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
        timezone: true,
        createdAt: true,
      },
    });

    // If makeAdmin flag is set, update user in database
    const { makeAdmin } = req.body;
    if (makeAdmin) {
      await prisma.user.update({
        where: { id: user.id },
        data: { isAdmin: true },
      });
    }

    return sendSuccess(res, { 
      user: {
        ...user,
        isAdmin: makeAdmin || DEFAULT_ADMIN_EMAILS.includes(user.email.toLowerCase()),
      },
      // Return the password for admin to share (only on create)
      temporaryPassword: password,
    }, 201);
  } catch (error) {
    console.error('Error creating user:', error);
    return sendInternalError(res, 'Failed to create user');
  }
};

/**
 * PUT /api/v1/admin/users/:userId
 * Update user details (admin only)
 */
export const updateUser = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { email, firstName, lastName, timezone, password } = req.body;

    const existingUser = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!existingUser) {
      return sendBadRequest(res, 'User not found');
    }

    // If changing email, check for duplicates
    if (email && email.toLowerCase() !== existingUser.email) {
      const emailTaken = await prisma.user.findUnique({
        where: { email: email.toLowerCase() },
      });
      if (emailTaken) {
        return sendConflict(res, 'Email already in use');
      }
    }

    const updateData: Record<string, unknown> = {};
    if (email) updateData.email = email.toLowerCase();
    if (firstName) updateData.firstName = firstName;
    if (lastName) updateData.lastName = lastName;
    if (timezone) updateData.timezone = timezone;
    if (password) {
      if (password.length < 8) {
        return sendBadRequest(res, 'Password must be at least 8 characters');
      }
      updateData.passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    }

    const user = await prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
        timezone: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return sendSuccess(res, { user });
  } catch (error) {
    console.error('Error updating user:', error);
    return sendInternalError(res, 'Failed to update user');
  }
};

/**
 * DELETE /api/v1/admin/users/:userId
 * Soft delete a user (admin only)
 */
export const deleteUser = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const adminEmail = req.user?.email;

    // Prevent admin from deleting themselves
    const targetUser = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!targetUser) {
      return sendBadRequest(res, 'User not found');
    }

    if (targetUser.email === adminEmail) {
      return sendBadRequest(res, 'Cannot delete your own admin account');
    }

    await prisma.user.update({
      where: { id: userId },
      data: { deletedAt: new Date() },
    });

    return sendSuccess(res, { message: 'User deleted' });
  } catch (error) {
    console.error('Error deleting user:', error);
    return sendInternalError(res, 'Failed to delete user');
  }
};

/**
 * POST /api/v1/admin/users/:userId/workspaces/:workspaceId
 * Add user to a workspace
 */
export const addUserToWorkspace = async (req: Request, res: Response) => {
  try {
    const { userId, workspaceId } = req.params;
    const { role = 'EDITOR' } = req.body;

    if (!userId || !workspaceId) {
      return sendBadRequest(res, 'User ID and Workspace ID are required');
    }

    const validRoles = ['OWNER', 'ADMIN', 'EDITOR', 'VIEWER'];
    if (!validRoles.includes(role)) {
      return sendBadRequest(res, 'Invalid role');
    }

    // Check if already a member
    const existing = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
    });

    if (existing) {
      // Update role instead
      const updated = await prisma.workspaceMember.update({
        where: { userId_workspaceId: { userId, workspaceId } },
        data: { role: role as any },
        include: {
          workspace: { select: { id: true, name: true } },
        },
      });
      return sendSuccess(res, { membership: updated, updated: true });
    }

    const membership = await prisma.workspaceMember.create({
      data: {
        userId,
        workspaceId,
        role: role as any,
      },
      include: {
        workspace: { select: { id: true, name: true } },
      },
    });

    return sendSuccess(res, { membership }, 201);
  } catch (error) {
    console.error('Error adding user to workspace:', error);
    return sendInternalError(res, 'Failed to add user to workspace');
  }
};

/**
 * DELETE /api/v1/admin/users/:userId/workspaces/:workspaceId
 * Remove user from a workspace
 */
export const removeUserFromWorkspace = async (req: Request, res: Response) => {
  try {
    const { userId, workspaceId } = req.params;

    if (!userId || !workspaceId) {
      return sendBadRequest(res, 'User ID and Workspace ID are required');
    }

    await prisma.workspaceMember.delete({
      where: { userId_workspaceId: { userId, workspaceId } },
    });

    return sendSuccess(res, { message: 'User removed from workspace' });
  } catch (error) {
    console.error('Error removing user from workspace:', error);
    return sendInternalError(res, 'Failed to remove user from workspace');
  }
};

/**
 * GET /api/v1/admin/workspaces
 * List all workspaces (for admin assignment)
 */
export const listAllWorkspaces = async (req: Request, res: Response) => {
  try {
    const workspaces = await prisma.workspace.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        description: true,
        createdAt: true,
        _count: {
          select: {
            members: true,
            boards: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return sendSuccess(res, { workspaces });
  } catch (error) {
    console.error('Error listing workspaces:', error);
    return sendInternalError(res, 'Failed to list workspaces');
  }
};

/**
 * POST /api/v1/admin/users/:userId/grant-all-access
 * Grant user access to all workspaces
 */
export const grantAllWorkspacesAccess = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { role = 'ADMIN' } = req.body;

    if (!userId) {
      return sendBadRequest(res, 'User ID is required');
    }

    const validRoles = ['ADMIN', 'EDITOR', 'VIEWER'];
    if (!validRoles.includes(role)) {
      return sendBadRequest(res, 'Invalid role');
    }

    // Get all workspaces
    const workspaces = await prisma.workspace.findMany({
      where: { deletedAt: null },
      select: { id: true },
    });

    // Get existing memberships
    const existingMemberships = await prisma.workspaceMember.findMany({
      where: { userId },
      select: { workspaceId: true },
    });
    const existingWorkspaceIds = new Set(existingMemberships.map(m => m.workspaceId));

    // Add to workspaces where not already a member
    const newMemberships = workspaces
      .filter(w => !existingWorkspaceIds.has(w.id))
      .map(w => ({
        userId: userId as string,
        workspaceId: w.id,
        role: role as any,
      }));

    if (newMemberships.length > 0) {
      await prisma.workspaceMember.createMany({
        data: newMemberships,
      });
    }

    return sendSuccess(res, { 
      message: `Added to ${newMemberships.length} workspaces`,
      addedCount: newMemberships.length,
      totalWorkspaces: workspaces.length,
    });
  } catch (error) {
    console.error('Error granting all access:', error);
    return sendInternalError(res, 'Failed to grant all access');
  }
};

/**
 * POST /api/v1/admin/users/:userId/toggle-admin
 * Update user's system role (ADMIN, EDITOR, VIEWER)
 */
export const toggleAdminStatus = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { role = 'VIEWER' } = req.body;

    if (!userId) {
      return sendBadRequest(res, 'User ID is required');
    }

    const validRoles = ['ADMIN', 'EDITOR', 'VIEWER'];
    if (!validRoles.includes(role)) {
      return sendBadRequest(res, 'Invalid role. Must be ADMIN, EDITOR, or VIEWER');
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });

    if (!user) {
      return sendBadRequest(res, 'User not found');
    }

    // Don't allow changing default admins to non-admin
    if (role !== 'ADMIN' && DEFAULT_ADMIN_EMAILS.includes(user.email.toLowerCase())) {
      return sendBadRequest(res, 'Cannot change role of default admin');
    }

    const isAdmin = role === 'ADMIN';
    await prisma.user.update({
      where: { id: userId },
      data: { 
        isAdmin,
        systemRole: role as any,
      },
    });

    return sendSuccess(res, { 
      email: user.email,
      isAdmin: isAdmin || DEFAULT_ADMIN_EMAILS.includes(user.email.toLowerCase()),
      systemRole: role,
    });
  } catch (error) {
    console.error('Error updating user role:', error);
    return sendInternalError(res, 'Failed to update user role');
  }
};

// ============================================================================
// INVITE MANAGEMENT
// ============================================================================

const INVITE_EXPIRY_DAYS = 7;
const APP_URL = process.env.FRONTEND_URL || 'https://monday-backend-569d8e0eeb39.herokuapp.com';

/**
 * GET /api/v1/admin/invites
 * List all invites
 */
export const listInvites = async (req: Request, res: Response) => {
  try {
    const invites = await prisma.invite.findMany({
      include: {
        workspace: {
          select: { id: true, name: true },
        },
        invitedBy: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return sendSuccess(res, { invites });
  } catch (error) {
    console.error('Error listing invites:', error);
    return sendInternalError(res, 'Failed to list invites');
  }
};

/**
 * POST /api/v1/admin/invites
 * Create and send a new invite to an existing user
 * Supports multiple workspaces via workspaceIds array
 */
export const createInvite = async (req: Request, res: Response) => {
  try {
    const { userId, email, role = 'EDITOR', workspaceId, workspaceIds = [] } = req.body;
    const inviterId = req.user?.userId;

    if (!inviterId) {
      return sendUnauthorized(res, 'Authentication required');
    }

    // Get user - either by userId or email
    let targetUser;
    if (userId) {
      targetUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, firstName: true, lastName: true },
      });
    } else if (email) {
      targetUser = await prisma.user.findUnique({
        where: { email: email.toLowerCase() },
        select: { id: true, email: true, firstName: true, lastName: true },
      });
    }

    if (!targetUser) {
      return sendBadRequest(res, 'User not found. Please select an existing user from the list.');
    }

    // Get inviter info
    const inviter = await prisma.user.findUnique({
      where: { id: inviterId },
      select: { firstName: true, lastName: true },
    });

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + INVITE_EXPIRY_DAYS);

    // Determine which workspaces to invite to
    // Support both single workspaceId and multiple workspaceIds
    const targetWorkspaceIds: (string | null)[] = workspaceIds.length > 0 
      ? workspaceIds 
      : (workspaceId ? [workspaceId] : [null]); // null = system-wide

    const createdInvites = [];
    let firstInviteLink = '';

    for (const wsId of targetWorkspaceIds) {
      // Get workspace name if specified
      let workspaceName: string | undefined;
      if (wsId) {
        const workspace = await prisma.workspace.findUnique({
          where: { id: wsId },
          select: { name: true },
        });
        workspaceName = workspace?.name;
      }

      // Check for existing pending invite for this workspace
      const existingInvite = await prisma.invite.findFirst({
        where: {
          email: targetUser.email.toLowerCase(),
          workspaceId: wsId,
          status: 'PENDING',
        },
      });

      let invite;
      if (existingInvite) {
        // Update existing pending invite
        invite = await prisma.invite.update({
          where: { id: existingInvite.id },
          data: {
            role: role as any,
            invitedById: inviterId,
            expiresAt,
          },
        });
      } else {
        // Create new invite
        invite = await prisma.invite.create({
          data: {
            email: targetUser.email.toLowerCase(),
            role: role as any,
            workspaceId: wsId,
            invitedById: inviterId,
            expiresAt,
          },
        });
      }

      createdInvites.push(invite);
      if (!firstInviteLink) {
        firstInviteLink = `${APP_URL}/invite/${invite.token}`;
      }

      // Send email for each workspace invite
      await sendInviteEmail({
        to: targetUser.email,
        inviterName: `${inviter?.firstName} ${inviter?.lastName}`,
        workspaceName,
        role,
        inviteLink: `${APP_URL}/invite/${invite.token}`,
        expiresAt,
      });
    }

    const firstInvite = createdInvites[0]!;
    return sendSuccess(res, {
      invite: {
        id: firstInvite.id,
        email: firstInvite.email,
        role: firstInvite.role,
        status: firstInvite.status,
        expiresAt: firstInvite.expiresAt,
      },
      inviteLink: firstInviteLink,
      invitesCreated: createdInvites.length,
      emailSent: true,
    });
  } catch (error) {
    console.error('Error creating invite:', error);
    return sendInternalError(res, 'Failed to create invite');
  }
};

/**
 * DELETE /api/v1/admin/invites/:inviteId
 * Delete/cancel an invite
 */
export const deleteInvite = async (req: Request, res: Response) => {
  try {
    const { inviteId } = req.params;

    const invite = await prisma.invite.findUnique({
      where: { id: inviteId },
    });

    if (!invite) {
      return sendNotFound(res, 'Invite not found');
    }

    await prisma.invite.delete({
      where: { id: inviteId },
    });

    return sendSuccess(res, { message: 'Invite deleted' });
  } catch (error) {
    console.error('Error deleting invite:', error);
    return sendInternalError(res, 'Failed to delete invite');
  }
};

/**
 * POST /api/v1/admin/invites/:inviteId/resend
 * Resend an invite email
 */
export const resendInvite = async (req: Request, res: Response) => {
  try {
    const { inviteId } = req.params;

    const invite = await prisma.invite.findUnique({
      where: { id: inviteId },
      include: {
        workspace: { select: { name: true } },
        invitedBy: { select: { firstName: true, lastName: true } },
      },
    });

    if (!invite) {
      return sendNotFound(res, 'Invite not found');
    }

    if (invite.status !== 'PENDING') {
      return sendBadRequest(res, 'Can only resend pending invites');
    }

    // Update expiry
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + INVITE_EXPIRY_DAYS);

    await prisma.invite.update({
      where: { id: inviteId },
      data: { expiresAt },
    });

    // Generate invite link
    const inviteLink = `${APP_URL}/invite/${invite.token}`;

    // Send email
    const emailSent = await sendInviteEmail({
      to: invite.email,
      inviterName: `${invite.invitedBy.firstName} ${invite.invitedBy.lastName}`,
      workspaceName: invite.workspace?.name,
      role: invite.role,
      inviteLink,
      expiresAt,
    });

    return sendSuccess(res, { message: 'Invite resent', emailSent });
  } catch (error) {
    console.error('Error resending invite:', error);
    return sendInternalError(res, 'Failed to resend invite');
  }
};

/**
 * POST /api/v1/admin/team-members
 * Create a new team member with account + workspace assignment in one step
 */
export const createTeamMember = async (req: Request, res: Response) => {
  try {
    const { email, password, firstName, lastName, role, workspaceIds } = req.body;

    if (!email || !password || !firstName || !lastName) {
      return sendBadRequest(res, 'Email, password, firstName, and lastName are required');
    }

    if (password.length < 8) {
      return sendBadRequest(res, 'Password must be at least 8 characters');
    }

    const validRoles = ['OWNER', 'ADMIN', 'EDITOR', 'VIEWER'];
    const memberRole = role && validRoles.includes(role) ? role : 'EDITOR';

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existingUser) {
      return sendConflict(res, 'User with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: email.toLowerCase(),
          passwordHash,
          firstName,
          lastName,
          timezone: 'UTC',
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          createdAt: true,
        },
      });

      const wsIds: string[] = Array.isArray(workspaceIds) && workspaceIds.length > 0
        ? workspaceIds
        : [];

      const memberships = [];
      for (const wsId of wsIds) {
        const membership = await tx.workspaceMember.create({
          data: {
            userId: user.id,
            workspaceId: wsId,
            role: memberRole as any,
          },
          include: {
            workspace: { select: { id: true, name: true } },
          },
        });
        memberships.push(membership);
      }

      return { user, memberships };
    });

    return sendSuccess(res, {
      user: result.user,
      workspacesAdded: result.memberships,
      temporaryPassword: password,
    }, 201);
  } catch (error) {
    console.error('Error creating team member:', error);
    return sendInternalError(res, 'Failed to create team member');
  }
};
