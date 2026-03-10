import { api, ApiResponse } from './api';

export interface ParsedColumn {
  title: string;
  type: string;
}

export interface ParsedGroup {
  name: string;
  color?: string;
}

export interface ImportPreview {
  preview: {
    boardName: string;
    description?: string;
    columnsCount: number;
    groupsCount: number;
    itemsCount: number;
    columns: ParsedColumn[];
    groups: ParsedGroup[];
  };
  dryRunResult: {
    wouldCreate: {
      columns: number;
      groups: number;
      items: number;
    };
    warnings: string[];
    errors: string[];
  };
}

export interface ImportResult {
  message: string;
  boardId: string;
  stats: {
    columns: number;
    groups: number;
    items: number;
  };
  errors: string[];
  warnings: string[];
  duration: string;
}

// Helper to read file as text
const readFileAsText = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsText(file);
  });
};

// Helper to read file as base64 (for Excel files)
const readFileAsBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Remove data URL prefix (e.g., "data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,")
      const base64 = result.split(',')[1] || result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// Helper to check if file is Excel
const isExcelFile = (fileName: string): boolean => {
  const ext = fileName.toLowerCase();
  return ext.endsWith('.xlsx') || ext.endsWith('.xls');
};

export const importApi = {
  // Preview import without committing
  preview: async (file: File, workspaceId: string): Promise<ApiResponse<ImportPreview>> => {
    const isJson = file.name.toLowerCase().endsWith('.json');
    const isExcel = isExcelFile(file.name);
    const boardName = file.name.replace(/\.(csv|xlsx|xls|json)$/i, '');
    
    let body: Record<string, unknown>;
    
    if (isJson) {
      const content = await readFileAsText(file);
      body = { workspaceId, boardData: JSON.parse(content) };
    } else if (isExcel) {
      const excelContent = await readFileAsBase64(file);
      body = { workspaceId, excelContent, boardName };
    } else {
      const csvContent = await readFileAsText(file);
      body = { workspaceId, csvContent, boardName };
    }
    
    const response = await api.post('/import/preview', body);
    return response.data;
  },

  // Import from CSV or Excel
  importCSV: async (file: File, workspaceId: string): Promise<ApiResponse<ImportResult>> => {
    const isExcel = isExcelFile(file.name);
    const boardName = file.name.replace(/\.(csv|xlsx|xls)$/i, '');
    
    const body: Record<string, unknown> = {
      workspaceId,
      boardName,
      inferColumnTypes: true,
    };
    
    if (isExcel) {
      body.excelContent = await readFileAsBase64(file);
    } else {
      body.csvContent = await readFileAsText(file);
    }
    
    const response = await api.post('/import/csv', body);
    return response.data;
  },

  // Import from JSON (Monday.com export format)
  importJSON: async (file: File, workspaceId: string): Promise<ApiResponse<ImportResult>> => {
    const content = await readFileAsText(file);
    const boardData = JSON.parse(content);
    
    const response = await api.post('/import/json', {
      workspaceId,
      boardData,
    });
    return response.data;
  },

  // Get import templates/examples
  getTemplates: async (): Promise<ApiResponse<{ templates: { id: string; name: string; description: string; csvExample: string; columns: string[] }[] }>> => {
    const response = await api.get('/import/templates');
    return response.data;
  },
};
