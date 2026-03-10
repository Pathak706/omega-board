/**
 * Preview Builder
 * Builds import preview with validation for Import Wizard UI
 */

import { prisma } from '../config/database';
import {
  ParsedBoard,
  ParsedColumn,
  ParsedItem,
  ColumnTypeGuess,
  TargetColumnType,
  ColumnMapping,
  ItemPreview,
  MappedValue,
  GroupPreview,
  BoardImportPreview,
  VALIDATION_LIMITS,
  DEFAULT_GROUP_COLORS,
} from './types';

// ============================================================================
// MAIN PREVIEW BUILDER
// ============================================================================

export interface PreviewContext {
  workspaceId: string;
  jobId: string;
  workspaceUsers: Map<string, { id: string; email: string; name: string }>;
  existingBoardNames: Set<string>;
}

export async function buildBoardImportPreview(
  parsedBoard: ParsedBoard,
  workspaceId: string,
  jobId: string
): Promise<BoardImportPreview> {
  const blockingErrors: string[] = [];
  const nonBlockingWarnings: string[] = [];

  // Load workspace context
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { id: true, name: true },
  });

  if (!workspace) {
    blockingErrors.push(`Workspace not found: ${workspaceId}`);
    return createEmptyPreview(workspaceId, jobId, blockingErrors);
  }

  // Load workspace users for people column mapping
  const workspaceMembers = await prisma.workspaceMember.findMany({
    where: { workspaceId },
    include: {
      user: {
        select: { id: true, email: true, firstName: true, lastName: true },
      },
    },
  });

  const workspaceUsers = new Map<string, { id: string; email: string; name: string }>();
  for (const member of workspaceMembers) {
    const email = member.user.email.toLowerCase();
    const name = `${member.user.firstName} ${member.user.lastName}`.trim();
    workspaceUsers.set(email, { id: member.user.id, email, name });
    // Also map by name for fuzzy matching
    workspaceUsers.set(name.toLowerCase(), { id: member.user.id, email, name });
  }

  // Load existing board names to check for duplicates
  const existingBoards = await prisma.board.findMany({
    where: { workspaceId, deletedAt: null },
    select: { name: true },
  });
  const existingBoardNames = new Set(existingBoards.map(b => b.name.toLowerCase()));

  const ctx: PreviewContext = {
    workspaceId,
    jobId,
    workspaceUsers,
    existingBoardNames,
  };

  // Validate board name
  const suggestedBoardName = validateBoardName(
    parsedBoard.name,
    ctx,
    blockingErrors,
    nonBlockingWarnings
  );

  // Build column mappings
  const columns = buildColumnMappings(
    parsedBoard.columns,
    nonBlockingWarnings
  );

  // Build group previews
  const groups = buildGroupPreviews(parsedBoard.groups, parsedBoard.items);

  // Build item previews (sample only)
  const sampleSize = Math.min(parsedBoard.items.length, VALIDATION_LIMITS.PREVIEW_SAMPLE_SIZE);
  const itemsSample = buildItemPreviews(
    parsedBoard.items.slice(0, sampleSize),
    columns,
    ctx,
    nonBlockingWarnings
  );

  // Validate overall data
  validateOverallData(parsedBoard, blockingErrors, nonBlockingWarnings);

  // Count total subitems
  const totalSubitems = parsedBoard.items.reduce(
    (sum, item) => sum + (item.subitems?.length || 0),
    0
  );

  return {
    workspaceId,
    workspaceName: workspace.name,
    suggestedBoardName,
    description: parsedBoard.description,
    columns,
    groups,
    itemsSample,
    sampleSize,
    totalItems: parsedBoard.items.length,
    totalSubitems,
    totalColumns: columns.length,
    totalGroups: groups.length,
    blockingErrors,
    nonBlockingWarnings,
    canImport: blockingErrors.length === 0,
    sourceFile: parsedBoard.sourceFile,
    jobId,
  };
}

// ============================================================================
// BOARD NAME VALIDATION
// ============================================================================

function validateBoardName(
  name: string,
  ctx: PreviewContext,
  blockingErrors: string[],
  warnings: string[]
): string {
  let suggestedName = name.trim();

  // Check length
  if (suggestedName.length === 0) {
    blockingErrors.push('Board name is required');
    suggestedName = 'Imported Board';
  } else if (suggestedName.length > VALIDATION_LIMITS.MAX_BOARD_NAME_LENGTH) {
    warnings.push(`Board name truncated from ${suggestedName.length} to ${VALIDATION_LIMITS.MAX_BOARD_NAME_LENGTH} characters`);
    suggestedName = suggestedName.substring(0, VALIDATION_LIMITS.MAX_BOARD_NAME_LENGTH);
  }

  // Check for duplicates
  if (ctx.existingBoardNames.has(suggestedName.toLowerCase())) {
    warnings.push(`A board named "${suggestedName}" already exists. A suffix will be added.`);
    let counter = 2;
    let newName = `${suggestedName} (${counter})`;
    while (ctx.existingBoardNames.has(newName.toLowerCase())) {
      counter++;
      newName = `${suggestedName} (${counter})`;
    }
    suggestedName = newName;
  }

  return suggestedName;
}

// ============================================================================
// COLUMN MAPPING
// ============================================================================

function buildColumnMappings(
  parsedColumns: ParsedColumn[],
  warnings: string[]
): ColumnMapping[] {
  return parsedColumns.map(col => {
    const colWarnings: string[] = [];
    
    // Map guessed type to target column type
    const targetColumnType = mapGuessToTargetType(col.typeGuess);

    // Validate column name
    if (col.originalName.length > VALIDATION_LIMITS.MAX_COLUMN_NAME_LENGTH) {
      colWarnings.push(`Column name will be truncated to ${VALIDATION_LIMITS.MAX_COLUMN_NAME_LENGTH} characters`);
    }

    // Check status/dropdown unique values
    if ((targetColumnType === 'STATUS' || targetColumnType === 'DROPDOWN') && col.uniqueValues) {
      if (col.uniqueValues.length > VALIDATION_LIMITS.MAX_STATUS_OPTIONS) {
        colWarnings.push(
          `Column has ${col.uniqueValues.length} unique values, exceeding limit of ${VALIDATION_LIMITS.MAX_STATUS_OPTIONS}. Some may be grouped.`
        );
      }
    }

    // Low confidence warning
    if (col.confidence < 0.6) {
      colWarnings.push(`Low confidence (${Math.round(col.confidence * 100)}%) in type detection. Please verify.`);
    }

    if (colWarnings.length > 0) {
      warnings.push(`Column "${col.originalName}": ${colWarnings.join('; ')}`);
    }

    return {
      originalName: col.originalName,
      guessedType: col.typeGuess,
      targetColumnType,
      willCreateNewColumn: true,  // Always creating new columns for new board
      sampleValues: col.sampleValues,
      uniqueValues: col.uniqueValues,
      warnings: colWarnings,
    };
  });
}

function mapGuessToTargetType(guess: ColumnTypeGuess): TargetColumnType {
  const mapping: Record<ColumnTypeGuess, TargetColumnType> = {
    text: 'TEXT',
    number: 'NUMBER',
    status: 'STATUS',
    date: 'DATE',
    people: 'PEOPLE',
    checkbox: 'CHECKBOX',
    email: 'EMAIL',
    url: 'URL',
    phone: 'PHONE',
    rating: 'RATING',
    timeline: 'TIMELINE',
    other: 'TEXT',  // Default to text for unknown types
  };
  return mapping[guess];
}

// ============================================================================
// GROUP PREVIEWS
// ============================================================================

function buildGroupPreviews(
  groups: string[],
  items: ParsedItem[]
): GroupPreview[] {
  // Count items per group
  const itemCounts = new Map<string, number>();
  for (const item of items) {
    const groupName = item.groupName || 'Default';
    itemCounts.set(groupName, (itemCounts.get(groupName) || 0) + 1);
  }

  return groups.map((name, index) => ({
    name,
    color: DEFAULT_GROUP_COLORS[index % DEFAULT_GROUP_COLORS.length] || '#579bfc',
    itemCount: itemCounts.get(name) || 0,
  }));
}

// ============================================================================
// ITEM PREVIEWS
// ============================================================================

function buildItemPreviews(
  items: ParsedItem[],
  columnMappings: ColumnMapping[],
  ctx: PreviewContext,
  globalWarnings: string[]
): ItemPreview[] {
  const columnMap = new Map(columnMappings.map(c => [c.originalName, c]));
  const unknownEmails = new Set<string>();

  const previews = items.map(item => {
    const itemWarnings: string[] = [];

    // Validate item name
    if (!item.name || item.name.trim().length === 0) {
      itemWarnings.push('Item has no name - will use placeholder');
    } else if (item.name.length > VALIDATION_LIMITS.MAX_ITEM_NAME_LENGTH) {
      itemWarnings.push(`Name will be truncated to ${VALIDATION_LIMITS.MAX_ITEM_NAME_LENGTH} characters`);
    }

    // Map and validate values
    const mappedValues: MappedValue[] = [];
    
    for (const [colName, value] of Object.entries(item.values)) {
      const colMapping = columnMap.get(colName);
      if (!colMapping) continue;

      const mapped = validateAndTransformValue(
        colName,
        value,
        colMapping.targetColumnType,
        ctx,
        itemWarnings,
        unknownEmails
      );
      mappedValues.push(mapped);
    }

    return {
      originalId: item.originalId,
      name: item.name || 'Untitled Item',
      groupName: item.groupName,
      mappedValues,
      subitemsCount: item.subitems?.length || 0,
      warnings: itemWarnings,
    };
  });

  // Add global warning for unknown emails
  if (unknownEmails.size > 0) {
    const emailList = Array.from(unknownEmails).slice(0, 5).join(', ');
    const more = unknownEmails.size > 5 ? ` and ${unknownEmails.size - 5} more` : '';
    globalWarnings.push(
      `${unknownEmails.size} unknown user(s) found: ${emailList}${more}. They will be stored as text.`
    );
  }

  return previews;
}

// ============================================================================
// VALUE VALIDATION & TRANSFORMATION
// ============================================================================

function validateAndTransformValue(
  columnName: string,
  originalValue: unknown,
  targetType: TargetColumnType,
  ctx: PreviewContext,
  itemWarnings: string[],
  unknownEmails: Set<string>
): MappedValue {
  const strValue = String(originalValue ?? '').trim();
  
  let transformedValue: unknown = originalValue;
  let isValid = true;
  let validationError: string | undefined;

  switch (targetType) {
    case 'TEXT':
    case 'LONG_TEXT': {
      const maxLen = targetType === 'LONG_TEXT' 
        ? VALIDATION_LIMITS.MAX_LONG_TEXT_LENGTH 
        : VALIDATION_LIMITS.MAX_TEXT_LENGTH;
      
      if (strValue.length > maxLen) {
        isValid = false;
        validationError = `Text exceeds ${maxLen} characters`;
        transformedValue = strValue.substring(0, maxLen);
      } else {
        transformedValue = strValue;
      }
      break;
    }

    case 'NUMBER': {
      const cleaned = strValue.replace(/[$€£¥,\s]/g, '');
      const num = parseFloat(cleaned);
      if (strValue && isNaN(num)) {
        isValid = false;
        validationError = `Invalid number: "${strValue}"`;
        transformedValue = null;
      } else {
        transformedValue = strValue ? num : null;
      }
      break;
    }

    case 'DATE': {
      if (strValue) {
        const date = parseDate(strValue);
        if (!date) {
          isValid = false;
          validationError = `Invalid date: "${strValue}"`;
          transformedValue = null;
        } else {
          transformedValue = date.toISOString().split('T')[0];
        }
      } else {
        transformedValue = null;
      }
      break;
    }

    case 'TIMELINE': {
      if (strValue) {
        const dates = parseTimeline(strValue);
        if (!dates) {
          isValid = false;
          validationError = `Invalid timeline: "${strValue}"`;
          transformedValue = null;
        } else {
          transformedValue = dates;
        }
      } else {
        transformedValue = null;
      }
      break;
    }

    case 'CHECKBOX': {
      const lower = strValue.toLowerCase();
      const trueValues = ['yes', 'true', '1', 'v', 'x', '✓', '✔', 'done', 'completed'];
      transformedValue = trueValues.includes(lower);
      break;
    }

    case 'EMAIL': {
      if (strValue && !isValidEmail(strValue)) {
        isValid = false;
        validationError = `Invalid email: "${strValue}"`;
      }
      transformedValue = strValue || null;
      break;
    }

    case 'URL': {
      if (strValue && !isValidUrl(strValue)) {
        // Try adding https://
        if (isValidUrl(`https://${strValue}`)) {
          transformedValue = `https://${strValue}`;
          itemWarnings.push(`URL "${strValue}" auto-prefixed with https://`);
        } else {
          isValid = false;
          validationError = `Invalid URL: "${strValue}"`;
        }
      } else {
        transformedValue = strValue || null;
      }
      break;
    }

    case 'PHONE': {
      // Basic phone validation - just check it has digits
      const digits = strValue.replace(/\D/g, '');
      if (strValue && digits.length < 7) {
        isValid = false;
        validationError = `Phone number too short: "${strValue}"`;
      }
      transformedValue = strValue || null;
      break;
    }

    case 'RATING': {
      const rating = parseInt(strValue, 10);
      if (strValue && (isNaN(rating) || rating < 1 || rating > 10)) {
        isValid = false;
        validationError = `Invalid rating (must be 1-10): "${strValue}"`;
        transformedValue = null;
      } else {
        transformedValue = strValue ? rating : null;
      }
      break;
    }

    case 'PEOPLE': {
      if (strValue) {
        const resolved = resolvePeopleValue(strValue, ctx, unknownEmails);
        transformedValue = resolved;
      } else {
        transformedValue = [];
      }
      break;
    }

    case 'STATUS':
    case 'DROPDOWN':
    case 'TAGS': {
      // These will be handled as strings - actual mapping happens during import
      transformedValue = strValue || null;
      break;
    }

    default:
      transformedValue = strValue;
  }

  return {
    columnName,
    originalValue,
    transformedValue,
    targetType,
    isValid,
    validationError,
  };
}

// ============================================================================
// VALUE HELPERS
// ============================================================================

function parseDate(str: string): Date | null {
  // Try various date formats
  const formats = [
    // ISO format
    /^(\d{4})-(\d{2})-(\d{2})$/,
    // US format
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
    // EU format
    /^(\d{1,2})-(\d{1,2})-(\d{4})$/,
  ];

  for (const format of formats) {
    const match = str.match(format);
    if (match) {
      const date = new Date(str);
      if (!isNaN(date.getTime())) return date;
    }
  }

  // Try native parsing
  const date = new Date(str);
  if (!isNaN(date.getTime()) && str.length > 4) {
    return date;
  }

  return null;
}

function parseTimeline(str: string): { start: string; end: string } | null {
  // Try to parse date range like "2024-01-01 - 2024-01-15"
  const parts = str.split(/\s*[-–—]\s*/);
  if (parts.length !== 2) return null;

  const start = parseDate(parts[0] || '');
  const end = parseDate(parts[1] || '');

  if (!start || !end) return null;

  return {
    start: start.toISOString().split('T')[0] || '',
    end: end.toISOString().split('T')[0] || '',
  };
}

function isValidEmail(str: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str);
}

function isValidUrl(str: string): boolean {
  try {
    new URL(str);
    return true;
  } catch {
    return false;
  }
}

function resolvePeopleValue(
  str: string,
  ctx: PreviewContext,
  unknownEmails: Set<string>
): Array<{ id?: string; email?: string; name: string; resolved: boolean }> {
  // Handle comma-separated or semicolon-separated values
  const parts = str.split(/[,;]/).map(s => s.trim()).filter(Boolean);
  
  return parts.map(part => {
    // Try to match by email
    const emailMatch = part.match(/<([^>]+)>/) || part.match(/([^\s@]+@[^\s@]+\.[^\s@]+)/);
    if (emailMatch && emailMatch[1]) {
      const email = emailMatch[1].toLowerCase();
      const user = ctx.workspaceUsers.get(email);
      if (user) {
        return { id: user.id, email: user.email, name: user.name, resolved: true };
      }
      unknownEmails.add(email);
      return { email, name: part, resolved: false };
    }

    // Try to match by name
    const nameLower = part.toLowerCase();
    const user = ctx.workspaceUsers.get(nameLower);
    if (user) {
      return { id: user.id, email: user.email, name: user.name, resolved: true };
    }

    // Unresolved
    unknownEmails.add(part);
    return { name: part, resolved: false };
  });
}

// ============================================================================
// OVERALL VALIDATION
// ============================================================================

function validateOverallData(
  parsedBoard: ParsedBoard,
  blockingErrors: string[],
  warnings: string[]
): void {
  // Check for empty data
  if (parsedBoard.items.length === 0) {
    blockingErrors.push('No items found in the file');
  }

  // Check for columns
  if (parsedBoard.columns.length === 0) {
    warnings.push('No data columns found - only item names will be imported');
  }

  // Check for very large imports
  if (parsedBoard.items.length > 10000) {
    warnings.push(
      `Large import detected (${parsedBoard.items.length} items). ` +
      'This may take several minutes to complete.'
    );
  }

  // Add parsing warnings
  if (parsedBoard.warnings.length > 0) {
    warnings.push(...parsedBoard.warnings);
  }
}

// ============================================================================
// EMPTY PREVIEW HELPER
// ============================================================================

function createEmptyPreview(
  workspaceId: string,
  jobId: string,
  blockingErrors: string[]
): BoardImportPreview {
  return {
    workspaceId,
    workspaceName: '',
    suggestedBoardName: 'Import Failed',
    columns: [],
    groups: [],
    itemsSample: [],
    sampleSize: 0,
    totalItems: 0,
    totalSubitems: 0,
    totalColumns: 0,
    totalGroups: 0,
    blockingErrors,
    nonBlockingWarnings: [],
    canImport: false,
    sourceFile: '',
    jobId,
  };
}
