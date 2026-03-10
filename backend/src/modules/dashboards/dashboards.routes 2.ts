import { Router } from 'express';
import * as controller from './dashboards.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireWorkspaceRole } from '../../middleware/checkRole.js';

const router = Router();

// All routes require authentication
router.use(authenticate);

// Dashboard routes
router.get('/workspace/:workspaceId', controller.getDashboardsByWorkspace);
router.get('/workspace/:workspaceId/boards', controller.getAvailableBoards);
router.post('/workspace/:workspaceId', requireWorkspaceRole('EDITOR'), controller.createDashboard);
router.get('/:id', controller.getDashboardById);
router.patch('/:id', controller.updateDashboard);
router.delete('/:id', controller.deleteDashboard);

// Widget routes
router.post('/:dashboardId/widgets', controller.createWidget);
router.patch('/widgets/:widgetId', controller.updateWidget);
router.delete('/widgets/:widgetId', controller.deleteWidget);
router.get('/widgets/:widgetId/data', controller.getWidgetData);

export default router;
