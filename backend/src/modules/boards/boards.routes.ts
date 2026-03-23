import { Router } from 'express';
import * as controller from './boards.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { requireWorkspaceRole, requireBoardRole } from '../../middleware/checkRole.js';
import { createBoardSchema, updateBoardSchema, idParamSchema } from '../../schemas/index.js';

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/v1/boards/search - Search boards across all workspaces
router.get('/search', controller.searchBoards);

// GET /api/v1/boards/workspace/:workspaceId/crm - Get CRM boards (lazy-init)
router.get('/workspace/:workspaceId/crm', requireWorkspaceRole('VIEWER'), controller.getCrmBoards);

// GET /api/v1/workspaces/:workspaceId/boards - List boards in workspace (VIEWER+)
router.get('/workspace/:workspaceId', controller.getBoardsByWorkspace);

// POST /api/v1/workspaces/:workspaceId/boards - Create board in workspace (EDITOR+)
router.post(
  '/workspace/:workspaceId',
  requireWorkspaceRole('EDITOR'),
  validateBody(createBoardSchema),
  controller.createBoard
);

// GET /api/v1/boards/:id - Get board with columns and groups (VIEWER+)
router.get('/:id', validateParams(idParamSchema), controller.getBoardById);

// PATCH /api/v1/boards/:id - Update board (ADMIN+)
router.patch(
  '/:id',
  validateParams(idParamSchema),
  requireBoardRole('ADMIN'),
  validateBody(updateBoardSchema),
  controller.updateBoard
);

// DELETE /api/v1/boards/:id - Soft delete board (ADMIN+)
router.delete('/:id', validateParams(idParamSchema), requireBoardRole('ADMIN'), controller.deleteBoard);

// POST /api/v1/boards/:id/duplicate - Duplicate board (EDITOR+)
router.post('/:id/duplicate', validateParams(idParamSchema), requireBoardRole('EDITOR'), controller.duplicateBoard);

// POST /api/v1/boards/:id/sync-subitems - Sync subitem values from subitem board (EDITOR+)
router.post('/:id/sync-subitems', validateParams(idParamSchema), requireBoardRole('EDITOR'), controller.syncSubitems);

// POST /api/v1/boards/:id/copy - Copy board to another workspace (VIEWER+ on source, EDITOR+ on target)
router.post('/:id/copy', validateParams(idParamSchema), controller.copyBoardToWorkspace);

// ============================================================================
// TEMPLATES
// ============================================================================

// GET /api/v1/boards/templates/:workspaceId - List templates (user-saved + built-in)
router.get('/templates/:workspaceId', controller.getTemplates);

// POST /api/v1/boards/:id/save-as-template - Save board as template
router.post('/:id/save-as-template', validateParams(idParamSchema), controller.saveAsTemplate);

// POST /api/v1/boards/templates/:workspaceId/create - Create board from user template
router.post('/templates/:workspaceId/create', controller.createFromTemplate);

// POST /api/v1/boards/templates/:workspaceId/create-built-in - Create board from built-in template
router.post('/templates/:workspaceId/create-built-in', controller.createFromBuiltInTemplate);

// DELETE /api/v1/boards/templates/:id - Delete a saved template
router.delete('/templates/:id', controller.deleteTemplate);

export default router;
