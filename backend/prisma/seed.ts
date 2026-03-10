import { PrismaClient, ColumnType, WorkspaceRole } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting seed...');

  // ============================================================================
  // 1. CREATE DEMO USER
  // ============================================================================
  const passwordHash = await bcrypt.hash('password123', 12);
  
  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@example.com' },
    update: {},
    create: {
      email: 'demo@example.com',
      passwordHash,
      firstName: 'Demo',
      lastName: 'User',
      timezone: 'America/New_York',
    },
  });
  console.log('✓ Created demo user:', demoUser.email);

  // ============================================================================
  // 2. CREATE WORKSPACE
  // ============================================================================
  const workspace = await prisma.workspace.create({
    data: {
      name: 'My Workspace',
      description: 'A demo workspace for project management',
      members: {
        create: {
          userId: demoUser.id,
          role: WorkspaceRole.OWNER,
        },
      },
    },
  });
  console.log('✓ Created workspace:', workspace.name);

  // ============================================================================
  // 3. CREATE BOARD WITH COLUMNS
  // ============================================================================
  const board = await prisma.board.create({
    data: {
      name: 'Project Tasks',
      description: 'Main task board for tracking project progress',
      color: '#6366f1',
      workspaceId: workspace.id,
      creatorId: demoUser.id,
    },
  });
  console.log('✓ Created board:', board.name);

  // Create columns for the board
  const columns = await Promise.all([
    // Status column with predefined labels
    prisma.column.create({
      data: {
        boardId: board.id,
        title: 'Status',
        type: ColumnType.STATUS,
        position: 0,
        width: 120,
        settings: {
          labels: [
            { id: 'status_1', label: 'Not Started', color: '#c4c4c4' },
            { id: 'status_2', label: 'Working on it', color: '#fdab3d' },
            { id: 'status_3', label: 'Stuck', color: '#e2445c' },
            { id: 'status_4', label: 'Done', color: '#00c875' },
          ],
          defaultLabelId: 'status_1',
        },
      },
    }),
    // People column
    prisma.column.create({
      data: {
        boardId: board.id,
        title: 'Owner',
        type: ColumnType.PEOPLE,
        position: 1,
        width: 100,
        settings: { allowMultiple: true },
      },
    }),
    // Date column
    prisma.column.create({
      data: {
        boardId: board.id,
        title: 'Due Date',
        type: ColumnType.DATE,
        position: 2,
        width: 120,
        settings: { format: 'MMM D, YYYY' },
      },
    }),
    // Priority (Status type with different labels)
    prisma.column.create({
      data: {
        boardId: board.id,
        title: 'Priority',
        type: ColumnType.STATUS,
        position: 3,
        width: 100,
        settings: {
          labels: [
            { id: 'priority_1', label: 'Low', color: '#579bfc' },
            { id: 'priority_2', label: 'Medium', color: '#fdab3d' },
            { id: 'priority_3', label: 'High', color: '#e2445c' },
            { id: 'priority_4', label: 'Critical', color: '#333333' },
          ],
          defaultLabelId: 'priority_2',
        },
      },
    }),
    // Timeline column
    prisma.column.create({
      data: {
        boardId: board.id,
        title: 'Timeline',
        type: ColumnType.TIMELINE,
        position: 4,
        width: 150,
        settings: {},
      },
    }),
    // Number column (for estimates)
    prisma.column.create({
      data: {
        boardId: board.id,
        title: 'Estimate (hrs)',
        type: ColumnType.NUMBER,
        position: 5,
        width: 100,
        settings: { unit: 'hrs', precision: 1 },
      },
    }),
    // Text column (for notes)
    prisma.column.create({
      data: {
        boardId: board.id,
        title: 'Notes',
        type: ColumnType.TEXT,
        position: 6,
        width: 200,
        settings: {},
      },
    }),
  ]);
  console.log('✓ Created', columns.length, 'columns');

  // ============================================================================
  // 4. CREATE GROUPS
  // ============================================================================
  const groups = await Promise.all([
    prisma.itemGroup.create({
      data: {
        boardId: board.id,
        name: 'To Do',
        color: '#579bfc',
        position: 0,
      },
    }),
    prisma.itemGroup.create({
      data: {
        boardId: board.id,
        name: 'In Progress',
        color: '#fdab3d',
        position: 1,
      },
    }),
    prisma.itemGroup.create({
      data: {
        boardId: board.id,
        name: 'Done',
        color: '#00c875',
        position: 2,
      },
    }),
  ]);
  console.log('✓ Created', groups.length, 'groups');

  // ============================================================================
  // 5. CREATE SAMPLE ITEMS WITH VALUES
  // ============================================================================
  const [statusCol, ownerCol, dueDateCol, priorityCol] = columns;
  const [todoGroup, inProgressGroup, doneGroup] = groups;

  // Helper to create item with values
  async function createItem(
    name: string,
    groupId: string,
    position: number,
    values: { columnId: string; value: any; textValue?: string; numValue?: number; dateValue?: Date }[]
  ) {
    const item = await prisma.item.create({
      data: {
        boardId: board.id,
        groupId,
        name,
        position,
        creatorId: demoUser.id,
        values: {
          create: values.map((v) => ({
            columnId: v.columnId,
            value: v.value,
            textValue: v.textValue,
            numValue: v.numValue,
            dateValue: v.dateValue,
          })),
        },
      },
    });
    return item;
  }

  // Create sample items
  await createItem('Set up project repository', doneGroup.id, 0, [
    { columnId: statusCol.id, value: { statusId: 'status_4', label: 'Done', color: '#00c875' }, textValue: 'Done' },
    { columnId: priorityCol.id, value: { statusId: 'priority_3', label: 'High', color: '#e2445c' }, textValue: 'High' },
  ]);

  await createItem('Design database schema', doneGroup.id, 1, [
    { columnId: statusCol.id, value: { statusId: 'status_4', label: 'Done', color: '#00c875' }, textValue: 'Done' },
    { columnId: priorityCol.id, value: { statusId: 'priority_3', label: 'High', color: '#e2445c' }, textValue: 'High' },
  ]);

  await createItem('Implement authentication', inProgressGroup.id, 0, [
    { columnId: statusCol.id, value: { statusId: 'status_2', label: 'Working on it', color: '#fdab3d' }, textValue: 'Working on it' },
    { columnId: priorityCol.id, value: { statusId: 'priority_3', label: 'High', color: '#e2445c' }, textValue: 'High' },
    { columnId: dueDateCol.id, value: { date: '2024-12-20' }, dateValue: new Date('2024-12-20') },
  ]);

  await createItem('Build board UI components', inProgressGroup.id, 1, [
    { columnId: statusCol.id, value: { statusId: 'status_2', label: 'Working on it', color: '#fdab3d' }, textValue: 'Working on it' },
    { columnId: priorityCol.id, value: { statusId: 'priority_2', label: 'Medium', color: '#fdab3d' }, textValue: 'Medium' },
  ]);

  await createItem('Add drag and drop functionality', todoGroup.id, 0, [
    { columnId: statusCol.id, value: { statusId: 'status_1', label: 'Not Started', color: '#c4c4c4' }, textValue: 'Not Started' },
    { columnId: priorityCol.id, value: { statusId: 'priority_2', label: 'Medium', color: '#fdab3d' }, textValue: 'Medium' },
  ]);

  await createItem('Implement real-time updates', todoGroup.id, 1, [
    { columnId: statusCol.id, value: { statusId: 'status_1', label: 'Not Started', color: '#c4c4c4' }, textValue: 'Not Started' },
    { columnId: priorityCol.id, value: { statusId: 'priority_1', label: 'Low', color: '#579bfc' }, textValue: 'Low' },
  ]);

  await createItem('Write API documentation', todoGroup.id, 2, [
    { columnId: statusCol.id, value: { statusId: 'status_1', label: 'Not Started', color: '#c4c4c4' }, textValue: 'Not Started' },
    { columnId: priorityCol.id, value: { statusId: 'priority_1', label: 'Low', color: '#579bfc' }, textValue: 'Low' },
  ]);

  console.log('✓ Created sample items with values');

  console.log('\n✅ Seed completed successfully!');
  console.log('\n📋 Demo credentials:');
  console.log('   Email: demo@example.com');
  console.log('   Password: password123');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
