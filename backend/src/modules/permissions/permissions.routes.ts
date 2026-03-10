// ============================================================================
// PERMISSIONS ROUTES
// ============================================================================

import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { loadWorkspaceMembership, requireWorkspaceAdmin, requireWorkspaceViewer } from '../../middleware/authorization.js';
import * as permissionsController from './permissions.controller.js';

const router = Router();

router.use(authenticate);

// Workspace member routes
router.get('/workspaces/:workspaceId/me/role', loadWorkspaceMembership, permissionsController.getMyWorkspaceRole);
router.get('/workspaces/:workspaceId/users/search', loadWorkspaceMembership, requireWorkspaceAdmin, permissionsController.searchUsersToInvite);
router.get('/workspaces/:workspaceId/members', loadWorkspaceMembership, requireWorkspaceViewer, permissionsController.listWorkspaceMembers);
router.post('/workspaces/:workspaceId/members', loadWorkspaceMembership, requireWorkspaceAdmin, permissionsController.inviteMember);
router.patch('/workspaces/:workspaceId/members/:userId', loadWorkspaceMembership, requireWorkspaceAdmin, permissionsController.updateMemberRole);
router.delete('/workspaces/:workspaceId/members/:userId', loadWorkspaceMembership, requireWorkspaceAdmin, permissionsController.removeMember);

// Board permission routes
router.get('/boards/:boardId/me/role', permissionsController.getMyBoardRole);

export default router;
