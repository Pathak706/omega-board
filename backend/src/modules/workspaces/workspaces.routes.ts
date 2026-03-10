import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import * as workspacesController from './workspaces.controller.js';

const router = Router();

router.use(authenticate);

router.get('/', asyncHandler(workspacesController.getWorkspaces));
router.post('/', asyncHandler(workspacesController.createWorkspace));
router.get('/:id', asyncHandler(workspacesController.getWorkspaceById));
router.patch('/:id', asyncHandler(workspacesController.updateWorkspace));
router.delete('/:id', asyncHandler(workspacesController.deleteWorkspace));
router.post('/:id/members', asyncHandler(workspacesController.addMember));
router.delete('/:id/members/:userId', asyncHandler(workspacesController.removeMember));

export { router as workspacesRouter };
