// ============================================================================
// BOARD VIEWS ROUTES
// ============================================================================

import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import * as viewsController from './views.controller';

const router = Router();

// All routes require authentication
router.use(authenticate);

// ============================================================================
// VIEW CRUD
// ============================================================================

// GET /api/v1/views/board/:boardId - Get all views for a board
router.get('/board/:boardId', viewsController.getViews);

// GET /api/v1/views/board/:boardId/default - Get default view for a board
router.get('/board/:boardId/default', viewsController.getDefaultView);

// POST /api/v1/views/board/:boardId - Create a new view
router.post('/board/:boardId', viewsController.createView);

// GET /api/v1/views/:viewId - Get a specific view
router.get('/:viewId', viewsController.getView);

// PATCH /api/v1/views/:viewId - Update a view
router.patch('/:viewId', viewsController.updateView);

// DELETE /api/v1/views/:viewId - Delete a view
router.delete('/:viewId', viewsController.deleteView);

// POST /api/v1/views/:viewId/duplicate - Duplicate a view
router.post('/:viewId/duplicate', viewsController.duplicateView);

// PUT /api/v1/views/board/:boardId/:viewId/default - Set default view
router.put('/board/:boardId/:viewId/default', viewsController.setDefaultView);

// ============================================================================
// FILTERED ITEMS QUERY
// ============================================================================

// GET /api/v1/views/board/:boardId/items - Query items with filters (simple queries via query params)
router.get('/board/:boardId/items', viewsController.queryItems);

// POST /api/v1/views/board/:boardId/items - Query items with filters (complex queries via body)
router.post('/board/:boardId/items', viewsController.queryItems);

export default router;
