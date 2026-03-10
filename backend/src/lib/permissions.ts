// ============================================================================
// ROLE-BASED PERMISSIONS SYSTEM
// ============================================================================

// Use string types for flexibility - actual Prisma types are: WorkspaceRole, BoardRole
type WorkspaceRole = 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';
type BoardRole = 'ADMIN' | 'EDITOR' | 'VIEWER';

// Role hierarchy levels (higher = more permissions)
const WORKSPACE_ROLE_LEVELS: Record<string, number> = {
  OWNER: 100,
  ADMIN: 75,
  EDITOR: 50,
  VIEWER: 25,
};

const BOARD_ROLE_LEVELS: Record<string, number> = {
  ADMIN: 75,
  EDITOR: 50,
  VIEWER: 25,
};

export type WorkspaceAction =
  | 'workspace:delete'
  | 'workspace:transfer'
  | 'workspace:billing'
  | 'workspace:invite'
  | 'workspace:remove_member'
  | 'workspace:change_roles'
  | 'workspace:create_board'
  | 'workspace:delete_board'
  | 'workspace:settings'
  | 'workspace:view';

export type BoardAction =
  | 'board:delete'
  | 'board:manage_columns'
  | 'board:manage_permissions'
  | 'board:create_item'
  | 'board:edit_item'
  | 'board:delete_item'
  | 'board:create_comment'
  | 'board:view';

// Minimum roles for workspace actions
const WORKSPACE_ACTION_ROLES: Record<WorkspaceAction, string> = {
  'workspace:delete': 'OWNER',
  'workspace:transfer': 'OWNER',
  'workspace:billing': 'OWNER',
  'workspace:invite': 'ADMIN',
  'workspace:remove_member': 'ADMIN',
  'workspace:change_roles': 'ADMIN',
  'workspace:create_board': 'ADMIN',
  'workspace:delete_board': 'ADMIN',
  'workspace:settings': 'ADMIN',
  'workspace:view': 'VIEWER',
};

// Minimum roles for board actions
const BOARD_ACTION_ROLES: Record<BoardAction, string> = {
  'board:delete': 'ADMIN',
  'board:manage_columns': 'ADMIN',
  'board:manage_permissions': 'ADMIN',
  'board:create_item': 'EDITOR',
  'board:edit_item': 'EDITOR',
  'board:delete_item': 'EDITOR',
  'board:create_comment': 'EDITOR',
  'board:view': 'VIEWER',
};

export function hasWorkspaceRoleLevel(userRole: WorkspaceRole, minRole: string): boolean {
  const userLevel = WORKSPACE_ROLE_LEVELS[userRole] || 0;
  const minLevel = WORKSPACE_ROLE_LEVELS[minRole] || 0;
  return userLevel >= minLevel;
}

export function hasBoardRoleLevel(userRole: BoardRole, minRole: string): boolean {
  const userLevel = BOARD_ROLE_LEVELS[userRole] || 0;
  const minLevel = BOARD_ROLE_LEVELS[minRole] || 0;
  return userLevel >= minLevel;
}

export function canPerformWorkspaceAction(userRole: WorkspaceRole, action: WorkspaceAction): boolean {
  const minRole = WORKSPACE_ACTION_ROLES[action];
  return hasWorkspaceRoleLevel(userRole, minRole);
}

export function canPerformBoardAction(
  workspaceRole: WorkspaceRole | null,
  boardRole: BoardRole | null,
  action: BoardAction
): boolean {
  const minRole = BOARD_ACTION_ROLES[action];
  
  if (workspaceRole && hasWorkspaceRoleLevel(workspaceRole, minRole)) {
    return true;
  }
  if (boardRole && hasBoardRoleLevel(boardRole, minRole)) {
    return true;
  }
  return false;
}

export interface EffectivePermissions {
  canDeleteWorkspace: boolean;
  canInviteMembers: boolean;
  canRemoveMembers: boolean;
  canChangeRoles: boolean;
  canCreateBoard: boolean;
  canDeleteBoard: boolean;
  canManageColumns: boolean;
  canCreateItem: boolean;
  canEditItem: boolean;
  canDeleteItem: boolean;
  canCreateComment: boolean;
  canViewBoard: boolean;
  workspaceRole: WorkspaceRole | null;
  boardRole: BoardRole | null;
  isOwner: boolean;
  isAdmin: boolean;
  isEditor: boolean;
  isViewer: boolean;
}

export function getEffectivePermissions(
  workspaceRole: WorkspaceRole | null,
  boardRole: BoardRole | null = null
): EffectivePermissions {
  const can = (action: WorkspaceAction | BoardAction): boolean => {
    if (action.startsWith('workspace:') && workspaceRole) {
      return canPerformWorkspaceAction(workspaceRole, action as WorkspaceAction);
    }
    return canPerformBoardAction(workspaceRole, boardRole, action as BoardAction);
  };

  const effectiveRole = workspaceRole || (boardRole ? boardRole : null);

  return {
    canDeleteWorkspace: can('workspace:delete'),
    canInviteMembers: can('workspace:invite'),
    canRemoveMembers: can('workspace:remove_member'),
    canChangeRoles: can('workspace:change_roles'),
    canCreateBoard: can('workspace:create_board'),
    canDeleteBoard: can('workspace:delete_board'),
    canManageColumns: can('board:manage_columns'),
    canCreateItem: can('board:create_item'),
    canEditItem: can('board:edit_item'),
    canDeleteItem: can('board:delete_item'),
    canCreateComment: can('board:create_comment'),
    canViewBoard: can('board:view'),
    workspaceRole,
    boardRole,
    isOwner: workspaceRole === 'OWNER',
    isAdmin: effectiveRole === 'OWNER' || effectiveRole === 'ADMIN',
    isEditor: effectiveRole === 'OWNER' || effectiveRole === 'ADMIN' || effectiveRole === 'EDITOR',
    isViewer: effectiveRole !== null,
  };
}

export function canAssignRole(assignerRole: WorkspaceRole, targetRole: WorkspaceRole): boolean {
  if (assignerRole === 'OWNER') return true;
  if (assignerRole === 'ADMIN') return targetRole !== 'OWNER';
  return false;
}

export function canModifyMember(
  modifierRole: WorkspaceRole,
  targetRole: WorkspaceRole,
  isSelf: boolean
): boolean {
  if (isSelf) return modifierRole === 'OWNER';
  if (modifierRole === 'OWNER') return true;
  if (modifierRole === 'ADMIN') {
    const targetLevel = WORKSPACE_ROLE_LEVELS[targetRole] ?? 0;
    const adminLevel = WORKSPACE_ROLE_LEVELS['ADMIN'] ?? 75;
    return targetLevel < adminLevel;
  }
  return false;
}
