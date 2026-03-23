import { Router } from 'express';
import { z } from 'zod';
import * as controller from './service-tasks.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspaceRole } from '../../middleware/checkRole.js';
import { AppError } from '../../utils/AppError.js';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

router.use(authenticate);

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

const ServiceTaskTypeEnum = z.enum(['PORTFOLIO_REVIEW', 'GOAL_TRACKING', 'GAP_ANALYSIS', 'CASH_FLOW_REVIEW', 'GENERAL']);
const ServiceTaskStatusEnum = z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE']);
const PriorityEnum = z.enum(['LOW', 'MEDIUM', 'HIGH']);
const RecurrenceFrequencyEnum = z.enum(['WEEKLY', 'MONTHLY', 'QUARTERLY', 'ANNUALLY']);

const createServiceTaskSchema = z.object({
  contactId: z.string().min(1, 'Contact is required'),
  type: ServiceTaskTypeEnum.optional(),
  priority: PriorityEnum.optional(),
  title: z.string().min(1, 'Title is required').max(200),
  description: z.string().max(5000).optional(),
  dueDate: z.string().min(1, 'Due date is required'),
  isRecurring: z.boolean().optional(),
  recurrenceFrequency: RecurrenceFrequencyEnum.optional(),
  assignedToId: z.string().min(1).optional(),
});

const updateServiceTaskSchema = z.object({
  contactId: z.string().min(1).optional(),
  type: ServiceTaskTypeEnum.optional(),
  status: ServiceTaskStatusEnum.optional(),
  priority: PriorityEnum.optional(),
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(5000).optional(),
  dueDate: z.string().optional(),
  isRecurring: z.boolean().optional(),
  recurrenceFrequency: RecurrenceFrequencyEnum.optional(),
  assignedToId: z.string().min(1).optional(),
});

// Workspace-scoped routes
router.get('/workspace/:workspaceId', requireWorkspaceRole('VIEWER'), controller.listServiceTasks);
router.get('/workspace/:workspaceId/overdue', requireWorkspaceRole('VIEWER'), controller.listOverdueTasks);
router.post('/workspace/:workspaceId', requireWorkspaceRole('EDITOR'), validateBody(createServiceTaskSchema), controller.createServiceTask);

// Task-scoped routes
router.get('/:id', controller.getServiceTaskById);
router.patch('/:id', validateBody(updateServiceTaskSchema), controller.updateServiceTask);
router.patch('/:id/complete', controller.completeServiceTask);
router.delete('/:id', controller.deleteServiceTask);

export default router;
