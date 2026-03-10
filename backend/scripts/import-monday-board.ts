/**
 * Script to import a board directly from Monday.com API
 * Run with: npx tsx scripts/import-monday-board.ts
 */

import { PrismaClient } from '@prisma/client';
import { fetchMondayBoard } from '../src/import/monday-api';
import { importMondayBoard } from '../src/import/import.service';

const prisma = new PrismaClient();

const MONDAY_API_TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJ0aWQiOjE4NDk2MTc2MCwidWlkIjoyMjc1MDYyMCwiaWFkIjoiMjAyMi0xMC0wN1QxODoxNjo1OS4wMDBaIiwicGVyIjoibWU6d3JpdGUiLCJhY3RpZCI6ODE5NTE5NCwicmduIjoidXNlMSJ9.FAi2kTDdnwWhPHXJEQg7J5xUyu7AaevMp03qrZ6pWfo';
const MONDAY_BOARD_ID = '9108059640';

async function main() {
  console.log('🚀 Starting Monday.com board import...\n');
  
  // Get or create workspace
  let workspace = await prisma.workspace.findFirst({
    where: { name: 'Monday Import Workspace' }
  });
  
  if (!workspace) {
    console.log('Creating workspace...');
    workspace = await prisma.workspace.create({
      data: {
        name: 'Monday Import Workspace',
        description: 'Workspace for Monday.com imports',
      }
    });
  }
  console.log(`📁 Workspace: ${workspace.name} (${workspace.id})\n`);
  
  // Get or create user
  let user = await prisma.user.findFirst({
    where: { email: 'test@example.com' }
  });
  
  if (!user) {
    console.log('Creating test user...');
    user = await prisma.user.create({
      data: {
        email: 'test@example.com',
        passwordHash: 'test',
        firstName: 'Test',
        lastName: 'User',
      }
    });
  }
  console.log(`👤 User: ${user.firstName} ${user.lastName} (${user.id})\n`);
  
  // Ensure user is workspace member
  const member = await prisma.workspaceMember.findFirst({
    where: { userId: user.id, workspaceId: workspace.id }
  });
  if (!member) {
    await prisma.workspaceMember.create({
      data: {
        userId: user.id,
        workspaceId: workspace.id,
        role: 'OWNER',
      }
    });
  }
  
  // Fetch board from Monday.com
  console.log(`📥 Fetching board ${MONDAY_BOARD_ID} from Monday.com...`);
  const mondayBoard = await fetchMondayBoard(MONDAY_BOARD_ID, MONDAY_API_TOKEN);
  
  console.log(`\n📊 Board: "${mondayBoard.name}"`);
  console.log(`   Columns: ${mondayBoard.columns.length}`);
  console.log(`   Groups: ${mondayBoard.groups.length}`);
  console.log(`   Items: ${mondayBoard.items?.length || 0}`);
  
  // Show column details
  console.log('\n📋 Columns:');
  mondayBoard.columns.forEach(col => {
    console.log(`   - ${col.title} (${col.type})`);
  });
  
  // Show group details
  console.log('\n📂 Groups:');
  mondayBoard.groups.forEach(group => {
    console.log(`   - ${group.title} (${group.color})`);
  });
  
  // Import the board
  console.log('\n⏳ Importing board...');
  const result = await importMondayBoard(mondayBoard, {
    workspaceId: workspace.id,
    creatorId: user.id,
    dryRun: false,
    mode: 'upsert',
    conflictResolution: 'overwrite',
    unknownUserStrategy: 'store_as_text',
    attachmentMode: 'link_only',
    batchSize: 100,
    source: 'api',
  });
  
  console.log('\n✅ Import complete!');
  console.log(`   Board ID: ${result.boardId}`);
  console.log(`   Duration: ${result.duration}ms`);
  console.log(`   Success: ${result.success}`);
  
  console.log('\n📈 Stats:');
  console.log(`   Boards: created=${result.stats.boards.created}, updated=${result.stats.boards.updated}`);
  console.log(`   Groups: created=${result.stats.groups.created}, updated=${result.stats.groups.updated}`);
  console.log(`   Columns: created=${result.stats.columns.created}, updated=${result.stats.columns.updated}`);
  console.log(`   Items: created=${result.stats.items.created}, updated=${result.stats.items.updated}`);
  console.log(`   Values: created=${result.stats.values.created}`);
  
  if (result.warnings.length > 0) {
    console.log('\n⚠️ Warnings:');
    result.warnings.forEach(w => console.log(`   - ${w.message}`));
  }
  
  if (result.errors.length > 0) {
    console.log('\n❌ Errors:');
    result.errors.forEach(e => console.log(`   - ${e.message}`));
  }
  
  // Verify import
  const board = await prisma.board.findUnique({
    where: { id: result.boardId },
    include: {
      _count: {
        select: { columns: true, groups: true, items: true }
      }
    }
  });
  
  if (board) {
    console.log('\n🔍 Verification:');
    console.log(`   Board: ${board.name}`);
    console.log(`   Columns in DB: ${board._count.columns}`);
    console.log(`   Groups in DB: ${board._count.groups}`);
    console.log(`   Items in DB: ${board._count.items}`);
  }
  
  console.log('\n🎉 Done! You can view the board at:');
  console.log(`   http://localhost:5173/project/${result.boardId}`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
