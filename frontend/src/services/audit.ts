import { api } from './api';

export interface AuditUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl?: string | null;
}

export interface AuditLog {
  id: string;
  boardId: string;
  itemId?: string | null;
  userId: string;
  action: string;
  entity: string;
  changes: Record<string, unknown>;
  createdAt: string;
  user: AuditUser;
  board: { id: string; name: string };
  item?: { id: string; name: string } | null;
}

export interface AuditLogFilters {
  userId?: string;
  action?: string;
  entity?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface AuditLogsResponse {
  logs: AuditLog[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const auditApi = {
  // Get audit logs with filters
  getLogs: (filters: AuditLogFilters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== '') {
        params.append(key, String(value));
      }
    });
    return api.get<AuditLogsResponse>(`/admin/audit?${params.toString()}`);
  },

  // Get unique action types for filter
  getActions: () => api.get<{ actions: string[] }>('/admin/audit/actions'),

  // Get unique entity types for filter
  getEntities: () => api.get<{ entities: string[] }>('/admin/audit/entities'),

  // Get users for filter dropdown
  getUsers: () => api.get<{ users: AuditUser[] }>('/admin/audit/users'),

  // Get audit statistics
  getStats: () => api.get<{ stats: { totalLogs: number; todayLogs: number; weekLogs: number } }>('/admin/audit/stats'),
};
