import { api, ApiResponse } from './api';

export interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  title: string | null;
  type: string;
  status: string;
  source: string | null;
  leadScore: number;
  linkedinUrl: string | null;
  notes: string | null;
  tags: string[];
  customFields: Record<string, unknown> | null;
  companyId: string | null;
  company?: { id: string; name: string };
  ownerId: string | null;
  owner?: { id: string; firstName: string; lastName: string; email: string };
  portalAccess: boolean;
  portalLastLogin: string | null;
  customerPortalId: string | null;
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
  _count?: { activities: number; investments: number; serviceTasks: number };
}

export interface ContactFilters {
  type?: string;
  status?: string;
  companyId?: string;
  ownerId?: string;
  search?: string;
  tags?: string[];
  page?: number;
  limit?: number;
}

export interface CreateContactInput {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  title?: string;
  type?: string;
  status?: string;
  source?: string;
  leadScore?: number;
  linkedinUrl?: string;
  notes?: string;
  tags?: string[];
  companyId?: string;
}

export const contactsApi = {
  list: async (workspaceId: string, filters?: ContactFilters): Promise<ApiResponse<any>> => {
    const params = new URLSearchParams();
    if (filters?.type) params.append('type', filters.type);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.companyId) params.append('companyId', filters.companyId);
    if (filters?.ownerId) params.append('ownerId', filters.ownerId);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.tags?.length) params.append('tags', filters.tags.join(','));
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));
    const query = params.toString();
    const response = await api.get(`/contacts/workspace/${workspaceId}${query ? `?${query}` : ''}`);
    return response.data;
  },

  get: async (id: string): Promise<ApiResponse<Contact>> => {
    const response = await api.get(`/contacts/${id}`);
    return response.data;
  },

  create: async (workspaceId: string, data: CreateContactInput): Promise<ApiResponse<Contact>> => {
    const response = await api.post(`/contacts/workspace/${workspaceId}`, data);
    return response.data;
  },

  update: async (id: string, data: Partial<CreateContactInput>): Promise<ApiResponse<Contact>> => {
    const response = await api.patch(`/contacts/${id}`, data);
    return response.data;
  },

  delete: async (id: string): Promise<ApiResponse<void>> => {
    const response = await api.delete(`/contacts/${id}`);
    return response.data;
  },
};
