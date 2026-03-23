import { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types';
import * as commentService from './comments.service';
import * as notificationService from '../notifications/notifications.service';
import { sendSuccess, sendCreated, sendNoContent } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';
import { boardEvents } from '../../websocket/socket';
import { prisma } from '../../config/database';

// Get comments for an item with cursor-based pagination
export const getCommentsByItem = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { itemId } = req.params;
    const userId = req.user!.userId;
    const cursor = req.query.cursor as string | undefined;
    const limit = Number(req.query.limit) || 20;

    const result = await commentService.getCommentsByItem(itemId!, userId, {
      cursor,
      limit,
      includeReplies: true,
    });

    return sendSuccess(res, result);
  }
);

// Get replies for a comment
export const getReplies = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { commentId } = req.params;
    const userId = req.user!.userId;
    const cursor = req.query.cursor as string | undefined;
    const limit = Number(req.query.limit) || 10;

    const result = await commentService.getReplies(commentId!, userId, {
      cursor,
      limit,
    });

    return sendSuccess(res, result);
  }
);

// Create a new comment on an item
export const createComment = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { itemId } = req.params;
    const userId = req.user!.userId;

    const { comment, boardId } = await commentService.createComment(
      itemId!,
      userId,
      req.body
    );

    // Emit WebSocket event
    boardEvents.commentCreated(boardId, itemId!, comment, userId);

    // Fire-and-forget notifications
    const actorName = `${comment.author.firstName} ${comment.author.lastName}`;
    const item = await prisma.item.findUnique({
      where: { id: itemId! },
      select: { name: true, assignees: { select: { userId: true } } },
    });
    if (item) {
      // Notify @mentions
      const mentions = (req.body.mentions || []) as string[];
      for (const mentionedId of mentions) {
        notificationService.notifyMention(mentionedId, userId, itemId!, boardId, item.name, actorName);
      }
      // Notify assignees about new comment on their item
      const assigneeIds = item.assignees.map((a) => a.userId).filter((id) => !mentions.includes(id));
      notificationService.notifyCommentOnItem(assigneeIds, userId, itemId!, boardId, comment.id, item.name, actorName);
    }

    return sendCreated(res, { comment });
  }
);

// Create a reply to a comment
export const createReply = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { commentId } = req.params;
    const userId = req.user!.userId;

    const { reply, boardId, itemId } = await commentService.createReply(
      commentId!,
      userId,
      req.body
    );

    // Emit WebSocket event
    boardEvents.commentCreated(boardId, itemId, reply, userId);

    // Notify parent comment author about the reply
    const parentComment = await prisma.comment.findUnique({ where: { id: commentId! }, select: { authorId: true } });
    if (parentComment) {
      const item = await prisma.item.findUnique({ where: { id: itemId }, select: { name: true } });
      const actorName = `${reply.author.firstName} ${reply.author.lastName}`;
      notificationService.notifyCommentReply(
        parentComment.authorId, userId, itemId, boardId, reply.id,
        item?.name || 'item', actorName
      );
    }

    return sendCreated(res, { comment: reply });
  }
);

// Update a comment
export const updateComment = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { commentId } = req.params;
    const userId = req.user!.userId;
    const { content } = req.body;

    const { comment, boardId } = await commentService.updateComment(
      commentId!,
      userId,
      content
    );

    return sendSuccess(res, { comment });
  }
);

// Delete a comment
export const deleteComment = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { commentId } = req.params;
    const userId = req.user!.userId;

    const { commentId: deletedId, boardId, itemId } = await commentService.deleteComment(
      commentId!,
      userId
    );

    // Emit WebSocket event
    boardEvents.commentDeleted(boardId, itemId, deletedId, userId);

    return sendNoContent(res);
  }
);

// Toggle reaction on a comment
export const toggleReaction = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { commentId } = req.params;
    const userId = req.user!.userId;
    const { emoji } = req.body;

    const result = await commentService.addReaction(commentId!, userId, emoji || '👍');

    return sendSuccess(res, result);
  }
);

// Get a single comment by ID
export const getComment = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { commentId } = req.params;
    const userId = req.user!.userId;

    const comment = await commentService.getCommentById(commentId!, userId);

    return sendSuccess(res, { comment });
  }
);
