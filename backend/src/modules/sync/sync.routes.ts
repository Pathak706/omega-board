import { Router } from 'express';
import * as controller from './sync.controller';
import { syncApiKeyAuth } from '../../middleware/syncAuth.js';

const router = Router();

// All sync routes require API key authentication
router.use(syncApiKeyAuth);

// GET /api/v1/sync/info - Get sync configuration info
router.get('/info', controller.getSyncInfo);

// POST /api/v1/sync/projects - Upsert a single project
router.post('/projects', controller.syncProject);

// GET /api/v1/sync/projects/:omegaId - Get project by Omega ID
router.get('/projects/:omegaId', controller.getProjectByOmegaId);

// POST /api/v1/sync/projects/batch - Batch upsert projects
router.post('/projects/batch', controller.batchSyncProjects);

export default router;
