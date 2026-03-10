import type { UserPreview } from './user.js';

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE' | 'CANCELLED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  position: number;
  dueDate: string | null;
  groupId: string;
  assigneeId: string | null;
  creatorId: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskWithAssignee extends Task {
  assignee: UserPreview | null;
  creator?: UserPreview;
  _count?: {
    comments: number;
  };
}

export interface TaskGroup {
  id: string;
  name: string;
  color: string;
  position: number;
  projectId: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskGroupWithTasks extends TaskGroup {
  tasks: TaskWithAssignee[];
  _count?: {
    tasks: number;
  };
}

export interface Comment {
  id: string;
  content: string;
  taskId: string;
  authorId: string;
  author: UserPreview;
  createdAt: string;
  updatedAt: string;
}
