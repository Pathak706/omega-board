/**
 * Migration Types
 * Type definitions for file upload and parsing
 */

// ============================================================================
// PARSED BOARD STRUCTURE
// ============================================================================

export type ColumnTypeGuess = 
  | 'text' 
  | 'number' 
  | 'status' 
  | 'date' 
  | 'people' 
  | 'checkbox' 
  | 'email'
  | 'url'
  | 'phone'
  | 'rating'
  | 'timeline'
  | 'other';

export interface ParsedColumn {
  originalName: string;
  typeGuess: ColumnTypeGuess;
  confidence: number;  // 0-1 confidence in the guess
  sampleValues: string[];  // Sample values for review
  uniqueValues?: string[];  // For status/dropdown columns
}

export interface ParsedSubitem {
  originalId?: string;
  name: string;
  values: Record<string, unknown>;  // key: column originalName
}

export interface ParsedItem {
  originalId?: string;
  name: string;
  groupName?: string;
  values: Record<string, unknown>;  // key: column originalName
  subitems?: ParsedSubitem[];
}

export interface ParsedBoard {
  name: string;
  description?: string;
  sourceFile: string;
  columns: ParsedColumn[];
  groups: string[];  // Unique group names found
  items: ParsedItem[];
  warnings: string[];  // Any parsing warnings
  stats: {
    totalItems: number;
    totalSubitems: number;
    totalColumns: number;
    totalGroups: number;
  };
}

// ============================================================================
// UPLOAD CONFIGURATION
// ============================================================================

export interface UploadConfig {
  maxFileSizeBytes: number;
  allowedMimeTypes: string[];
  allowedExtensions: string[];
  tempDirectory: string;
}

export const DEFAULT_UPLOAD_CONFIG: UploadConfig = {
  maxFileSizeBytes: 50 * 1024 * 1024,  // 50MB
  allowedMimeTypes: [
    'text/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/octet-stream',  // Some systems send this for CSV
  ],
  allowedExtensions: ['.csv', '.xlsx', '.xls'],
  tempDirectory: '/tmp/migrations',
};

// ============================================================================
// JOB RESPONSE
// ============================================================================

export interface MigrationJobSummary {
  jobId: string;
  status: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  boardName?: string;
  columnsCount?: number;
  itemsCount?: number;
  subitemsCount?: number;
  columns?: Array<{
    name: string;
    typeGuess: ColumnTypeGuess;
    confidence: number;
  }>;
  groups?: string[];
  createdAt: Date;
  errorMessage?: string;
}

// ============================================================================
// IMPORT PREVIEW TYPES (for Import Wizard UI)
// ============================================================================

export type TargetColumnType = 
  | 'TEXT'
  | 'LONG_TEXT'
  | 'NUMBER'
  | 'STATUS'
  | 'DATE'
  | 'TIMELINE'
  | 'PEOPLE'
  | 'CHECKBOX'
  | 'URL'
  | 'EMAIL'
  | 'PHONE'
  | 'RATING'
  | 'DROPDOWN'
  | 'TAGS';

export interface ColumnMapping {
  originalName: string;
  guessedType: ColumnTypeGuess;
  targetColumnType: TargetColumnType;
  willCreateNewColumn: boolean;
  existingColumnId?: string;  // If mapping to existing column
  sampleValues: string[];
  uniqueValues?: string[];  // For status/dropdown - values that will become options
  warnings: string[];
}

export interface MappedValue {
  columnName: string;
  originalValue: unknown;
  transformedValue: unknown;
  targetType: TargetColumnType;
  isValid: boolean;
  validationError?: string;
}

export interface ItemPreview {
  originalId?: string;
  name: string;
  groupName?: string;
  mappedValues: MappedValue[];
  subitemsCount: number;
  warnings: string[];
}

export interface GroupPreview {
  name: string;
  color: string;
  itemCount: number;
}

export interface BoardImportPreview {
  workspaceId: string;
  workspaceName: string;
  suggestedBoardName: string;
  description?: string;
  
  // Column mappings
  columns: ColumnMapping[];
  
  // Group info
  groups: GroupPreview[];
  
  // Sample items for preview (first N items)
  itemsSample: ItemPreview[];
  sampleSize: number;
  
  // Stats
  totalItems: number;
  totalSubitems: number;
  totalColumns: number;
  totalGroups: number;
  
  // Validation results
  blockingErrors: string[];      // Must fix before import
  nonBlockingWarnings: string[]; // Can proceed but should review
  
  // Import readiness
  canImport: boolean;
  
  // Metadata for wizard
  sourceFile: string;
  jobId: string;
}

// ============================================================================
// VALIDATION CONSTANTS
// ============================================================================

export const VALIDATION_LIMITS = {
  MAX_TEXT_LENGTH: 10000,
  MAX_LONG_TEXT_LENGTH: 100000,
  MAX_BOARD_NAME_LENGTH: 255,
  MAX_COLUMN_NAME_LENGTH: 255,
  MAX_ITEM_NAME_LENGTH: 1000,
  MAX_STATUS_OPTIONS: 50,
  PREVIEW_SAMPLE_SIZE: 20,
};

export const DEFAULT_GROUP_COLORS = [
  '#579bfc',  // Blue
  '#a25ddc',  // Purple
  '#00c875',  // Green
  '#e2445c',  // Red
  '#fdab3d',  // Orange
  '#ffcb00',  // Yellow
  '#00d2d2',  // Cyan
  '#ff158a',  // Pink
];
