import { api, ApiResponse } from './api';

export type ServiceTaskType = 'PORTFOLIO_REVIEW' | 'GOAL_TRACKING' | 'GAP_ANALYSIS' | 'CASH_FLOW_REVIEW' | 'GENERAL';
export type ServiceTaskStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';
export type RecurrenceFrequency = 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY';

export interface ServiceTask {
  id: string;
  contactId: string;
  contact?: { id: string; firstName: string; lastName: string; email: string | null; phone: string | null };
  type: ServiceTaskType;
  status: ServiceTaskStatus;
  priority: Priority;
  title: string;
  description: string | null;
  dueDate: string;
  completionDate: string | null;
  isRecurring: boolean;
  recurrenceFrequency: RecurrenceFrequency | null;
  nextDueDate: string | null;
  assignedToId: string | null;
  assignedTo?: { id: string; firstName: string; lastName: string } | null;
  createdBy?: { id: string; firstName: string; lastName: string };
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceTaskFilters {
  contactId?: string;
  type?: string;
  status?: string;
  priority?: string;
  assignedToId?: string;
  dueDateFrom?: string;
  dueDateTo?: string;
  page?: number;
  limit?: number;
}

export interface CreateServiceTaskInput {
  contactId: string;
  type?: ServiceTaskType;
  priority?: Priority;
  title: string;
  description?: string;
  dueDate: string;
  isRecurring?: boolean;
  recurrenceFrequency?: RecurrenceFrequency;
  assignedToId?: string;
}

export const serviceTasksApi = {
  list: async (workspaceId: string, filters?: ServiceTaskFilters): Promise<ApiResponse<any>> => {
    const params = new URLSearchParams();
    if (filters?.contactId) params.append('contactId', filters.contactId);
    if (filters?.type) params.append('type', filters.type);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.priority) params.append('priority', filters.priority);
    if (filters?.assignedToId) params.append('assignedToId', filters.assignedToId);
    if (filters?.dueDateFrom) params.append('dueDateFrom', filters.dueDateFrom);
    if (filters?.dueDateTo) params.append('dueDateTo', filters.dueDateTo);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));
    const query = params.toString();
    const response = await api.get(`/service-tasks/workspace/${workspaceId}${query ? `?${query}` : ''}`);
    return response.data;
  },

  listOverdue: async (workspaceId: string): Promise<ApiResponse<ServiceTask[]>> => {
    const response = await api.get(`/service-tasks/workspace/${workspaceId}/overdue`);
    return response.data;
  },

  get: async (id: string): Promise<ApiResponse<ServiceTask>> => {
    const response = await api.get(`/service-tasks/${id}`);
    return response.data;
  },

  create: async (workspaceId: string, data: CreateServiceTaskInput): Promise<ApiResponse<ServiceTask>> => {
    const response = await api.post(`/service-tasks/workspace/${workspaceId}`, data);
    return response.data;
  },

  update: async (id: string, data: Partial<CreateServiceTaskInput>): Promise<ApiResponse<ServiceTask>> => {
    const response = await api.patch(`/service-tasks/${id}`, data);
    return response.data;
  },

  complete: async (id: string): Promise<ApiResponse<{ completed: ServiceTask; nextTask: ServiceTask | null }>> => {
    const response = await api.patch(`/service-tasks/${id}/complete`);
    return response.data;
  },

  delete: async (id: string): Promise<ApiResponse<void>> => {
    const response = await api.delete(`/service-tasks/${id}`);
    return response.data;
  },
};
