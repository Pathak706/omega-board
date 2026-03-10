import { api, ApiResponse } from './api';

export interface Workspace {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWorkspaceInput {
  name: string;
  description?: string;
}

export const workspacesApi = {
  list: async (): Promise<ApiResponse<{ workspaces: Workspace[] }>> => {
    const response = await api.get('/workspaces');
    return response.data;
  },

  create: async (data: CreateWorkspaceInput): Promise<ApiResponse<{ workspace: Workspace }>> => {
    const response = await api.post('/workspaces', data);
    return response.data;
  },

  get: async (id: string): Promise<ApiResponse<{ workspace: Workspace }>> => {
    const response = await api.get(`/workspaces/${id}`);
    return response.data;
  },

  update: async (id: string, data: Partial<CreateWorkspaceInput>): Promise<ApiResponse<{ workspace: Workspace }>> => {
    const response = await api.patch(`/workspaces/${id}`, data);
    return response.data;
  },

  delete: async (id: string): Promise<ApiResponse<void>> => {
    const response = await api.delete(`/workspaces/${id}`);
    return response.data;
  },
};
