// ============================================================================
// ADMIN ROUTES
// ============================================================================

import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import * as adminController from './admin.controller.js';

const router = Router();

// All admin routes require authentication and system admin access
router.use(authenticate);
router.use(adminController.requireSystemAdmin);

// User management
router.get('/users/search', adminController.searchUsers);
router.get('/users', adminController.listAllUsers);
router.post('/users', adminController.createUser);
router.put('/users/:userId', adminController.updateUser);
router.delete('/users/:userId', adminController.deleteUser);

// Workspace assignment
router.get('/workspaces', adminController.listAllWorkspaces);
router.post('/users/:userId/workspaces/:workspaceId', adminController.addUserToWorkspace);
router.delete('/users/:userId/workspaces/:workspaceId', adminController.removeUserFromWorkspace);
router.post('/users/:userId/grant-all-access', adminController.grantAllWorkspacesAccess);
router.post('/users/:userId/toggle-admin', adminController.toggleAdminStatus);

// Team member creation (user + workspace assignment in one step)
router.post('/team-members', adminController.createTeamMember);

// Invite management
router.get('/invites', adminController.listInvites);
router.post('/invites', adminController.createInvite);
router.delete('/invites/:inviteId', adminController.deleteInvite);
router.post('/invites/:inviteId/resend', adminController.resendInvite);

export default router;
