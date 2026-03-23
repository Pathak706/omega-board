import { api, ApiResponse } from './api';

export interface Board {
  id: string;
  name: string;
  description: string | null;
  color: string;
  icon?: string | null;
  boardType?: string | null;
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
  _count?: { items: number };
}

export interface CreateBoardInput {
  name: string;
  description?: string;
  color?: string;
  workspaceId: string;
}

export interface Column {
  id: string;
  title: string;  // Backend uses 'title' not 'name'
  type: string;
  position: number;
  settings?: Record<string, unknown>;
  isSubitemColumn?: boolean;  // True if this column is for subitems only
}

export interface ItemGroup {
  id: string;
  name: string;
  color: string;
  position: number;
}

export interface ItemValue {
  columnId: string;
  value?: unknown;
  textValue?: string | null;
  numValue?: number | null;  // Backend uses 'numValue' not 'numberValue'
  dateValue?: string | null;
  selectedOptions?: string[];
  column?: {
    id: string;
    title: string;
    type: string;
  };
}

export interface SubItem {
  id: string;
  name: string;
  position: number;
  values?: ItemValue[];
}

export interface Item {
  id: string;
  name: string;
  position: number;
  groupId: string;
  values?: ItemValue[];
  subitems?: SubItem[];
  _count?: {
    comments: number;
  };
}

export type UserRole = 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';

export interface BoardDetails extends Board {
  columns: Column[];
  groups: ItemGroup[];
  items: Item[];
  userRole?: UserRole;
}

export const boardsApi = {
  listCrmBoards: async (workspaceId: string): Promise<ApiResponse<{ boards: Board[] }>> => {
    const response = await api.get(`/boards/workspace/${workspaceId}/crm`);
    return response.data;
  },

  list: async (workspaceId: string): Promise<ApiResponse<Board[]>> => {
    const response = await api.get(`/boards/workspace/${workspaceId}`);
    return response.data;
  },

  create: async (data: CreateBoardInput): Promise<ApiResponse<Board>> => {
    const response = await api.post(`/boards/workspace/${data.workspaceId}`, {
      name: data.name,
      description: data.description,
      color: data.color,
    });
    return response.data;
  },

  get: async (id: string, options?: { includeItems?: boolean; itemLimit?: number }): Promise<ApiResponse<BoardDetails>> => {
    const params = new URLSearchParams();
    if (options?.includeItems) params.append('includeItems', 'true');
    if (options?.itemLimit) params.append('itemLimit', options.itemLimit.toString());
    const queryString = params.toString();
    const response = await api.get(`/boards/${id}${queryString ? `?${queryString}` : ''}`);
    return response.data;
  },

  update: async (id: string, data: Partial<CreateBoardInput>): Promise<ApiResponse<{ board: Board }>> => {
    const response = await api.patch(`/boards/${id}`, data);
    return response.data;
  },

  delete: async (id: string): Promise<ApiResponse<void>> => {
    const response = await api.delete(`/boards/${id}`);
    return response.data;
  },

  // Groups
  createGroup: async (boardId: string, data: { name: string; color?: string }): Promise<ApiResponse<ItemGroup>> => {
    const response = await api.post(`/groups/board/${boardId}`, data);
    return response.data;
  },

  deleteGroup: async (groupId: string): Promise<ApiResponse<void>> => {
    const response = await api.delete(`/groups/${groupId}`);
    return response.data;
  },

  // Items
  createItem: async (data: {
    boardId: string;
    groupId: string;
    name: string;
    values?: Array<{ columnId: string; value: Record<string, unknown> }>;
  }): Promise<ApiResponse<Item>> => {
    const response = await api.post(`/items/board/${data.boardId}`, {
      groupId: data.groupId,
      name: data.name,
      values: data.values,
    });
    return response.data;
  },

  updateItem: async (id: string, data: { name?: string; groupId?: string }): Promise<ApiResponse<Item>> => {
    const response = await api.patch(`/items/${id}`, data);
    return response.data;
  },

  moveItem: async (itemId: string, groupId: string, position?: number): Promise<ApiResponse<Item>> => {
    const response = await api.patch(`/items/${itemId}/move`, { groupId, position: position ?? 0 });
    return response.data;
  },

  // Subitems
  createSubitem: async (data: { boardId: string; groupId: string; parentId: string; name: string }): Promise<ApiResponse<Item>> => {
    const response = await api.post(`/items/board/${data.boardId}`, {
      groupId: data.groupId,
      parentId: data.parentId,
      name: data.name,
    });
    return response.data;
  },

  updateSubitem: async (id: string, data: { name?: string }): Promise<ApiResponse<Item>> => {
    const response = await api.patch(`/items/${id}`, data);
    return response.data;
  },

  updateSubitemValue: async (subitemId: string, columnId: string, value: unknown): Promise<ApiResponse<any>> => {
    const response = await api.put(`/items/${subitemId}/values/${columnId}`, { value });
    return response.data;
  },

  deleteItem: async (id: string): Promise<ApiResponse<void>> => {
    const response = await api.delete(`/items/${id}`);
    return response.data;
  },

  updateItemValue: async (itemId: string, columnId: string, value: unknown): Promise<ApiResponse<any>> => {
    const response = await api.put(`/items/${itemId}/values/${columnId}`, { value });
    return response.data;
  },

  // Search boards across all workspaces
  searchAll: async (query: string): Promise<ApiResponse<{ boards: Array<Board & { workspace?: { id: string; name: string } }> }>> => {
    const response = await api.get(`/boards/search?q=${encodeURIComponent(query)}`);
    return response.data;
  },

  // Copy board to another workspace
  copyToWorkspace: async (boardId: string, targetWorkspaceId: string, name?: string): Promise<ApiResponse<{ board: Board }>> => {
    const response = await api.post(`/boards/${boardId}/copy`, { targetWorkspaceId, name });
    return response.data;
  },
};
