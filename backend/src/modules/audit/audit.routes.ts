import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireSystemAdmin } from '../admin/admin.controller.js';
import * as auditController from './audit.controller.js';

const router = Router();

// All routes require authentication and admin access
router.use(authenticate);
router.use(requireSystemAdmin);

// GET /api/v1/admin/audit - Get audit logs with filters
router.get('/', auditController.getAuditLogs);

// GET /api/v1/admin/audit/actions - Get unique action types
router.get('/actions', auditController.getActionTypes);

// GET /api/v1/admin/audit/entities - Get unique entity types
router.get('/entities', auditController.getEntityTypes);

// GET /api/v1/admin/audit/users - Get all users for filter
router.get('/users', auditController.getAuditUsers);

// GET /api/v1/admin/audit/stats - Get audit statistics
router.get('/stats', auditController.getAuditStats);

export default router;
