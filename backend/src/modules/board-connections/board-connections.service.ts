import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError';

type JsonValue = Prisma.InputJsonValue;

/**
 * Connect Boards column stores linked item IDs: { linkedItemIds: ["id1", "id2"] }
 * Mirror column reads values from connected items: { mirrorColumnId: "col_x", sourceBoardId: "board_y" }
 */

// ============================================================================
// CONNECT BOARDS
// ============================================================================

/**
 * Link items across boards via a Connect Boards column.
 */
export async function linkItems(
  itemId: string,
  columnId: string,
  linkedItemIds: string[],
  userId: string
) {
  const item = await prisma.item.findFirst({ where: { id: itemId, deletedAt: null } });
  if (!item) throw new AppError('Item not found', 404);

  // Verify column is CONNECT_BOARDS type
  const column = await prisma.column.findFirst({
    where: { id: columnId, boardId: item.boardId, type: 'CONNECT_BOARDS', deletedAt: null },
  });
  if (!column) throw new AppError('Connect Boards column not found', 404);

  // Verify all linked items exist
  const validItems = await prisma.item.findMany({
    where: { id: { in: linkedItemIds }, deletedAt: null },
    select: { id: true, name: true, boardId: true },
  });

  const validIds = validItems.map((i) => i.id);

  // Upsert the value
  return prisma.itemValue.upsert({
    where: { itemId_columnId: { itemId, columnId } },
    create: {
      itemId,
      columnId,
      value: { linkedItemIds: validIds } as JsonValue,
      textValue: validItems.map((i) => i.name).join(', '),
    },
    update: {
      value: { linkedItemIds: validIds } as JsonValue,
      textValue: validItems.map((i) => i.name).join(', '),
    },
  });
}

/**
 * Get linked items for a Connect Boards column value.
 */
export async function getLinkedItems(itemId: string, columnId: string, userId: string) {
  const value = await prisma.itemValue.findUnique({
    where: { itemId_columnId: { itemId, columnId } },
  });

  if (!value) return [];

  const linkedIds = ((value.value as any)?.linkedItemIds || []) as string[];
  if (linkedIds.length === 0) return [];

  return prisma.item.findMany({
    where: { id: { in: linkedIds }, deletedAt: null },
    select: {
      id: true,
      name: true,
      boardId: true,
      board: { select: { name: true, color: true } },
      values: {
        include: { column: { select: { id: true, title: true, type: true } } },
      },
    },
  });
}

// ============================================================================
// MIRROR COLUMNS
// ============================================================================

/**
 * Resolve mirror column values for an item.
 * Mirror column settings: { sourceBoardId, sourceColumnId, connectColumnId }
 * Reads the value of sourceColumnId from items linked via connectColumnId.
 */
export async function resolveMirrorValue(
  itemId: string,
  mirrorColumnId: string
) {
  const mirrorCol = await prisma.column.findFirst({
    where: { id: mirrorColumnId, type: 'MIRROR', deletedAt: null },
    select: { settings: true },
  });

  if (!mirrorCol) return null;

  const settings = mirrorCol.settings as {
    connectColumnId?: string;
    sourceColumnId?: string;
  };

  if (!settings.connectColumnId || !settings.sourceColumnId) return null;

  // Get linked item IDs from the connect column
  const connectValue = await prisma.itemValue.findUnique({
    where: { itemId_columnId: { itemId, columnId: settings.connectColumnId } },
  });

  const linkedIds = ((connectValue?.value as any)?.linkedItemIds || []) as string[];
  if (linkedIds.length === 0) return { mirroredValues: [] };

  // Get the source column values from linked items
  const values = await prisma.itemValue.findMany({
    where: {
      itemId: { in: linkedIds },
      columnId: settings.sourceColumnId,
    },
    include: {
      item: { select: { name: true } },
    },
  });

  return {
    mirroredValues: values.map((v) => ({
      itemName: v.item.name,
      value: v.value,
    })),
  };
}

/**
 * Batch resolve mirror columns for multiple items.
 */
export async function resolveMirrorColumns(
  boardId: string,
  items: Array<{ id: string; values: Array<{ columnId: string; value: unknown }> }>
) {
  const mirrorColumns = await prisma.column.findMany({
    where: { boardId, type: 'MIRROR', deletedAt: null },
    select: { id: true, settings: true },
  });

  if (mirrorColumns.length === 0) return items;

  // For each item, resolve each mirror column
  return Promise.all(
    items.map(async (item) => {
      const enrichedValues = [...item.values];

      for (const mirrorCol of mirrorColumns) {
        const resolved = await resolveMirrorValue(item.id, mirrorCol.id);
        if (resolved) {
          const existing = enrichedValues.findIndex((v) => v.columnId === mirrorCol.id);
          const mirrorValue = { columnId: mirrorCol.id, value: resolved };
          if (existing >= 0) {
            enrichedValues[existing] = mirrorValue;
          } else {
            enrichedValues.push(mirrorValue);
          }
        }
      }

      return { ...item, values: enrichedValues };
    })
  );
}
