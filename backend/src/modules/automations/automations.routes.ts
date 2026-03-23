import { Router } from 'express';
import * as controller from './automations.controller';
import { authenticate } from '../../middleware/authenticate';

const router = Router();

router.use(authenticate);

// GET /api/v1/automations/board/:boardId - List automations for a board
router.get('/board/:boardId', controller.getAutomationsByBoard);

// POST /api/v1/automations/board/:boardId - Create automation on board
router.post('/board/:boardId', controller.createAutomation);

// GET /api/v1/automations/:id - Get single automation with logs
router.get('/:id', controller.getAutomation);

// PATCH /api/v1/automations/:id - Update automation
router.patch('/:id', controller.updateAutomation);

// DELETE /api/v1/automations/:id - Delete automation
router.delete('/:id', controller.deleteAutomation);

// GET /api/v1/automations/:id/logs - Get execution logs
router.get('/:id/logs', controller.getAutomationLogs);

export default router;
