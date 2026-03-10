import { Router } from 'express';
import * as controller from './groups.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { requireBoardRole } from '../../middleware/checkRole.js';
import {
  createGroupSchema,
  updateGroupSchema,
  reorderGroupsSchema,
  idParamSchema,
} from '../../schemas/index.js';

const router = Router();

router.use(authenticate);

// GET /api/v1/boards/:boardId/groups - List groups in board (VIEWER+)
router.get('/board/:boardId', controller.getGroupsByBoard);

// POST /api/v1/boards/:boardId/groups - Create group (EDITOR+)
router.post(
  '/board/:boardId',
  requireBoardRole('EDITOR'),
  validateBody(createGroupSchema),
  controller.createGroup
);

// PUT /api/v1/boards/:boardId/groups/reorder - Reorder groups (EDITOR+)
router.put(
  '/board/:boardId/reorder',
  requireBoardRole('EDITOR'),
  validateBody(reorderGroupsSchema),
  controller.reorderGroups
);

// PATCH /api/v1/groups/:id - Update group (EDITOR+)
router.patch(
  '/:id',
  validateParams(idParamSchema),
  requireBoardRole('EDITOR'),
  validateBody(updateGroupSchema),
  controller.updateGroup
);

// DELETE /api/v1/groups/:id - Delete group (EDITOR+)
router.delete('/:id', validateParams(idParamSchema), requireBoardRole('EDITOR'), controller.deleteGroup);

export default router;
