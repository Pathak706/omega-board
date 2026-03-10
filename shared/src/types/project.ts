import type { TaskGroup } from './task.js';

export interface Project {
  id: string;
  name: string;
  description: string | null;
  color: string;
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectWithGroups extends Project {
  groups: TaskGroup[];
}
