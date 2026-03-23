// ============================================================================
// PROFILE CONTROLLER
// ============================================================================
// Handles user profile management: view, update, change password, sessions

import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { sendSuccess, sendBadRequest, sendUnauthorized, sendNotFound, sendInternalError } from '../../utils/response.js';

const SALT_ROUNDS = 12;

// ============================================================================
// VALIDATION SCHEMAS
// ============================================================================

const updateProfileSchema = z.object({
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  avatarUrl: z.string().max(5000000).nullable().optional(), // accepts base64 data URIs or URLs
  timezone: z.string().max(50).optional(),
  locale: z.string().max(10).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be less than 128 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character'),
  confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

// ============================================================================
// GET /api/v1/me - Fetch current user profile
// ============================================================================

export const getProfile = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return sendUnauthorized(res, 'Authentication required');
    }

    const user = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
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

    if (!user) {
      return sendNotFound(res, 'User');
    }

    return sendSuccess(res, { user });
  } catch (error) {
    console.error('Error fetching profile:', error);
    return sendInternalError(res, 'Failed to fetch profile');
  }
};

// ============================================================================
// PUT /api/v1/me - Update current user profile
// ============================================================================

export const updateProfile = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return sendUnauthorized(res, 'Authentication required');
    }

    const parseResult = updateProfileSchema.safeParse(req.body);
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

    // Check user exists
    const existingUser = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
    });

    if (!existingUser) {
      return sendNotFound(res, 'User');
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(data.firstName !== undefined && { firstName: data.firstName }),
        ...(data.lastName !== undefined && { lastName: data.lastName }),
        ...(data.avatarUrl !== undefined && { avatarUrl: data.avatarUrl }),
        ...(data.timezone !== undefined && { timezone: data.timezone }),
      },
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

    return sendSuccess(res, { user: updatedUser });
  } catch (error) {
    console.error('Error updating profile:', error);
    return sendInternalError(res, 'Failed to update profile');
  }
};

// ============================================================================
// POST /api/v1/me/change-password - Change password
// ============================================================================

export const changePassword = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return sendUnauthorized(res, 'Authentication required');
    }

    const parseResult = changePasswordSchema.safeParse(req.body);
    if (!parseResult.success) {
      const errors: Record<string, string[]> = {};
      parseResult.error.errors.forEach((err) => {
        const field = err.path.join('.');
        if (!errors[field]) errors[field] = [];
        errors[field].push(err.message);
      });
      return sendBadRequest(res, 'Validation failed', errors);
    }

    const { currentPassword, newPassword } = parseResult.data;

    // Fetch user with password hash
    const user = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      select: { id: true, passwordHash: true },
    });

    if (!user) {
      return sendNotFound(res, 'User');
    }

    // Verify current password
    const isValidPassword = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValidPassword) {
      return sendBadRequest(res, 'Current password is incorrect', {
        currentPassword: ['Current password is incorrect'],
      });
    }

    // Check new password is different from current
    const isSamePassword = await bcrypt.compare(newPassword, user.passwordHash);
    if (isSamePassword) {
      return sendBadRequest(res, 'New password must be different from current password', {
        newPassword: ['New password must be different from current password'],
      });
    }

    // Hash new password and update
    const newPasswordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newPasswordHash },
    });

    // Invalidate all refresh tokens (force re-login on other devices)
    await prisma.refreshToken.deleteMany({
      where: { userId },
    });

    return sendSuccess(res, { message: 'Password changed successfully' });
  } catch (error) {
    console.error('Error changing password:', error);
    return sendInternalError(res, 'Failed to change password');
  }
};

// ============================================================================
// GET /api/v1/me/sessions - List active sessions
// ============================================================================

export const getSessions = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return sendUnauthorized(res, 'Authentication required');
    }

    const sessions = await prisma.refreshToken.findMany({
      where: {
        userId,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return sendSuccess(res, {
      sessions: sessions.map((s) => ({
        id: s.id,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
      })),
    });
  } catch (error) {
    console.error('Error fetching sessions:', error);
    return sendInternalError(res, 'Failed to fetch sessions');
  }
};

// ============================================================================
// DELETE /api/v1/me/sessions/:sessionId - Revoke a session
// ============================================================================

export const revokeSession = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { sessionId } = req.params;

    if (!userId) {
      return sendUnauthorized(res, 'Authentication required');
    }

    if (!sessionId) {
      return sendBadRequest(res, 'Session ID required');
    }

    // Ensure session belongs to user
    const session = await prisma.refreshToken.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      return sendNotFound(res, 'Session');
    }

    await prisma.refreshToken.delete({
      where: { id: sessionId },
    });

    return sendSuccess(res, { message: 'Session revoked' });
  } catch (error) {
    console.error('Error revoking session:', error);
    return sendInternalError(res, 'Failed to revoke session');
  }
};

// ============================================================================
// DELETE /api/v1/me/sessions - Revoke all sessions except current
// ============================================================================

export const revokeAllSessions = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return sendUnauthorized(res, 'Authentication required');
    }

    // Delete all refresh tokens for this user
    const result = await prisma.refreshToken.deleteMany({
      where: { userId },
    });

    return sendSuccess(res, {
      message: `Revoked ${result.count} session(s)`,
      count: result.count,
    });
  } catch (error) {
    console.error('Error revoking sessions:', error);
    return sendInternalError(res, 'Failed to revoke sessions');
  }
};
