/**
 * Monday.com CSV Parser
 * Parses CSV exports from Monday.com into the import format
 */

import { parse } from 'csv-parse/sync';
import * as XLSX from 'xlsx';
import {
  MondayBoard,
  MondayColumn,
  MondayGroup,
  MondayItem,
  MondayColumnValue,
  CSVRow,
  MONDAY_COLUMN_TYPE_MAP,
  ColumnType,
} from './types';

// ============================================================================
// CSV PARSING
// ============================================================================

export interface CSVParseOptions {
  boardName: string;
  boardDescription?: string;
  inferColumnTypes?: boolean;
  defaultColumnType?: ColumnType;
}

export function parseCSV(
  csvContent: string,
  options: CSVParseOptions
): MondayBoard {
  // Parse CSV content
  const records = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  }) as CSVRow[];

  if (records.length === 0) {
    throw new Error('CSV file is empty or has no data rows');
  }

  // Extract headers from first record
  const firstRecord = records[0];
  if (!firstRecord) {
    throw new Error('CSV file is empty or has no data rows');
  }
  const headers = Object.keys(firstRecord);
  
  // Identify special columns
  const nameColumnIndex = findColumnIndex(headers, ['name', 'item', 'task', 'title']);
  const groupColumnIndex = findColumnIndex(headers, ['group', 'section', 'category']);
  const subitemsColumnIndex = findColumnIndex(headers, ['subitems', 'sub-items', 'subtasks']);
  
  if (nameColumnIndex === -1) {
    throw new Error('Could not find Name column in CSV. Expected columns: Name, Item, Task, or Title');
  }

  const nameColumn = headers[nameColumnIndex] || 'Name';
  const groupColumn = groupColumnIndex !== -1 ? (headers[groupColumnIndex] || null) : null;
  const subitemsColumn = subitemsColumnIndex !== -1 ? (headers[subitemsColumnIndex] || null) : null;

  // Build columns (excluding special columns)
  const dataColumns = headers.filter((h, i) => 
    i !== nameColumnIndex && 
    i !== groupColumnIndex && 
    i !== subitemsColumnIndex
  );

  const columns = buildColumns(dataColumns, records, options);

  // Extract unique groups
  const groups = extractGroups(records, groupColumn);

  // Build items
  const items = buildItems(records, {
    nameColumn,
    groupColumn,
    subitemsColumn,
    dataColumns,
    columns,
    groups,
  });

  // Construct the board
  return {
    id: `csv_import_${Date.now()}`,
    name: options.boardName,
    description: options.boardDescription,
    columns: [
      { id: 'name', title: 'Name', type: 'name' },
      ...columns,
    ],
    groups,
    items,
  };
}

// ============================================================================
// COLUMN BUILDING
// ============================================================================

function buildColumns(
  headers: string[],
  records: CSVRow[],
  options: CSVParseOptions
): MondayColumn[] {
  return headers.map((header, index) => {
    const columnId = `col_${index}_${sanitizeId(header)}`;
    const type = options.inferColumnTypes 
      ? inferColumnType(header, records.map(r => (r[header] as string) || ''))
      : (options.defaultColumnType || 'TEXT');

    const settings: Record<string, unknown> = {};
    
    // For status/dropdown columns, extract unique values as labels
    if (type === 'STATUS' || type === 'DROPDOWN') {
      const uniqueValues = new Set<string>();
      records.forEach(r => {
        const val = r[header];
        if (val && val.trim()) uniqueValues.add(val.trim());
      });
      
      const labels: Record<string, { label: string; color: string }> = {};
      let i = 0;
      const colors = ['#00c875', '#fdab3d', '#e2445c', '#0086c0', '#a25ddc', '#579bfc'];
      uniqueValues.forEach(val => {
        labels[String(i)] = { label: val, color: colors[i % colors.length] || '#c4c4c4' };
        i++;
      });
      settings.labels = labels;
    }

    return {
      id: columnId,
      title: header,
      type: mapToMondayType(type),
      settings_str: JSON.stringify(settings),
    };
  });
}

function inferColumnType(header: string, values: string[]): ColumnType {
  const headerLower = header.toLowerCase();
  
  // Check header name patterns
  if (headerLower.includes('status') || headerLower.includes('state')) return 'STATUS';
  if (headerLower.includes('date') || headerLower.includes('due') || headerLower.includes('deadline')) return 'DATE';
  if (headerLower.includes('email')) return 'EMAIL';
  if (headerLower.includes('phone') || headerLower.includes('tel')) return 'PHONE';
  if (headerLower.includes('url') || headerLower.includes('link') || headerLower.includes('website')) return 'URL';
  if (headerLower.includes('owner') || headerLower.includes('assignee') || headerLower.includes('person') || headerLower.includes('assigned')) return 'PEOPLE';
  if (headerLower.includes('priority') || headerLower.includes('type') || headerLower.includes('category')) return 'DROPDOWN';
  if (headerLower.includes('tag')) return 'TAGS';
  if (headerLower.includes('checkbox') || headerLower.includes('done') || headerLower.includes('complete')) return 'CHECKBOX';
  if (headerLower.includes('rating') || headerLower.includes('score')) return 'RATING';
  if (headerLower.includes('timeline')) return 'TIMELINE';
  if (headerLower.includes('description') || headerLower.includes('notes') || headerLower.includes('comment')) return 'LONG_TEXT';
  
  // Analyze values
  const nonEmptyValues = values.filter(v => v && v.trim());
  if (nonEmptyValues.length === 0) return 'TEXT';
  
  // Check if all values are numbers
  const allNumbers = nonEmptyValues.every(v => !isNaN(parseFloat(v.replace(/[,$]/g, ''))));
  if (allNumbers) return 'NUMBER';
  
  // Check if all values look like dates
  const datePattern = /^\d{4}-\d{2}-\d{2}$|^\d{1,2}\/\d{1,2}\/\d{2,4}$/;
  const allDates = nonEmptyValues.every(v => datePattern.test(v) || !isNaN(Date.parse(v)));
  if (allDates && nonEmptyValues.length > 0) return 'DATE';
  
  // Check if values look like emails
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const allEmails = nonEmptyValues.every(v => emailPattern.test(v));
  if (allEmails) return 'EMAIL';
  
  // Check if values look like URLs
  const urlPattern = /^https?:\/\//i;
  const allUrls = nonEmptyValues.every(v => urlPattern.test(v));
  if (allUrls) return 'URL';
  
  // Check if boolean-like
  const booleanValues = ['yes', 'no', 'true', 'false', '1', '0', 'v', 'x', '✓', '✔'];
  const allBoolean = nonEmptyValues.every(v => booleanValues.includes(v.toLowerCase()));
  if (allBoolean) return 'CHECKBOX';
  
  // Check if limited set of values (status/dropdown)
  const uniqueValues = new Set(nonEmptyValues);
  if (uniqueValues.size <= 10 && uniqueValues.size < nonEmptyValues.length / 2) {
    return 'STATUS';
  }
  
  // Default to text
  return 'TEXT';
}

function mapToMondayType(columnType: ColumnType): string {
  const reverseMap: Record<ColumnType, string> = {
    TEXT: 'text',
    LONG_TEXT: 'long_text',
    NUMBER: 'numbers',
    STATUS: 'status',
    DATE: 'date',
    TIMELINE: 'timeline',
    PEOPLE: 'people',
    CHECKBOX: 'checkbox',
    URL: 'link',
    EMAIL: 'email',
    PHONE: 'phone',
    RATING: 'rating',
    DROPDOWN: 'dropdown',
    TAGS: 'tags',
    DEPENDENCY: 'dependency',
    FILES: 'file',
    FORMULA: 'formula',
    MIRROR: 'mirror',
  };
  return reverseMap[columnType] || 'text';
}

// ============================================================================
// GROUP EXTRACTION
// ============================================================================

function extractGroups(records: CSVRow[], groupColumn: string | null): MondayGroup[] {
  const groups: MondayGroup[] = [];
  const seenGroups = new Set<string>();
  
  const colors = ['#579bfc', '#a25ddc', '#00c875', '#e2445c', '#fdab3d', '#ffcb00'];
  
  if (!groupColumn) {
    // Create a default group
    groups.push({
      id: 'default_group',
      title: 'Items',
      color: colors[0],
      position: 0,
    });
    return groups;
  }
  
  let position = 0;
  for (const record of records) {
    const groupName = record[groupColumn]?.trim() || 'Ungrouped';
    
    if (!seenGroups.has(groupName)) {
      seenGroups.add(groupName);
      groups.push({
        id: `group_${position}_${sanitizeId(groupName)}`,
        title: groupName,
        color: colors[position % colors.length],
        position,
      });
      position++;
    }
  }
  
  return groups;
}

// ============================================================================
// ITEM BUILDING
// ============================================================================

interface ItemBuildContext {
  nameColumn: string;
  groupColumn: string | null;
  subitemsColumn: string | null;
  dataColumns: string[];
  columns: MondayColumn[];
  groups: MondayGroup[];
}

function buildItems(records: CSVRow[], ctx: ItemBuildContext): MondayItem[] {
  const items: MondayItem[] = [];
  const groupPositions = new Map<string, number>();
  
  // Build column ID lookup
  const columnIdMap = new Map<string, string>();
  ctx.columns.forEach(col => {
    columnIdMap.set(col.title, col.id);
  });
  
  // Build group ID lookup
  const groupIdMap = new Map<string, string>();
  ctx.groups.forEach(g => {
    groupIdMap.set(g.title, g.id);
  });
  
  for (const record of records) {
    const itemName = record[ctx.nameColumn]?.trim();
    if (!itemName) continue; // Skip rows without a name
    
    // Determine group
    let groupId = 'default_group';
    if (ctx.groupColumn) {
      const groupName = record[ctx.groupColumn]?.trim() || 'Ungrouped';
      groupId = groupIdMap.get(groupName) || 'default_group';
    }
    
    // Track position within group
    const position = groupPositions.get(groupId) || 0;
    groupPositions.set(groupId, position + 1);
    
    // Build column values
    const columnValues: MondayColumnValue[] = [];
    for (const colHeader of ctx.dataColumns) {
      const value = record[colHeader];
      const columnId = columnIdMap.get(colHeader);
      
      if (columnId && value !== undefined) {
        columnValues.push({
          id: columnId,
          text: value || '',
          value: JSON.stringify(value || ''),
        });
      }
    }
    
    // Create item
    const item: MondayItem = {
      id: `item_${items.length}_${sanitizeId(itemName)}`,
      name: itemName,
      group: {
        id: groupId,
        title: ctx.groups.find(g => g.id === groupId)?.title || 'Items',
      },
      column_values: columnValues,
    };
    
    items.push(item);
  }
  
  return items;
}

// ============================================================================
// HELPERS
// ============================================================================

function findColumnIndex(headers: string[], patterns: string[]): number {
  const lowerHeaders = headers.map(h => h.toLowerCase().trim());
  
  for (const pattern of patterns) {
    const index = lowerHeaders.findIndex(h => h === pattern || h.startsWith(pattern));
    if (index !== -1) return index;
  }
  
  return -1;
}

function sanitizeId(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .substring(0, 30);
}

// ============================================================================
// CONVENIENCE FUNCTION
// ============================================================================

export async function importFromCSVFile(
  filePath: string,
  options: CSVParseOptions
): Promise<MondayBoard> {
  const fs = await import('fs/promises');
  const content = await fs.readFile(filePath, 'utf-8');
  return parseCSV(content, options);
}

// ============================================================================
// EXCEL PARSING
// ============================================================================

export function parseExcel(
  excelContent: string, // Base64 encoded content
  options: CSVParseOptions
): MondayBoard {
  // Decode base64 to buffer
  const buffer = Buffer.from(excelContent, 'base64');
  
  // Parse Excel workbook
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  
  // Use first sheet
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('Excel file has no sheets');
  }
  
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error('Could not read Excel sheet');
  }
  
  // Convert to array of arrays to handle Monday.com format
  const rawData = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1, // Return array of arrays
    defval: '',
    raw: false,
  });

  if (rawData.length < 3) {
    throw new Error('Excel file is empty or has insufficient data rows');
  }

  // Monday.com Excel format:
  // Row 0: Board name (e.g., "Task logs")
  // Row 1: "Group Title" or actual group name
  // Row 2: Column headers (Name, Status, Date, etc.)
  // Row 3+: Data rows
  
  const boardNameFromFile = String(rawData[0]?.[0] || options.boardName);
  const headers = (rawData[2] as string[]).map(h => String(h || '').trim()).filter(h => h);
  
  if (headers.length === 0) {
    throw new Error('Could not find column headers in Excel file');
  }

  // Convert data rows to records
  const stringRecords: CSVRow[] = [];
  for (let i = 3; i < rawData.length; i++) {
    const row = rawData[i] as unknown[];
    if (!row || row.length === 0) continue;
    
    // Skip rows that look like group headers (single value in first column)
    const nonEmptyCount = row.filter(v => v !== '' && v !== null && v !== undefined).length;
    if (nonEmptyCount <= 1 && row[0]) {
      // This might be a group header row - skip for now
      continue;
    }
    
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      const value = row[idx];
      record[header] = value !== null && value !== undefined ? String(value) : '';
    });
    
    // Only add if there's a name
    const nameValue = record['Name'] || record['name'] || record['Item'] || record['Task'] || record['Title'];
    if (nameValue && nameValue.trim()) {
      stringRecords.push(record as CSVRow);
    }
  }

  if (stringRecords.length === 0) {
    throw new Error('Excel file has no valid data rows');
  }

  // Now use the same logic as CSV parsing
  const firstRecord = stringRecords[0];
  if (!firstRecord) {
    throw new Error('Excel file is empty or has no data rows');
  }
  
  // Identify special columns
  const nameColumnIndex = findColumnIndex(headers, ['name', 'item', 'task', 'title']);
  const groupColumnIndex = findColumnIndex(headers, ['group', 'section', 'category']);
  const subitemsColumnIndex = findColumnIndex(headers, ['subitems', 'sub-items', 'subtasks']);
  
  if (nameColumnIndex === -1) {
    throw new Error('Could not find Name column in Excel. Expected columns: Name, Item, Task, or Title');
  }

  const nameColumn = headers[nameColumnIndex] || 'Name';
  const groupColumn = groupColumnIndex !== -1 ? (headers[groupColumnIndex] || null) : null;
  const subitemsColumn = subitemsColumnIndex !== -1 ? (headers[subitemsColumnIndex] || null) : null;

  // Build columns (excluding special columns)
  const dataColumns = headers.filter((h, i) => 
    i !== nameColumnIndex && 
    i !== groupColumnIndex && 
    i !== subitemsColumnIndex
  );

  const columns = buildColumns(dataColumns, stringRecords, options);

  // Extract unique groups
  const groups = extractGroups(stringRecords, groupColumn);

  // Build items
  const items = buildItems(stringRecords, {
    nameColumn,
    groupColumn,
    subitemsColumn,
    dataColumns,
    columns,
    groups,
  });

  // Construct the board - use board name from file if available
  return {
    id: `excel_import_${Date.now()}`,
    name: boardNameFromFile || options.boardName,
    description: options.boardDescription,
    columns: [
      { id: 'name', title: 'Name', type: 'name' },
      ...columns,
    ],
    groups,
    items,
  };
}
