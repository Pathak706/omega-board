import { prisma } from '../../config/database';
import { AppError } from '../../utils/AppError';

// ============================================================================
// TYPES
// ============================================================================

interface CreateCommentData {
  content: string;
  mentions?: string[];
  parentId?: string;
}

interface CommentWithDetails {
  id: string;
  content: string;
  isEdited: boolean;
  createdAt: Date;
  updatedAt: Date;
  author: {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  };
  mentions: unknown;
  parentId: string | null;
  _count: {
    replies: number;
  };
  reactions: Array<{
    emoji: string;
    count: number;
    users: Array<{ id: string; firstName: string; lastName: string }>;
    hasReacted: boolean;
  }>;
  replies?: CommentWithDetails[];
}

// ============================================================================
// HELPERS
// ============================================================================

async function verifyItemAccess(itemId: string, userId: string, requireEdit = false) {
  const item = await prisma.item.findFirst({
    where: { id: itemId, deletedAt: null },
    include: { board: true },
  });
  if (!item) {
    throw new AppError('Item not found', 404);
  }

  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: item.board.workspaceId } },
  });
  if (!member) {
    throw new AppError('Access denied', 403);
  }
  if (requireEdit && member.role === 'VIEWER') {
    throw new AppError('Viewers cannot add comments', 403);
  }

  return { item, member, boardId: item.boardId };
}

async function verifyCommentAccess(commentId: string, userId: string) {
  const comment = await prisma.comment.findFirst({
    where: { id: commentId, deletedAt: null },
    include: { item: { include: { board: true } } },
  });
  if (!comment) {
    throw new AppError('Comment not found', 404);
  }

  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: comment.item.board.workspaceId } },
  });
  if (!member) {
    throw new AppError('Access denied', 403);
  }

  return { comment, member, boardId: comment.item.boardId };
}

// Aggregate reactions for a comment
async function getReactionsForComment(commentId: string, currentUserId: string) {
  const reactions = await prisma.commentReaction.findMany({
    where: { commentId },
    include: {
      user: {
        select: { id: true, firstName: true, lastName: true },
      },
    },
  });

  // Group by emoji
  const grouped: Record<string, { emoji: string; count: number; users: any[]; hasReacted: boolean }> = {};
  
  for (const reaction of reactions) {
    const emoji = reaction.emoji;
    if (!grouped[emoji]) {
      grouped[emoji] = {
        emoji,
        count: 0,
        users: [],
        hasReacted: false,
      };
    }
    const entry = grouped[emoji]!;
    entry.count++;
    entry.users.push(reaction.user);
    if (reaction.userId === currentUserId) {
      entry.hasReacted = true;
    }
  }

  return Object.values(grouped);
}

// ============================================================================
// CRUD OPERATIONS
// ============================================================================

export async function getCommentsByItem(
  itemId: string,
  userId: string,
  options: { cursor?: string; limit?: number; includeReplies?: boolean } = {}
) {
  const { cursor, limit = 20, includeReplies = true } = options;
  await verifyItemAccess(itemId, userId);

  // Get top-level comments only (parentId is null)
  const whereClause = {
    itemId,
    deletedAt: null,
    parentId: null, // Only top-level comments
  };

  const comments = await prisma.comment.findMany({
    where: whereClause,
    take: limit + 1, // Get one extra to check if there are more
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      content: true,
      isEdited: true,
      mentions: true,
      parentId: true,
      createdAt: true,
      updatedAt: true,
      authorId: true,
      originalAuthorName: true,
      originalAuthorEmail: true,
      author: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
      _count: {
        select: { replies: true },
      },
      ...(includeReplies && {
        replies: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          take: 3, // Load first 3 replies inline
          select: {
            id: true,
            content: true,
            isEdited: true,
            mentions: true,
            parentId: true,
            createdAt: true,
            updatedAt: true,
            authorId: true,
            originalAuthorName: true,
            originalAuthorEmail: true,
            author: {
              select: { id: true, firstName: true, lastName: true, avatarUrl: true },
            },
            _count: {
              select: { replies: true },
            },
          },
        },
      }),
    },
  });

  const hasMore = comments.length > limit;
  const resultComments = hasMore ? comments.slice(0, -1) : comments;
  const nextCursor = hasMore ? resultComments[resultComments.length - 1]?.id : null;

  // Add reactions to comments
  const commentsWithReactions = await Promise.all(
    resultComments.map(async (comment) => {
      const reactions = await getReactionsForComment(comment.id, userId);
      
      // Also add reactions to replies if present
      let repliesWithReactions: any[] = [];
      if ((comment as any).replies) {
        repliesWithReactions = await Promise.all(
          (comment as any).replies.map(async (reply: any) => ({
            ...reply,
            reactions: await getReactionsForComment(reply.id, userId),
          }))
        );
      }

      return {
        ...comment,
        reactions,
        replies: repliesWithReactions,
      };
    })
  );

  const total = await prisma.comment.count({ where: whereClause });

  return {
    comments: commentsWithReactions,
    total,
    hasMore,
    nextCursor,
  };
}

export async function getReplies(
  commentId: string,
  userId: string,
  options: { cursor?: string; limit?: number } = {}
) {
  const { cursor, limit = 10 } = options;
  
  const { comment } = await verifyCommentAccess(commentId, userId);

  const replies = await prisma.comment.findMany({
    where: {
      parentId: commentId,
      deletedAt: null,
    },
    take: limit + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      content: true,
      isEdited: true,
      mentions: true,
      parentId: true,
      createdAt: true,
      updatedAt: true,
      authorId: true,
      originalAuthorName: true,
      originalAuthorEmail: true,
      author: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
      _count: {
        select: { replies: true },
      },
    },
  });

  const hasMore = replies.length > limit;
  const resultReplies = hasMore ? replies.slice(0, -1) : replies;
  const nextCursor = hasMore ? resultReplies[resultReplies.length - 1]?.id : null;

  // Add reactions
  const repliesWithReactions = await Promise.all(
    resultReplies.map(async (reply) => ({
      ...reply,
      reactions: await getReactionsForComment(reply.id, userId),
    }))
  );

  return {
    replies: repliesWithReactions,
    hasMore,
    nextCursor,
  };
}

export async function createComment(
  itemId: string,
  userId: string,
  data: CreateCommentData
) {
  const { boardId } = await verifyItemAccess(itemId, userId, true);

  // If parentId is provided, verify it exists and belongs to same item
  if (data.parentId) {
    const parent = await prisma.comment.findFirst({
      where: { id: data.parentId, itemId, deletedAt: null },
    });
    if (!parent) {
      throw new AppError('Parent comment not found', 404);
    }
  }

  const comment = await prisma.comment.create({
    data: {
      itemId,
      authorId: userId,
      parentId: data.parentId || null,
      content: data.content,
      mentions: data.mentions || [],
    },
    include: {
      author: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
      _count: {
        select: { replies: true },
      },
    },
  });

  return { comment: { ...comment, reactions: [] }, boardId };
}

export async function createReply(
  commentId: string,
  userId: string,
  data: { content: string; mentions?: string[] }
) {
  const { comment: parent, boardId } = await verifyCommentAccess(commentId, userId);

  // Create reply with parent's itemId
  const reply = await prisma.comment.create({
    data: {
      itemId: parent.itemId,
      authorId: userId,
      parentId: commentId,
      content: data.content,
      mentions: data.mentions || [],
    },
    include: {
      author: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
      _count: {
        select: { replies: true },
      },
    },
  });

  return { reply: { ...reply, reactions: [] }, boardId, itemId: parent.itemId };
}

export async function updateComment(
  commentId: string,
  userId: string,
  content: string
) {
  const { comment, member, boardId } = await verifyCommentAccess(commentId, userId);

  // Author or workspace admin/owner can edit
  const isAdmin = member?.role === 'ADMIN' || member?.role === 'OWNER';
  if (comment.authorId !== userId && !isAdmin) {
    throw new AppError('Only the author or admin can edit this comment', 403);
  }

  const updated = await prisma.comment.update({
    where: { id: commentId },
    data: { 
      content,
      isEdited: true,
    },
    include: {
      author: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
      _count: {
        select: { replies: true },
      },
    },
  });

  const reactions = await getReactionsForComment(commentId, userId);

  return { comment: { ...updated, reactions }, boardId };
}

export async function deleteComment(commentId: string, userId: string) {
  const { comment, member, boardId } = await verifyCommentAccess(commentId, userId);

  // Author or workspace admin can delete
  if (comment.authorId !== userId && member?.role !== 'ADMIN' && member?.role !== 'OWNER') {
    throw new AppError('Not authorized to delete this comment', 403);
  }

  // Soft delete comment and all its replies
  await prisma.comment.updateMany({
    where: {
      OR: [
        { id: commentId },
        { parentId: commentId },
      ],
    },
    data: { deletedAt: new Date() },
  });

  return { commentId, boardId, itemId: comment.itemId };
}

// ============================================================================
// REACTIONS
// ============================================================================

export async function addReaction(
  commentId: string,
  userId: string,
  emoji: string = '👍'
) {
  const { boardId } = await verifyCommentAccess(commentId, userId);

  // Check if reaction already exists
  const existing = await prisma.commentReaction.findUnique({
    where: {
      commentId_userId_emoji: { commentId, userId, emoji },
    },
  });

  if (existing) {
    // Remove reaction (toggle off)
    await prisma.commentReaction.delete({
      where: { id: existing.id },
    });
    return { action: 'removed', emoji, commentId, boardId };
  }

  // Add reaction
  await prisma.commentReaction.create({
    data: { commentId, userId, emoji },
  });

  return { action: 'added', emoji, commentId, boardId };
}

export async function getCommentById(commentId: string, userId: string) {
  const { comment: dbComment } = await verifyCommentAccess(commentId, userId);
  
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    include: {
      author: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
      _count: {
        select: { replies: true },
      },
    },
  });

  if (!comment) {
    throw new AppError('Comment not found', 404);
  }

  const reactions = await getReactionsForComment(commentId, userId);

  return { ...comment, reactions };
}
