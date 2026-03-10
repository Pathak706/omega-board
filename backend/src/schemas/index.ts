import { z } from 'zod';

// ============================================================================
// COMMON SCHEMAS
// ============================================================================

export const idParamSchema = z.object({
  id: z.string().cuid(),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});

export const sortSchema = z.object({
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).optional().default('asc'),
});

// ============================================================================
// AUTH SCHEMAS
// ============================================================================

export const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  firstName: z.string().min(1, 'First name is required').max(50),
  lastName: z.string().min(1, 'Last name is required').max(50),
});

export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = z.object({
  firstName: z.string().min(1).max(50).optional(),
  lastName: z.string().min(1).max(50).optional(),
  timezone: z.string().optional(),
  avatarUrl: z.string().url().nullable().optional(),
});

// ============================================================================
// WORKSPACE SCHEMAS
// ============================================================================

export const createWorkspaceSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  description: z.string().max(500).optional(),
  logoUrl: z.string().url().nullable().optional(),
});

export const updateWorkspaceSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).nullable().optional(),
  logoUrl: z.string().url().nullable().optional(),
});

export const addWorkspaceMemberSchema = z.object({
  email: z.string().email('Invalid email address'),
  role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']).optional().default('MEMBER'),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']),
});

// ============================================================================
// BOARD SCHEMAS
// ============================================================================

export const createBoardSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  description: z.string().max(500).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional().default('#6366f1'),
  icon: z.string().max(50).optional(),
  isTemplate: z.boolean().optional().default(false),
});

export const updateBoardSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).nullable().optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  icon: z.string().max(50).nullable().optional(),
  position: z.number().int().min(0).optional(),
});

// ============================================================================
// COLUMN SCHEMAS
// ============================================================================

export const columnTypeEnum = z.enum([
  'TEXT', 'LONG_TEXT', 'NUMBER', 'STATUS', 'DATE', 'TIMELINE',
  'PEOPLE', 'CHECKBOX', 'URL', 'EMAIL', 'PHONE', 'RATING',
  'DROPDOWN', 'TAGS', 'DEPENDENCY', 'FILES', 'FORMULA', 'MIRROR',
]);

export const createColumnSchema = z.object({
  title: z.string().min(1, 'Title is required').max(100),
  type: columnTypeEnum,
  position: z.number().int().min(0).optional(),
  width: z.number().int().min(50).max(500).optional().default(150),
  isRequired: z.boolean().optional().default(false),
  isSubitemColumn: z.boolean().optional().default(false),
  settings: z.record(z.unknown()).optional().default({}),
});

export const updateColumnSchema = z.object({
  title: z.string().min(1).max(100).optional(),
  width: z.number().int().min(50).max(500).optional(),
  isRequired: z.boolean().optional(),
  settings: z.record(z.unknown()).optional(),
});

export const reorderColumnsSchema = z.object({
  columnIds: z.array(z.string().cuid()).min(1),
});

// ============================================================================
// ITEM GROUP SCHEMAS
// ============================================================================

export const createGroupSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional().default('#6366f1'),
  position: z.number().int().min(0).optional(),
});

export const updateGroupSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  position: z.number().int().min(0).optional(),
  collapsed: z.boolean().optional(),
});

export const reorderGroupsSchema = z.object({
  groupIds: z.array(z.string().cuid()).min(1),
});

// ============================================================================
// ITEM SCHEMAS
// ============================================================================

export const createItemSchema = z.object({
  name: z.string().min(1, 'Name is required').max(500),
  groupId: z.string().cuid(),
  position: z.number().int().min(0).optional(),
  parentId: z.string().cuid().optional(), // For subitems
  values: z.array(z.object({
    columnId: z.string().cuid(),
    value: z.record(z.unknown()),
  })).optional(),
});

export const updateItemSchema = z.object({
  name: z.string().min(1).max(500).optional(),
  groupId: z.string().cuid().optional(),
  position: z.number().int().min(0).optional(),
});

export const updateItemValueSchema = z.object({
  value: z.record(z.unknown()),
});

export const batchUpdateValuesSchema = z.object({
  values: z.array(z.object({
    columnId: z.string().cuid(),
    value: z.record(z.unknown()),
  })).min(1),
});

export const moveItemSchema = z.object({
  groupId: z.string().cuid(),
  position: z.number().int().min(0),
});

export const itemFiltersSchema = paginationSchema.merge(sortSchema).extend({
  groupId: z.string().cuid().optional(),
  search: z.string().optional(),
  parentId: z.string().cuid().nullable().optional(),
});

// ============================================================================
// COMMENT SCHEMAS
// ============================================================================

export const createCommentSchema = z.object({
  content: z.string().min(1, 'Content is required').max(10000),
  mentions: z.array(z.string().cuid()).optional().default([]),
});

export const updateCommentSchema = z.object({
  content: z.string().min(1).max(10000),
});

// ============================================================================
// ATTACHMENT SCHEMAS
// ============================================================================

export const createAttachmentSchema = z.object({
  fileName: z.string().min(1, 'File name is required').max(255),
  fileUrl: z.string().url('Invalid URL'),
  fileSize: z.number().int().positive(),
  mimeType: z.string().max(100),
});

export const attachmentFiltersSchema = paginationSchema;

// ============================================================================
// TYPE EXPORTS
// ============================================================================

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
export type CreateBoardInput = z.infer<typeof createBoardSchema>;
export type UpdateBoardInput = z.infer<typeof updateBoardSchema>;
export type CreateColumnInput = z.infer<typeof createColumnSchema>;
export type UpdateColumnInput = z.infer<typeof updateColumnSchema>;
export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type CreateItemInput = z.infer<typeof createItemSchema>;
export type UpdateItemInput = z.infer<typeof updateItemSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
