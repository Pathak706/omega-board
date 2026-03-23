import { Router, Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types';
import * as webhookService from './webhooks.service';
import { sendSuccess, sendCreated, sendNoContent } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';
import { authenticate } from '../../middleware/authenticate';

const router = Router();
router.use(authenticate);

// GET /api/v1/webhooks/board/:boardId
router.get('/board/:boardId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const webhooks = await webhookService.getWebhooksByBoard(req.params.boardId!, req.user!.userId);
  return sendSuccess(res, webhooks);
}));

// POST /api/v1/webhooks/board/:boardId
router.post('/board/:boardId', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const webhook = await webhookService.createWebhook(req.params.boardId!, req.user!.userId, req.body);
  return sendCreated(res, webhook);
}));

// DELETE /api/v1/webhooks/:id
router.delete('/:id', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  await webhookService.deleteWebhook(req.params.id!, req.user!.userId);
  return sendNoContent(res);
}));

// PATCH /api/v1/webhooks/:id/toggle
router.patch('/:id/toggle', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const webhook = await webhookService.toggleWebhook(req.params.id!, req.user!.userId);
  return sendSuccess(res, webhook);
}));

export default router;
