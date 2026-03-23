import { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types';
import * as notificationService from './notifications.service';
import { sendSuccess, sendNoContent } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';

// GET /notifications
export const getNotifications = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const cursor = req.query.cursor as string | undefined;
    const limit = Number(req.query.limit) || 30;
    const unreadOnly = req.query.unread === 'true';

    const result = await notificationService.getNotifications(userId, {
      cursor,
      limit,
      unreadOnly,
    });

    return sendSuccess(res, result);
  }
);

// GET /notifications/unread-count
export const getUnreadCount = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const count = await notificationService.getUnreadCount(userId);
    return sendSuccess(res, { count });
  }
);

// PATCH /notifications/:id/read
export const markAsRead = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { id } = req.params;
    await notificationService.markAsRead(userId, id!);
    return sendNoContent(res);
  }
);

// POST /notifications/read-all
export const markAllAsRead = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    await notificationService.markAllAsRead(userId);
    return sendNoContent(res);
  }
);

// DELETE /notifications/:id
export const deleteNotification = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { id } = req.params;
    await notificationService.deleteNotification(userId, id!);
    return sendNoContent(res);
  }
);

// GET /notifications/preferences
export const getPreferences = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const prefs = await notificationService.getPreferences(userId);
    return sendSuccess(res, prefs);
  }
);

// PUT /notifications/preferences
export const updatePreference = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { type, inApp, email } = req.body;
    const pref = await notificationService.updatePreference(userId, type, { inApp, email });
    return sendSuccess(res, pref);
  }
);
