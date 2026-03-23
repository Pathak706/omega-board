import { prisma } from '../../config/database';
import { ColumnType, Prisma } from '@prisma/client';
import { CreateColumnInput, UpdateColumnInput } from '../../schemas';
import { AppError } from '../../utils/AppError';

// ============================================================================
// TYPE CHANGE RULES
// ============================================================================

// Define safe type conversions (from -> to[])
const SAFE_TYPE_CONVERSIONS: Record<ColumnType, ColumnType[]> = {
  TEXT: ['LONG_TEXT', 'STATUS', 'DROPDOWN', 'EMAIL', 'URL', 'PHONE'],
  LONG_TEXT: ['TEXT'],
  NUMBER: ['TEXT', 'RATING'],
  STATUS: ['TEXT', 'DROPDOWN'],
  DATE: ['TEXT', 'TIMELINE'],
  TIMELINE: ['DATE', 'TEXT'],
  PEOPLE: ['TEXT'],
  CHECKBOX: ['TEXT', 'STATUS'],
  URL: ['TEXT'],
  EMAIL: ['TEXT'],
  PHONE: ['TEXT'],
  RATING: ['NUMBER', 'TEXT'],
  DROPDOWN: ['TEXT', 'STATUS', 'TAGS'],
  TAGS: ['TEXT', 'DROPDOWN'],
  DEPENDENCY: ['TEXT'],
  FILES: [],
  FORMULA: [],
  MIRROR: [],
  TIME_TRACKING: ['NUMBER', 'TEXT'],
  CREATION_LOG: [],
  LAST_UPDATED: [],
  AUTO_NUMBER: ['NUMBER', 'TEXT'],
  PRIORITY: ['STATUS', 'TEXT', 'DROPDOWN'],
  CONNECT_BOARDS: [],
};

// Types that may lose data when converted
const LOSSY_CONVERSIONS: Record<ColumnType, ColumnType[]> = {
  TEXT: [],
  LONG_TEXT: ['TEXT'], // May truncate
  NUMBER: ['TEXT'],
  STATUS: ['TEXT'], // Loses color info
  DATE: ['TEXT'],
  TIMELINE: ['DATE'], // Loses end date
  PEOPLE: ['TEXT'], // Loses user references
  CHECKBOX: ['TEXT', 'STATUS'],
  URL: ['TEXT'],
  EMAIL: ['TEXT'],
  PHONE: ['TEXT'],
  RATING: ['TEXT'],
  DROPDOWN: ['TEXT'],
  TAGS: ['TEXT', 'DROPDOWN'], // May lose multiple selections
  DEPENDENCY: ['TEXT'],
  FILES: [],
  FORMULA: [],
  MIRROR: [],
  TIME_TRACKING: ['NUMBER', 'TEXT'],
  CREATION_LOG: [],
  LAST_UPDATED: [],
  AUTO_NUMBER: ['NUMBER', 'TEXT'],
  PRIORITY: ['STATUS', 'TEXT'],
  CONNECT_BOARDS: [],
};

export function canChangeType(fromType: ColumnType, toType: ColumnType): boolean {
  if (fromType === toType) return true;
  return SAFE_TYPE_CONVERSIONS[fromType]?.includes(toType) ?? false;
}

export function isLossyConversion(fromType: ColumnType, toType: ColumnType): boolean {
  return LOSSY_CONVERSIONS[fromType]?.includes(toType) ?? false;
}

export function getTypeChangeWarning(fromType: ColumnType, toType: ColumnType): string | null {
  if (!canChangeType(fromType, toType)) {
    return `Cannot convert from ${fromType} to ${toType}. This conversion is not supported.`;
  }
  if (isLossyConversion(fromType, toType)) {
    return `Converting from ${fromType} to ${toType} may result in data loss. Some information might not be preserved.`;
  }
  return null;
}

// ============================================================================
// ACCESS CONTROL
// ============================================================================

async function verifyBoardAccess(boardId: string, userId: string, requireEdit = false) {
  const board = await prisma.board.findFirst({
    where: { id: boardId, deletedAt: null },
  });
  if (!board) {
    throw new AppError('Board not found', 404);
  }

  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: board.workspaceId } },
  });
  if (!member) {
    throw new AppError('Access denied', 403);
  }
  if (requireEdit && member.role === 'VIEWER') {
    throw new AppError('Viewers cannot modify columns', 403);
  }

  return { board, member };
}

// ============================================================================
// COLUMN CRUD
// ============================================================================

export async function getColumnsByBoard(boardId: string, userId: string) {
  await verifyBoardAccess(boardId, userId);

  return prisma.column.findMany({
    where: { boardId, deletedAt: null },
    orderBy: { position: 'asc' },
  });
}

export async function getColumnsWithPreferences(boardId: string, userId: string) {
  await verifyBoardAccess(boardId, userId);

  const [columns, preferences] = await Promise.all([
    prisma.column.findMany({
      where: { boardId, deletedAt: null },
      orderBy: { position: 'asc' },
    }),
    prisma.userColumnPreference.findMany({
      where: { boardId, userId },
    }),
  ]);

  const prefMap = new Map(preferences.map(p => [p.columnId, p]));

  return columns.map(col => ({
    ...col,
    isHidden: prefMap.get(col.id)?.isHidden ?? false,
    userWidth: prefMap.get(col.id)?.width ?? null,
  }));
}

export async function createColumn(
  boardId: string,
  userId: string,
  data: CreateColumnInput
) {
  await verifyBoardAccess(boardId, userId, true);

  // Get max position if not specified
  let position = data.position;
  if (position === undefined) {
    const maxPos = await prisma.column.aggregate({
      where: { boardId, deletedAt: null },
      _max: { position: true },
    });
    position = (maxPos._max.position ?? -1) + 1;
  }

  // Set default settings based on type
  const settings = data.settings || getDefaultSettings(data.type as ColumnType);

  return prisma.column.create({
    data: {
      boardId,
      title: data.title,
      type: data.type,
      position,
      width: data.width,
      isRequired: data.isRequired,
      isSubitemColumn: data.isSubitemColumn ?? false,
      settings: settings as Prisma.InputJsonValue,
    },
  });
}

function getDefaultSettings(type: ColumnType): Record<string, unknown> {
  switch (type) {
    case 'STATUS':
      return {
        labels: [
          { id: 'status_1', label: 'Not Started', color: '#c4c4c4' },
          { id: 'status_2', label: 'Working on it', color: '#fdab3d' },
          { id: 'status_3', label: 'Done', color: '#00c875' },
          { id: 'status_4', label: 'Stuck', color: '#e2445c' },
        ],
      };
    case 'RATING':
      return { maxRating: 5 };
    case 'NUMBER':
      return { format: 'number', decimals: 0 };
    case 'DATE':
      return { includeTime: false, format: 'YYYY-MM-DD' };
    case 'DROPDOWN':
      return { options: [] };
    case 'TAGS':
      return { options: [], allowCreate: true };
    default:
      return {};
  }
}

function normalizeStatusLabels(settings: unknown): Array<{ id: string; label: string; color?: string }> {
  const raw = (settings as { labels?: unknown } | undefined)?.labels;
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? Object.values(raw as Record<string, unknown>)
      : [];

  return (list as Array<{ id?: unknown; label?: unknown; name?: unknown; color?: unknown }>).
    filter((l) => !!l && typeof l === 'object')
    .map((l, idx) => ({
      id: (l.id ?? `status_${idx}`).toString(),
      label: (l.label ?? l.name ?? 'Option').toString(),
      color: l.color ? l.color.toString() : undefined,
    }));
}

function normalizeDropdownOptions(settings: unknown): Array<{ id: string; label: string; color?: string }> {
  const raw = (settings as { options?: unknown } | undefined)?.options;
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? Object.values(raw as Record<string, unknown>)
      : [];

  return (list as Array<{ id?: unknown; label?: unknown; name?: unknown; color?: unknown }>).
    filter((l) => !!l && typeof l === 'object')
    .map((l, idx) => ({
      id: (l.id ?? `option_${idx}`).toString(),
      label: (l.label ?? l.name ?? 'Option').toString(),
      color: l.color ? l.color.toString() : undefined,
    }));
}

async function migrateStatusValuesForRenamedLabels(args: {
  columnId: string;
  previousSettings: unknown;
  nextSettings: unknown;
}) {
  const prev = normalizeStatusLabels(args.previousSettings);
  const next = normalizeStatusLabels(args.nextSettings);

  const prevById = new Map(prev.map((l) => [l.id, l] as const));
  const nextById = new Map(next.map((l) => [l.id, l] as const));

  const changed: Array<{ id: string; label: string; color?: string; prevLabel?: string; prevColor?: string }> = [];
  for (const [id, nextLabel] of nextById.entries()) {
    const prevLabel = prevById.get(id);
    if (!prevLabel) continue;

    const labelChanged = prevLabel.label !== nextLabel.label;
    const colorChanged = (prevLabel.color ?? '') !== (nextLabel.color ?? '');
    if (labelChanged || colorChanged) {
      changed.push({
        id,
        label: nextLabel.label,
        color: nextLabel.color,
        prevLabel: prevLabel.label,
        prevColor: prevLabel.color,
      });
    }
  }

  if (changed.length === 0) return;

  const values = await prisma.itemValue.findMany({
    where: { columnId: args.columnId },
    select: { id: true, value: true },
  });

  for (const v of values) {
    const raw = v.value as unknown;
    if (!raw || typeof raw !== 'object') continue;

    const obj = raw as Record<string, unknown>;
    const statusId = typeof obj.statusId === 'string' ? obj.statusId : null;
    const label = typeof obj.label === 'string' ? obj.label : null;

    const match = statusId
      ? changed.find((c) => c.id === statusId)
      : label
        ? changed.find((c) => c.prevLabel === label)
        : undefined;

    if (!match) continue;

    const updatedValue: Record<string, unknown> = {
      ...obj,
      statusId: match.id,
      label: match.label,
    };
    if (match.color) {
      updatedValue.color = match.color;
    }

    await prisma.itemValue.update({
      where: { id: v.id },
      data: {
        value: updatedValue as Prisma.InputJsonValue,
        textValue: match.label,
      },
    });
  }
}

async function migrateDropdownValuesForRenamedOptions(args: {
  columnId: string;
  previousSettings: unknown;
  nextSettings: unknown;
}) {
  const prev = normalizeDropdownOptions(args.previousSettings);
  const next = normalizeDropdownOptions(args.nextSettings);

  const prevById = new Map(prev.map((l) => [l.id, l] as const));
  const nextById = new Map(next.map((l) => [l.id, l] as const));

  const changed: Array<{ id: string; label: string; color?: string; prevLabel?: string; prevColor?: string }> = [];
  for (const [id, nextLabel] of nextById.entries()) {
    const prevLabel = prevById.get(id);
    if (!prevLabel) continue;

    const labelChanged = prevLabel.label !== nextLabel.label;
    const colorChanged = (prevLabel.color ?? '') !== (nextLabel.color ?? '');
    if (labelChanged || colorChanged) {
      changed.push({
        id,
        label: nextLabel.label,
        color: nextLabel.color,
        prevLabel: prevLabel.label,
        prevColor: prevLabel.color,
      });
    }
  }

  if (changed.length === 0) return;

  const values = await prisma.itemValue.findMany({
    where: { columnId: args.columnId },
    select: { id: true, value: true },
  });

  for (const v of values) {
    const raw = v.value as unknown;
    if (!raw || typeof raw !== 'object') continue;

    const obj = raw as Record<string, unknown>;
    const statusId = typeof obj.statusId === 'string' ? obj.statusId : null;
    const label = typeof obj.label === 'string' ? obj.label : null;

    const match = statusId
      ? changed.find((c) => c.id === statusId)
      : label
        ? changed.find((c) => c.prevLabel === label)
        : undefined;

    if (!match) continue;

    const updatedValue: Record<string, unknown> = {
      ...obj,
      statusId: match.id,
      label: match.label,
    };
    if (match.color) {
      updatedValue.color = match.color;
    }

    await prisma.itemValue.update({
      where: { id: v.id },
      data: {
        value: updatedValue as Prisma.InputJsonValue,
        textValue: match.label,
      },
    });
  }
}

export async function updateColumn(
  columnId: string,
  userId: string,
  data: UpdateColumnInput & { type?: ColumnType; confirmLossy?: boolean }
) {
  const column = await prisma.column.findUnique({
    where: { id: columnId },
  });
  if (!column || column.deletedAt) {
    throw new AppError('Column not found', 404);
  }

  await verifyBoardAccess(column.boardId, userId, true);

  // Handle type change
  if (data.type && data.type !== column.type) {
    if (!canChangeType(column.type, data.type)) {
      throw new AppError(
        `Cannot convert column from ${column.type} to ${data.type}`,
        400
      );
    }

    if (isLossyConversion(column.type, data.type) && !data.confirmLossy) {
      throw new AppError(
        `Converting from ${column.type} to ${data.type} may cause data loss. Set confirmLossy to true to proceed.`,
        400
      );
    }

    // Convert existing values if needed
    await convertColumnValues(columnId, column.type, data.type);
  }

  const { confirmLossy, ...updateData } = data;

  // Debug: log what we're about to save
  console.log('[updateColumn] columnId:', columnId, 'type:', column.type);
  console.log('[updateColumn] incoming settings:', JSON.stringify(updateData.settings, null, 2));

  if (column.type === 'STATUS' && updateData.settings) {
    await migrateStatusValuesForRenamedLabels({
      columnId,
      previousSettings: column.settings,
      nextSettings: updateData.settings,
    });
  }

  if (column.type === 'DROPDOWN' && updateData.settings) {
    await migrateDropdownValuesForRenamedOptions({
      columnId,
      previousSettings: column.settings,
      nextSettings: updateData.settings,
    });
  }

  const result = await prisma.column.update({
    where: { id: columnId },
    data: {
      ...updateData,
      settings: updateData.settings ? updateData.settings as Prisma.InputJsonValue : undefined,
    },
  });

  console.log('[updateColumn] saved settings:', JSON.stringify(result.settings, null, 2));
  return result;
}

async function convertColumnValues(
  columnId: string,
  fromType: ColumnType,
  toType: ColumnType
) {
  const values = await prisma.itemValue.findMany({
    where: { columnId },
  });

  for (const value of values) {
    const convertedValue = convertValue(value.value as Record<string, unknown>, fromType, toType);
    await prisma.itemValue.update({
      where: { id: value.id },
      data: { value: convertedValue as Prisma.InputJsonValue },
    });
  }
}

function convertValue(
  value: Record<string, unknown>,
  fromType: ColumnType,
  toType: ColumnType
): Record<string, unknown> {
  if (!value) return {};

  // Text conversion - stringify the value
  if (toType === 'TEXT' || toType === 'LONG_TEXT') {
    if (fromType === 'STATUS' || fromType === 'DROPDOWN') {
      return { text: value.label || value.text || '' };
    }
    if (fromType === 'NUMBER' || fromType === 'RATING') {
      return { text: String(value.number ?? value.rating ?? '') };
    }
    if (fromType === 'DATE') {
      return { text: value.date || '' };
    }
    if (fromType === 'CHECKBOX') {
      return { text: value.checked ? 'Yes' : 'No' };
    }
    return { text: JSON.stringify(value) };
  }

  // Status/Dropdown conversion
  if ((toType === 'STATUS' || toType === 'DROPDOWN') && fromType === 'TEXT') {
    return { label: value.text || '', statusId: null };
  }

  // Number to Rating
  if (toType === 'RATING' && fromType === 'NUMBER') {
    const num = Number(value.number) || 0;
    return { rating: Math.min(5, Math.max(1, Math.round(num))) };
  }

  // Rating to Number
  if (toType === 'NUMBER' && fromType === 'RATING') {
    return { number: value.rating || 0 };
  }

  return value;
}

export async function deleteColumn(columnId: string, userId: string, hard = false) {
  const column = await prisma.column.findUnique({
    where: { id: columnId },
  });
  if (!column) {
    throw new AppError('Column not found', 404);
  }

  await verifyBoardAccess(column.boardId, userId, true);

  if (hard) {
    // Hard delete - remove column and all values
    await prisma.$transaction([
      prisma.userColumnPreference.deleteMany({ where: { columnId } }),
      prisma.itemValue.deleteMany({ where: { columnId } }),
      prisma.column.delete({ where: { id: columnId } }),
    ]);
  } else {
    // Soft delete - just mark as deleted
    await prisma.column.update({
      where: { id: columnId },
      data: { deletedAt: new Date() },
    });
  }
}

export async function restoreColumn(columnId: string, userId: string) {
  const column = await prisma.column.findUnique({
    where: { id: columnId },
  });
  if (!column) {
    throw new AppError('Column not found', 404);
  }
  if (!column.deletedAt) {
    throw new AppError('Column is not deleted', 400);
  }

  await verifyBoardAccess(column.boardId, userId, true);

  return prisma.column.update({
    where: { id: columnId },
    data: { deletedAt: null },
  });
}

export async function reorderColumns(
  boardId: string,
  userId: string,
  columnIds: string[]
) {
  await verifyBoardAccess(boardId, userId, true);

  // Verify all columns belong to the board
  const columns = await prisma.column.findMany({
    where: { boardId, deletedAt: null },
  });
  const boardColumnIds = new Set(columns.map(c => c.id));
  
  for (const id of columnIds) {
    if (!boardColumnIds.has(id)) {
      throw new AppError(`Column ${id} does not belong to this board`, 400);
    }
  }

  // Update positions in a transaction
  await prisma.$transaction(
    columnIds.map((id, index) =>
      prisma.column.update({
        where: { id },
        data: { position: index },
      })
    )
  );

  return prisma.column.findMany({
    where: { boardId, deletedAt: null },
    orderBy: { position: 'asc' },
  });
}

// ============================================================================
// USER PREFERENCES
// ============================================================================

export async function setColumnVisibility(
  columnId: string,
  userId: string,
  isHidden: boolean
) {
  const column = await prisma.column.findUnique({
    where: { id: columnId },
  });
  if (!column || column.deletedAt) {
    throw new AppError('Column not found', 404);
  }

  await verifyBoardAccess(column.boardId, userId);

  return prisma.userColumnPreference.upsert({
    where: { userId_columnId: { userId, columnId } },
    create: {
      userId,
      columnId,
      boardId: column.boardId,
      isHidden,
    },
    update: { isHidden },
  });
}

export async function setColumnWidth(
  columnId: string,
  userId: string,
  width: number
) {
  const column = await prisma.column.findUnique({
    where: { id: columnId },
  });
  if (!column || column.deletedAt) {
    throw new AppError('Column not found', 404);
  }

  await verifyBoardAccess(column.boardId, userId);

  return prisma.userColumnPreference.upsert({
    where: { userId_columnId: { userId, columnId } },
    create: {
      userId,
      columnId,
      boardId: column.boardId,
      width,
    },
    update: { width },
  });
}

export async function getBoardColumnPreferences(boardId: string, userId: string) {
  await verifyBoardAccess(boardId, userId);

  return prisma.userColumnPreference.findMany({
    where: { boardId, userId },
  });
}

// ============================================================================
// TYPE INFO
// ============================================================================

export function getTypeChangeInfo(fromType: ColumnType, toType: ColumnType) {
  return {
    canChange: canChangeType(fromType, toType),
    isLossy: isLossyConversion(fromType, toType),
    warning: getTypeChangeWarning(fromType, toType),
  };
}

export function getAllowedTypeChanges(fromType: ColumnType) {
  return SAFE_TYPE_CONVERSIONS[fromType] || [];
}
