import { api } from './api';

export interface Notification {
  id: string;
  userId: string;
  actorId: string | null;
  type: string;
  title: string;
  body: string | null;
  boardId: string | null;
  itemId: string | null;
  commentId: string | null;
  isRead: boolean;
  readAt: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  actor: {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  } | null;
}

export const notificationsApi = {
  async getNotifications(params?: { cursor?: string; limit?: number; unread?: boolean }) {
    const { data } = await api.get('/notifications', { params });
    return data.data as {
      notifications: Notification[];
      nextCursor: string | null;
      hasMore: boolean;
    };
  },

  async getUnreadCount() {
    const { data } = await api.get('/notifications/unread-count');
    return data.data as { count: number };
  },

  async markAsRead(id: string) {
    await api.patch(`/notifications/${id}/read`);
  },

  async markAllAsRead() {
    await api.post('/notifications/read-all');
  },

  async deleteNotification(id: string) {
    await api.delete(`/notifications/${id}`);
  },
};
