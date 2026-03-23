// ============================================================================
// STANDARD API RESPONSE TYPES
// ============================================================================

// Base response wrapper - all API responses follow this structure
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: ApiError;
  meta?: ResponseMeta;
}

// Error structure for consistent error handling
export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, string[]>; // Field-level validation errors
}

// Pagination and metadata for list responses
export interface ResponseMeta {
  pagination?: PaginationMeta;
  timestamp?: string;
  // Flattened pagination fields (used by sendPaginated)
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  hasNext?: boolean;
  hasPrev?: boolean;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

// Pagination query params
export interface PaginationParams {
  page?: number;
  limit?: number;
}

// Sorting query params
export interface SortParams {
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

// Filter params for items
export interface ItemFilterParams extends PaginationParams, SortParams {
  groupId?: string;
  search?: string;
  // Column-based filters: columnId=value
  filters?: Record<string, string>;
}

// ============================================================================
// AUTH TYPES
// ============================================================================

export interface AuthTokens {
  accessToken: string;
  refreshToken?: string; // Only returned on login, stored in httpOnly cookie
}

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  timezone: string;
}

export interface LoginResponse {
  user: AuthUser;
  accessToken: string;
}

export interface RegisterResponse {
  user: AuthUser;
  accessToken: string;
}

// ============================================================================
// WORKSPACE TYPES
// ============================================================================

export interface WorkspaceDto {
  id: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
  memberCount?: number;
  boardCount?: number;
  role?: string; // Current user's role
}

export interface WorkspaceMemberDto {
  id: string;
  userId: string;
  role: string;
  createdAt: Date;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  };
}

export interface WorkspaceWithMembersDto extends WorkspaceDto {
  members: WorkspaceMemberDto[];
}

// ============================================================================
// BOARD TYPES
// ============================================================================

export interface BoardDto {
  id: string;
  name: string;
  description: string | null;
  color: string;
  icon: string | null;
  workspaceId: string;
  creatorId: string;
  isTemplate: boolean;
  position: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface BoardWithColumnsDto extends BoardDto {
  columns: ColumnDto[];
  groups: ItemGroupDto[];
}

export interface BoardDetailDto extends BoardWithColumnsDto {
  itemCount: number;
}

// ============================================================================
// COLUMN TYPES
// ============================================================================

export interface ColumnDto {
  id: string;
  boardId: string;
  title: string;
  type: string;
  position: number;
  width: number;
  isRequired: boolean;
  settings: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

// Column settings for different types
export interface StatusColumnSettings {
  labels: StatusLabel[];
  defaultLabelId?: string;
}

export interface StatusLabel {
  id: string;
  label: string;
  color: string;
}

export interface NumberColumnSettings {
  unit?: string;
  precision?: number;
  format?: 'number' | 'currency' | 'percentage';
}

export interface DateColumnSettings {
  format?: string;
  includeTime?: boolean;
}

export interface PeopleColumnSettings {
  allowMultiple?: boolean;
}

export interface DropdownColumnSettings {
  options: { id: string; label: string }[];
}

// ============================================================================
// ITEM GROUP TYPES
// ============================================================================

export interface ItemGroupDto {
  id: string;
  boardId: string;
  name: string;
  color: string;
  position: number;
  collapsed: boolean;
  createdAt: Date;
  updatedAt: Date;
  itemCount?: number;
}

// ============================================================================
// ITEM TYPES
// ============================================================================

export interface ItemDto {
  id: string;
  boardId: string;
  groupId: string;
  name: string;
  position: number;
  creatorId: string;
  parentId: string | null;
  createdAt: Date;
  updatedAt: Date;
  values: ItemValueDto[];
  assignees?: ItemAssigneeDto[];
  subitemCount?: number;
  commentCount?: number;
}

export interface ItemValueDto {
  id: string;
  itemId: string;
  columnId: string;
  value: Record<string, unknown>;
  textValue: string | null;
  numValue: number | null;
  dateValue: Date | null;
}

export interface ItemAssigneeDto {
  id: string;
  userId: string;
  columnId: string;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  };
}

export interface ItemWithDetailsDto extends ItemDto {
  subitems: ItemDto[];
  comments: CommentDto[];
  attachments: AttachmentDto[];
}

// ============================================================================
// COMMENT TYPES
// ============================================================================

export interface CommentDto {
  id: string;
  itemId: string;
  authorId: string;
  content: string;
  mentions: string[];
  createdAt: Date;
  updatedAt: Date;
  author: {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  };
}

// ============================================================================
// ATTACHMENT TYPES
// ============================================================================

export interface AttachmentDto {
  id: string;
  itemId: string;
  uploaderId: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  url: string;
  thumbnailUrl: string | null;
  createdAt: Date;
  uploader: {
    id: string;
    firstName: string;
    lastName: string;
  };
}

// ============================================================================
// REQUEST TYPES (for Express)
// ============================================================================

import { Request } from 'express';

export interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    email: string;
  };
}

// ============================================================================
// EVENT TYPES (for future WebSocket/real-time support)
// ============================================================================

export type EventType =
  | 'board.created'
  | 'board.updated'
  | 'board.deleted'
  | 'column.created'
  | 'column.updated'
  | 'column.deleted'
  | 'column.reordered'
  | 'item.created'
  | 'item.updated'
  | 'item.deleted'
  | 'item.moved'
  | 'item.value_changed'
  | 'comment.created'
  | 'comment.deleted';

export interface BoardEvent {
  type: EventType;
  boardId: string;
  userId: string;
  payload: Record<string, unknown>;
  timestamp: Date;
}
