/**
 * Monday.com Import Types
 * Type definitions for importing Monday.com data into our system
 */

// ============================================================================
// MONDAY.COM API TYPES
// ============================================================================

export interface MondayBoard {
  id: string;
  name: string;
  description?: string;
  board_color?: string;
  columns: MondayColumn[];
  groups: MondayGroup[];
  items_page?: {
    items: MondayItem[];
  };
  items?: MondayItem[]; // Alternative structure
}

export interface MondayColumn {
  id: string;
  title: string;
  type: string;
  width?: number;
  settings_str?: string;
}

export interface MondayGroup {
  id: string;
  title: string;
  color?: string;
  position?: number;
}

export interface MondayItem {
  id: string;
  name: string;
  group?: {
    id: string;
    title: string;
  };
  column_values: MondayColumnValue[];
  subitems?: MondayItem[];
  updates?: MondayUpdate[];
  assets?: MondayAsset[];
  creator?: MondayUser;
  created_at?: string;
  updated_at?: string;
}

export interface MondayColumnValue {
  id: string;
  text?: string;
  value?: string; // JSON string
  type?: string;
}

export interface MondayUpdate {
  id: string;
  body: string;
  creator?: MondayUser;
  created_at: string;
  updated_at?: string;
}

export interface MondayAsset {
  id: string;
  name: string;
  url: string;
  file_size?: number;
  file_extension?: string;
  uploaded_by?: MondayUser;
  created_at?: string;
}

export interface MondayUser {
  id: number;
  name: string;
  email: string;
}

// ============================================================================
// IMPORT CONFIGURATION
// ============================================================================

export type ImportSource = 'csv' | 'json' | 'api';
export type ImportMode = 'create_only' | 'upsert' | 'update_only';
export type ConflictResolution = 'skip' | 'overwrite' | 'merge';
export type UnknownUserStrategy = 'create_placeholder' | 'map_to_importer' | 'skip' | 'store_as_text';
export type AttachmentMode = 'link_only' | 'reupload' | 'skip';

export interface ImportConfig {
  // Source
  source: ImportSource;
  filePath?: string;
  jsonData?: MondayBoard;
  
  // Target
  workspaceId: string;
  creatorId: string;
  
  // Behavior
  mode: ImportMode;
  conflictResolution: ConflictResolution;
  
  // User handling
  unknownUserStrategy: UnknownUserStrategy;
  // Monday user ID -> {name, email} mapping for resolving people columns
  mondayUserMap?: Map<number, { name: string; email: string }>;
  
  // Files
  attachmentMode: AttachmentMode;
  
  // Performance
  batchSize: number;
  dryRun: boolean;
  
  // Callbacks
  onProgress?: (progress: ImportProgress) => void;
  onError?: (error: ImportError) => void;
  onWarning?: (warning: ImportWarning) => void;
}

export const DEFAULT_IMPORT_CONFIG: Partial<ImportConfig> = {
  mode: 'upsert',
  conflictResolution: 'overwrite',
  unknownUserStrategy: 'store_as_text',
  attachmentMode: 'link_only',
  batchSize: 100,
  dryRun: false,
};

// ============================================================================
// IMPORT CONTEXT (Runtime State)
// ============================================================================

export interface ImportContext {
  config: ImportConfig;
  
  // Lookup maps (populated during import)
  userMap: Map<string, string>;       // mondayEmail → ourUserId
  mondayUserIdMap: Map<number, { name: string; email: string }>; // mondayUserId → {name, email}
  groupMap: Map<string, string>;      // mondayGroupId → ourGroupId
  columnMap: Map<string, string>;     // mondayColumnId → ourColumnId
  itemMap: Map<string, string>;       // mondayItemId → ourItemId
  columnTypes: Map<string, string>;   // mondayColumnId → columnType
  columnSettings: Map<string, Record<string, unknown>>; // columnId → settings (for status labels)
  
  // Target IDs
  boardId?: string;
  
  // Stats
  stats: ImportStats;
  errors: ImportError[];
  warnings: ImportWarning[];
}

// ============================================================================
// IMPORT RESULTS
// ============================================================================

export interface ImportProgress {
  phase: 'parsing' | 'users' | 'board' | 'columns' | 'groups' | 'items' | 'values' | 'subitems' | 'comments' | 'attachments' | 'complete';
  current: number;
  total: number;
  entity?: string;
  message?: string;
}

export interface ImportStats {
  boards: EntityStats;
  groups: EntityStats;
  columns: EntityStats;
  items: EntityStats;
  values: EntityStats;
  subitems: EntityStats;
  comments: EntityStats;
  attachments: EntityStats;
}

export interface EntityStats {
  created: number;
  updated: number;
  skipped: number;
  failed: number;
}

export interface ImportResult {
  success: boolean;
  boardId?: string;
  stats: ImportStats;
  errors: ImportError[];
  warnings: ImportWarning[];
  duration: number; // milliseconds
}

export interface ImportError {
  entity: 'board' | 'group' | 'column' | 'item' | 'value' | 'subitem' | 'comment' | 'attachment';
  mondayId?: string;
  field?: string;
  message: string;
  raw?: unknown;
}

export interface ImportWarning {
  type: 'unknown_user' | 'unknown_column_type' | 'date_parse_failed' | 'value_parse_failed' | 'missing_group' | 'missing_column';
  message: string;
  suggestion?: string;
  mondayId?: string;
}

// ============================================================================
// COLUMN TYPE MAPPING
// ============================================================================

export type ColumnType = 
  | 'TEXT' | 'LONG_TEXT' | 'NUMBER' | 'STATUS' | 'DATE' | 'TIMELINE'
  | 'PEOPLE' | 'CHECKBOX' | 'URL' | 'EMAIL' | 'PHONE' | 'RATING'
  | 'DROPDOWN' | 'TAGS' | 'DEPENDENCY' | 'FILES' | 'FORMULA' | 'MIRROR';

export const MONDAY_COLUMN_TYPE_MAP: Record<string, ColumnType> = {
  'name': 'TEXT',
  'text': 'TEXT',
  'long_text': 'LONG_TEXT',
  'numbers': 'NUMBER',
  'status': 'STATUS',
  'color': 'STATUS',
  'date': 'DATE',
  'timeline': 'TIMELINE',
  'people': 'PEOPLE',
  'checkbox': 'CHECKBOX',
  'link': 'URL',
  'email': 'EMAIL',
  'phone': 'PHONE',
  'rating': 'RATING',
  'dropdown': 'DROPDOWN',
  'tags': 'TAGS',
  'dependency': 'DEPENDENCY',
  'file': 'FILES',
  'formula': 'FORMULA',
  'mirror': 'MIRROR',
  'country': 'DROPDOWN',
  'world_clock': 'TEXT',
  'week': 'DATE',
  'hour': 'TEXT',
  'location': 'TEXT',
  'vote': 'NUMBER',
  'auto_number': 'NUMBER',
  'creation_log': 'DATE',
  'last_updated': 'DATE',
  'item_id': 'TEXT',
};

// ============================================================================
// MONDAY.COM COLORS
// ============================================================================

export const MONDAY_GROUP_COLORS: Record<string, string> = {
  'bright-blue': '#579bfc',
  'purple': '#a25ddc',
  'green': '#00c875',
  'red': '#e2445c',
  'orange': '#fdab3d',
  'yellow': '#ffcb00',
  'dark-yellow': '#cab641',
  'lime-green': '#9cd326',
  'dark-green': '#037f4c',
  'blue': '#0086c0',
  'light-blue': '#66ccff',
  'dark-red': '#bb3354',
  'pink': '#ff158a',
  'light-pink': '#ff5ac4',
  'dark-purple': '#784bd1',
  'brown': '#7f5347',
  'gray': '#c4c4c4',
  'dark-gray': '#333333',
};

// ============================================================================
// CSV PARSING TYPES
// ============================================================================

export interface CSVRow {
  Name: string;
  Group?: string;
  Subitems?: string;
  [columnTitle: string]: string | undefined;
}

export interface CSVParseResult {
  headers: string[];
  rows: CSVRow[];
  groupNames: Set<string>;
}
