import { prisma } from '../../config/database';
import { NotificationType, Prisma } from '@prisma/client';
import { emitToUser } from '../../websocket/socket';

type JsonValue = Prisma.InputJsonValue;

// ============================================================================
// QUERY
// ============================================================================

export async function getNotifications(
  userId: string,
  options: { cursor?: string; limit?: number; unreadOnly?: boolean }
) {
  const { cursor, limit = 30, unreadOnly = false } = options;

  const where: Prisma.NotificationWhereInput = {
    userId,
    ...(unreadOnly && { isRead: false }),
  };

  const notifications = await prisma.notification.findMany({
    where,
    take: limit + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    orderBy: { createdAt: 'desc' },
    include: {
      actor: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
    },
  });

  const hasMore = notifications.length > limit;
  if (hasMore) notifications.pop();

  return {
    notifications,
    nextCursor: hasMore ? notifications[notifications.length - 1]?.id : null,
    hasMore,
  };
}

export async function getUnreadCount(userId: string): Promise<number> {
  return prisma.notification.count({
    where: { userId, isRead: false },
  });
}

// ============================================================================
// MUTATIONS
// ============================================================================

export async function markAsRead(userId: string, notificationId: string) {
  return prisma.notification.updateMany({
    where: { id: notificationId, userId },
    data: { isRead: true, readAt: new Date() },
  });
}

export async function markAllAsRead(userId: string) {
  return prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
}

export async function deleteNotification(userId: string, notificationId: string) {
  return prisma.notification.deleteMany({
    where: { id: notificationId, userId },
  });
}

// ============================================================================
// PREFERENCES
// ============================================================================

export async function getPreferences(userId: string) {
  return prisma.notificationPreference.findMany({
    where: { userId },
  });
}

export async function updatePreference(
  userId: string,
  type: NotificationType,
  data: { inApp?: boolean; email?: boolean }
) {
  return prisma.notificationPreference.upsert({
    where: { userId_type: { userId, type } },
    create: { userId, type, ...data },
    update: data,
  });
}

// ============================================================================
// CREATE & DISPATCH (called from other services)
// ============================================================================

interface CreateNotificationInput {
  userId: string;       // recipient
  actorId?: string;     // who triggered it
  type: NotificationType;
  title: string;
  body?: string;
  boardId?: string;
  itemId?: string;
  commentId?: string;
  metadata?: Record<string, unknown>;
}

export async function createNotification(input: CreateNotificationInput) {
  // Don't notify yourself
  if (input.actorId && input.actorId === input.userId) return null;

  // Check user preference (default: in-app enabled)
  const pref = await prisma.notificationPreference.findUnique({
    where: { userId_type: { userId: input.userId, type: input.type } },
  });
  if (pref && !pref.inApp) return null;

  const notification = await prisma.notification.create({
    data: {
      userId: input.userId,
      actorId: input.actorId || null,
      type: input.type,
      title: input.title,
      body: input.body || null,
      boardId: input.boardId || null,
      itemId: input.itemId || null,
      commentId: input.commentId || null,
      metadata: (input.metadata || {}) as JsonValue,
    },
    include: {
      actor: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
    },
  });

  // Push via WebSocket
  emitToUser(input.userId, 'notification:new', notification);

  return notification;
}

/**
 * Bulk-create notifications for multiple recipients.
 * Skips the actor and respects preferences.
 */
export async function notifyMany(
  recipientIds: string[],
  params: Omit<CreateNotificationInput, 'userId'>
) {
  const unique = [...new Set(recipientIds)].filter((id) => id !== params.actorId);
  await Promise.allSettled(
    unique.map((userId) => createNotification({ ...params, userId }))
  );
}

// ============================================================================
// CONVENIENCE: Specific notification types
// ============================================================================

export async function notifyMention(
  mentionedUserId: string,
  actorId: string,
  itemId: string,
  boardId: string,
  itemName: string,
  actorName: string
) {
  return createNotification({
    userId: mentionedUserId,
    actorId,
    type: 'MENTION',
    title: `${actorName} mentioned you`,
    body: `In "${itemName}"`,
    boardId,
    itemId,
  });
}

export async function notifyAssignment(
  assigneeId: string,
  actorId: string,
  itemId: string,
  boardId: string,
  itemName: string,
  actorName: string
) {
  return createNotification({
    userId: assigneeId,
    actorId,
    type: 'ASSIGNMENT',
    title: `${actorName} assigned you`,
    body: `To "${itemName}"`,
    boardId,
    itemId,
  });
}

export async function notifyStatusChange(
  assigneeIds: string[],
  actorId: string,
  itemId: string,
  boardId: string,
  itemName: string,
  actorName: string,
  oldStatus: string,
  newStatus: string
) {
  return notifyMany(assigneeIds, {
    actorId,
    type: 'STATUS_CHANGE',
    title: `Status changed to "${newStatus}"`,
    body: `"${itemName}" moved from "${oldStatus}"`,
    boardId,
    itemId,
    metadata: { oldStatus, newStatus },
  });
}

export async function notifyCommentReply(
  parentAuthorId: string,
  actorId: string,
  itemId: string,
  boardId: string,
  commentId: string,
  itemName: string,
  actorName: string
) {
  return createNotification({
    userId: parentAuthorId,
    actorId,
    type: 'COMMENT_REPLY',
    title: `${actorName} replied to your comment`,
    body: `On "${itemName}"`,
    boardId,
    itemId,
    commentId,
  });
}

export async function notifyCommentOnItem(
  assigneeIds: string[],
  actorId: string,
  itemId: string,
  boardId: string,
  commentId: string,
  itemName: string,
  actorName: string
) {
  return notifyMany(assigneeIds, {
    actorId,
    type: 'COMMENT_ON_ITEM',
    title: `${actorName} commented`,
    body: `On "${itemName}"`,
    boardId,
    itemId,
    commentId,
  });
}
