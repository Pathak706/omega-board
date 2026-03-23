// ============================================================================
// FILTER & SORT TYPE DEFINITIONS (Frontend)
// ============================================================================

// Filter operators per column type
export type TextOperator = 'equals' | 'notEquals' | 'contains' | 'notContains' | 'startsWith' | 'endsWith' | 'isEmpty' | 'isNotEmpty';
export type NumberOperator = 'equals' | 'notEquals' | 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'isEmpty' | 'isNotEmpty';
export type DateOperator = 'equals' | 'notEquals' | 'before' | 'after' | 'between' | 'today' | 'yesterday' | 'thisWeek' | 'lastWeek' | 'thisMonth' | 'lastMonth' | 'pastDue' | 'isEmpty' | 'isNotEmpty';
export type StatusOperator = 'equals' | 'notEquals' | 'in' | 'notIn' | 'isEmpty' | 'isNotEmpty';
export type PeopleOperator = 'includes' | 'notIncludes' | 'includesMe' | 'isEmpty' | 'isNotEmpty';
export type CheckboxOperator = 'equals';

export type FilterOperator = 
  | TextOperator 
  | NumberOperator 
  | DateOperator 
  | StatusOperator 
  | PeopleOperator 
  | CheckboxOperator;

export type ColumnType =
  | 'TEXT' | 'LONG_TEXT' | 'NUMBER' | 'STATUS' | 'DATE' | 'TIMELINE'
  | 'PEOPLE' | 'CHECKBOX' | 'URL' | 'EMAIL' | 'PHONE' | 'RATING'
  | 'DROPDOWN' | 'TAGS' | 'DEPENDENCY' | 'FILES' | 'FORMULA' | 'MIRROR'
  | 'TIME_TRACKING' | 'CREATION_LOG' | 'LAST_UPDATED' | 'AUTO_NUMBER' | 'PRIORITY' | 'CONNECT_BOARDS';

// Operator definitions per column type
export const OPERATORS_BY_TYPE: Record<ColumnType, { value: FilterOperator; label: string }[]> = {
  TEXT: [
    { value: 'equals', label: 'is' },
    { value: 'notEquals', label: 'is not' },
    { value: 'contains', label: 'contains' },
    { value: 'notContains', label: 'does not contain' },
    { value: 'startsWith', label: 'starts with' },
    { value: 'endsWith', label: 'ends with' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  LONG_TEXT: [
    { value: 'contains', label: 'contains' },
    { value: 'notContains', label: 'does not contain' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  NUMBER: [
    { value: 'equals', label: '=' },
    { value: 'notEquals', label: '≠' },
    { value: 'gt', label: '>' },
    { value: 'gte', label: '≥' },
    { value: 'lt', label: '<' },
    { value: 'lte', label: '≤' },
    { value: 'between', label: 'between' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  STATUS: [
    { value: 'equals', label: 'is' },
    { value: 'notEquals', label: 'is not' },
    { value: 'in', label: 'is any of' },
    { value: 'notIn', label: 'is none of' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  DATE: [
    { value: 'equals', label: 'is' },
    { value: 'before', label: 'is before' },
    { value: 'after', label: 'is after' },
    { value: 'between', label: 'is between' },
    { value: 'today', label: 'is today' },
    { value: 'yesterday', label: 'is yesterday' },
    { value: 'thisWeek', label: 'is this week' },
    { value: 'lastWeek', label: 'is last week' },
    { value: 'thisMonth', label: 'is this month' },
    { value: 'lastMonth', label: 'is last month' },
    { value: 'pastDue', label: 'is past due' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  TIMELINE: [
    { value: 'before', label: 'ends before' },
    { value: 'after', label: 'starts after' },
    { value: 'between', label: 'overlaps with' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  PEOPLE: [
    { value: 'includes', label: 'includes' },
    { value: 'notIncludes', label: 'does not include' },
    { value: 'includesMe', label: 'includes me' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  CHECKBOX: [
    { value: 'equals', label: 'is' },
  ],
  URL: [
    { value: 'contains', label: 'contains' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  EMAIL: [
    { value: 'equals', label: 'is' },
    { value: 'contains', label: 'contains' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  PHONE: [
    { value: 'contains', label: 'contains' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  RATING: [
    { value: 'equals', label: '=' },
    { value: 'gte', label: '≥' },
    { value: 'lte', label: '≤' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  DROPDOWN: [
    { value: 'equals', label: 'is' },
    { value: 'notEquals', label: 'is not' },
    { value: 'in', label: 'is any of' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  TAGS: [
    { value: 'includes', label: 'includes' },
    { value: 'notIncludes', label: 'does not include' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  DEPENDENCY: [
    { value: 'includes', label: 'includes' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  FILES: [
    { value: 'isEmpty', label: 'has no files' },
    { value: 'isNotEmpty', label: 'has files' },
  ],
  FORMULA: [
    { value: 'contains', label: 'contains' },
    { value: 'isEmpty', label: 'is empty' },
  ],
  MIRROR: [
    { value: 'contains', label: 'contains' },
    { value: 'isEmpty', label: 'is empty' },
  ],
  TIME_TRACKING: [
    { value: 'gt', label: 'greater than' },
    { value: 'lt', label: 'less than' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  CREATION_LOG: [
    { value: 'before', label: 'before' },
    { value: 'after', label: 'after' },
    { value: 'isEmpty', label: 'is empty' },
  ],
  LAST_UPDATED: [
    { value: 'before', label: 'before' },
    { value: 'after', label: 'after' },
    { value: 'isEmpty', label: 'is empty' },
  ],
  AUTO_NUMBER: [
    { value: 'equals', label: 'is' },
    { value: 'gt', label: 'greater than' },
    { value: 'lt', label: 'less than' },
  ],
  PRIORITY: [
    { value: 'equals', label: 'is' },
    { value: 'notEquals', label: 'is not' },
    { value: 'isEmpty', label: 'is empty' },
    { value: 'isNotEmpty', label: 'is not empty' },
  ],
  CONNECT_BOARDS: [
    { value: 'isEmpty', label: 'has no connections' },
    { value: 'isNotEmpty', label: 'has connections' },
  ],
};

// Check if operator requires a value input
export const OPERATORS_WITHOUT_VALUE: FilterOperator[] = [
  'isEmpty', 'isNotEmpty', 'today', 'yesterday', 'thisWeek', 'lastWeek', 'thisMonth', 'lastMonth', 'pastDue', 'includesMe'
];

// Single filter condition
export interface FilterCondition {
  id: string;
  columnId: string;
  columnType: ColumnType;
  operator: FilterOperator;
  value?: string | number | boolean | string[] | null;
  value2?: string | number | null;
  // Store column settings for STATUS/DROPDOWN to avoid lookup timing issues
  columnSettings?: Record<string, unknown>;
}

// Filter group (AND/OR)
export type FilterLogic = 'AND' | 'OR';

export interface FilterGroup {
  id: string;
  logic: FilterLogic;
  conditions: FilterCondition[];
}

// Root filter structure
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

// Saved view
export interface BoardView {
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
  createdAt: string;
  updatedAt: string;
  owner?: {
    id: string;
    firstName: string;
    lastName: string;
  };
}

// Pagination
export interface PaginationInfo {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}
