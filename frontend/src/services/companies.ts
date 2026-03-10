import { api, ApiResponse } from './api';

export interface Company {
  id: string;
  name: string;
  type: string;
  stage: string | null;
  industry: string | null;
  website: string | null;
  description: string | null;
  foundedYear: number | null;
  headquarters: string | null;
  employeeCount: number | null;
  totalFunding: number | null;
  lastRoundSize: number | null;
  valuation: number | null;
  ownershipPct: number | null;
  commitmentAmount: number | null;
  calledAmount: number | null;
  tags: string[];
  ownerId: string | null;
  owner?: { id: string; firstName: string; lastName: string; email: string };
  workspaceId: string;
  _count?: { contacts: number; deals: number };
  createdAt: string;
  updatedAt: string;
}

export interface CompanyFilters {
  type?: string;
  stage?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface CreateCompanyInput {
  name: string;
  type?: string;
  stage?: string;
  industry?: string;
  website?: string;
  description?: string;
  foundedYear?: number;
  headquarters?: string;
  employeeCount?: number;
  totalFunding?: number;
  lastRoundSize?: number;
  valuation?: number;
  ownershipPct?: number;
  commitmentAmount?: number;
  calledAmount?: number;
  tags?: string[];
}

export const companiesApi = {
  list: async (workspaceId: string, filters?: CompanyFilters): Promise<ApiResponse<any>> => {
    const params = new URLSearchParams();
    if (filters?.type) params.append('type', filters.type);
    if (filters?.stage) params.append('stage', filters.stage);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));
    const query = params.toString();
    const response = await api.get(`/companies/workspace/${workspaceId}${query ? `?${query}` : ''}`);
    return response.data;
  },

  get: async (id: string): Promise<ApiResponse<Company>> => {
    const response = await api.get(`/companies/${id}`);
    return response.data;
  },

  create: async (workspaceId: string, data: CreateCompanyInput): Promise<ApiResponse<Company>> => {
    const response = await api.post(`/companies/workspace/${workspaceId}`, data);
    return response.data;
  },

  update: async (id: string, data: Partial<CreateCompanyInput>): Promise<ApiResponse<Company>> => {
    const response = await api.patch(`/companies/${id}`, data);
    return response.data;
  },

  delete: async (id: string): Promise<ApiResponse<void>> => {
    const response = await api.delete(`/companies/${id}`);
    return response.data;
  },
};
