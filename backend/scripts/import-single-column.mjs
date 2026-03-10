/**
 * Import a single column from Monday.com to an existing board
 * 
 * Usage: 
 *   node scripts/import-single-column.mjs --monday-board-id=<ID> --column-title="Actual Start Date" [--execute]
 * 
 * Example:
 *   node scripts/import-single-column.mjs --monday-board-id=3290451531 --column-title="Actual Start Date"
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const MONDAY_API_URL = 'https://api.monday.com/v2';
const MONDAY_API_TOKEN = process.env.MONDAY_API_TOKEN;

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function mondayGraphQL(query, variables) {
  const response = await fetch(MONDAY_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': MONDAY_API_TOKEN,
      'API-Version': '2024-10',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (response.status === 429) {
    console.log('Rate limited, waiting 30s...');
    await sleep(30000);
    return mondayGraphQL(query, variables);
  }

  const json = await response.json();
  if (json.errors) {
    throw new Error(`Monday API error: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

async function getBoardColumns(mondayBoardId) {
  const query = `
    query GetBoard($boardId: ID!) {
      boards(ids: [$boardId]) {
        id
        name
        columns {
          id
          title
          type
        }
      }
    }
  `;
  const result = await mondayGraphQL(query, { boardId: mondayBoardId });
  return result.boards[0];
}

async function getItemsWithColumn(mondayBoardId, columnId) {
  const allItems = [];
  let cursor = null;

  do {
    const query = `
      query GetItems($boardId: ID!, $cursor: String) {
        boards(ids: [$boardId]) {
          items_page(limit: 100, cursor: $cursor) {
            cursor
            items {
              id
              name
              column_values(ids: ["${columnId}"]) {
                id
                text
                value
                type
              }
            }
          }
        }
      }
    `;
    
    const result = await mondayGraphQL(query, { boardId: mondayBoardId, cursor });
    const board = result.boards[0];
    
    if (!board?.items_page) break;
    
    allItems.push(...board.items_page.items);
    cursor = board.items_page.cursor;
    
    if (cursor) {
      console.log(`  Fetched ${allItems.length} items...`);
      await sleep(500);
    }
  } while (cursor);

  return allItems;
}

function mapMondayColumnType(mondayType) {
  const typeMap = {
    'date': 'DATE',
    'text': 'TEXT',
    'long-text': 'LONG_TEXT',
    'numeric': 'NUMBER',
    'status': 'STATUS',
    'dropdown': 'DROPDOWN',
    'people': 'PEOPLE',
    'file': 'FILES',
    'link': 'URL',
    'checkbox': 'CHECKBOX',
    'color': 'STATUS',
    'timeline': 'TIMELINE',
    'formula': 'FORMULA',
    'mirror': 'MIRROR',
  };
  return typeMap[mondayType] || 'TEXT';
}

async function importColumn(mondayBoardId, columnTitle, dryRun = true) {
  console.log(`\n🔍 Importing column "${columnTitle}" from Monday board ${mondayBoardId}\n`);
  console.log(`Dry run: ${dryRun}\n`);

  if (!MONDAY_API_TOKEN) {
    console.error('❌ MONDAY_API_TOKEN environment variable is not set');
    return;
  }

  // 1. Get Monday board columns
  console.log('📋 Fetching Monday.com board...');
  const mondayBoard = await getBoardColumns(mondayBoardId);
  console.log(`   Board: ${mondayBoard.name}`);
  console.log(`   Columns: ${mondayBoard.columns.length}`);

  // 2. Find the target column
  const mondayColumn = mondayBoard.columns.find(c => 
    c.title.toLowerCase() === columnTitle.toLowerCase()
  );

  if (!mondayColumn) {
    console.error(`❌ Column "${columnTitle}" not found in Monday.com board`);
    console.log('Available columns:');
    mondayBoard.columns.forEach(c => console.log(`  - ${c.title} (${c.type})`));
    return;
  }

  console.log(`\n✅ Found column: ${mondayColumn.title} (${mondayColumn.type})`);

  // 3. Find our local board by Monday ID or name
  let localBoard = await prisma.board.findFirst({
    where: { 
      mondayId: mondayBoardId.toString(),
      deletedAt: null,
    },
    include: {
      columns: { where: { deletedAt: null } },
    },
  });

  // If not found by Monday ID, try by exact name match
  if (!localBoard) {
    console.log(`   Board not found by Monday ID, searching by name...`);
    localBoard = await prisma.board.findFirst({
      where: { 
        name: mondayBoard.name,
        deletedAt: null,
      },
      include: {
        columns: { where: { deletedAt: null } },
      },
    });
  }

  if (!localBoard) {
    console.error(`❌ No local board found matching "${mondayBoard.name}"`);
    return;
  }

  console.log(`\n📋 Local board: ${localBoard.name} (ID: ${localBoard.id})`);

  // 4. Check if column already exists
  let localColumn = localBoard.columns.find(c => 
    c.title.toLowerCase() === columnTitle.toLowerCase()
  );

  if (localColumn) {
    console.log(`   Column already exists locally: ${localColumn.id}`);
  } else {
    console.log(`   Column does not exist locally, will create it`);
    
    if (!dryRun) {
      // Get max position
      const maxPos = Math.max(0, ...localBoard.columns.map(c => c.position));
      
      localColumn = await prisma.column.create({
        data: {
          boardId: localBoard.id,
          title: mondayColumn.title,
          type: mapMondayColumnType(mondayColumn.type),
          position: maxPos + 1,
          mondayId: mondayColumn.id,
        },
      });
      console.log(`   ✅ Created column: ${localColumn.id}`);
    }
  }

  // 5. Fetch items with column values from Monday
  console.log(`\n📦 Fetching items from Monday.com...`);
  const mondayItems = await getItemsWithColumn(mondayBoardId, mondayColumn.id);
  console.log(`   Total items: ${mondayItems.length}`);

  // 6. Map Monday items to local items (by mondayId or name)
  const localItems = await prisma.item.findMany({
    where: { boardId: localBoard.id, deletedAt: null },
    select: { id: true, mondayId: true, name: true },
  });

  const mondayIdToLocalMap = new Map();
  const nameToLocalMap = new Map();
  
  for (const item of localItems) {
    if (item.mondayId) {
      mondayIdToLocalMap.set(item.mondayId, item.id);
    }
    // Also map by name for items without mondayId
    nameToLocalMap.set(item.name.toLowerCase().trim(), item.id);
  }

  console.log(`   Local items: ${localItems.length}`);
  console.log(`   Mapped by mondayId: ${mondayIdToLocalMap.size}`);
  console.log(`   Mapped by name: ${nameToLocalMap.size}`);

  // 7. Process column values
  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const mondayItem of mondayItems) {
    // Try to find by mondayId first, then by name
    let localItemId = mondayIdToLocalMap.get(mondayItem.id);
    if (!localItemId) {
      localItemId = nameToLocalMap.get(mondayItem.name.toLowerCase().trim());
    }
    if (!localItemId) {
      skipped++;
      continue;
    }

    const colValue = mondayItem.column_values[0];
    if (!colValue || (!colValue.text && !colValue.value)) {
      skipped++;
      continue;
    }

    // Parse the value
    let textValue = colValue.text || '';
    let dateValue = null;
    let value = null;

    if (colValue.value) {
      try {
        const parsed = JSON.parse(colValue.value);
        if (parsed.date) {
          dateValue = new Date(parsed.date);
          textValue = parsed.date;
        }
        value = parsed;
      } catch (e) {
        // Not JSON, use text value
      }
    }

    if (dryRun) {
      console.log(`   Would set ${mondayItem.name}: ${textValue}`);
      created++;
    } else if (localColumn) {
      // Check if value exists
      const existing = await prisma.itemValue.findUnique({
        where: {
          itemId_columnId: {
            itemId: localItemId,
            columnId: localColumn.id,
          },
        },
      });

      if (existing) {
        await prisma.itemValue.update({
          where: { id: existing.id },
          data: { textValue, dateValue, value },
        });
        updated++;
      } else {
        await prisma.itemValue.create({
          data: {
            itemId: localItemId,
            columnId: localColumn.id,
            textValue,
            dateValue,
            value,
          },
        });
        created++;
      }
    }
  }

  console.log(`\n📊 Summary:`);
  console.log(`   Created: ${created}`);
  console.log(`   Updated: ${updated}`);
  console.log(`   Skipped (no local item or empty): ${skipped}`);

  if (dryRun) {
    console.log(`\n⚠️  DRY RUN - No changes made. Run with --execute to apply.`);
  } else {
    console.log(`\n✅ Import complete!`);
  }
}

// Parse arguments
const args = process.argv.slice(2);
const mondayBoardId = args.find(a => a.startsWith('--monday-board-id='))?.split('=')[1];
const columnTitle = args.find(a => a.startsWith('--column-title='))?.split('=')[1];
const dryRun = !args.includes('--execute');

if (!mondayBoardId || !columnTitle) {
  console.log('Usage: node scripts/import-single-column.mjs --monday-board-id=<ID> --column-title="Column Name" [--execute]');
  console.log('');
  console.log('Example:');
  console.log('  node scripts/import-single-column.mjs --monday-board-id=3290451531 --column-title="Actual Start Date"');
  process.exit(1);
}

importColumn(mondayBoardId, columnTitle, dryRun)
  .catch(console.error)
  .finally(() => prisma.$disconnect());
