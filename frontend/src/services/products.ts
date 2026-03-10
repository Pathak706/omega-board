import { api, ApiResponse } from './api';

export type ProductCategory = 'MUTUAL_FUND' | 'INSURANCE' | 'LOAN';
export type ProductSubCategory = 'LUMP_SUM' | 'STP' | 'SWP' | 'TERM' | 'HEALTH' | 'PROJECT';

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  subCategory: ProductSubCategory | null;
  description: string | null;
  provider: string | null;
  isActive: boolean;
  commissionRate: number | null;
  commissionStructure: Record<string, unknown> | null;
  tags: string[];
  customFields: Record<string, unknown> | null;
  createdBy?: { id: string; firstName: string; lastName: string };
  _count?: { investments: number };
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductFilters {
  category?: string;
  subCategory?: string;
  isActive?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface CreateProductInput {
  name: string;
  category: ProductCategory;
  subCategory?: ProductSubCategory;
  description?: string;
  provider?: string;
  isActive?: boolean;
  commissionRate?: number;
  commissionStructure?: Record<string, unknown>;
  tags?: string[];
  customFields?: Record<string, unknown>;
}

export const productsApi = {
  list: async (workspaceId: string, filters?: ProductFilters): Promise<ApiResponse<any>> => {
    const params = new URLSearchParams();
    if (filters?.category) params.append('category', filters.category);
    if (filters?.subCategory) params.append('subCategory', filters.subCategory);
    if (filters?.isActive !== undefined) params.append('isActive', filters.isActive);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));
    const query = params.toString();
    const response = await api.get(`/products/workspace/${workspaceId}${query ? `?${query}` : ''}`);
    return response.data;
  },

  get: async (id: string): Promise<ApiResponse<Product>> => {
    const response = await api.get(`/products/${id}`);
    return response.data;
  },

  create: async (workspaceId: string, data: CreateProductInput): Promise<ApiResponse<Product>> => {
    const response = await api.post(`/products/workspace/${workspaceId}`, data);
    return response.data;
  },

  update: async (id: string, data: Partial<CreateProductInput>): Promise<ApiResponse<Product>> => {
    const response = await api.patch(`/products/${id}`, data);
    return response.data;
  },

  delete: async (id: string): Promise<ApiResponse<void>> => {
    const response = await api.delete(`/products/${id}`);
    return response.data;
  },
};
