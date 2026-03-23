import { Router } from 'express';
import * as controller from './notifications.controller';
import { authenticate } from '../../middleware/authenticate';

const router = Router();

router.use(authenticate);

// GET /api/v1/notifications - List notifications (cursor pagination)
router.get('/', controller.getNotifications);

// GET /api/v1/notifications/unread-count - Get unread count
router.get('/unread-count', controller.getUnreadCount);

// POST /api/v1/notifications/read-all - Mark all as read
router.post('/read-all', controller.markAllAsRead);

// PATCH /api/v1/notifications/:id/read - Mark single as read
router.patch('/:id/read', controller.markAsRead);

// DELETE /api/v1/notifications/:id - Delete notification
router.delete('/:id', controller.deleteNotification);

// GET /api/v1/notifications/preferences - Get notification preferences
router.get('/preferences', controller.getPreferences);

// PUT /api/v1/notifications/preferences - Update a notification preference
router.put('/preferences', controller.updatePreference);

export default router;
