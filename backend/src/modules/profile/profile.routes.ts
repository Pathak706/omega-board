// ============================================================================
// PROFILE ROUTES
// ============================================================================

import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import * as profileController from './profile.controller.js';

const router = Router();

// All routes require authentication
router.use(authenticate);

// Profile routes
router.get('/', profileController.getProfile);
router.put('/', profileController.updateProfile);
router.post('/change-password', profileController.changePassword);

// Session management routes
router.get('/sessions', profileController.getSessions);
router.delete('/sessions', profileController.revokeAllSessions);
router.delete('/sessions/:sessionId', profileController.revokeSession);

export default router;
