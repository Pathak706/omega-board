import { api, ApiResponse } from './api';

export type ActivityType = 'CALL' | 'EMAIL' | 'MEETING' | 'NOTE' | 'TASK' | 'SITE_VISIT';
export type ActivityChannel = 'ONLINE' | 'OFFLINE' | 'F2F';

export interface Activity {
  id: string;
  type: ActivityType;
  subject: string;
  description: string | null;
  date: string;
  duration: number | null;
  outcome: string | null;
  channel: ActivityChannel | null;
  isCompleted: boolean;
  dueDate: string | null;
  contactId: string | null;
  contact?: { id: string; firstName: string; lastName: string; email: string | null };
  dealId: string | null;
  deal?: { id: string; name: string };
  createdById: string;
  createdBy?: { id: string; firstName: string; lastName: string };
  assignedToId: string | null;
  assignedTo?: { id: string; firstName: string; lastName: string };
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityFilters {
  type?: ActivityType;
  dateFrom?: string;
  dateTo?: string;
  contactId?: string;
  dealId?: string;
  isCompleted?: string;
  assignedToId?: string;
  page?: number;
  limit?: number;
}

export interface CreateActivityInput {
  type: ActivityType;
  subject: string;
  description?: string;
  date?: string;
  duration?: number;
  outcome?: string;
  contactId?: string;
  dealId?: string;
  assignedToId?: string;
  dueDate?: string;
  isCompleted?: boolean;
  channel?: ActivityChannel;
}

export interface ActivityMetrics {
  byType: Array<{ type: string; count: number }>;
  completed: number;
  pending: number;
  todayCount: number;
}

export interface ReferralContact {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  source: string;
  createdAt: string;
  company?: { id: string; name: string } | null;
  referredBy?: { id: string; firstName: string; lastName: string; phone: string | null; email: string | null } | null;
}

export const activitiesApi = {
  list: async (workspaceId: string, filters?: ActivityFilters): Promise<ApiResponse<any>> => {
    const params = new URLSearchParams();
    if (filters?.type) params.append('type', filters.type);
    if (filters?.dateFrom) params.append('dateFrom', filters.dateFrom);
    if (filters?.dateTo) params.append('dateTo', filters.dateTo);
    if (filters?.contactId) params.append('contactId', filters.contactId);
    if (filters?.dealId) params.append('dealId', filters.dealId);
    if (filters?.isCompleted !== undefined) params.append('isCompleted', filters.isCompleted);
    if (filters?.assignedToId) params.append('assignedToId', filters.assignedToId);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));
    const query = params.toString();
    const response = await api.get(`/activities/workspace/${workspaceId}${query ? `?${query}` : ''}`);
    return response.data;
  },

  schedule: async (workspaceId: string): Promise<ApiResponse<Activity[]>> => {
    const response = await api.get(`/activities/workspace/${workspaceId}/schedule`);
    return response.data;
  },

  dailyLog: async (workspaceId: string, date: string): Promise<ApiResponse<Activity[]>> => {
    const response = await api.get(`/activities/workspace/${workspaceId}/daily/${date}`);
    return response.data;
  },

  metrics: async (workspaceId: string): Promise<ApiResponse<ActivityMetrics>> => {
    const response = await api.get(`/activities/workspace/${workspaceId}/metrics`);
    return response.data;
  },

  get: async (id: string): Promise<ApiResponse<Activity>> => {
    const response = await api.get(`/activities/${id}`);
    return response.data;
  },

  create: async (workspaceId: string, data: CreateActivityInput): Promise<ApiResponse<Activity>> => {
    const response = await api.post(`/activities/workspace/${workspaceId}`, data);
    return response.data;
  },

  update: async (id: string, data: Partial<CreateActivityInput>): Promise<ApiResponse<Activity>> => {
    const response = await api.patch(`/activities/${id}`, data);
    return response.data;
  },

  toggleComplete: async (id: string): Promise<ApiResponse<Activity>> => {
    const response = await api.patch(`/activities/${id}/complete`);
    return response.data;
  },

  delete: async (id: string): Promise<ApiResponse<void>> => {
    const response = await api.delete(`/activities/${id}`);
    return response.data;
  },
};

export const referralsApi = {
  list: async (workspaceId: string): Promise<ApiResponse<ReferralContact[]>> => {
    const response = await api.get(`/contacts/workspace/${workspaceId}/referrals`);
    return response.data;
  },
};
