import type { UserPreview } from './user.js';

export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';

export interface Workspace {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMember {
  id: string;
  userId: string;
  workspaceId: string;
  role: WorkspaceRole;
  user: UserPreview;
  createdAt: string;
}

export interface WorkspaceWithMembers extends Workspace {
  members: WorkspaceMember[];
  _count?: {
    projects: number;
  };
}
