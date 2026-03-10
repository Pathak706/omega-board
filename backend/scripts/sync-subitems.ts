/**
 * Manual Subitem Sync Script
 * Run with: npx tsx scripts/sync-subitems.ts
 * 
 * This script syncs subitem columns and values from separate "Subitems of X" boards
 * to the parent board, ensuring subitems have their proper values.
 */

import { PrismaClient, Prisma } from '@prisma/client';

const prisma = new PrismaClient({
  log: ['warn', 'error'],
});

interface SyncStats {
  boardsProcessed: number;
  columnsCreated: number;
  columnsMapped: number;
  itemsMatched: number;
  valuesMigrated: number;
  errors: string[];
}

async function syncSubitemsForBoard(parentBoardId: string, stats: SyncStats): Promise<void> {
  // Get parent board with columns
  const parentBoard = await prisma.board.findUnique({
    where: { id: parentBoardId },
    include: { columns: true },
  });

  if (!parentBoard) {
    stats.errors.push(`Parent board ${parentBoardId} not found`);
    return;
  }

  console.log(`\n📋 Processing: ${parentBoard.name}`);

  // Find corresponding subitem board
  const subitemBoard = await prisma.board.findFirst({
    where: {
      name: { contains: `Subitems of ${parentBoard.name}` },
      deletedAt: null,
    },
    include: { columns: { orderBy: { position: 'asc' } } },
  });

  if (!subitemBoard) {
    console.log(`   No subitem board found for "${parentBoard.name}"`);
    return;
  }

  console.log(`   Found subitem board: ${subitemBoard.name}`);
  console.log(`   Subitem board columns: ${subitemBoard.columns.length}`);

  // Get existing column titles on parent board
  const existingTitles = new Set(parentBoard.columns.map(c => c.title.toLowerCase()));

  // Create subitem columns on parent board (skip if already exists, skip MIRROR type)
  const columnsToCreate = subitemBoard.columns.filter(c =>
    !existingTitles.has(c.title.toLowerCase()) && c.type !== 'MIRROR'
  );

  const maxPos = Math.max(...parentBoard.columns.map(c => c.position), 0);
  const columnMapping = new Map<string, string>(); // old column ID -> new column ID

  for (let i = 0; i < columnsToCreate.length; i++) {
    const col = columnsToCreate[i];
    try {
      const newCol = await prisma.column.create({
        data: {
          boardId: parentBoard.id,
          title: col.title,
          type: col.type,
          position: maxPos + i + 1,
          settings: col.settings || {},
        },
      });
      columnMapping.set(col.id, newCol.id);
      stats.columnsCreated++;
      console.log(`   ✓ Created column: ${col.title}`);
    } catch (e) {
      stats.errors.push(`Failed to create column ${col.title}: ${e}`);
    }
  }

  // Map existing columns by title
  for (const col of subitemBoard.columns) {
    if (!columnMapping.has(col.id)) {
      const existingCol = parentBoard.columns.find(
        c => c.title.toLowerCase() === col.title.toLowerCase()
      );
      if (existingCol) {
        columnMapping.set(col.id, existingCol.id);
        stats.columnsMapped++;
      }
    }
  }

  console.log(`   Column mapping: ${columnMapping.size} columns`);

  // Get all items from subitem board with their values
  const subitemBoardItems = await prisma.item.findMany({
    where: { boardId: subitemBoard.id, deletedAt: null },
    include: { values: true },
  });

  console.log(`   Items in subitem board: ${subitemBoardItems.length}`);

  // Get all subitems from parent board
  const parentSubitems = await prisma.item.findMany({
    where: { boardId: parentBoard.id, parentId: { not: null }, deletedAt: null },
  });

  console.log(`   Subitems in parent board: ${parentSubitems.length}`);

  // Create name lookup for matching
  const parentSubitemsByName = new Map<string, typeof parentSubitems>();
  for (const sub of parentSubitems) {
    const key = sub.name.toLowerCase().trim();
    if (!parentSubitemsByName.has(key)) {
      parentSubitemsByName.set(key, []);
    }
    parentSubitemsByName.get(key)!.push(sub);
  }

  // Migrate values
  for (const sbItem of subitemBoardItems) {
    const key = sbItem.name.toLowerCase().trim();
    const matches = parentSubitemsByName.get(key) || [];

    if (matches.length === 0) continue;
    stats.itemsMatched++;

    // Copy values to all matches with same name
    for (const targetSubitem of matches) {
      for (const val of sbItem.values) {
        const newColumnId = columnMapping.get(val.columnId);
        if (!newColumnId) continue;

        try {
          await prisma.itemValue.upsert({
            where: {
              itemId_columnId: { itemId: targetSubitem.id, columnId: newColumnId },
            },
            create: {
              itemId: targetSubitem.id,
              columnId: newColumnId,
              value: val.value as Prisma.InputJsonValue,
              textValue: val.textValue,
              numValue: val.numValue,
              dateValue: val.dateValue,
            },
            update: {
              value: val.value as Prisma.InputJsonValue,
              textValue: val.textValue,
              numValue: val.numValue,
              dateValue: val.dateValue,
            },
          });
          stats.valuesMigrated++;
        } catch (e) {
          // Skip duplicate errors
        }
      }
    }
  }

  stats.boardsProcessed++;
}

async function main() {
  console.log('🔄 Starting Subitem Sync...\n');

  const stats: SyncStats = {
    boardsProcessed: 0,
    columnsCreated: 0,
    columnsMapped: 0,
    itemsMatched: 0,
    valuesMigrated: 0,
    errors: [],
  };

  try {
    // Find all boards that have subitems
    const boardsWithSubitems = await prisma.board.findMany({
      where: {
        deletedAt: null,
        items: {
          some: {
            parentId: { not: null },
          },
        },
      },
      select: { id: true, name: true },
    });

    console.log(`Found ${boardsWithSubitems.length} boards with subitems`);

    for (const board of boardsWithSubitems) {
      await syncSubitemsForBoard(board.id, stats);
    }

    console.log('\n' + '='.repeat(50));
    console.log('📊 SYNC COMPLETE');
    console.log('='.repeat(50));
    console.log(`Boards processed: ${stats.boardsProcessed}`);
    console.log(`Columns created: ${stats.columnsCreated}`);
    console.log(`Columns mapped: ${stats.columnsMapped}`);
    console.log(`Items matched: ${stats.itemsMatched}`);
    console.log(`Values migrated: ${stats.valuesMigrated}`);

    if (stats.errors.length > 0) {
      console.log(`\n⚠️  Errors (${stats.errors.length}):`);
      stats.errors.slice(0, 10).forEach(e => console.log(`   - ${e}`));
    }
  } catch (error) {
    console.error('Fatal error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

main();
