import { Router } from 'express';
import { z } from 'zod';
import * as controller from './deals.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspaceRole } from '../../middleware/checkRole.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { AppError } from '../../utils/AppError.js';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

// All routes require authentication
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

const DealTypeEnum = z.enum([
  'INVESTMENT',
  'FUNDRAISING',
  'CO_INVESTMENT',
  'SECONDARY',
  'EXIT',
]);

const DealStageEnum = z.enum([
  'SOURCING',
  'SCREENING',
  'DUE_DILIGENCE',
  'IC_REVIEW',
  'TERM_SHEET',
  'NEGOTIATION',
  'CLOSING',
  'CLOSED_WON',
  'CLOSED_LOST',
  'ON_HOLD',
]);

const createDealSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  type: DealTypeEnum,
  stage: DealStageEnum.optional(),
  value: z.number().min(0).optional(),
  probability: z.number().int().min(0).max(100).optional(),
  expectedClose: z.string().optional(),
  description: z.string().optional(),
  instrument: z.string().optional(),
  leadInvestor: z.string().optional(),
  boardSeat: z.boolean().optional(),
  companyId: z.string().min(1).optional(),
  ownerId: z.string().min(1).optional(),
  tags: z.array(z.string()).optional(),
  customFields: z.record(z.unknown()).optional(),
});

const updateDealSchema = z.object({
  name: z.string().min(1).optional(),
  type: DealTypeEnum.optional(),
  value: z.number().min(0).optional(),
  probability: z.number().int().min(0).max(100).optional(),
  expectedClose: z.string().optional(),
  actualClose: z.string().datetime().optional(),
  description: z.string().optional(),
  instrument: z.string().optional(),
  leadInvestor: z.string().optional(),
  boardSeat: z.boolean().optional(),
  companyId: z.string().min(1).optional(),
  ownerId: z.string().min(1).optional(),
  tags: z.array(z.string()).optional(),
  customFields: z.record(z.unknown()).optional(),
  lostReason: z.string().optional(),
});

const updateStageSchema = z.object({
  stage: DealStageEnum,
  notes: z.string().optional(),
});

const linkContactSchema = z.object({
  contactId: z.string().min(1, 'Invalid contact ID'),
  role: z.string().optional(),
});

// ============================================================================
// Workspace-scoped routes
// ============================================================================

// GET /workspace/:workspaceId - List deals
router.get('/workspace/:workspaceId', requireWorkspaceRole('VIEWER'), controller.listDeals);

// GET /workspace/:workspaceId/pipeline - Pipeline view
router.get('/workspace/:workspaceId/pipeline', requireWorkspaceRole('VIEWER'), controller.getDealPipeline);

// GET /workspace/:workspaceId/metrics - Deal metrics
router.get('/workspace/:workspaceId/metrics', requireWorkspaceRole('VIEWER'), controller.getDealMetrics);

// POST /workspace/:workspaceId - Create deal
router.post(
  '/workspace/:workspaceId',
  requireWorkspaceRole('EDITOR'),
  validateBody(createDealSchema),
  controller.createDeal
);

// ============================================================================
// Deal-scoped routes
// ============================================================================

// GET /:id - Get deal by id
router.get('/:id', controller.getDealById);

// GET /:id/history - Stage history
router.get('/:id/history', controller.getDealHistory);

// PATCH /:id - Update deal
router.patch('/:id', validateBody(updateDealSchema), controller.updateDeal);

// PATCH /:id/stage - Update deal stage
router.patch('/:id/stage', validateBody(updateStageSchema), controller.updateDealStage);

// DELETE /:id - Soft delete deal
router.delete('/:id', controller.deleteDeal);

// POST /:id/contacts - Link contact
router.post('/:id/contacts', validateBody(linkContactSchema), controller.linkContact);

// DELETE /:id/contacts/:contactId - Unlink contact
router.delete('/:id/contacts/:contactId', controller.unlinkContact);

export default router;
