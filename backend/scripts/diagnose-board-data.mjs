/**
 * Script to diagnose board data issues
 * Usage: node scripts/diagnose-board-data.mjs <board-name-pattern>
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function diagnoseBoard(boardNamePattern) {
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
      _count: { select: { items: true } },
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

    console.log('📊 Columns:');
    for (const col of board.columns) {
      console.log(`   - ${col.title} (${col.type}) [ID: ${col.id}]`);
    }
    console.log('');

    const dateColumns = board.columns.filter(c => c.type === 'DATE');
    if (dateColumns.length > 0) {
      console.log('📅 DATE Columns:');
      for (const col of dateColumns) {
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

    const peopleColumns = board.columns.filter(c => c.type === 'PEOPLE');
    if (peopleColumns.length > 0) {
      console.log('👥 PEOPLE Columns:');
      for (const col of peopleColumns) {
        const valueCount = await prisma.itemValue.count({
          where: {
            columnId: col.id,
            item: { deletedAt: null },
            OR: [
              { textValue: { not: null } },
              { NOT: { value: { equals: null } } },
            ],
          },
        });
        console.log(`   - ${col.title}: ${valueCount} items have values`);
      }
      console.log('');
    }

    const actualStartDate = board.columns.find(c => 
      c.title.toLowerCase().includes('actual') && c.title.toLowerCase().includes('start')
    );
    
    if (!actualStartDate) {
      console.log('⚠️  No "Actual Start Date" column found.');
      const similarColumns = board.columns.filter(c => 
        c.title.toLowerCase().includes('start') || c.title.toLowerCase().includes('actual')
      );
      if (similarColumns.length > 0) {
        console.log('   Similar columns:');
        for (const col of similarColumns) {
          console.log(`   - ${col.title} (${col.type})`);
        }
      }
    } else {
      console.log(`✅ "Actual Start Date" column exists: ${actualStartDate.title}`);
    }
  }
}

const args = process.argv.slice(2);
const boardPattern = args[0] || '';

if (!boardPattern) {
  console.log('Usage: node scripts/diagnose-board-data.mjs <board-name-pattern>');
  process.exit(1);
}

diagnoseBoard(boardPattern)
  .catch(console.error)
  .finally(() => prisma.$disconnect());
