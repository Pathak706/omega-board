import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';
import { CreateItemInput, UpdateItemInput } from '../../schemas';
import { AppError } from '../../utils/AppError';
import { PaginationMeta } from '../../types/api.types';
import { createAuditLog } from '../audit/audit.service';

interface ItemFilters {
  groupId?: string;
  search?: string;
  parentId?: string | null;
}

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
    throw new AppError('Viewers cannot modify items', 403);
  }

  return { board, member };
}

export async function getItemsByBoard(
  boardId: string,
  userId: string,
  filters: ItemFilters,
  page: number,
  limit: number
): Promise<{ items: any[]; pagination: PaginationMeta }> {
  await verifyBoardAccess(boardId, userId);

  const where: any = {
    boardId,
    deletedAt: null,
    parentId: filters.parentId === undefined ? null : filters.parentId, // Default to top-level items
  };

  if (filters.groupId) {
    where.groupId = filters.groupId;
  }

  if (filters.search) {
    where.name = { contains: filters.search, mode: 'insensitive' };
  }

  const [items, total] = await Promise.all([
    prisma.item.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ position: 'asc' }, { createdAt: 'desc' }],
      include: {
        values: true,
        assignees: {
          include: {
            user: {
              select: { id: true, firstName: true, lastName: true, avatarUrl: true },
            },
          },
        },
        _count: { select: { subitems: true, comments: true } },
      },
    }),
    prisma.item.count({ where }),
  ]);

  const totalPages = Math.ceil(total / limit);

  return {
    items: items.map((item) => ({
      ...item,
      subitemCount: item._count.subitems,
      commentCount: item._count.comments,
      _count: undefined,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}

export async function getItemById(itemId: string, userId: string) {
  const item = await prisma.item.findFirst({
    where: { id: itemId, deletedAt: null },
    include: {
      values: true,
      assignees: {
        include: {
          user: {
            select: { id: true, firstName: true, lastName: true, avatarUrl: true },
          },
        },
      },
      subitems: {
        where: { deletedAt: null },
        orderBy: { position: 'asc' },
        include: { values: true },
      },
      comments: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          author: {
            select: { id: true, firstName: true, lastName: true, avatarUrl: true },
          },
        },
      },
      attachments: {
        orderBy: { createdAt: 'desc' },
        include: {
          uploader: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      },
    },
  });

  if (!item) {
    throw new AppError('Item not found', 404);
  }

  await verifyBoardAccess(item.boardId, userId);

  return item;
}

export async function createItem(
  boardId: string,
  userId: string,
  data: CreateItemInput
) {
  await verifyBoardAccess(boardId, userId, true);

  // Verify group belongs to board
  const group = await prisma.itemGroup.findFirst({
    where: { id: data.groupId, boardId, deletedAt: null },
  });
  if (!group) {
    throw new AppError('Group not found', 404);
  }

  // If parentId provided, verify parent exists
  if (data.parentId) {
    const parent = await prisma.item.findFirst({
      where: { id: data.parentId, boardId, deletedAt: null },
    });
    if (!parent) {
      throw new AppError('Parent item not found', 404);
    }
  }

  // Get max position
  let position = data.position;
  if (position === undefined) {
    const maxPos = await prisma.item.aggregate({
      where: { groupId: data.groupId, parentId: data.parentId || null },
      _max: { position: true },
    });
    position = (maxPos._max.position ?? -1) + 1;
  }

  // Create item with values
  const item = await prisma.item.create({
    data: {
      boardId,
      groupId: data.groupId,
      name: data.name,
      position,
      creatorId: userId,
      parentId: data.parentId || null,
      values: data.values
        ? {
            create: data.values.map((v) => ({
              column: { connect: { id: v.columnId } },
              value: v.value as Prisma.InputJsonValue,
              textValue: extractTextValue(v.value),
              numValue: extractNumValue(v.value),
              dateValue: extractDateValue(v.value),
            })),
          }
        : undefined,
    },
    include: {
      values: {
        include: {
          column: {
            select: { id: true, title: true, type: true },
          },
        },
      },
      assignees: {
        include: {
          user: {
            select: { id: true, firstName: true, lastName: true, avatarUrl: true },
          },
        },
      },
    },
  });

  // Log activity
  await createAuditLog({
    boardId,
    itemId: item.id,
    userId,
    action: 'created',
    entity: 'item',
    changes: { name: item.name },
  });

  return item;
}

export async function updateItem(
  itemId: string,
  userId: string,
  data: UpdateItemInput
) {
  const item = await prisma.item.findFirst({
    where: { id: itemId, deletedAt: null },
  });
  if (!item) {
    throw new AppError('Item not found', 404);
  }

  await verifyBoardAccess(item.boardId, userId, true);

  // If moving to different group, verify it exists
  if (data.groupId && data.groupId !== item.groupId) {
    const group = await prisma.itemGroup.findFirst({
      where: { id: data.groupId, boardId: item.boardId, deletedAt: null },
    });
    if (!group) {
      throw new AppError('Target group not found', 404);
    }
  }

  const updatedItem = await prisma.item.update({
    where: { id: itemId },
    data,
    include: {
      values: true,
      assignees: {
        include: {
          user: {
            select: { id: true, firstName: true, lastName: true, avatarUrl: true },
          },
        },
      },
    },
  });

  // Log activity
  await createAuditLog({
    boardId: item.boardId,
    itemId,
    userId,
    action: 'updated',
    entity: 'item',
    changes: data,
  });

  return updatedItem;
}

export async function deleteItem(itemId: string, userId: string) {
  const item = await prisma.item.findFirst({
    where: { id: itemId, deletedAt: null },
  });
  if (!item) {
    throw new AppError('Item not found', 404);
  }

  await verifyBoardAccess(item.boardId, userId, true);

  // Soft delete item and subitems
  await prisma.item.updateMany({
    where: {
      OR: [{ id: itemId }, { parentId: itemId }],
    },
    data: { deletedAt: new Date() },
  });

  // Log activity
  await createAuditLog({
    boardId: item.boardId,
    itemId,
    userId,
    action: 'deleted',
    entity: 'item',
    changes: { name: item.name },
  });
}

export async function updateItemValue(
  itemId: string,
  columnId: string,
  userId: string,
  value: Record<string, unknown>
) {
  const item = await prisma.item.findFirst({
    where: { id: itemId, deletedAt: null },
  });
  if (!item) {
    throw new AppError('Item not found', 404);
  }

  await verifyBoardAccess(item.boardId, userId, true);

  // Verify column belongs to board
  const column = await prisma.column.findFirst({
    where: { id: columnId, boardId: item.boardId },
  });
  if (!column) {
    throw new AppError('Column not found', 404);
  }

  const normalizedValue = normalizeDateFields(value, column.type);

  // Sanitize and limit value size to prevent index overflow
  // PostgreSQL B-tree index has a max row size of ~8KB
  let sanitizedValue = normalizedValue;
  const valueStr = JSON.stringify(normalizedValue);
  if (valueStr.length > 5000) {
    // For PEOPLE columns, only store essential info (IDs and names)
    if (column.type === 'PEOPLE' && normalizedValue.people && Array.isArray(normalizedValue.people)) {
      sanitizedValue = {
        people: (normalizedValue.people as Array<Record<string, unknown>>).map(p => ({
          id: p.id,
          name: p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim(),
        })),
      };
    } else if (normalizedValue.text && typeof normalizedValue.text === 'string' && normalizedValue.text.length > 4000) {
      // Truncate very long text values
      sanitizedValue = { ...normalizedValue, text: (normalizedValue.text as string).substring(0, 4000) };
    }
  }

  // Upsert the value
  return prisma.itemValue.upsert({
    where: { itemId_columnId: { itemId, columnId } },
    create: {
      itemId,
      columnId,
      value: sanitizedValue as Prisma.InputJsonValue,
      textValue: extractTextValue(normalizedValue),
      numValue: extractNumValue(normalizedValue),
      dateValue: extractDateValue(normalizedValue),
    },
    update: {
      value: sanitizedValue as Prisma.InputJsonValue,
      textValue: extractTextValue(normalizedValue),
      numValue: extractNumValue(normalizedValue),
      dateValue: extractDateValue(normalizedValue),
    },
  });
}

export async function batchUpdateItemValues(
  itemId: string,
  userId: string,
  values: { columnId: string; value: Record<string, unknown> }[]
) {
  const item = await prisma.item.findFirst({
    where: { id: itemId, deletedAt: null },
  });
  if (!item) {
    throw new AppError('Item not found', 404);
  }

  await verifyBoardAccess(item.boardId, userId, true);

  const columnIds = Array.from(new Set(values.map((v) => v.columnId)));
  const columns = await prisma.column.findMany({
    where: { id: { in: columnIds }, boardId: item.boardId },
    select: { id: true, type: true },
  });
  const columnTypeMap = new Map(columns.map((col) => [col.id, col.type]));

  // Update all values in a transaction
  await prisma.$transaction(
    values.map((v) =>
      (() => {
        const columnType = columnTypeMap.get(v.columnId) ?? '';
        const normalizedValue = normalizeDateFields(v.value, columnType);
        return prisma.itemValue.upsert({
          where: { itemId_columnId: { itemId, columnId: v.columnId } },
          create: {
            itemId,
            columnId: v.columnId,
            value: normalizedValue as Prisma.InputJsonValue,
            textValue: extractTextValue(normalizedValue),
            numValue: extractNumValue(normalizedValue),
            dateValue: extractDateValue(normalizedValue),
          },
          update: {
            value: normalizedValue as Prisma.InputJsonValue,
            textValue: extractTextValue(normalizedValue),
            numValue: extractNumValue(normalizedValue),
            dateValue: extractDateValue(normalizedValue),
          },
        });
      })()
    )
  );

  // Return updated item
  return prisma.item.findUnique({
    where: { id: itemId },
    include: { values: true },
  });
}

export async function moveItem(
  itemId: string,
  userId: string,
  groupId: string,
  position: number
) {
  const item = await prisma.item.findFirst({
    where: { id: itemId, deletedAt: null },
  });
  if (!item) {
    throw new AppError('Item not found', 404);
  }

  await verifyBoardAccess(item.boardId, userId, true);

  // Verify target group
  const group = await prisma.itemGroup.findFirst({
    where: { id: groupId, boardId: item.boardId, deletedAt: null },
  });
  if (!group) {
    throw new AppError('Target group not found', 404);
  }

  // Update positions of other items
  await prisma.$transaction([
    // Decrease positions in old group for items after this one
    prisma.item.updateMany({
      where: {
        groupId: item.groupId,
        position: { gt: item.position },
        parentId: item.parentId,
      },
      data: { position: { decrement: 1 } },
    }),
    // Increase positions in new group for items at or after target position
    prisma.item.updateMany({
      where: {
        groupId,
        position: { gte: position },
        parentId: item.parentId,
      },
      data: { position: { increment: 1 } },
    }),
    // Move the item
    prisma.item.update({
      where: { id: itemId },
      data: { groupId, position },
    }),
  ]);

  return prisma.item.findUnique({
    where: { id: itemId },
    include: { values: true },
  });
}

// Helper functions to extract denormalized values
function extractTextValue(value: Record<string, unknown>): string | null {
  if (value.text) return String(value.text);
  if (Array.isArray(value.names)) {
    const names = (value.names as unknown[])
      .map((n) => (n === null || n === undefined ? '' : String(n)).trim())
      .filter(Boolean);
    if (names.length > 0) return names.join(', ');
  }
  if (Array.isArray(value.people)) {
    const people = (value.people as unknown[])
      .map((p) => {
        if (!p || typeof p !== 'object') return '';
        const obj = p as Record<string, unknown>;
        const name = (obj.name ?? `${obj.firstName ?? ''} ${obj.lastName ?? ''}`)
          .toString()
          .trim();
        const email = obj.email ? String(obj.email).trim() : '';
        if (name && email) return `${name} <${email}>`;
        return name || email;
      })
      .map((s) => s.trim())
      .filter(Boolean);
    if (people.length > 0) return people.join(', ');
  }
  if (Array.isArray(value.userIds)) {
    const ids = (value.userIds as unknown[])
      .map((n) => (n === null || n === undefined ? '' : String(n)).trim())
      .filter(Boolean);
    if (ids.length > 0) return ids.join(', ');
  }
  if (value.label) return String(value.label);
  if (value.url) return String(value.url);
  if (value.email) return String(value.email);
  if (value.phone) return String(value.phone);
  if (typeof value.date === 'string') return value.date;
  if (typeof value.startDate === 'string' && typeof value.endDate === 'string') {
    return `${value.startDate} - ${value.endDate}`;
  }
  if (typeof value.startDate === 'string') return value.startDate;
  if (typeof value.endDate === 'string') return value.endDate;
  if (typeof value.dueDate === 'string') return value.dueDate;
  return null;
}

function extractNumValue(value: Record<string, unknown>): number | null {
  if (typeof value.number === 'number') return value.number;
  if (typeof value.rating === 'number') return value.rating;
  if (value.checked === true) return 1;
  if (value.checked === false) return 0;
  return null;
}

function parseDateInput(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const dmyMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return isNaN(date.getTime()) ? null : date;
  }

  const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return isNaN(date.getTime()) ? null : date;
  }

  const isoPrefixMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T\s].*$/);
  if (isoPrefixMatch) {
    const year = Number(isoPrefixMatch[1]);
    const month = Number(isoPrefixMatch[2]);
    const day = Number(isoPrefixMatch[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return isNaN(date.getTime()) ? null : date;
  }

  const parsed = new Date(trimmed);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function extractDateValue(value: Record<string, unknown>): Date | null {
  if (value.date && typeof value.date === 'string') {
    return parseDateInput(value.date);
  }
  if (value.dueDate && typeof value.dueDate === 'string') {
    return parseDateInput(value.dueDate);
  }
  if (value.startDate && typeof value.startDate === 'string') {
    return parseDateInput(value.startDate);
  }
  if (value.endDate && typeof value.endDate === 'string') {
    return parseDateInput(value.endDate);
  }
  return null;
}

function toIsoDateString(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeDateString(input: string): string | null {
  const parsed = parseDateInput(input);
  if (!parsed) return null;
  return toIsoDateString(parsed);
}

function normalizeDateFields(
  value: Record<string, unknown>,
  columnType: string
): Record<string, unknown> {
  if (columnType !== 'DATE' && columnType !== 'TIMELINE') return value;
  const normalized = { ...value };
  const fields = ['date', 'dueDate', 'startDate', 'endDate'] as const;
  for (const field of fields) {
    const raw = normalized[field];
    if (typeof raw === 'string') {
      const next = normalizeDateString(raw);
      if (next) normalized[field] = next;
    }
  }
  return normalized;
}

// Reorder multiple items at once (batch update)
export async function reorderItems(
  groupId: string,
  userId: string,
  itemIds: string[]
) {
  // Get the first item to find the board
  const firstItem = await prisma.item.findFirst({
    where: { id: itemIds[0], deletedAt: null },
  });
  if (!firstItem) {
    throw new AppError('Item not found', 404);
  }

  await verifyBoardAccess(firstItem.boardId, userId, true);

  // Verify group exists
  const group = await prisma.itemGroup.findFirst({
    where: { id: groupId, boardId: firstItem.boardId, deletedAt: null },
  });
  if (!group) {
    throw new AppError('Group not found', 404);
  }

  // Update all item positions in order
  const updates = itemIds.map((id, index) =>
    prisma.item.update({
      where: { id },
      data: { position: index, groupId },
    })
  );

  await prisma.$transaction(updates);

  return { success: true, count: itemIds.length };
}
