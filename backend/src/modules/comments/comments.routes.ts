import { Router } from 'express';
import * as controller from './comments.controller';
import { authenticate } from '../../middleware/authenticate';

const router = Router();

router.use(authenticate);

// ============================================================================
// ITEM COMMENTS
// ============================================================================

// GET /api/v1/comments/item/:itemId - List comments for item (cursor pagination)
router.get('/item/:itemId', controller.getCommentsByItem);

// POST /api/v1/comments/item/:itemId - Create comment on item
router.post('/item/:itemId', controller.createComment);

// ============================================================================
// COMMENT OPERATIONS
// ============================================================================

// GET /api/v1/comments/:commentId - Get single comment
router.get('/:commentId', controller.getComment);

// PATCH /api/v1/comments/:commentId - Update comment
router.patch('/:commentId', controller.updateComment);

// DELETE /api/v1/comments/:commentId - Delete comment
router.delete('/:commentId', controller.deleteComment);

// ============================================================================
// REPLIES
// ============================================================================

// GET /api/v1/comments/:commentId/replies - Get replies for a comment
router.get('/:commentId/replies', controller.getReplies);

// POST /api/v1/comments/:commentId/replies - Create reply to a comment
router.post('/:commentId/replies', controller.createReply);

// ============================================================================
// REACTIONS
// ============================================================================

// POST /api/v1/comments/:commentId/reactions - Toggle reaction on comment
router.post('/:commentId/reactions', controller.toggleReaction);

export default router;
