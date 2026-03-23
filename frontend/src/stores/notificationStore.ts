import { create } from 'zustand';
import { notificationsApi, Notification } from '../services/notifications';

interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  hasMore: boolean;
  nextCursor: string | null;
  isLoading: boolean;
  isOpen: boolean;

  // Actions
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  fetchNotifications: (reset?: boolean) => Promise<void>;
  fetchUnreadCount: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  addNotification: (notification: Notification) => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  hasMore: false,
  nextCursor: null,
  isLoading: false,
  isOpen: false,

  setOpen: (open) => set({ isOpen: open }),
  toggleOpen: () => set((s) => ({ isOpen: !s.isOpen })),

  fetchNotifications: async (reset = false) => {
    const state = get();
    if (state.isLoading) return;
    set({ isLoading: true });

    try {
      const cursor = reset ? undefined : state.nextCursor ?? undefined;
      const result = await notificationsApi.getNotifications({ cursor, limit: 20 });
      set({
        notifications: reset
          ? result.notifications
          : [...state.notifications, ...result.notifications],
        nextCursor: result.nextCursor,
        hasMore: result.hasMore,
      });
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  fetchUnreadCount: async () => {
    try {
      const { count } = await notificationsApi.getUnreadCount();
      set({ unreadCount: count });
    } catch {
      // silent
    }
  },

  markAsRead: async (id) => {
    try {
      await notificationsApi.markAsRead(id);
      set((s) => ({
        notifications: s.notifications.map((n) =>
          n.id === id ? { ...n, isRead: true } : n
        ),
        unreadCount: Math.max(0, s.unreadCount - 1),
      }));
    } catch {
      // silent
    }
  },

  markAllAsRead: async () => {
    try {
      await notificationsApi.markAllAsRead();
      set((s) => ({
        notifications: s.notifications.map((n) => ({ ...n, isRead: true })),
        unreadCount: 0,
      }));
    } catch {
      // silent
    }
  },

  deleteNotification: async (id) => {
    try {
      await notificationsApi.deleteNotification(id);
      set((s) => ({
        notifications: s.notifications.filter((n) => n.id !== id),
        unreadCount: s.notifications.find((n) => n.id === id && !n.isRead)
          ? Math.max(0, s.unreadCount - 1)
          : s.unreadCount,
      }));
    } catch {
      // silent
    }
  },

  addNotification: (notification) => {
    set((s) => ({
      notifications: [notification, ...s.notifications],
      unreadCount: s.unreadCount + 1,
    }));
  },
}));
