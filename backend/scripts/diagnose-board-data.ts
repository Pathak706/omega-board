/**
 * Script to diagnose board data issues
 * - Check missing columns
 * - Check missing PEOPLE column values
 * 
 * Usage: npx ts-node scripts/diagnose-board-data.ts <board-name-pattern>
 * Example: npx ts-node scripts/diagnose-board-data.ts "Projects Roster"
 * Example: npx ts-node scripts/diagnose-board-data.ts "Daily Execution"
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function diagnoseBoard(boardNamePattern: string) {
  console.log(`\n🔍 Searching for boards matching: "${boardNamePattern}"\n`);

  const boards = await prisma.board.findMany({
    where: {
      name: { contains: boardNamePattern, mode: 'insensitive' },
      deletedAt: null,
    },
    include: {
      columns: {
        where: { deletedAt: null },
        orderBy: { position: 'asc' },
      },
      _count: {
        select: { items: true },
      },
    },
  });

  if (boards.length === 0) {
    console.log('❌ No boards found matching that pattern.');
    return;
  }

  for (const board of boards) {
    console.log('═'.repeat(60));
    console.log(`📋 Board: ${board.name}`);
    console.log(`   ID: ${board.id}`);
    console.log(`   Items: ${board._count.items}`);
    console.log(`   Columns: ${board.columns.length}`);
    console.log('');

    // List all columns
    console.log('📊 Columns:');
    for (const col of board.columns) {
      console.log(`   - ${col.title} (${col.type}) [ID: ${col.id}]`);
    }
    console.log('');

    // Check for DATE columns
    const dateColumns = board.columns.filter(c => c.type === 'DATE');
    if (dateColumns.length > 0) {
      console.log('📅 DATE Columns:');
      for (const col of dateColumns) {
        // Count items with values for this column
        const valueCount = await prisma.itemValue.count({
          where: {
            columnId: col.id,
            item: { deletedAt: null },
            OR: [
              { dateValue: { not: null } },
              { textValue: { not: null } },
            ],
          },
        });
        console.log(`   - ${col.title}: ${valueCount} items have values`);
      }
      console.log('');
    }

    // Check for PEOPLE columns
    const peopleColumns = board.columns.filter(c => c.type === 'PEOPLE');
    if (peopleColumns.length > 0) {
      console.log('👥 PEOPLE Columns:');
      for (const col of peopleColumns) {
        // Count items with values for this column
        const valueCount = await prisma.itemValue.count({
          where: {
            columnId: col.id,
            item: { deletedAt: null },
            OR: [
              { textValue: { not: null } },
              { value: { not: { equals: null } } },
            ],
          },
        });
        
        // Get sample values
        const sampleValues = await prisma.itemValue.findMany({
          where: {
            columnId: col.id,
            item: { deletedAt: null },
            OR: [
              { textValue: { not: null } },
              { value: { not: { equals: null } } },
            ],
          },
          take: 3,
          select: {
            textValue: true,
            value: true,
            item: { select: { name: true } },
          },
        });

        console.log(`   - ${col.title}: ${valueCount} items have values`);
        if (sampleValues.length > 0) {
          console.log(`     Sample values:`);
          for (const sv of sampleValues) {
            const val = sv.textValue || JSON.stringify(sv.value);
            console.log(`       "${sv.item.name}": ${val?.substring(0, 80)}...`);
          }
        }
      }
      console.log('');
    }

    // Check for items without PEOPLE values (potential migration issue)
    if (peopleColumns.length > 0) {
      const ownerColumn = peopleColumns.find(c => 
        c.title.toLowerCase().includes('owner') || c.title.toLowerCase().includes('assignee')
      );
      
      if (ownerColumn) {
        const itemsWithoutOwner = await prisma.item.count({
          where: {
            boardId: board.id,
            deletedAt: null,
            values: {
              none: {
                columnId: ownerColumn.id,
                OR: [
                  { textValue: { not: null } },
                  { value: { not: { equals: null } } },
                ],
              },
            },
          },
        });
        
        console.log(`⚠️  Items without ${ownerColumn.title}: ${itemsWithoutOwner}`);
      }
    }

    // Look for "Actual Start Date" specifically
    const actualStartDate = board.columns.find(c => 
      c.title.toLowerCase().includes('actual') && c.title.toLowerCase().includes('start')
    );
    
    if (!actualStartDate) {
      console.log('⚠️  No "Actual Start Date" column found in this board.');
      
      // Check if there's a column with similar name
      const similarColumns = board.columns.filter(c => 
        c.title.toLowerCase().includes('start') || c.title.toLowerCase().includes('actual')
      );
      
      if (similarColumns.length > 0) {
        console.log('   Similar columns found:');
        for (const col of similarColumns) {
          console.log(`   - ${col.title} (${col.type})`);
        }
      }
    } else {
      console.log(`✅ "Actual Start Date" column exists: ${actualStartDate.title}`);
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  const boardPattern = args[0] || '';
  
  if (!boardPattern) {
    console.log('Usage: npx ts-node scripts/diagnose-board-data.ts <board-name-pattern>');
    console.log('Example: npx ts-node scripts/diagnose-board-data.ts "Projects Roster"');
    process.exit(1);
  }

  try {
    await diagnoseBoard(boardPattern);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
