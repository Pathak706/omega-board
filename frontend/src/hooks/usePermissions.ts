// ============================================================================
// USE PERMISSIONS HOOK
// ============================================================================
// React hook for fetching and managing user permissions in workspace/board context

import { useState, useEffect, useCallback, useMemo } from 'react';
import { api } from '../services/api';

// ============================================================================
// TYPES
// ============================================================================

export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';
export type BoardRole = 'ADMIN' | 'EDITOR' | 'VIEWER';

export interface EffectivePermissions {
  // Workspace-level
  canDeleteWorkspace: boolean;
  canTransferWorkspace: boolean;
  canManageBilling: boolean;
  canInviteMembers: boolean;
  canRemoveMembers: boolean;
  canChangeRoles: boolean;
  canCreateBoard: boolean;
  canDeleteBoard: boolean;
  canAccessSettings: boolean;
  canViewWorkspace: boolean;

  // Board-level
  canManageColumns: boolean;
  canManageBoardPermissions: boolean;
  canCreateItem: boolean;
  canEditItem: boolean;
  canDeleteItem: boolean;
  canCreateComment: boolean;
  canEditComment: boolean;
  canDeleteComment: boolean;
  canUploadAttachment: boolean;
  canViewBoard: boolean;

  // Role info
  workspaceRole: WorkspaceRole | null;
  boardRole: BoardRole | null;
  effectiveRole: 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER' | null;
  isOwner: boolean;
  isAdmin: boolean;
  isEditor: boolean;
  isViewer: boolean;
}

export interface WorkspaceMember {
  id: string;
  role: WorkspaceRole;
  invitedAt: string;
  joinedAt: string | null;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  };
}

interface UsePermissionsOptions {
  workspaceId?: string;
  boardId?: string;
  enabled?: boolean;
}

interface UsePermissionsResult {
  // Loading states
  isLoading: boolean;
  error: string | null;

  // Permissions
  permissions: EffectivePermissions | null;

  // Convenience booleans
  canEditBoard: boolean;
  canManageMembers: boolean;
  canEditItems: boolean;
  canDeleteItems: boolean;
  canComment: boolean;
  isReadOnly: boolean;

  // Role info
  workspaceRole: WorkspaceRole | null;
  boardRole: BoardRole | null;

  // Refetch
  refetch: () => Promise<void>;
}

// Default permissions (no access)
const DEFAULT_PERMISSIONS: EffectivePermissions = {
  canDeleteWorkspace: false,
  canTransferWorkspace: false,
  canManageBilling: false,
  canInviteMembers: false,
  canRemoveMembers: false,
  canChangeRoles: false,
  canCreateBoard: false,
  canDeleteBoard: false,
  canAccessSettings: false,
  canViewWorkspace: false,
  canManageColumns: false,
  canManageBoardPermissions: false,
  canCreateItem: false,
  canEditItem: false,
  canDeleteItem: false,
  canCreateComment: false,
  canEditComment: false,
  canDeleteComment: false,
  canUploadAttachment: false,
  canViewBoard: false,
  workspaceRole: null,
  boardRole: null,
  effectiveRole: null,
  isOwner: false,
  isAdmin: false,
  isEditor: false,
  isViewer: false,
};

// ============================================================================
// HOOK IMPLEMENTATION
// ============================================================================

export function usePermissions({
  workspaceId,
  boardId,
  enabled = true,
}: UsePermissionsOptions = {}): UsePermissionsResult {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<EffectivePermissions | null>(null);

  const fetchPermissions = useCallback(async () => {
    if (!enabled) return;

    // Need either workspaceId or boardId
    if (!workspaceId && !boardId) {
      setPermissions(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      let response;

      if (boardId) {
        // Fetch board-level permissions (includes workspace role)
        response = await api.get(`/boards/${boardId}/me/role`);
      } else if (workspaceId) {
        // Fetch workspace-level permissions
        response = await api.get(`/workspaces/${workspaceId}/me/role`);
      }

      if (response?.data?.data?.permissions) {
        setPermissions(response.data.data.permissions);
      } else {
        setPermissions(DEFAULT_PERMISSIONS);
      }
    } catch (err: unknown) {
      const errorMessage = (err as { response?: { data?: { message?: string } } })
        ?.response?.data?.message || 'Failed to fetch permissions';
      setError(errorMessage);
      setPermissions(DEFAULT_PERMISSIONS);
    } finally {
      setIsLoading(false);
    }
  }, [workspaceId, boardId, enabled]);

  useEffect(() => {
    fetchPermissions();
  }, [fetchPermissions]);

  // Convenience booleans derived from permissions
  const derivedPermissions = useMemo(() => {
    const p = permissions || DEFAULT_PERMISSIONS;

    return {
      canEditBoard: p.canManageColumns || p.canDeleteBoard,
      canManageMembers: p.canInviteMembers || p.canRemoveMembers || p.canChangeRoles,
      canEditItems: p.canCreateItem || p.canEditItem,
      canDeleteItems: p.canDeleteItem,
      canComment: p.canCreateComment,
      isReadOnly: !p.canEditItem && !p.canCreateItem && p.canViewBoard,
    };
  }, [permissions]);

  return {
    isLoading,
    error,
    permissions,
    ...derivedPermissions,
    workspaceRole: permissions?.workspaceRole || null,
    boardRole: permissions?.boardRole || null,
    refetch: fetchPermissions,
  };
}

// ============================================================================
// WORKSPACE MEMBERS HOOK
// ============================================================================

interface UseWorkspaceMembersResult {
  members: WorkspaceMember[];
  isLoading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  inviteMember: (email: string, role: WorkspaceRole) => Promise<boolean>;
  updateMemberRole: (userId: string, role: WorkspaceRole) => Promise<boolean>;
  removeMember: (userId: string) => Promise<boolean>;
}

export function useWorkspaceMembers(workspaceId?: string): UseWorkspaceMembersResult {
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchMembers = useCallback(async () => {
    if (!workspaceId) {
      setMembers([]);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await api.get(`/workspaces/${workspaceId}/members`);
      setMembers(response.data?.data?.members || []);
    } catch (err: unknown) {
      const errorMessage = (err as { response?: { data?: { message?: string } } })
        ?.response?.data?.message || 'Failed to fetch members';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  const inviteMember = useCallback(async (email: string, role: WorkspaceRole): Promise<boolean> => {
    if (!workspaceId) return false;

    try {
      await api.post(`/workspaces/${workspaceId}/members`, { email, role });
      await fetchMembers();
      return true;
    } catch (err: unknown) {
      const errorMessage = (err as { response?: { data?: { message?: string } } })
        ?.response?.data?.message || 'Failed to invite member';
      setError(errorMessage);
      return false;
    }
  }, [workspaceId, fetchMembers]);

  const updateMemberRole = useCallback(async (userId: string, role: WorkspaceRole): Promise<boolean> => {
    if (!workspaceId) return false;

    try {
      await api.patch(`/workspaces/${workspaceId}/members/${userId}`, { role });
      await fetchMembers();
      return true;
    } catch (err: unknown) {
      const errorMessage = (err as { response?: { data?: { message?: string } } })
        ?.response?.data?.message || 'Failed to update member role';
      setError(errorMessage);
      return false;
    }
  }, [workspaceId, fetchMembers]);

  const removeMember = useCallback(async (userId: string): Promise<boolean> => {
    if (!workspaceId) return false;

    try {
      await api.delete(`/workspaces/${workspaceId}/members/${userId}`);
      await fetchMembers();
      return true;
    } catch (err: unknown) {
      const errorMessage = (err as { response?: { data?: { message?: string } } })
        ?.response?.data?.message || 'Failed to remove member';
      setError(errorMessage);
      return false;
    }
  }, [workspaceId, fetchMembers]);

  return {
    members,
    isLoading,
    error,
    refetch: fetchMembers,
    inviteMember,
    updateMemberRole,
    removeMember,
  };
}

// ============================================================================
// PERMISSION GUARD COMPONENT
// ============================================================================

interface PermissionGuardProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  require: keyof EffectivePermissions | ((permissions: EffectivePermissions) => boolean);
  permissions: EffectivePermissions | null;
}

export function PermissionGuard({
  children,
  fallback = null,
  require,
  permissions,
}: PermissionGuardProps): React.ReactNode {
  if (!permissions) return fallback;

  const hasPermission = typeof require === 'function'
    ? require(permissions)
    : permissions[require];

  return hasPermission ? children : fallback;
}
