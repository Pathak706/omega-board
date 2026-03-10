import { api, ApiResponse } from './api';

export type InvestmentStatus = 'PENDING' | 'ACTIVE' | 'MATURED' | 'CANCELLED';

export interface Investment {
  id: string;
  contactId: string;
  contact?: { id: string; firstName: string; lastName: string; email: string | null; phone: string | null };
  productId: string;
  product?: { id: string; name: string; category: string; subCategory: string | null; provider: string | null };
  activityId: string | null;
  activity?: { id: string; type: string; subject: string; date: string } | null;
  amount: number;
  purchaseDate: string;
  status: InvestmentStatus;
  renewalDate: string | null;
  maturityDate: string | null;
  notes: string | null;
  reference: string | null;
  customFields: Record<string, unknown> | null;
  createdBy?: { id: string; firstName: string; lastName: string };
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvestmentFilters {
  contactId?: string;
  productId?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface CreateInvestmentInput {
  contactId: string;
  productId: string;
  activityId?: string;
  amount: number;
  purchaseDate: string;
  status?: InvestmentStatus;
  renewalDate?: string;
  maturityDate?: string;
  notes?: string;
  reference?: string;
  customFields?: Record<string, unknown>;
}

export interface InvestmentSummary {
  totalAUM: number;
  totalCount: number;
  byStatus: Array<{ status: string; count: number; amount: number }>;
  byCategory: Array<{ category: string; count: number; amount: number }>;
}

export const investmentsApi = {
  list: async (workspaceId: string, filters?: InvestmentFilters): Promise<ApiResponse<any>> => {
    const params = new URLSearchParams();
    if (filters?.contactId) params.append('contactId', filters.contactId);
    if (filters?.productId) params.append('productId', filters.productId);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.dateFrom) params.append('dateFrom', filters.dateFrom);
    if (filters?.dateTo) params.append('dateTo', filters.dateTo);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));
    const query = params.toString();
    const response = await api.get(`/investments/workspace/${workspaceId}${query ? `?${query}` : ''}`);
    return response.data;
  },

  summary: async (workspaceId: string): Promise<ApiResponse<InvestmentSummary>> => {
    const response = await api.get(`/investments/workspace/${workspaceId}/summary`);
    return response.data;
  },

  get: async (id: string): Promise<ApiResponse<Investment>> => {
    const response = await api.get(`/investments/${id}`);
    return response.data;
  },

  create: async (workspaceId: string, data: CreateInvestmentInput): Promise<ApiResponse<Investment>> => {
    const response = await api.post(`/investments/workspace/${workspaceId}`, data);
    return response.data;
  },

  update: async (id: string, data: Partial<CreateInvestmentInput>): Promise<ApiResponse<Investment>> => {
    const response = await api.patch(`/investments/${id}`, data);
    return response.data;
  },

  delete: async (id: string): Promise<ApiResponse<void>> => {
    const response = await api.delete(`/investments/${id}`);
    return response.data;
  },
};
