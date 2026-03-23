// ============================================================================
// FILTER & SORT TYPE DEFINITIONS
// ============================================================================

import { ColumnType } from '@prisma/client';

// Filter operators per column type
export type TextOperator = 'equals' | 'notEquals' | 'contains' | 'notContains' | 'startsWith' | 'endsWith' | 'isEmpty' | 'isNotEmpty';
export type NumberOperator = 'equals' | 'notEquals' | 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'isEmpty' | 'isNotEmpty';
export type DateOperator = 'equals' | 'notEquals' | 'before' | 'after' | 'between' | 'today' | 'yesterday' | 'thisWeek' | 'lastWeek' | 'thisMonth' | 'lastMonth' | 'pastDue' | 'isEmpty' | 'isNotEmpty';
export type StatusOperator = 'equals' | 'notEquals' | 'in' | 'notIn' | 'isEmpty' | 'isNotEmpty';
export type PeopleOperator = 'includes' | 'notIncludes' | 'includesMe' | 'isEmpty' | 'isNotEmpty';
export type CheckboxOperator = 'equals';
export type RatingOperator = 'equals' | 'notEquals' | 'gt' | 'gte' | 'lt' | 'lte' | 'isEmpty' | 'isNotEmpty';

export type FilterOperator = 
  | TextOperator 
  | NumberOperator 
  | DateOperator 
  | StatusOperator 
  | PeopleOperator 
  | CheckboxOperator 
  | RatingOperator;

// Operator definitions per column type
export const OPERATORS_BY_TYPE: Record<ColumnType, FilterOperator[]> = {
  TEXT: ['equals', 'notEquals', 'contains', 'notContains', 'startsWith', 'endsWith', 'isEmpty', 'isNotEmpty'],
  LONG_TEXT: ['equals', 'notEquals', 'contains', 'notContains', 'isEmpty', 'isNotEmpty'],
  NUMBER: ['equals', 'notEquals', 'gt', 'gte', 'lt', 'lte', 'between', 'isEmpty', 'isNotEmpty'],
  STATUS: ['equals', 'notEquals', 'in', 'notIn', 'isEmpty', 'isNotEmpty'],
  DATE: ['equals', 'notEquals', 'before', 'after', 'between', 'today', 'yesterday', 'thisWeek', 'lastWeek', 'thisMonth', 'lastMonth', 'pastDue', 'isEmpty', 'isNotEmpty'],
  TIMELINE: ['equals', 'notEquals', 'before', 'after', 'between', 'isEmpty', 'isNotEmpty'],
  PEOPLE: ['includes', 'notIncludes', 'includesMe', 'isEmpty', 'isNotEmpty'],
  CHECKBOX: ['equals'],
  URL: ['equals', 'notEquals', 'contains', 'isEmpty', 'isNotEmpty'],
  EMAIL: ['equals', 'notEquals', 'contains', 'isEmpty', 'isNotEmpty'],
  PHONE: ['equals', 'notEquals', 'contains', 'isEmpty', 'isNotEmpty'],
  RATING: ['equals', 'notEquals', 'gt', 'gte', 'lt', 'lte', 'isEmpty', 'isNotEmpty'],
  DROPDOWN: ['equals', 'notEquals', 'in', 'notIn', 'isEmpty', 'isNotEmpty'],
  TAGS: ['includes', 'notIncludes', 'isEmpty', 'isNotEmpty'],
  DEPENDENCY: ['includes', 'notIncludes', 'isEmpty', 'isNotEmpty'],
  FILES: ['isEmpty', 'isNotEmpty'],
  FORMULA: ['equals', 'notEquals', 'contains', 'isEmpty', 'isNotEmpty'],
  MIRROR: ['equals', 'notEquals', 'contains', 'isEmpty', 'isNotEmpty'],
  TIME_TRACKING: ['gt', 'gte', 'lt', 'lte', 'isEmpty', 'isNotEmpty'],
  CREATION_LOG: ['before', 'after', 'between', 'isEmpty', 'isNotEmpty'],
  LAST_UPDATED: ['before', 'after', 'between', 'isEmpty', 'isNotEmpty'],
  AUTO_NUMBER: ['equals', 'notEquals', 'gt', 'gte', 'lt', 'lte'],
  PRIORITY: ['equals', 'notEquals', 'in', 'notIn', 'isEmpty', 'isNotEmpty'],
  CONNECT_BOARDS: ['includes', 'notIncludes', 'isEmpty', 'isNotEmpty'],
};

// Human-readable operator labels
export const OPERATOR_LABELS: Record<FilterOperator, string> = {
  equals: 'is',
  notEquals: 'is not',
  contains: 'contains',
  notContains: 'does not contain',
  startsWith: 'starts with',
  endsWith: 'ends with',
  isEmpty: 'is empty',
  isNotEmpty: 'is not empty',
  gt: 'greater than',
  gte: 'greater than or equal',
  lt: 'less than',
  lte: 'less than or equal',
  between: 'is between',
  before: 'is before',
  after: 'is after',
  today: 'is today',
  yesterday: 'is yesterday',
  thisWeek: 'is this week',
  lastWeek: 'is last week',
  thisMonth: 'is this month',
  lastMonth: 'is last month',
  pastDue: 'is past due',
  in: 'is any of',
  notIn: 'is none of',
  includes: 'includes',
  notIncludes: 'does not include',
  includesMe: 'includes me',
};

// Single filter condition
export interface FilterCondition {
  id: string;
  columnId: string;
  columnType: ColumnType;
  operator: FilterOperator;
  value?: string | number | boolean | string[] | null;
  value2?: string | number | null; // For 'between' operator
}

// Filter group (AND/OR)
export type FilterLogic = 'AND' | 'OR';

export interface FilterGroup {
  id: string;
  logic: FilterLogic;
  conditions: FilterCondition[];
}

// Root filter structure (groups combined with AND)
export interface FilterDefinition {
  groups: FilterGroup[];
}

// Sort direction
export type SortDirection = 'asc' | 'desc';

// Single sort descriptor
export interface SortDescriptor {
  columnId: string;
  direction: SortDirection;
}

// Complete query parameters
export interface BoardQueryParams {
  filters?: FilterDefinition;
  sorts?: SortDescriptor[];
  page?: number;
  pageSize?: number;
  search?: string; // Global text search across item names
}

// Paginated response
export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

// Saved view input/output
export interface CreateViewInput {
  name: string;
  description?: string;
  filters?: FilterDefinition;
  sorts?: SortDescriptor[];
  hiddenColumnIds?: string[];
  isDefault?: boolean;
  isShared?: boolean;
}

export interface UpdateViewInput {
  name?: string;
  description?: string;
  filters?: FilterDefinition;
  sorts?: SortDescriptor[];
  hiddenColumnIds?: string[];
  isDefault?: boolean;
  isShared?: boolean;
}

export interface BoardViewResponse {
  id: string;
  boardId: string;
  ownerId: string;
  name: string;
  description: string | null;
  filters: FilterDefinition;
  sorts: SortDescriptor[];
  hiddenColumnIds: string[];
  isDefault: boolean;
  isShared: boolean;
  createdAt: Date;
  updatedAt: Date;
  owner?: {
    id: string;
    firstName: string;
    lastName: string;
  };
}
