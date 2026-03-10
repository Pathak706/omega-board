import { api, ApiResponse } from './api';

// ============================================================================
// TYPES
// ============================================================================

export interface ExtractedActivity {
  type: string;
  subject: string;
  description: string | null;
  date: string | null;
  channel: string | null;
  duration: number | null;
  outcome: string | null;
  confidence: number;
}

export interface ExtractedContact {
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  type: string;
  notes: string | null;
  confidence: number;
}

export interface ExtractedInvestment {
  amount: number;
  amountRaw: string;
  productName: string | null;
  date: string | null;
  notes: string | null;
  confidence: number;
}

export interface ExtractedServiceTask {
  title: string;
  type: string;
  priority: string;
  dueDate: string | null;
  description: string | null;
  confidence: number;
}

export interface ExtractedDeal {
  name: string;
  type: string;
  value: number | null;
  valueRaw: string | null;
  stage: string;
  confidence: number;
}

export interface DiaryExtraction {
  rawTranscription: string;
  activity: ExtractedActivity;
  contacts: ExtractedContact[];
  investments: ExtractedInvestment[];
  serviceTasks: ExtractedServiceTask[];
  deals: ExtractedDeal[];
  warnings: string[];
}

export interface MatchCandidate {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  score: number;
}

export interface ProductMatchCandidate {
  id: string;
  name: string;
  category: string;
  score: number;
}

export interface ScanDecision {
  id: string;
  entityType: string;
  entityIndex: number;
  reason: string;
  options: any;
  extractedData: any;
  resolution: any;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ScanRecord {
  id: string;
  fileUrls: string[];
  status: string;
  rawExtraction: DiaryExtraction | null;
  autoCreatedEntities: {
    contacts: number;
    activities: number;
    investments: number;
    serviceTasks: number;
    deals: number;
  } | null;
  decisions?: ScanDecision[];
  activityId: string | null;
  createdAt: string;
  createdBy?: { id: string; firstName: string; lastName: string };
}

// ============================================================================
// API CLIENT
// ============================================================================

export const diaryScanApi = {
  upload: async (workspaceId: string, files: File[]): Promise<ApiResponse<ScanRecord>> => {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    const response = await api.post(`/diary-scan/workspace/${workspaceId}/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  process: async (scanId: string, workspaceId: string): Promise<ApiResponse<{ status: string; scanId: string }>> => {
    const response = await api.post(`/diary-scan/${scanId}/process`, { workspaceId });
    return response.data;
  },

  get: async (scanId: string): Promise<ApiResponse<ScanRecord>> => {
    const response = await api.get(`/diary-scan/${scanId}`);
    return response.data;
  },

  list: async (workspaceId: string): Promise<ApiResponse<ScanRecord[]>> => {
    const response = await api.get(`/diary-scan/workspace/${workspaceId}`);
    return response.data;
  },

  getDecisions: async (scanId: string): Promise<ApiResponse<ScanDecision[]>> => {
    const response = await api.get(`/diary-scan/${scanId}/decisions`);
    return response.data;
  },

  resolveDecision: async (scanId: string, decisionId: string, resolution: any): Promise<ApiResponse<any>> => {
    const response = await api.post(`/diary-scan/${scanId}/decisions/${decisionId}/resolve`, resolution);
    return response.data;
  },

  skipDecision: async (scanId: string, decisionId: string): Promise<ApiResponse<any>> => {
    const response = await api.post(`/diary-scan/${scanId}/decisions/${decisionId}/skip`);
    return response.data;
  },
};
