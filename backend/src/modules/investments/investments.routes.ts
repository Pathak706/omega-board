import { Router } from 'express';
import { z } from 'zod';
import * as controller from './investments.controller.js';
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

const InvestmentStatusEnum = z.enum(['PENDING', 'ACTIVE', 'MATURED', 'CANCELLED']);

const createInvestmentSchema = z.object({
  contactId: z.string().min(1, 'Contact is required'),
  productId: z.string().min(1, 'Product is required'),
  activityId: z.string().min(1).optional(),
  amount: z.number().positive('Amount must be positive'),
  purchaseDate: z.string().min(1, 'Purchase date is required'),
  status: InvestmentStatusEnum.optional(),
  renewalDate: z.string().optional(),
  maturityDate: z.string().optional(),
  notes: z.string().max(5000).optional(),
  reference: z.string().max(200).optional(),
  customFields: z.record(z.unknown()).optional(),
});

const updateInvestmentSchema = createInvestmentSchema.partial();

// Workspace-scoped routes
router.get('/workspace/:workspaceId', requireWorkspaceRole('VIEWER'), controller.listInvestments);
router.get('/workspace/:workspaceId/summary', requireWorkspaceRole('VIEWER'), controller.getInvestmentSummary);
router.post('/workspace/:workspaceId', requireWorkspaceRole('EDITOR'), validateBody(createInvestmentSchema), controller.createInvestment);

// Investment-scoped routes
router.get('/:id', controller.getInvestmentById);
router.patch('/:id', validateBody(updateInvestmentSchema), controller.updateInvestment);
router.delete('/:id', controller.deleteInvestment);

export default router;
