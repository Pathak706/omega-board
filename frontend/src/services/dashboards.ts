import { api, ApiResponse } from './api';

export interface Dashboard {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  privacy: 'MAIN' | 'PRIVATE';
  position: number;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  };
  widgets?: Widget[];
  _count?: {
    widgets: number;
  };
}

export interface Widget {
  id: string;
  dashboardId: string;
  name: string;
  type: WidgetType;
  gridX: number;
  gridY: number;
  gridW: number;
  gridH: number;
  config: WidgetConfig;
  createdAt: string;
  updatedAt: string;
}

export type WidgetType =
  | 'PIE'
  | 'DONUT'
  | 'BAR'
  | 'STACKED_BAR'
  | 'GROUPED_BAR'
  | 'LINE'
  | 'AREA'
  | 'STACKED_AREA'
  | 'COLUMN'
  | 'STACKED_COLUMN'
  | 'TABLE'
  | 'NUMBER'
  | 'SCATTER';

export interface WidgetConfig {
  xAxis?: {
    columnId?: string;
    type?: 'status' | 'people' | 'date' | 'group' | 'board';
  };
  yAxis?: {
    type?: 'count' | 'sum' | 'avg';
    columnId?: string;
  };
  boards?: Array<{
    boardId: string;
    groupIds?: string[];
  }>;
  columns?: string[];
  benchmarks?: Array<{
    value: number;
    label: string;
    color: string;
  }>;
  customize?: {
    sortBy?: 'x-asc' | 'x-desc' | 'y-asc' | 'y-desc';
    showLabels?: boolean;
    showEmptyValues?: boolean;
    showTopN?: number | null;
    cumulative?: boolean;
  };
}

export interface WidgetData {
  labels: string[];
  values: number[];
  colors?: (string | undefined)[];
  benchmarks?: Array<{
    value: number;
    label: string;
    color: string;
  }>;
}

export interface AvailableBoard {
  id: string;
  name: string;
  color: string;
  groups: Array<{
    id: string;
    name: string;
    color: string;
  }>;
  columns: Array<{
    id: string;
    title: string;
    type: string;
  }>;
}

export interface CreateDashboardInput {
  name: string;
  description?: string;
  privacy?: 'MAIN' | 'PRIVATE';
}

export interface CreateWidgetInput {
  name: string;
  type?: WidgetType;
  gridX?: number;
  gridY?: number;
  gridW?: number;
  gridH?: number;
  config?: WidgetConfig;
}

export const dashboardsApi = {
  // Dashboard operations
  list: async (workspaceId: string): Promise<ApiResponse<{ dashboards: Dashboard[] }>> => {
    const response = await api.get(`/dashboards/workspace/${workspaceId}`);
    return response.data;
  },

  get: async (id: string): Promise<ApiResponse<{ dashboard: Dashboard }>> => {
    const response = await api.get(`/dashboards/${id}`);
    return response.data;
  },

  create: async (workspaceId: string, data: CreateDashboardInput): Promise<ApiResponse<{ dashboard: Dashboard }>> => {
    const response = await api.post(`/dashboards/workspace/${workspaceId}`, data);
    return response.data;
  },

  update: async (id: string, data: Partial<CreateDashboardInput>): Promise<ApiResponse<{ dashboard: Dashboard }>> => {
    const response = await api.patch(`/dashboards/${id}`, data);
    return response.data;
  },

  delete: async (id: string): Promise<ApiResponse<{ message: string }>> => {
    const response = await api.delete(`/dashboards/${id}`);
    return response.data;
  },

  getAvailableBoards: async (workspaceId: string): Promise<ApiResponse<{ boards: AvailableBoard[] }>> => {
    const response = await api.get(`/dashboards/workspace/${workspaceId}/boards`);
    return response.data;
  },

  // Widget operations
  createWidget: async (dashboardId: string, data: CreateWidgetInput): Promise<ApiResponse<{ widget: Widget }>> => {
    const response = await api.post(`/dashboards/${dashboardId}/widgets`, data);
    return response.data;
  },

  updateWidget: async (widgetId: string, data: Partial<CreateWidgetInput>): Promise<ApiResponse<{ widget: Widget }>> => {
    const response = await api.patch(`/dashboards/widgets/${widgetId}`, data);
    return response.data;
  },

  deleteWidget: async (widgetId: string): Promise<ApiResponse<{ message: string }>> => {
    const response = await api.delete(`/dashboards/widgets/${widgetId}`);
    return response.data;
  },

  getWidgetData: async (widgetId: string): Promise<ApiResponse<{ data: WidgetData }>> => {
    const response = await api.get(`/dashboards/widgets/${widgetId}/data`);
    return response.data;
  },
};
