// ============================================================================
// SEED SCRIPT - Generate 2000+ items for virtual scrolling testing
// ============================================================================
//
// Usage: npx ts-node scripts/seed-large-board.ts
//
// This script creates a board with multiple groups and 2000 items
// to test virtual scrolling performance.
// ============================================================================

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Configuration
const CONFIG = {
  TOTAL_ITEMS: 2000,
  GROUPS_COUNT: 5,
  ITEMS_PER_GROUP: 400, // 2000 / 5
  BOARD_NAME: 'Performance Test Board (2000 items)',
};

// Sample data for variety
const STATUSES = [
  { id: 'status_1', label: 'To Do', color: '#c4c4c4' },
  { id: 'status_2', label: 'In Progress', color: '#fdab3d' },
  { id: 'status_3', label: 'Review', color: '#e2445c' },
  { id: 'status_4', label: 'Done', color: '#00c875' },
  { id: 'status_5', label: 'Blocked', color: '#df2f4a' },
];

const PRIORITIES = [
  { id: 'priority_1', label: 'Critical', color: '#e2445c' },
  { id: 'priority_2', label: 'High', color: '#fdab3d' },
  { id: 'priority_3', label: 'Medium', color: '#579bfc' },
  { id: 'priority_4', label: 'Low', color: '#c4c4c4' },
];

const GROUP_COLORS = ['#037f4c', '#00c875', '#579bfc', '#a25ddc', '#e2445c'];

const ITEM_PREFIXES = [
  'Implement', 'Fix', 'Update', 'Refactor', 'Design', 'Test', 'Review',
  'Document', 'Optimize', 'Deploy', 'Configure', 'Migrate', 'Analyze',
];

const ITEM_SUFFIXES = [
  'user authentication', 'dashboard layout', 'API endpoints', 'database schema',
  'notification system', 'search functionality', 'report generation', 'file upload',
  'payment integration', 'email templates', 'mobile responsiveness', 'caching layer',
  'error handling', 'logging system', 'performance metrics', 'security audit',
];

function randomElement<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)] as T;
}

function generateItemName(index: number): string {
  const prefix = randomElement(ITEM_PREFIXES);
  const suffix = randomElement(ITEM_SUFFIXES);
  return `${prefix} ${suffix} #${index + 1}`;
}

async function main() {
  console.log('🚀 Starting large board seed...\n');

  // Find a user and workspace to use
  const user = await prisma.user.findFirst();
  if (!user) {
    console.error('❌ No users found. Please create a user first.');
    process.exit(1);
  }

  const workspace = await prisma.workspace.findFirst({
    where: {
      members: {
        some: { userId: user.id },
      },
    },
  });

  if (!workspace) {
    console.error('❌ No workspace found for user. Please create a workspace first.');
    process.exit(1);
  }

  console.log(`📁 Using workspace: ${workspace.name}`);
  console.log(`👤 Using user: ${user.email}\n`);

  // Check if test board already exists
  const existingBoard = await prisma.board.findFirst({
    where: {
      name: CONFIG.BOARD_NAME,
      workspaceId: workspace.id,
    },
  });

  if (existingBoard) {
    console.log('⚠️  Test board already exists. Deleting and recreating...');
    await prisma.board.delete({ where: { id: existingBoard.id } });
  }

  // Create the board
  console.log(`📋 Creating board: "${CONFIG.BOARD_NAME}"`);
  const board = await prisma.board.create({
    data: {
      name: CONFIG.BOARD_NAME,
      description: `Performance testing board with ${CONFIG.TOTAL_ITEMS} items`,
      workspaceId: workspace.id,
      creatorId: user.id,
    },
  });

  // Create columns
  console.log('📊 Creating columns...');
  const columns = await Promise.all([
    prisma.column.create({
      data: {
        boardId: board.id,
        title: 'Status',
        type: 'STATUS',
        position: 0,
        settings: {
          statuses: STATUSES,
        },
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id,
        title: 'Priority',
        type: 'STATUS',
        position: 1,
        settings: {
          statuses: PRIORITIES,
        },
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id,
        title: 'Due Date',
        type: 'DATE',
        position: 2,
        settings: {},
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id,
        title: 'Estimate (hrs)',
        type: 'NUMBER',
        position: 3,
        settings: {},
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id,
        title: 'Notes',
        type: 'TEXT',
        position: 4,
        settings: {},
      },
    }),
  ]);

  // Create groups
  console.log(`📁 Creating ${CONFIG.GROUPS_COUNT} groups...`);
  const groups = await Promise.all(
    Array.from({ length: CONFIG.GROUPS_COUNT }, (_, i) =>
      prisma.itemGroup.create({
        data: {
          boardId: board.id,
          name: `Group ${i + 1} - ${['Backlog', 'Sprint 1', 'Sprint 2', 'Sprint 3', 'Completed'][i]}`,
          color: GROUP_COLORS[i],
          position: i,
        },
      })
    )
  );

  // Create items in batches
  console.log(`\n📝 Creating ${CONFIG.TOTAL_ITEMS} items...`);
  
  const BATCH_SIZE = 100;
  let totalCreated = 0;

  for (let groupIndex = 0; groupIndex < groups.length; groupIndex++) {
    const group = groups[groupIndex]!;
    const itemsForGroup = CONFIG.ITEMS_PER_GROUP;

    for (let batch = 0; batch < Math.ceil(itemsForGroup / BATCH_SIZE); batch++) {
      const batchStart = batch * BATCH_SIZE;
      const batchEnd = Math.min(batchStart + BATCH_SIZE, itemsForGroup);
      const batchItems = [];

      for (let i = batchStart; i < batchEnd; i++) {
        const globalIndex = groupIndex * CONFIG.ITEMS_PER_GROUP + i;
        const status = randomElement(STATUSES);
        const priority = randomElement(PRIORITIES);
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + Math.floor(Math.random() * 60) - 10);

        batchItems.push({
          boardId: board.id,
          groupId: group.id,
          name: generateItemName(globalIndex),
          position: i,
          creatorId: user.id,
        });
      }

      // Create items
      await prisma.item.createMany({ data: batchItems });

      // Get created items for this batch to add values
      const createdItems = await prisma.item.findMany({
        where: {
          boardId: board.id,
          groupId: group.id,
          position: { gte: batchStart, lt: batchEnd },
        },
        orderBy: { position: 'asc' },
      });

      // Create item values
      const valueData: any[] = [];
      for (const item of createdItems) {
        const status = randomElement(STATUSES);
        const priority = randomElement(PRIORITIES);
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + Math.floor(Math.random() * 60) - 10);
        const estimate = Math.floor(Math.random() * 40) + 1;

        valueData.push(
          {
            itemId: item.id,
            columnId: columns[0].id, // Status
            value: { statusId: status.id, label: status.label, color: status.color },
            textValue: status.label,
          },
          {
            itemId: item.id,
            columnId: columns[1].id, // Priority
            value: { statusId: priority.id, label: priority.label, color: priority.color },
            textValue: priority.label,
          },
          {
            itemId: item.id,
            columnId: columns[2].id, // Due Date
            value: { date: dueDate.toISOString().split('T')[0] },
            dateValue: dueDate,
          },
          {
            itemId: item.id,
            columnId: columns[3].id, // Estimate
            value: { number: estimate },
            numValue: estimate,
          },
          {
            itemId: item.id,
            columnId: columns[4].id, // Notes
            value: { text: `Notes for item ${item.name}` },
            textValue: `Notes for item ${item.name}`,
          }
        );
      }

      await prisma.itemValue.createMany({ data: valueData });

      totalCreated += createdItems.length;
      process.stdout.write(`\r   Progress: ${totalCreated}/${CONFIG.TOTAL_ITEMS} items created`);
    }
  }

  console.log('\n');

  // Summary
  const finalCount = await prisma.item.count({ where: { boardId: board.id } });
  
  console.log('✅ Seed completed successfully!\n');
  console.log('📊 Summary:');
  console.log(`   Board ID: ${board.id}`);
  console.log(`   Groups: ${groups.length}`);
  console.log(`   Columns: ${columns.length}`);
  console.log(`   Items: ${finalCount}`);
  console.log(`   Values: ${finalCount * columns.length}`);
  console.log('\n🔗 Open this board in your app to test virtual scrolling!');
}

main()
  .catch((e) => {
    console.error('❌ Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
