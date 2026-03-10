import { useEffect, useRef } from 'react';
import { useAuthStore } from '../store/authStore';
import { api } from '../services/api';

const REFRESH_INTERVAL = 10 * 60 * 1000; // Refresh every 10 minutes for better session stability
const ACTIVITY_EVENTS = ['mousedown', 'keydown', 'scroll', 'touchstart'];

/**
 * Hook to proactively refresh the access token while user is active
 * This prevents getting logged out while actively working
 */
export function useTokenRefresh() {
  const { isAuthenticated, user, setAuth } = useAuthStore();
  const lastActivityRef = useRef(Date.now());
  const refreshTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;

    // Track user activity
    const updateActivity = () => {
      lastActivityRef.current = Date.now();
    };

    ACTIVITY_EVENTS.forEach(event => {
      window.addEventListener(event, updateActivity, { passive: true });
    });

    // Proactive token refresh
    const refreshToken = async () => {
      // Only refresh if user was active in the last 5 minutes
      const inactiveTime = Date.now() - lastActivityRef.current;
      if (inactiveTime > 5 * 60 * 1000) {
        console.log('[TokenRefresh] User inactive, skipping refresh');
        return;
      }

      try {
        const response = await api.post('/auth/refresh');
        const { accessToken } = response.data.data;
        if (user && accessToken) {
          setAuth(user, accessToken);
          console.log('[TokenRefresh] Token refreshed proactively');
        }
      } catch (error) {
        console.error('[TokenRefresh] Failed to refresh token:', error);
      }
    };

    // Set up refresh interval
    refreshTimerRef.current = setInterval(refreshToken, REFRESH_INTERVAL);

    // Also refresh immediately if token might be stale (page reload after long time)
    const storedTime = localStorage.getItem('auth-last-refresh');
    if (storedTime) {
      const timeSinceRefresh = Date.now() - parseInt(storedTime, 10);
      if (timeSinceRefresh > REFRESH_INTERVAL) {
        refreshToken();
      }
    }
    localStorage.setItem('auth-last-refresh', Date.now().toString());

    return () => {
      ACTIVITY_EVENTS.forEach(event => {
        window.removeEventListener(event, updateActivity);
      });
      if (refreshTimerRef.current) {
        clearInterval(refreshTimerRef.current);
      }
    };
  }, [isAuthenticated, user, setAuth]);
}
