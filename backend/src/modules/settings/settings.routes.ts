// ============================================================================
// WORKSPACE SETTINGS ROUTES
// ============================================================================

import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import * as settingsController from './settings.controller.js';

const router = Router();

// All routes require authentication
router.use(authenticate);

// Workspace settings routes
router.get('/:workspaceId/settings', settingsController.getWorkspaceSettings);
router.put('/:workspaceId/settings', settingsController.updateWorkspaceSettings);
router.delete('/:workspaceId', settingsController.deleteWorkspace);
router.post('/:workspaceId/transfer-ownership', settingsController.transferOwnership);

export default router;
