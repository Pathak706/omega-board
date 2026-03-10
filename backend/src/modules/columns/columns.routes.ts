import { Router } from 'express';
import * as controller from './columns.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { requireBoardRole } from '../../middleware/checkRole.js';
import {
  createColumnSchema,
  updateColumnSchema,
  reorderColumnsSchema,
  idParamSchema,
} from '../../schemas/index.js';

const router = Router();

router.use(authenticate);

// ============================================================================
// BOARD-SCOPED ROUTES
// ============================================================================

// GET /api/v1/columns/board/:boardId - List columns in board (VIEWER+)
router.get('/board/:boardId', controller.getColumnsByBoard);

// POST /api/v1/columns/board/:boardId - Create column (EDITOR+)
router.post(
  '/board/:boardId',
  requireBoardRole('EDITOR'),
  validateBody(createColumnSchema),
  controller.createColumn
);

// PUT /api/v1/columns/board/:boardId/reorder - Reorder columns (ADMIN+)
router.put(
  '/board/:boardId/reorder',
  requireBoardRole('ADMIN'),
  validateBody(reorderColumnsSchema),
  controller.reorderColumns
);

// GET /api/v1/columns/board/:boardId/preferences - Get user's column preferences (VIEWER+)
router.get('/board/:boardId/preferences', controller.getBoardColumnPreferences);

// ============================================================================
// COLUMN-SPECIFIC ROUTES
// ============================================================================

// PATCH /api/v1/columns/:id - Update column (ADMIN+)
router.patch(
  '/:id',
  validateParams(idParamSchema),
  requireBoardRole('EDITOR'),
  validateBody(updateColumnSchema),
  controller.updateColumn
);

// DELETE /api/v1/columns/:id - Soft delete column (ADMIN+)
router.delete('/:id', validateParams(idParamSchema), requireBoardRole('EDITOR'), controller.deleteColumn);

// POST /api/v1/columns/:id/restore - Restore soft-deleted column (ADMIN+)
router.post('/:id/restore', validateParams(idParamSchema), requireBoardRole('EDITOR'), controller.restoreColumn);

// PATCH /api/v1/columns/:id/visibility - Hide/show column for current user
router.patch('/:id/visibility', validateParams(idParamSchema), controller.setColumnVisibility);

// PATCH /api/v1/columns/:id/width - Set column width for current user
router.patch('/:id/width', validateParams(idParamSchema), controller.setColumnWidth);

// ============================================================================
// TYPE INFO ROUTES
// ============================================================================

// GET /api/v1/columns/type-info?fromType=TEXT&toType=STATUS - Check type conversion
router.get('/type-info', controller.getTypeChangeInfo);

// GET /api/v1/columns/allowed-changes/:type - Get allowed type conversions
router.get('/allowed-changes/:type', controller.getAllowedTypeChanges);

export default router;
