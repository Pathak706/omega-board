/**
 * Import Executor
 * Executes board import with batching, transactions, and progress tracking
 * 
 * STRATEGY:
 * - "Log and Continue" approach for partial failures
 * - Individual items that fail don't block the entire import
 * - Board/Column creation failures ARE blocking (fail-fast)
 * - Batched item creation for performance
 * - Progress updates stored in MigrationJob for UI polling
 * 
 * ROLLBACK STRATEGY:
 * - If board creation succeeds but items fail, the board remains (partial import)
 * - User can delete the board and retry, or continue with partial data
 * - Each MigrationJob has a resultBoardId for easy cleanup
 * - Future: Add explicit rollback endpoint that deletes resultBoardId
 */

import { prisma } from '../config/database';
import { Prisma, ColumnType } from '@prisma/client';
import {
  ParsedBoard,
  ParsedItem,
  ParsedColumn,
  ColumnTypeGuess,
  TargetColumnType,
  DEFAULT_GROUP_COLORS,
} from './types';

// ============================================================================
// TYPES
// ============================================================================

export interface ImportOptions {
  batchSize?: number;
  createPlaceholderUsers?: boolean;
  placeholderUserId?: string;  // Fallback user for unknown people
  columnTypeOverrides?: Record<string, TargetColumnType>;  // User can override guessed types
  onProgress?: (progress: ImportProgress) => void;
}

export interface ImportProgress {
  phase: 'initializing' | 'creating_board' | 'creating_columns' | 'creating_groups' | 'creating_items' | 'finalizing';
  percentage: number;
  currentBatch?: number;
  totalBatches?: number;
  itemsProcessed: number;
  itemsTotal: number;
  errors: ImportError[];
}

export interface ImportError {
  row?: number;
  itemName?: string;
  column?: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ImportResult {
  success: boolean;
  boardId?: string;
  boardName?: string;
  stats: {
    columnsCreated: number;
    groupsCreated: number;
    itemsCreated: number;
    itemsFailed: number;
    valuesCreated: number;
    subitemsCreated: number;
  };
  errors: ImportError[];
  warnings: ImportError[];
  duration: number;
}

interface ExecutionContext {
  jobId: string;
  workspaceId: string;
  creatorId: string;
  options: Required<ImportOptions>;
  columnMap: Map<string, { id: string; type: ColumnType }>;
  groupMap: Map<string, string>;
  workspaceUsers: Map<string, string>;  // email/name -> userId
  stats: ImportResult['stats'];
  errors: ImportError[];
  warnings: ImportError[];
  startTime: number;
}

const DEFAULT_OPTIONS: Required<ImportOptions> = {
  batchSize: 500,
  createPlaceholderUsers: false,
  placeholderUserId: '',
  columnTypeOverrides: {},
  onProgress: () => {},
};

// ============================================================================
// MAIN EXECUTOR
// ============================================================================

export async function executeBoardImport(
  jobId: string,
  workspaceId: string,
  creatorId: string,
  parsedBoard: ParsedBoard,
  options: ImportOptions = {}
): Promise<ImportResult> {
  const mergedOptions: Required<ImportOptions> = { ...DEFAULT_OPTIONS, ...options };
  
  const ctx: ExecutionContext = {
    jobId,
    workspaceId,
    creatorId,
    options: mergedOptions,
    columnMap: new Map(),
    groupMap: new Map(),
    workspaceUsers: new Map(),
    stats: {
      columnsCreated: 0,
      groupsCreated: 0,
      itemsCreated: 0,
      itemsFailed: 0,
      valuesCreated: 0,
      subitemsCreated: 0,
    },
    errors: [],
    warnings: [],
    startTime: Date.now(),
  };

  try {
    // Update job status to IMPORTING
    await updateJobStatus(jobId, 'IMPORTING', 0);

    // Load workspace users for people column resolution
    await loadWorkspaceUsers(ctx);

    // Phase 1: Create Board
    emitProgress(ctx, 'creating_board', 5);
    const board = await createBoard(parsedBoard, ctx);

    // Phase 2: Create Columns
    emitProgress(ctx, 'creating_columns', 10);
    await createColumns(parsedBoard.columns, board.id, ctx);

    // Phase 3: Create Groups
    emitProgress(ctx, 'creating_groups', 15);
    await createGroups(parsedBoard.groups, board.id, ctx);

    // Phase 4: Create Items in batches
    await createItemsInBatches(parsedBoard.items, board.id, ctx);

    // Phase 5: Finalize
    emitProgress(ctx, 'finalizing', 98);
    
    const duration = Date.now() - ctx.startTime;
    const success = ctx.errors.filter(e => e.severity === 'error').length === 0;

    // Update job with final status
    await prisma.migrationJob.update({
      where: { id: jobId },
      data: {
        status: success ? 'COMPLETED' : 'FAILED',
        resultBoardId: board.id,
        errorMessage: ctx.errors.length > 0 
          ? `${ctx.errors.length} error(s): ${ctx.errors.slice(0, 3).map(e => e.message).join('; ')}`
          : null,
        completedAt: new Date(),
      },
    });

    emitProgress(ctx, 'finalizing', 100);

    return {
      success,
      boardId: board.id,
      boardName: board.name,
      stats: ctx.stats,
      errors: ctx.errors,
      warnings: ctx.warnings,
      duration,
    };

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    
    // Update job with failure
    await prisma.migrationJob.update({
      where: { id: jobId },
      data: {
        status: 'FAILED',
        errorMessage: `Import failed: ${errorMessage}`,
        completedAt: new Date(),
      },
    });

    ctx.errors.push({
      message: `Fatal error: ${errorMessage}`,
      severity: 'error',
    });

    return {
      success: false,
      stats: ctx.stats,
      errors: ctx.errors,
      warnings: ctx.warnings,
      duration: Date.now() - ctx.startTime,
    };
  }
}

// ============================================================================
// BOARD CREATION
// ============================================================================

async function createBoard(
  parsedBoard: ParsedBoard,
  ctx: ExecutionContext
): Promise<{ id: string; name: string }> {
  // Check for duplicate names and auto-rename
  let boardName = parsedBoard.name;
  const existingBoards = await prisma.board.findMany({
    where: { workspaceId: ctx.workspaceId, deletedAt: null },
    select: { name: true },
  });
  const existingNames = new Set(existingBoards.map(b => b.name.toLowerCase()));

  if (existingNames.has(boardName.toLowerCase())) {
    let counter = 2;
    while (existingNames.has(`${boardName} (${counter})`.toLowerCase())) {
      counter++;
    }
    boardName = `${boardName} (${counter})`;
    ctx.warnings.push({
      message: `Board renamed to "${boardName}" to avoid duplicate`,
      severity: 'warning',
    });
  }

  const board = await prisma.board.create({
    data: {
      name: boardName,
      description: parsedBoard.description,
      workspaceId: ctx.workspaceId,
      creatorId: ctx.creatorId,
      color: '#6366f1',
      importedAt: new Date(),
    },
  });

  return { id: board.id, name: board.name };
}

// ============================================================================
// COLUMN CREATION
// ============================================================================

async function createColumns(
  parsedColumns: ParsedColumn[],
  boardId: string,
  ctx: ExecutionContext
): Promise<void> {
  for (let i = 0; i < parsedColumns.length; i++) {
    const col = parsedColumns[i];
    if (!col) continue;

    // Get target type (user override or guessed)
    const targetType = ctx.options.columnTypeOverrides[col.originalName] 
      || mapGuessToColumnType(col.typeGuess);

    // Build settings based on type
    const settings = buildColumnSettings(col, targetType);

    const column = await prisma.column.create({
      data: {
        boardId,
        title: col.originalName.substring(0, 255),
        type: targetType,
        position: i,
        settings,
      },
    });

    ctx.columnMap.set(col.originalName, { id: column.id, type: targetType });
    ctx.stats.columnsCreated++;
  }
}

function mapGuessToColumnType(guess: ColumnTypeGuess): ColumnType {
  const mapping: Record<ColumnTypeGuess, ColumnType> = {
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
    other: 'TEXT',
  };
  return mapping[guess];
}

function buildColumnSettings(col: ParsedColumn, type: ColumnType): Prisma.InputJsonValue {
  const settings: Record<string, unknown> = {};

  if (type === 'STATUS' || type === 'DROPDOWN') {
    // Build labels from unique values
    const labels: Record<string, { label: string; color: string }> = {};
    const colors = ['#00c875', '#fdab3d', '#e2445c', '#0086c0', '#a25ddc', '#579bfc', '#ff158a', '#ffcb00'];
    
    (col.uniqueValues || []).forEach((value, index) => {
      labels[String(index)] = {
        label: value,
        color: colors[index % colors.length] || '#c4c4c4',
      };
    });
    settings.labels = labels;
  }

  if (type === 'RATING') {
    settings.maxRating = 5;
  }

  return settings as Prisma.InputJsonValue;
}

// ============================================================================
// GROUP CREATION
// ============================================================================

async function createGroups(
  groups: string[],
  boardId: string,
  ctx: ExecutionContext
): Promise<void> {
  for (let i = 0; i < groups.length; i++) {
    const groupName = groups[i];
    if (!groupName) continue;

    const group = await prisma.itemGroup.create({
      data: {
        boardId,
        name: groupName,
        color: DEFAULT_GROUP_COLORS[i % DEFAULT_GROUP_COLORS.length] || '#579bfc',
        position: i,
      },
    });

    ctx.groupMap.set(groupName, group.id);
    ctx.stats.groupsCreated++;
  }

  // Ensure default group exists
  if (!ctx.groupMap.has('Default')) {
    const defaultGroup = await prisma.itemGroup.create({
      data: {
        boardId,
        name: 'Default',
        color: '#c4c4c4',
        position: groups.length,
      },
    });
    ctx.groupMap.set('Default', defaultGroup.id);
    ctx.stats.groupsCreated++;
  }
}

// ============================================================================
// ITEM CREATION (BATCHED)
// ============================================================================

async function createItemsInBatches(
  items: ParsedItem[],
  boardId: string,
  ctx: ExecutionContext
): Promise<void> {
  const { batchSize } = ctx.options;
  const totalBatches = Math.ceil(items.length / batchSize);

  for (let batchIndex = 0; batchIndex < totalBatches; batchIndex++) {
    const start = batchIndex * batchSize;
    const end = Math.min(start + batchSize, items.length);
    const batch = items.slice(start, end);

    // Calculate progress (15% to 95% for items phase)
    const progressPercent = 15 + Math.round((batchIndex / totalBatches) * 80);
    emitProgress(ctx, 'creating_items', progressPercent, batchIndex + 1, totalBatches);

    // Process batch in a transaction for consistency
    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < batch.length; i++) {
        const item = batch[i];
        if (!item) continue;

        const rowNumber = start + i + 1;
        
        try {
          await createSingleItem(tx, item, boardId, rowNumber, ctx);
        } catch (error) {
          ctx.stats.itemsFailed++;
          ctx.errors.push({
            row: rowNumber,
            itemName: item.name,
            message: error instanceof Error ? error.message : 'Unknown error',
            severity: 'error',
          });
        }
      }
    });

    // Update job progress
    await updateJobProgress(ctx.jobId, progressPercent, ctx.stats);
  }
}

async function createSingleItem(
  tx: Prisma.TransactionClient,
  parsedItem: ParsedItem,
  boardId: string,
  rowNumber: number,
  ctx: ExecutionContext
): Promise<void> {
  // Resolve group
  const groupName = parsedItem.groupName || 'Default';
  const groupId = ctx.groupMap.get(groupName) || ctx.groupMap.get('Default');
  
  if (!groupId) {
    throw new Error(`Group not found: ${groupName}`);
  }

  // Create item
  const item = await tx.item.create({
    data: {
      boardId,
      groupId,
      name: (parsedItem.name || 'Untitled').substring(0, 1000),
      creatorId: ctx.creatorId,
      position: rowNumber - 1,
    },
  });

  ctx.stats.itemsCreated++;

  // Create item values
  for (const [colName, value] of Object.entries(parsedItem.values)) {
    const colInfo = ctx.columnMap.get(colName);
    if (!colInfo) continue;

    try {
      const itemValue = transformValue(value, colInfo.type, ctx, rowNumber, colName);
      
      if (itemValue !== null) {
        await tx.itemValue.create({
          data: {
            itemId: item.id,
            columnId: colInfo.id,
            value: itemValue.jsonValue,
            textValue: itemValue.textValue,
            numValue: itemValue.numValue,
            dateValue: itemValue.dateValue,
          },
        });
        ctx.stats.valuesCreated++;
      }
    } catch (error) {
      ctx.warnings.push({
        row: rowNumber,
        itemName: parsedItem.name,
        column: colName,
        message: error instanceof Error ? error.message : 'Value transformation failed',
        severity: 'warning',
      });
    }
  }

  // Create subitems if present
  if (parsedItem.subitems && parsedItem.subitems.length > 0) {
    for (let i = 0; i < parsedItem.subitems.length; i++) {
      const subitem = parsedItem.subitems[i];
      if (!subitem) continue;

      try {
        await tx.item.create({
          data: {
            boardId,
            groupId,
            name: (subitem.name || 'Untitled Subitem').substring(0, 1000),
            creatorId: ctx.creatorId,
            parentId: item.id,
            position: i,
          },
        });
        ctx.stats.subitemsCreated++;
      } catch (error) {
        ctx.warnings.push({
          row: rowNumber,
          itemName: parsedItem.name,
          message: `Failed to create subitem: ${error instanceof Error ? error.message : 'Unknown'}`,
          severity: 'warning',
        });
      }
    }
  }
}

// ============================================================================
// VALUE TRANSFORMATION
// ============================================================================

interface TransformedValue {
  jsonValue: Prisma.InputJsonValue;
  textValue?: string;
  numValue?: number;
  dateValue?: Date;
}

function transformValue(
  value: unknown,
  type: ColumnType,
  ctx: ExecutionContext,
  rowNumber: number,
  colName: string
): TransformedValue | null {
  const strValue = String(value ?? '').trim();
  if (!strValue) return null;

  switch (type) {
    case 'TEXT':
    case 'LONG_TEXT':
      return {
        jsonValue: { text: strValue },
        textValue: strValue.substring(0, 10000),
      };

    case 'NUMBER': {
      const cleaned = strValue.replace(/[$€£¥,\s]/g, '');
      const num = parseFloat(cleaned);
      if (isNaN(num)) {
        throw new Error(`Invalid number "${strValue}" in column "${colName}"`);
      }
      return {
        jsonValue: { number: num },
        numValue: num,
        textValue: String(num),
      };
    }

    case 'DATE': {
      const date = parseDate(strValue);
      if (!date) {
        throw new Error(`Invalid date "${strValue}" in column "${colName}"`);
      }
      const dateStr = date.toISOString().split('T')[0];
      return {
        jsonValue: { date: dateStr },
        dateValue: date,
        textValue: dateStr,
      };
    }

    case 'TIMELINE': {
      const timeline = parseTimeline(strValue);
      if (!timeline) {
        throw new Error(`Invalid timeline "${strValue}" in column "${colName}"`);
      }
      return {
        jsonValue: { startDate: timeline.start, endDate: timeline.end },
        textValue: `${timeline.start} - ${timeline.end}`,
        dateValue: new Date(timeline.start),
      };
    }

    case 'CHECKBOX': {
      const lower = strValue.toLowerCase();
      const trueValues = ['yes', 'true', '1', 'v', 'x', '✓', '✔', 'done', 'completed'];
      const checked = trueValues.includes(lower);
      return {
        jsonValue: { checked },
        textValue: checked ? 'Yes' : 'No',
      };
    }

    case 'STATUS':
    case 'DROPDOWN': {
      // Store the label text - frontend will resolve to status ID
      return {
        jsonValue: { label: strValue },
        textValue: strValue,
      };
    }

    case 'PEOPLE': {
      const people = resolvePeople(strValue, ctx);
      return {
        jsonValue: { people },
        textValue: people.map(p => p.name || p.email).join(', '),
      };
    }

    case 'EMAIL':
      return {
        jsonValue: { email: strValue },
        textValue: strValue,
      };

    case 'URL': {
      let url = strValue;
      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        url = `https://${url}`;
      }
      return {
        jsonValue: { url },
        textValue: strValue,
      };
    }

    case 'PHONE':
      return {
        jsonValue: { phone: strValue },
        textValue: strValue,
      };

    case 'RATING': {
      const rating = parseInt(strValue, 10);
      if (isNaN(rating) || rating < 1 || rating > 10) {
        throw new Error(`Invalid rating "${strValue}" in column "${colName}" (must be 1-10)`);
      }
      return {
        jsonValue: { rating },
        numValue: rating,
        textValue: String(rating),
      };
    }

    case 'TAGS': {
      const tags = strValue.split(/[,;]/).map(t => t.trim()).filter(Boolean);
      return {
        jsonValue: { tags },
        textValue: tags.join(', '),
      };
    }

    default:
      return {
        jsonValue: { text: strValue },
        textValue: strValue,
      };
  }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function parseDate(str: string): Date | null {
  // Try ISO format first
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return new Date(str);
  }

  // Try US format (MM/DD/YYYY)
  const usMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (usMatch && usMatch[3] && usMatch[1] && usMatch[2]) {
    return new Date(`${usMatch[3]}-${usMatch[1].padStart(2, '0')}-${usMatch[2].padStart(2, '0')}`);
  }

  // Try native parsing as fallback
  const date = new Date(str);
  if (!isNaN(date.getTime()) && str.length > 4) {
    return date;
  }

  return null;
}

function parseTimeline(str: string): { start: string; end: string } | null {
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

function resolvePeople(
  str: string,
  ctx: ExecutionContext
): Array<{ id?: string; email?: string; name: string }> {
  const parts = str.split(/[,;]/).map(s => s.trim()).filter(Boolean);
  
  return parts.map(part => {
    // Try to extract email
    const emailMatch = part.match(/<([^>]+)>/) || part.match(/([^\s@]+@[^\s@]+\.[^\s@]+)/);
    if (emailMatch && emailMatch[1]) {
      const email = emailMatch[1].toLowerCase();
      const userId = ctx.workspaceUsers.get(email);
      if (userId) {
        return { id: userId, email, name: part.replace(/<[^>]+>/, '').trim() || email };
      }
      // Unknown user - store as text
      return { email, name: part };
    }

    // Try to match by name
    const nameLower = part.toLowerCase();
    const userId = ctx.workspaceUsers.get(nameLower);
    if (userId) {
      return { id: userId, name: part };
    }

    // Unresolved
    return { name: part };
  });
}

async function loadWorkspaceUsers(ctx: ExecutionContext): Promise<void> {
  const members = await prisma.workspaceMember.findMany({
    where: { workspaceId: ctx.workspaceId },
    include: {
      user: { select: { id: true, email: true, firstName: true, lastName: true } },
    },
  });

  for (const member of members) {
    const email = member.user.email.toLowerCase();
    const name = `${member.user.firstName} ${member.user.lastName}`.trim().toLowerCase();
    ctx.workspaceUsers.set(email, member.user.id);
    if (name) {
      ctx.workspaceUsers.set(name, member.user.id);
    }
  }
}

// ============================================================================
// PROGRESS & STATUS UPDATES
// ============================================================================

function emitProgress(
  ctx: ExecutionContext,
  phase: ImportProgress['phase'],
  percentage: number,
  currentBatch?: number,
  totalBatches?: number
): void {
  const progress: ImportProgress = {
    phase,
    percentage,
    currentBatch,
    totalBatches,
    itemsProcessed: ctx.stats.itemsCreated + ctx.stats.itemsFailed,
    itemsTotal: 0,  // Will be set by caller
    errors: ctx.errors.slice(-10),  // Last 10 errors
  };
  ctx.options.onProgress(progress);
}

async function updateJobStatus(
  jobId: string,
  status: 'PENDING' | 'PARSING' | 'PARSED' | 'IMPORTING' | 'COMPLETED' | 'FAILED',
  progress: number
): Promise<void> {
  await prisma.migrationJob.update({
    where: { id: jobId },
    data: {
      status,
      startedAt: status === 'IMPORTING' ? new Date() : undefined,
    },
  });
}

async function updateJobProgress(
  jobId: string,
  progress: number,
  stats: ImportResult['stats']
): Promise<void> {
  // Store progress in parsedData field as a workaround
  // In production, you'd have a separate progress field or use Redis/WebSockets
  await prisma.migrationJob.update({
    where: { id: jobId },
    data: {
      itemsCount: stats.itemsCreated,
    },
  });
}

// ============================================================================
// ROLLBACK HELPER (for future use)
// ============================================================================

export async function rollbackImport(jobId: string): Promise<{ success: boolean; message: string }> {
  const job = await prisma.migrationJob.findUnique({
    where: { id: jobId },
  });

  if (!job) {
    return { success: false, message: 'Job not found' };
  }

  if (!job.resultBoardId) {
    return { success: false, message: 'No board to rollback - import may not have created one' };
  }

  // Soft delete the board (cascades to items, values, etc.)
  await prisma.board.update({
    where: { id: job.resultBoardId },
    data: { deletedAt: new Date() },
  });

  // Update job status
  await prisma.migrationJob.update({
    where: { id: jobId },
    data: {
      status: 'FAILED',
      errorMessage: 'Import rolled back by user',
      resultBoardId: null,
    },
  });

  return { success: true, message: `Board ${job.resultBoardId} has been deleted` };
}
