/**
 * File Parser
 * Parses CSV and Excel files into ParsedBoard structure
 */

import { parse as csvParse } from 'csv-parse/sync';
import * as XLSX from 'xlsx';
import {
  ParsedBoard,
  ParsedColumn,
  ParsedItem,
  ParsedSubitem,
  ColumnTypeGuess,
} from './types';

// ============================================================================
// MAIN PARSER ENTRY POINT
// ============================================================================

export async function parseFile(
  filePath: string,
  fileName: string,
  fileType: 'csv' | 'xlsx'
): Promise<ParsedBoard> {
  const fs = await import('fs/promises');
  const content = await fs.readFile(filePath);
  
  if (fileType === 'csv') {
    return parseCSVBuffer(content, fileName);
  } else {
    return parseExcelBuffer(content, fileName);
  }
}

export function parseCSVBuffer(buffer: Buffer, fileName: string): ParsedBoard {
  const content = buffer.toString('utf-8');
  
  const records = csvParse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  }) as Record<string, string>[];

  return processRecords(records, fileName);
}

export function parseExcelBuffer(buffer: Buffer, fileName: string): ParsedBoard {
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
  
  // Convert to JSON records
  const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,  // Get formatted strings
  });

  // Convert all values to strings for consistent processing
  const stringRecords = records.map(record => {
    const stringRecord: Record<string, string> = {};
    for (const [key, value] of Object.entries(record)) {
      stringRecord[key] = value !== null && value !== undefined ? String(value) : '';
    }
    return stringRecord;
  });

  return processRecords(stringRecords, fileName);
}

// ============================================================================
// RECORD PROCESSING
// ============================================================================

function processRecords(
  records: Record<string, string>[],
  fileName: string
): ParsedBoard {
  const warnings: string[] = [];
  
  if (records.length === 0) {
    throw new Error('File contains no data rows');
  }

  const firstRecord = records[0];
  if (!firstRecord) {
    throw new Error('File contains no data rows');
  }
  
  const headers = Object.keys(firstRecord);
  
  // Identify special columns
  const nameColIndex = findColumnIndex(headers, ['name', 'item', 'task', 'title', 'item name']);
  const groupColIndex = findColumnIndex(headers, ['group', 'section', 'category', 'group/section']);
  const subitemsColIndex = findColumnIndex(headers, ['subitems', 'sub-items', 'subtasks', 'sub items']);
  
  if (nameColIndex === -1) {
    warnings.push('Could not find Name column - using first column as item name');
  }

  const nameCol = nameColIndex !== -1 ? (headers[nameColIndex] || headers[0]) : headers[0];
  const groupCol = groupColIndex !== -1 ? (headers[groupColIndex] || null) : null;
  const subitemsCol = subitemsColIndex !== -1 ? (headers[subitemsColIndex] || null) : null;

  // Data columns (excluding special columns)
  const dataColumns = headers.filter(h => 
    h !== nameCol && h !== groupCol && h !== subitemsCol
  );

  // Analyze columns and guess types
  const columns = analyzeColumns(dataColumns, records);

  // Extract unique groups
  const groups = extractGroups(records, groupCol);

  // Build items
  const items = buildItems(records, {
    nameCol: nameCol || headers[0] || 'Name',
    groupCol,
    subitemsCol,
    dataColumns,
  });

  // Count subitems
  const totalSubitems = items.reduce((sum, item) => sum + (item.subitems?.length || 0), 0);

  // Derive board name from file name
  const boardName = fileName
    .replace(/\.(csv|xlsx|xls)$/i, '')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());

  return {
    name: boardName,
    sourceFile: fileName,
    columns,
    groups,
    items,
    warnings,
    stats: {
      totalItems: items.length,
      totalSubitems,
      totalColumns: columns.length,
      totalGroups: groups.length,
    },
  };
}

// ============================================================================
// COLUMN ANALYSIS
// ============================================================================

function analyzeColumns(
  headers: string[],
  records: Record<string, string>[]
): ParsedColumn[] {
  return headers.map(header => {
    const values = records.map(r => r[header] || '').filter(v => v.trim() !== '');
    const { type, confidence } = guessColumnType(header, values);
    
    // Get sample values (up to 5)
    const sampleValues = values.slice(0, 5);
    
    // For status/dropdown, get unique values
    let uniqueValues: string[] | undefined;
    if (type === 'status' || type === 'other') {
      const unique = [...new Set(values)];
      if (unique.length <= 20) {
        uniqueValues = unique;
      }
    }

    return {
      originalName: header,
      typeGuess: type,
      confidence,
      sampleValues,
      uniqueValues,
    };
  });
}

function guessColumnType(
  header: string,
  values: string[]
): { type: ColumnTypeGuess; confidence: number } {
  const headerLower = header.toLowerCase();
  
  // Check header name patterns first (high confidence)
  if (/\b(status|state|stage)\b/.test(headerLower)) {
    return { type: 'status', confidence: 0.9 };
  }
  if (/\b(date|due|deadline|start|end|created|updated)\b/.test(headerLower)) {
    return { type: 'date', confidence: 0.85 };
  }
  if (/\bemail\b/.test(headerLower)) {
    return { type: 'email', confidence: 0.95 };
  }
  if (/\b(phone|tel|mobile|cell)\b/.test(headerLower)) {
    return { type: 'phone', confidence: 0.9 };
  }
  if (/\b(url|link|website|href)\b/.test(headerLower)) {
    return { type: 'url', confidence: 0.9 };
  }
  if (/\b(owner|assignee|assigned|person|people|member)\b/.test(headerLower)) {
    return { type: 'people', confidence: 0.85 };
  }
  if (/\b(priority|type|category)\b/.test(headerLower)) {
    return { type: 'status', confidence: 0.8 };
  }
  if (/\b(checkbox|done|complete|finished|active)\b/.test(headerLower)) {
    return { type: 'checkbox', confidence: 0.85 };
  }
  if (/\b(rating|score|stars)\b/.test(headerLower)) {
    return { type: 'rating', confidence: 0.85 };
  }
  if (/\b(timeline|duration|period)\b/.test(headerLower)) {
    return { type: 'timeline', confidence: 0.8 };
  }
  if (/\b(amount|price|cost|budget|total|count|qty|quantity|number|#)\b/.test(headerLower)) {
    return { type: 'number', confidence: 0.8 };
  }
  
  // If no values, default to text
  if (values.length === 0) {
    return { type: 'text', confidence: 0.5 };
  }

  // Analyze values
  const nonEmpty = values.filter(v => v.trim() !== '');
  if (nonEmpty.length === 0) {
    return { type: 'text', confidence: 0.5 };
  }

  // Check for all numbers
  const numberPattern = /^-?[\d,]+\.?\d*%?$/;
  const allNumbers = nonEmpty.every(v => numberPattern.test(v.replace(/[$€£¥]/g, '').trim()));
  if (allNumbers) {
    return { type: 'number', confidence: 0.9 };
  }

  // Check for dates
  const datePatterns = [
    /^\d{4}-\d{2}-\d{2}$/,  // 2024-01-15
    /^\d{1,2}\/\d{1,2}\/\d{2,4}$/,  // 01/15/2024
    /^\d{1,2}-\d{1,2}-\d{2,4}$/,  // 15-01-2024
    /^\w{3,9}\s+\d{1,2},?\s+\d{4}$/,  // January 15, 2024
  ];
  const allDates = nonEmpty.every(v => 
    datePatterns.some(p => p.test(v)) || (!isNaN(Date.parse(v)) && v.length > 4)
  );
  if (allDates) {
    return { type: 'date', confidence: 0.85 };
  }

  // Check for timeline (date range)
  const timelinePattern = /\d{4}-\d{2}-\d{2}\s*[-–—]\s*\d{4}-\d{2}-\d{2}/;
  const allTimeline = nonEmpty.every(v => timelinePattern.test(v));
  if (allTimeline) {
    return { type: 'timeline', confidence: 0.9 };
  }

  // Check for emails
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const allEmails = nonEmpty.every(v => emailPattern.test(v));
  if (allEmails) {
    return { type: 'email', confidence: 0.95 };
  }

  // Check for URLs
  const urlPattern = /^https?:\/\//i;
  const allUrls = nonEmpty.every(v => urlPattern.test(v));
  if (allUrls) {
    return { type: 'url', confidence: 0.95 };
  }

  // Check for boolean-like values
  const booleanValues = ['yes', 'no', 'true', 'false', '1', '0', 'v', 'x', '✓', '✔', ''];
  const allBoolean = nonEmpty.every(v => booleanValues.includes(v.toLowerCase().trim()));
  if (allBoolean && nonEmpty.length > 0) {
    return { type: 'checkbox', confidence: 0.85 };
  }

  // Check for rating (1-5 or 1-10)
  const allRatings = nonEmpty.every(v => {
    const num = parseInt(v, 10);
    return !isNaN(num) && num >= 1 && num <= 10;
  });
  if (allRatings && new Set(nonEmpty).size <= 10) {
    return { type: 'rating', confidence: 0.7 };
  }

  // Check for status-like (limited unique values)
  const uniqueValues = new Set(nonEmpty);
  if (uniqueValues.size <= 10 && uniqueValues.size < nonEmpty.length / 2) {
    return { type: 'status', confidence: 0.7 };
  }

  // Check for people-like (names with emails or comma-separated)
  const peoplePattern = /^[\w\s]+(?:,\s*[\w\s]+)*$|^[\w\s]+<[^>]+>$/;
  const somePeopleLike = nonEmpty.filter(v => peoplePattern.test(v) || v.includes('@')).length;
  if (somePeopleLike > nonEmpty.length * 0.5) {
    return { type: 'people', confidence: 0.6 };
  }

  // Default to text
  return { type: 'text', confidence: 0.5 };
}

// ============================================================================
// GROUP EXTRACTION
// ============================================================================

function extractGroups(
  records: Record<string, string>[],
  groupCol: string | null
): string[] {
  if (!groupCol) {
    return ['Default'];
  }

  const groups = new Set<string>();
  for (const record of records) {
    const groupName = record[groupCol]?.trim();
    if (groupName) {
      groups.add(groupName);
    }
  }

  return groups.size > 0 ? [...groups] : ['Default'];
}

// ============================================================================
// ITEM BUILDING
// ============================================================================

interface ItemBuildContext {
  nameCol: string;
  groupCol: string | null;
  subitemsCol: string | null;
  dataColumns: string[];
}

function buildItems(
  records: Record<string, string>[],
  ctx: ItemBuildContext
): ParsedItem[] {
  const items: ParsedItem[] = [];
  let itemIndex = 0;

  for (const record of records) {
    const itemName = record[ctx.nameCol]?.trim();
    if (!itemName) continue;  // Skip rows without names

    const groupName = ctx.groupCol ? record[ctx.groupCol]?.trim() : undefined;
    
    // Build values
    const values: Record<string, unknown> = {};
    for (const col of ctx.dataColumns) {
      const value = record[col];
      if (value !== undefined && value !== '') {
        values[col] = value;
      }
    }

    // Parse subitems count (CSV exports often just show count)
    let subitems: ParsedSubitem[] | undefined;
    if (ctx.subitemsCol) {
      const subitemValue = record[ctx.subitemsCol];
      if (subitemValue) {
        // Try to parse as count
        const match = subitemValue.match(/(\d+)\s*subitem/i);
        if (match) {
          // Just note there are subitems, we can't extract them from CSV
          subitems = [];  // Empty array indicates subitems exist but weren't parsed
        }
      }
    }

    items.push({
      originalId: `row_${itemIndex}`,
      name: itemName,
      groupName,
      values,
      subitems,
    });

    itemIndex++;
  }

  return items;
}

// ============================================================================
// HELPERS
// ============================================================================

function findColumnIndex(headers: string[], patterns: string[]): number {
  const lowerHeaders = headers.map(h => h.toLowerCase().trim());
  
  for (const pattern of patterns) {
    const patternLower = pattern.toLowerCase();
    const index = lowerHeaders.findIndex(h => 
      h === patternLower || h.startsWith(patternLower) || h.includes(patternLower)
    );
    if (index !== -1) return index;
  }
  
  return -1;
}
