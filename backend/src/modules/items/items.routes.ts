import { Router } from 'express';
import * as controller from './items.controller';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { requireBoardRole } from '../../middleware/checkRole.js';
import {
  createItemSchema,
  updateItemSchema,
  updateItemValueSchema,
  batchUpdateValuesSchema,
  moveItemSchema,
  itemFiltersSchema,
  idParamSchema,
} from '../../schemas/index.js';

const router = Router();

router.use(authenticate);

// GET /api/v1/boards/:boardId/items - List items in board with pagination/filtering (VIEWER+)
router.get(
  '/board/:boardId',
  validateQuery(itemFiltersSchema),
  controller.getItemsByBoard
);

// POST /api/v1/boards/:boardId/items - Create item (EDITOR+)
router.post(
  '/board/:boardId',
  requireBoardRole('EDITOR'),
  validateBody(createItemSchema),
  controller.createItem
);

// GET /api/v1/items/:id - Get item with details (VIEWER+)
router.get('/:id', validateParams(idParamSchema), controller.getItemById);

// PATCH /api/v1/items/:id - Update item (EDITOR+)
router.patch(
  '/:id',
  validateParams(idParamSchema),
  requireBoardRole('EDITOR'),
  validateBody(updateItemSchema),
  controller.updateItem
);

// DELETE /api/v1/items/:id - Soft delete item (EDITOR+)
router.delete('/:id', validateParams(idParamSchema), requireBoardRole('EDITOR'), controller.deleteItem);

// PUT /api/v1/items/:id/values/:columnId - Update single column value (EDITOR+)
router.put(
  '/:id/values/:columnId',
  requireBoardRole('EDITOR'),
  validateBody(updateItemValueSchema),
  controller.updateItemValue
);

// PUT /api/v1/items/:id/values - Batch update column values (EDITOR+)
router.put(
  '/:id/values',
  validateParams(idParamSchema),
  requireBoardRole('EDITOR'),
  validateBody(batchUpdateValuesSchema),
  controller.batchUpdateItemValues
);

// PUT /api/v1/items/:id/move - Move item to different group/position (EDITOR+)
router.put(
  '/:id/move',
  validateParams(idParamSchema),
  requireBoardRole('EDITOR'),
  validateBody(moveItemSchema),
  controller.moveItem
);

// PATCH /api/v1/items/:id/move - Alternative for drag-and-drop (EDITOR+)
router.patch(
  '/:id/move',
  validateParams(idParamSchema),
  requireBoardRole('EDITOR'),
  validateBody(moveItemSchema),
  controller.moveItem
);

// PATCH /api/v1/items/reorder - Reorder multiple items at once (EDITOR+)
router.patch('/reorder', requireBoardRole('EDITOR'), controller.reorderItems);

export default router;
