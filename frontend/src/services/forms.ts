import { api } from './api';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || '/api/v1';

export interface FormField {
  id: string;
  label: string;
  type: string;
  required: boolean;
  helpText: string | null;
  settings: Record<string, unknown>;
  order: number;
  columnId?: string; // only in admin view
}

export interface Form {
  id: string;
  boardId: string;
  slug: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  headerColor: string;
  submitLabel: string;
  successMessage: string;
  isActive: boolean;
  targetGroupId: string | null;
  fields: FormField[];
  submissionCount: number;
  lastSubmittedAt: string | null;
  createdAt: string;
  board?: { id: string; name: string; color: string };
  createdBy?: { id: string; firstName: string; lastName: string };
}

export interface PublicForm {
  slug: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  headerColor: string;
  submitLabel: string;
  fields: FormField[];
}

export const formsApi = {
  // Admin endpoints (authenticated)
  async getByWorkspace(workspaceId: string) {
    const { data } = await api.get(`/forms/workspace/${workspaceId}`);
    return data.data as Form[];
  },

  async getByBoard(boardId: string) {
    const { data } = await api.get(`/forms/board/${boardId}`);
    return data.data as Form[];
  },

  async get(id: string) {
    const { data } = await api.get(`/forms/${id}`);
    return data.data as Form;
  },

  async create(boardId: string, body: {
    name: string;
    description?: string;
    fields?: { id: string; columnId: string; label: string; required: boolean; helpText?: string; order: number }[];
    targetGroupId?: string;
    headerColor?: string;
    submitLabel?: string;
    successMessage?: string;
  }) {
    const { data } = await api.post(`/forms/board/${boardId}`, body);
    return data.data as Form;
  },

  async update(id: string, body: Partial<Form>) {
    const { data } = await api.patch(`/forms/${id}`, body);
    return data.data as Form;
  },

  async delete(id: string) {
    await api.delete(`/forms/${id}`);
  },

  async getSubmissions(id: string) {
    const { data } = await api.get(`/forms/${id}/submissions`);
    return data.data;
  },

  // Public endpoints (no auth)
  async getPublicForm(slug: string) {
    const { data } = await axios.get(`${API_URL}/forms/public/${slug}`);
    return data.data as PublicForm;
  },

  async submitPublicForm(slug: string, values: Record<string, unknown>, submitterInfo?: { email?: string; name?: string }) {
    const { data } = await axios.post(`${API_URL}/forms/public/${slug}/submit`, {
      values,
      submitterEmail: submitterInfo?.email,
      submitterName: submitterInfo?.name,
    });
    return data.data as { success: boolean; message: string };
  },
};
