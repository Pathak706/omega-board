import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '../store/authStore';

const API_URL = import.meta.env.VITE_API_URL || '/api/v1';

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Proactive token refresh - refresh 5 minutes before expiry
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let isRefreshing = false;

function parseJwt(token: string): { exp?: number } | null {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(window.atob(base64));
  } catch {
    return null;
  }
}

function scheduleTokenRefresh(token: string) {
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
  
  const payload = parseJwt(token);
  if (!payload?.exp) return;
  
  const expiresAt = payload.exp * 1000; // Convert to ms
  const now = Date.now();
  // Refresh 5 minutes before expiry, or immediately if less than 5 min left
  const refreshIn = Math.max(0, expiresAt - now - 5 * 60 * 1000);
  
  refreshTimer = setTimeout(async () => {
    if (isRefreshing) return;
    isRefreshing = true;
    try {
      // Try to get refresh token from localStorage as fallback
      const storedRefreshToken = localStorage.getItem('refreshToken');
      const response = await axios.post(
        `${API_URL}/auth/refresh`, 
        storedRefreshToken ? { refreshToken: storedRefreshToken } : {},
        { withCredentials: true }
      );
      const { accessToken } = response.data.data;
      const state = useAuthStore.getState();
      if (state.user) {
        state.setAuth(state.user, accessToken);
        scheduleTokenRefresh(accessToken);
      }
    } catch {
      // Silent fail - the 401 interceptor will handle redirect
    } finally {
      isRefreshing = false;
    }
  }, refreshIn);
}

// Initialize refresh schedule when token is set
const originalSetAuth = useAuthStore.getState().setAuth;
useAuthStore.setState({
  setAuth: (user, accessToken) => {
    originalSetAuth(user, accessToken);
    scheduleTokenRefresh(accessToken);
  },
});

// Schedule refresh for existing token on page load
const existingToken = useAuthStore.getState().accessToken;
if (existingToken) {
  scheduleTokenRefresh(existingToken);
}

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Queue for pending requests during token refresh
let isRefreshingToken = false;
let refreshSubscribers: Array<(token: string) => void> = [];

function subscribeTokenRefresh(cb: (token: string) => void) {
  refreshSubscribers.push(cb);
}

function onTokenRefreshed(token: string) {
  refreshSubscribers.forEach(cb => cb(token));
  refreshSubscribers = [];
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      // If already refreshing, queue this request
      if (isRefreshingToken) {
        return new Promise((resolve) => {
          subscribeTokenRefresh((token: string) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            resolve(api(originalRequest));
          });
        });
      }

      isRefreshingToken = true;

      try {
        // Try to get refresh token from localStorage as fallback
        const storedRefreshToken = localStorage.getItem('refreshToken');
        const response = await axios.post(
          `${API_URL}/auth/refresh`, 
          storedRefreshToken ? { refreshToken: storedRefreshToken } : {},
          { withCredentials: true }
        );
        const { accessToken } = response.data.data;
        
        useAuthStore.getState().setAuth(useAuthStore.getState().user!, accessToken);
        
        // Notify all queued requests
        onTokenRefreshed(accessToken);
        
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch {
        // Clear localStorage on refresh failure
        localStorage.removeItem('refreshToken');
        useAuthStore.getState().logout();
        window.location.href = '/login';
        return Promise.reject(error);
      } finally {
        isRefreshingToken = false;
      }
    }

    return Promise.reject(error);
  }
);

export interface ApiResponse<T> {
  status: 'success' | 'error';
  data?: T;
  message?: string;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
