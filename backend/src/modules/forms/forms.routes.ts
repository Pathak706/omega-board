import { Router } from 'express';
import * as controller from './forms.controller';
import { authenticate } from '../../middleware/authenticate';

const router = Router();

// ============================================================================
// PUBLIC ROUTES (No auth — these serve the form to external users)
// ============================================================================

// GET /api/v1/forms/public/:slug - Get public form definition
router.get('/public/:slug', controller.getPublicForm);

// POST /api/v1/forms/public/:slug/submit - Submit form response
router.post('/public/:slug/submit', controller.submitForm);

// ============================================================================
// ADMIN ROUTES (Authenticated)
// ============================================================================

router.use(authenticate);

// GET /api/v1/forms/workspace/:workspaceId - List forms in workspace
router.get('/workspace/:workspaceId', controller.getFormsByWorkspace);

// GET /api/v1/forms/board/:boardId - List forms for a board
router.get('/board/:boardId', controller.getFormsByBoard);

// POST /api/v1/forms/board/:boardId - Create form for a board
router.post('/board/:boardId', controller.createForm);

// GET /api/v1/forms/:id - Get form with board details
router.get('/:id', controller.getFormById);

// PATCH /api/v1/forms/:id - Update form
router.patch('/:id', controller.updateForm);

// DELETE /api/v1/forms/:id - Delete form
router.delete('/:id', controller.deleteForm);

// GET /api/v1/forms/:id/submissions - List submissions
router.get('/:id/submissions', controller.getSubmissions);

export default router;
