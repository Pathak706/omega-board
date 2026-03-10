import { api, ApiResponse } from './api';

export interface Deal {
  id: string;
  name: string;
  type: string;
  stage: string;
  value: number | null;
  probability: number | null;
  expectedClose: string | null;
  actualClose: string | null;
  description: string | null;
  instrument: string | null;
  leadInvestor: string | null;
  boardSeat: boolean;
  lostReason: string | null;
  tags: string[];
  companyId: string | null;
  company?: { id: string; name: string };
  ownerId: string | null;
  owner?: { id: string; firstName: string; lastName: string; email: string };
  contacts?: Array<{ contact: { id: string; firstName: string; lastName: string; email: string | null }; role: string | null }>;
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
}

export interface DealFilters {
  stage?: string;
  type?: string;
  ownerId?: string;
  companyId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface CreateDealInput {
  name: string;
  type?: string;
  stage?: string;
  value?: number;
  probability?: number;
  expectedCloseDate?: string;
  description?: string;
  instrument?: string;
  leadInvestor?: string;
  boardSeat?: boolean;
  companyId?: string;
  tags?: string[];
}

export interface PipelineStage {
  stage: string;
  deals: Deal[];
  totalValue: number;
  count: number;
}

export interface DealMetrics {
  totalDeals: number;
  totalValue: number;
  avgDealSize: number;
  avgProbability: number;
  byStage: Array<{ stage: string; count: number; totalValue: number }>;
  byType: Array<{ type: string; count: number; totalValue: number }>;
}

export interface StageHistoryEntry {
  id: string;
  fromStage: string | null;
  toStage: string;
  notes: string | null;
  changedBy: { id: string; firstName: string; lastName: string };
  createdAt: string;
}

export const dealsApi = {
  list: async (workspaceId: string, filters?: DealFilters): Promise<ApiResponse<any>> => {
    const params = new URLSearchParams();
    if (filters?.stage) params.append('stage', filters.stage);
    if (filters?.type) params.append('type', filters.type);
    if (filters?.ownerId) params.append('ownerId', filters.ownerId);
    if (filters?.companyId) params.append('companyId', filters.companyId);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));
    const query = params.toString();
    const response = await api.get(`/deals/workspace/${workspaceId}${query ? `?${query}` : ''}`);
    return response.data;
  },

  pipeline: async (workspaceId: string): Promise<ApiResponse<PipelineStage[]>> => {
    const response = await api.get(`/deals/workspace/${workspaceId}/pipeline`);
    return response.data;
  },

  metrics: async (workspaceId: string): Promise<ApiResponse<DealMetrics>> => {
    const response = await api.get(`/deals/workspace/${workspaceId}/metrics`);
    return response.data;
  },

  get: async (id: string): Promise<ApiResponse<Deal>> => {
    const response = await api.get(`/deals/${id}`);
    return response.data;
  },

  create: async (workspaceId: string, data: CreateDealInput): Promise<ApiResponse<Deal>> => {
    const response = await api.post(`/deals/workspace/${workspaceId}`, data);
    return response.data;
  },

  update: async (id: string, data: Partial<CreateDealInput>): Promise<ApiResponse<Deal>> => {
    const response = await api.patch(`/deals/${id}`, data);
    return response.data;
  },

  updateStage: async (id: string, stage: string, notes?: string): Promise<ApiResponse<Deal>> => {
    const response = await api.patch(`/deals/${id}/stage`, { stage, notes });
    return response.data;
  },

  delete: async (id: string): Promise<ApiResponse<void>> => {
    const response = await api.delete(`/deals/${id}`);
    return response.data;
  },

  linkContact: async (dealId: string, contactId: string, role?: string): Promise<ApiResponse<any>> => {
    const response = await api.post(`/deals/${dealId}/contacts`, { contactId, role });
    return response.data;
  },

  unlinkContact: async (dealId: string, contactId: string): Promise<ApiResponse<void>> => {
    const response = await api.delete(`/deals/${dealId}/contacts/${contactId}`);
    return response.data;
  },

  history: async (dealId: string): Promise<ApiResponse<StageHistoryEntry[]>> => {
    const response = await api.get(`/deals/${dealId}/history`);
    return response.data;
  },
};
