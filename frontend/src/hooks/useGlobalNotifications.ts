import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '../store/authStore';
import { useNotificationStore } from '../stores/notificationStore';
import toast from 'react-hot-toast';

const WS_URL = import.meta.env.VITE_WS_URL || window.location.origin;

/**
 * Global WebSocket connection for receiving real-time notifications.
 * Mounted once in MainLayout so it persists across page navigations.
 */
export function useGlobalNotifications() {
  const socketRef = useRef<Socket | null>(null);
  const accessToken = useAuthStore((s) => s.accessToken);
  const addNotification = useNotificationStore((s) => s.addNotification);
  const fetchUnreadCount = useNotificationStore((s) => s.fetchUnreadCount);

  useEffect(() => {
    if (!accessToken) return;

    // Don't reconnect if already connected
    if (socketRef.current?.connected) return;

    const socket = io(WS_URL, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 2000,
      reconnectionAttempts: 10,
    });

    socket.on('connect', () => {
      // Refresh count on reconnect
      fetchUnreadCount();
    });

    socket.on('notification:new', (data: any) => {
      addNotification(data);
      // Show a toast for the notification
      toast(data.title, {
        icon: '🔔',
        duration: 4000,
        position: 'bottom-right',
        style: {
          background: '#1f2937',
          color: '#fff',
          fontSize: '14px',
        },
      });
    });

    socketRef.current = socket;

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [accessToken, addNotification, fetchUnreadCount]);
}
