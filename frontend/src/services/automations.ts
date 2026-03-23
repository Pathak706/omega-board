import { api } from './api';

export interface Automation {
  id: string;
  boardId: string;
  name: string;
  description: string | null;
  isActive: boolean;
  triggerType: string;
  triggerConfig: Record<string, unknown>;
  conditions: unknown[];
  actions: unknown[];
  executionCount: number;
  lastExecutedAt: string | null;
  createdAt: string;
  createdBy: { id: string; firstName: string; lastName: string };
  _count?: { logs: number };
}

export interface AutomationLog {
  id: string;
  automationId: string;
  itemId: string | null;
  status: 'SUCCESS' | 'FAILED' | 'SKIPPED';
  triggerData: unknown;
  actionResults: unknown[];
  errorMessage: string | null;
  executedAt: string;
}

export const automationsApi = {
  async getByBoard(boardId: string) {
    const { data } = await api.get(`/automations/board/${boardId}`);
    return data.data as Automation[];
  },

  async get(id: string) {
    const { data } = await api.get(`/automations/${id}`);
    return data.data as Automation & { logs: AutomationLog[] };
  },

  async create(boardId: string, body: {
    name: string;
    description?: string;
    triggerType: string;
    triggerConfig: Record<string, unknown>;
    conditions?: unknown[];
    actions: unknown[];
  }) {
    const { data } = await api.post(`/automations/board/${boardId}`, body);
    return data.data as Automation;
  },

  async update(id: string, body: Partial<{
    name: string;
    description: string;
    isActive: boolean;
    triggerType: string;
    triggerConfig: Record<string, unknown>;
    conditions: unknown[];
    actions: unknown[];
  }>) {
    const { data } = await api.patch(`/automations/${id}`, body);
    return data.data as Automation;
  },

  async delete(id: string) {
    await api.delete(`/automations/${id}`);
  },

  async getLogs(id: string, limit = 50) {
    const { data } = await api.get(`/automations/${id}/logs`, { params: { limit } });
    return data.data as AutomationLog[];
  },
};

// Pre-built recipe templates for consultants
export const AUTOMATION_RECIPES = [
  {
    name: 'Notify when status changes to Done',
    description: 'Send a notification when any item is marked as Done',
    triggerType: 'STATUS_CHANGE',
    triggerConfig: { value: 'Done' },
    actions: [{ type: 'notify', config: { message: '"{itemName}" has been completed by {userName}' } }],
  },
  {
    name: 'Notify assignees on status change',
    description: 'Alert assigned people when an item status changes',
    triggerType: 'STATUS_CHANGE',
    triggerConfig: {},
    actions: [{ type: 'notify', config: { message: 'Status updated on "{itemName}"' } }],
  },
  {
    name: 'Auto-assign new items to me',
    description: 'When a new item is created, assign it to you',
    triggerType: 'ITEM_CREATED',
    triggerConfig: {},
    actions: [{ type: 'assign_person', config: {} }], // userId filled at creation
  },
  {
    name: 'Move to Done group when status is Done',
    description: 'Automatically move items to the Done group when marked complete',
    triggerType: 'STATUS_CHANGE',
    triggerConfig: { value: 'Done' },
    actions: [{ type: 'move_to_group', config: {} }], // groupId filled at creation
  },
  {
    name: 'Notify on new item created',
    description: 'Get notified whenever a new item is added to the board',
    triggerType: 'ITEM_CREATED',
    triggerConfig: {},
    actions: [{ type: 'notify', config: { message: 'New item "{itemName}" was created by {userName}' } }],
  },
  {
    name: 'Email team when status is Done',
    description: 'Send an email notification when any item is marked as Done',
    triggerType: 'STATUS_CHANGE',
    triggerConfig: { value: 'Done' },
    actions: [{ type: 'send_email', config: { subject: 'Completed: {itemName}', body: '{itemName} has been completed by {userName}', to: [] } }],
  },
  {
    name: 'Email on new item created',
    description: 'Send an email whenever a new item is added to the board',
    triggerType: 'ITEM_CREATED',
    triggerConfig: {},
    actions: [{ type: 'send_email', config: { subject: 'New: {itemName}', body: 'A new item "{itemName}" was created by {userName}', to: [] } }],
  },
];
