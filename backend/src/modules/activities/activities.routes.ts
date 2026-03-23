import { Router } from 'express';
import { z } from 'zod';
import * as controller from './activities.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspaceRole } from '../../middleware/checkRole.js';
import { AppError } from '../../utils/AppError.js';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

router.use(authenticate);

// ============================================================================
// Inline Zod validation middleware factory
// ============================================================================

function validateBody(schema: z.ZodSchema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const message = result.error.errors.map((e) => e.message).join(', ');
      throw new AppError(message, 400);
    }
    req.body = result.data;
    next();
  };
}

// ============================================================================
// Zod schemas
// ============================================================================

const ActivityTypeEnum = z.enum([
  'CALL',
  'EMAIL',
  'MEETING',
  'NOTE',
  'TASK',
  'SITE_VISIT',
]);

const ActivityChannelEnum = z.enum(['ONLINE', 'OFFLINE', 'F2F']);

const createActivitySchema = z.object({
  type: ActivityTypeEnum,
  subject: z.string().min(1, 'Subject is required'),
  description: z.string().optional(),
  date: z.string().optional(),
  duration: z.number().int().min(0).optional(),
  outcome: z.string().optional(),
  contactId: z.string().min(1).optional(),
  dealId: z.string().min(1).optional(),
  assignedToId: z.string().min(1).optional(),
  dueDate: z.string().optional(),
  isCompleted: z.boolean().optional(),
  channel: ActivityChannelEnum.optional(),
});

const updateActivitySchema = z.object({
  type: ActivityTypeEnum.optional(),
  subject: z.string().min(1).optional(),
  description: z.string().optional(),
  date: z.string().optional(),
  duration: z.number().int().min(0).optional(),
  outcome: z.string().optional(),
  contactId: z.string().min(1).optional(),
  dealId: z.string().min(1).optional(),
  assignedToId: z.string().min(1).optional(),
  dueDate: z.string().optional(),
  isCompleted: z.boolean().optional(),
  channel: ActivityChannelEnum.optional(),
});

// ============================================================================
// Workspace-scoped routes
// ============================================================================

// GET /workspace/:workspaceId - List activities
router.get('/workspace/:workspaceId', requireWorkspaceRole('VIEWER'), controller.listActivities);

// GET /workspace/:workspaceId/schedule - Upcoming calls/meetings
router.get('/workspace/:workspaceId/schedule', requireWorkspaceRole('VIEWER'), controller.getSchedule);

// GET /workspace/:workspaceId/daily/:date - Daily worklog
router.get('/workspace/:workspaceId/daily/:date', requireWorkspaceRole('VIEWER'), controller.getDailyLog);

// GET /workspace/:workspaceId/metrics - Activity metrics
router.get('/workspace/:workspaceId/metrics', requireWorkspaceRole('VIEWER'), controller.getActivityMetrics);

// POST /workspace/:workspaceId - Create activity
router.post(
  '/workspace/:workspaceId',
  requireWorkspaceRole('EDITOR'),
  validateBody(createActivitySchema),
  controller.createActivity
);

// ============================================================================
// Activity-scoped routes
// ============================================================================

// GET /:id - Get activity by id
router.get('/:id', controller.getActivityById);

// PATCH /:id - Update activity
router.patch('/:id', validateBody(updateActivitySchema), controller.updateActivity);

// PATCH /:id/complete - Toggle complete
router.patch('/:id/complete', controller.toggleComplete);

// DELETE /:id - Soft delete
router.delete('/:id', controller.deleteActivity);

export default router;
