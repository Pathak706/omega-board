/**
 * Full Monday.com Migration Script
 * 
 * Usage:
 *   DRY RUN:  npx tsx scripts/full-migration.ts --dry-run
 *   LIVE:     npx tsx scripts/full-migration.ts
 *   SPECIFIC: npx tsx scripts/full-migration.ts --boards=123,456,789
 * 
 * Environment Variables:
 *   MONDAY_API_TOKEN - Monday.com API access token
 *   TARGET_USER_EMAIL - Email of user who will own imported data
 */

import { PrismaClient } from '@prisma/client';
import {
  fetchMondayAccountData,
  fetchMondayBoard,
  MondayUserFull,
  MondayWorkspaceFull,
  MondayBoardSummary,
} from '../src/import/monday-api';
import { importMondayBoard } from '../src/import/import.service';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

// ============================================================================
// CONFIGURATION
// ============================================================================

const MONDAY_API_TOKEN = process.env.MONDAY_API_TOKEN || 
  'eyJhbGciOiJIUzI1NiJ9.eyJ0aWQiOjE4NDk2MTc2MCwidWlkIjoyMjc1MDYyMCwiaWFkIjoiMjAyMi0xMC0wN1QxODoxNjo1OS4wMDBaIiwicGVyIjoibWU6d3JpdGUiLCJhY3RpZCI6ODE5NTE5NCwicmduIjoidXNlMSJ9.FAi2kTDdnwWhPHXJEQg7J5xUyu7AaevMp03qrZ6pWfo';

const TARGET_USER_EMAIL = process.env.TARGET_USER_EMAIL || 'mbeldar94@gmail.com';

// Parse command line arguments
const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const SPECIFIC_BOARDS = args.find(a => a.startsWith('--boards='))?.split('=')[1]?.split(',') || [];
const VERBOSE = args.includes('--verbose') || args.includes('-v');
const RESUME = args.includes('--resume'); // Resume from checkpoint
const GENTLE_MODE = args.includes('--gentle'); // Extra conservative timing
const FORCE_REIMPORT = args.includes('--force'); // Force re-import existing boards (updates all data)

// Checkpoint file for resume capability
const CHECKPOINT_FILE = path.join(__dirname, '../migration-reports/checkpoint.json');

// Timing configuration based on mode
const TIMING = GENTLE_MODE ? {
  BASE_DELAY: 5000,           // 5 seconds between boards
  ITEM_DELAY_FACTOR: 50,      // +50ms per item in board
  MAX_DELAY: 60000,           // Max 60 seconds delay
  RETRY_PASS_DELAY: 120000,   // 2 minutes between retry passes
} : {
  BASE_DELAY: 3000,           // 3 seconds between boards
  ITEM_DELAY_FACTOR: 20,      // +20ms per item in board
  MAX_DELAY: 30000,           // Max 30 seconds delay
  RETRY_PASS_DELAY: 60000,    // 1 minute between retry passes
};

// ============================================================================
// TYPES
// ============================================================================

interface MigrationStats {
  users: { mapped: number; created: number; unmapped: number };
  workspaces: { created: number; existing: number };
  boards: { imported: number; failed: number; skipped: number };
  items: { total: number };
  duration: number;
  retryPasses: number;
}

interface Checkpoint {
  timestamp: string;
  completedBoards: string[];  // Monday board IDs that succeeded
  failedBoards: string[];     // Monday board IDs that failed (for retry)
  currentPass: number;
}

interface MigrationReport {
  timestamp: string;
  dryRun: boolean;
  mondayAccount: string;
  targetUser: string;
  stats: MigrationStats;
  userMapping: Array<{ mondayEmail: string; appUserId: string | null; status: string }>;
  workspaceMapping: Array<{ mondayId: number; mondayName: string; appId: string | null; status: string }>;
  boardResults: Array<{
    mondayId: string;
    name: string;
    workspace: string;
    itemsCount: number;
    status: 'success' | 'failed' | 'skipped';
    appBoardId?: string;
    error?: string;
    duration?: number;
  }>;
  errors: string[];
  warnings: string[];
}

// ============================================================================
// MIGRATION CONTEXT
// ============================================================================

interface MigrationContext {
  dryRun: boolean;
  apiToken: string;
  targetUserId: string;
  
  // Monday.com data
  mondayUsers: MondayUserFull[];
  mondayWorkspaces: MondayWorkspaceFull[];
  mondayBoards: MondayBoardSummary[];
  
  // Mappings: mondayId -> appId
  userMap: Map<number, string>;      // mondayUserId -> appUserId
  mondayUserMap: Map<number, { name: string; email: string }>; // mondayUserId -> {name, email}
  workspaceMap: Map<number, string>; // mondayWorkspaceId -> appWorkspaceId
  boardMap: Map<string, string>;     // mondayBoardId -> appBoardId
  
  // Retry queue
  failedBoardIds: Set<string>;       // Boards that failed (for retry)
  completedBoardIds: Set<string>;    // Boards that succeeded
  
  // Stats and reporting
  stats: MigrationStats;
  report: MigrationReport;
}

// ============================================================================
// CHECKPOINT FUNCTIONS
// ============================================================================

function loadCheckpoint(): Checkpoint | null {
  try {
    if (fs.existsSync(CHECKPOINT_FILE)) {
      const data = fs.readFileSync(CHECKPOINT_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (e) {
    console.log('   ⚠ Could not load checkpoint, starting fresh');
  }
  return null;
}

function saveCheckpoint(ctx: MigrationContext, pass: number): void {
  const checkpoint: Checkpoint = {
    timestamp: new Date().toISOString(),
    completedBoards: Array.from(ctx.completedBoardIds),
    failedBoards: Array.from(ctx.failedBoardIds),
    currentPass: pass,
  };
  
  const dir = path.dirname(CHECKPOINT_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(CHECKPOINT_FILE, JSON.stringify(checkpoint, null, 2));
}

function clearCheckpoint(): void {
  if (fs.existsSync(CHECKPOINT_FILE)) {
    fs.unlinkSync(CHECKPOINT_FILE);
  }
}

// Calculate delay based on board complexity
function calculateBoardDelay(itemCount: number): number {
  const delay = TIMING.BASE_DELAY + (itemCount * TIMING.ITEM_DELAY_FACTOR);
  return Math.min(delay, TIMING.MAX_DELAY);
}

// ============================================================================
// MAIN MIGRATION FUNCTION
// ============================================================================

async function runFullMigration(): Promise<void> {
  const startTime = Date.now();
  
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('        MONDAY.COM → PROJECT MANAGER FULL MIGRATION');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log(`Mode: ${DRY_RUN ? '🔍 DRY RUN (no changes will be made)' : '🚀 LIVE MIGRATION'}`);
  console.log(`Time: ${new Date().toISOString()}`);
  console.log('═══════════════════════════════════════════════════════════════\n');

  // Load checkpoint if resuming
  const checkpoint = RESUME ? loadCheckpoint() : null;
  if (checkpoint) {
    console.log(`📋 Resuming from checkpoint (${checkpoint.completedBoards.length} boards already done)\n`);
  }

  // Initialize context
  const ctx: MigrationContext = {
    dryRun: DRY_RUN,
    apiToken: MONDAY_API_TOKEN,
    targetUserId: '',
    mondayUsers: [],
    mondayWorkspaces: [],
    mondayBoards: [],
    userMap: new Map(),
    mondayUserMap: new Map(),
    workspaceMap: new Map(),
    boardMap: new Map(),
    failedBoardIds: new Set(checkpoint?.failedBoards || []),
    completedBoardIds: new Set(checkpoint?.completedBoards || []),
    stats: {
      users: { mapped: 0, created: 0, unmapped: 0 },
      workspaces: { created: 0, existing: 0 },
      boards: { imported: 0, failed: 0, skipped: 0 },
      items: { total: 0 },
      duration: 0,
      retryPasses: 0,
    },
    report: {
      timestamp: new Date().toISOString(),
      dryRun: DRY_RUN,
      mondayAccount: '',
      targetUser: TARGET_USER_EMAIL,
      stats: {} as MigrationStats,
      userMapping: [],
      workspaceMapping: [],
      boardResults: [],
      errors: [],
      warnings: [],
    },
  };

  try {
    // Step 1: Verify target user exists
    console.log('📋 Step 1: Verifying target user...');
    const targetUser = await prisma.user.findUnique({
      where: { email: TARGET_USER_EMAIL },
    });
    
    if (!targetUser) {
      throw new Error(`Target user not found: ${TARGET_USER_EMAIL}`);
    }
    ctx.targetUserId = targetUser.id;
    console.log(`   ✓ Target user: ${targetUser.firstName} ${targetUser.lastName} (${targetUser.id})\n`);

    // Step 2: Fetch all Monday.com data
    console.log('📋 Step 2: Fetching Monday.com account data...');
    const mondayData = await fetchMondayAccountData(ctx.apiToken);
    ctx.mondayUsers = mondayData.users;
    ctx.mondayWorkspaces = mondayData.workspaces;
    ctx.mondayBoards = mondayData.boards;
    ctx.report.mondayAccount = mondayData.account.name;
    
    // Build Monday user ID -> name/email map for proper people column resolution
    for (const mondayUser of ctx.mondayUsers) {
      ctx.mondayUserMap.set(mondayUser.id, { name: mondayUser.name, email: mondayUser.email });
    }
    console.log(`   ✓ Built Monday user map with ${ctx.mondayUserMap.size} users`);
    
    // Filter boards if specific ones requested
    if (SPECIFIC_BOARDS.length > 0) {
      ctx.mondayBoards = ctx.mondayBoards.filter(b => SPECIFIC_BOARDS.includes(b.id));
      console.log(`   Filtered to ${ctx.mondayBoards.length} specific boards`);
      ctx.mondayBoards.forEach(b => {
        console.log(`   - ${b.name} (ID: ${b.id}, Workspace: ${b.workspace?.name || 'NONE'}, WS ID: ${b.workspace?.id || 'null'})`);
      });
      console.log('');
    }

    // Step 3: Map users
    console.log('📋 Step 3: Mapping users...');
    await mapUsers(ctx);
    console.log(`   ✓ Mapped: ${ctx.stats.users.mapped}, Unmapped: ${ctx.stats.users.unmapped}\n`);

    // Step 4: Create/map workspaces
    console.log('📋 Step 4: Creating workspaces...');
    await createWorkspaces(ctx);
    console.log(`   ✓ Created: ${ctx.stats.workspaces.created}, Existing: ${ctx.stats.workspaces.existing}\n`);

    // Step 5: Import boards with retry passes
    console.log('📋 Step 5: Importing boards (with automatic retry)...');
    console.log(`   Mode: ${GENTLE_MODE ? 'GENTLE (conservative timing)' : 'STANDARD'}`);
    await importBoardsWithRetry(ctx);
    console.log(`   ✓ Imported: ${ctx.stats.boards.imported}, Failed: ${ctx.stats.boards.failed}, Skipped: ${ctx.stats.boards.skipped}`);
    console.log(`   ✓ Retry passes: ${ctx.stats.retryPasses}\n`);
    
    // Clear checkpoint on success
    if (ctx.stats.boards.failed === 0) {
      clearCheckpoint();
      console.log('   ✓ All boards imported successfully! Checkpoint cleared.\n');
    }

    // Finalize
    ctx.stats.duration = Date.now() - startTime;
    ctx.report.stats = ctx.stats;

    // Print summary
    printSummary(ctx);

    // Save report
    await saveReport(ctx);

  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    ctx.report.errors.push(error instanceof Error ? error.message : String(error));
    await saveReport(ctx);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// ============================================================================
// STEP 3: USER MAPPING
// ============================================================================

async function mapUsers(ctx: MigrationContext): Promise<void> {
  for (const mondayUser of ctx.mondayUsers) {
    // Skip disabled users
    if (!mondayUser.enabled) {
      ctx.report.userMapping.push({
        mondayEmail: mondayUser.email,
        appUserId: null,
        status: 'skipped (disabled)',
      });
      continue;
    }

    // Try to find matching user by email
    const appUser = await prisma.user.findUnique({
      where: { email: mondayUser.email.toLowerCase() },
    });

    if (appUser) {
      ctx.userMap.set(mondayUser.id, appUser.id);
      ctx.stats.users.mapped++;
      ctx.report.userMapping.push({
        mondayEmail: mondayUser.email,
        appUserId: appUser.id,
        status: 'mapped',
      });
      if (VERBOSE) console.log(`   ✓ Mapped: ${mondayUser.email} -> ${appUser.id}`);
    } else {
      ctx.stats.users.unmapped++;
      ctx.report.userMapping.push({
        mondayEmail: mondayUser.email,
        appUserId: null,
        status: 'unmapped (user not found)',
      });
      if (VERBOSE) console.log(`   ⚠ Unmapped: ${mondayUser.email}`);
    }
  }
}

// ============================================================================
// STEP 4: WORKSPACE CREATION
// ============================================================================

async function createWorkspaces(ctx: MigrationContext): Promise<void> {
  // Get unique workspaces from boards
  const workspaceIds = new Set<number>();
  for (const board of ctx.mondayBoards) {
    if (board.workspace?.id) {
      workspaceIds.add(board.workspace.id);
    }
  }

  // Also handle boards without workspace (Main workspace)
  const hasMainWorkspace = ctx.mondayBoards.some(b => !b.workspace);
  
  // FIRST: Create Main workspace if needed (for boards without explicit workspace)
  if (hasMainWorkspace) {
    console.log('   Creating Main Workspace for boards without workspace...');
    const mainWs = await prisma.workspace.findFirst({
      where: { name: 'Main Workspace', deletedAt: null },
    });

    if (mainWs) {
      ctx.workspaceMap.set(0, mainWs.id); // Use 0 for main workspace
      ctx.stats.workspaces.existing++;
      ctx.report.workspaceMapping.push({
        mondayId: 0,
        mondayName: 'Main Workspace',
        appId: mainWs.id,
        status: 'existing',
      });
      await ensureWorkspaceMember(mainWs.id, ctx.targetUserId, ctx.dryRun);
      console.log(`   ✓ Existing: Main Workspace`);
    } else if (!ctx.dryRun) {
      const newMainWs = await prisma.workspace.create({
        data: {
          name: 'Main Workspace',
          description: 'Imported from Monday.com Main workspace',
          members: {
            create: {
              userId: ctx.targetUserId,
              role: 'OWNER',
            },
          },
        },
      });
      ctx.workspaceMap.set(0, newMainWs.id);
      ctx.stats.workspaces.created++;
      ctx.report.workspaceMapping.push({
        mondayId: 0,
        mondayName: 'Main Workspace',
        appId: newMainWs.id,
        status: 'created',
      });
      console.log(`   ✓ Created: Main Workspace`);
    } else {
      ctx.workspaceMap.set(0, 'dry-run-main-ws');
      ctx.stats.workspaces.created++;
      ctx.report.workspaceMapping.push({
        mondayId: 0,
        mondayName: 'Main Workspace',
        appId: 'dry-run-main-ws',
        status: 'would create',
      });
      console.log(`   [DRY] Would create: Main Workspace`);
    }
  }
  
  // THEN: Create named workspaces
  console.log(`   Workspace IDs needed: ${Array.from(workspaceIds).join(', ')}`);
  for (const mondayWs of ctx.mondayWorkspaces) {
    if (!workspaceIds.has(mondayWs.id)) continue;
    console.log(`   Processing workspace: ${mondayWs.name} (ID: ${mondayWs.id})`);

    // Check if workspace already exists (by name match)
    const existing = await prisma.workspace.findFirst({
      where: { name: mondayWs.name, deletedAt: null },
    });

    if (existing) {
      ctx.workspaceMap.set(mondayWs.id, existing.id);
      ctx.stats.workspaces.existing++;
      ctx.report.workspaceMapping.push({
        mondayId: mondayWs.id,
        mondayName: mondayWs.name,
        appId: existing.id,
        status: 'existing',
      });
      if (VERBOSE) console.log(`   ✓ Existing: ${mondayWs.name}`);
      
      // Ensure target user is member
      await ensureWorkspaceMember(existing.id, ctx.targetUserId, ctx.dryRun);
    } else if (!ctx.dryRun) {
      // Create workspace
      const newWs = await prisma.workspace.create({
        data: {
          name: mondayWs.name,
          description: mondayWs.description || `Imported from Monday.com`,
          members: {
            create: {
              userId: ctx.targetUserId,
              role: 'OWNER',
            },
          },
        },
      });
      ctx.workspaceMap.set(mondayWs.id, newWs.id);
      ctx.stats.workspaces.created++;
      ctx.report.workspaceMapping.push({
        mondayId: mondayWs.id,
        mondayName: mondayWs.name,
        appId: newWs.id,
        status: 'created',
      });
      console.log(`   ✓ Created: ${mondayWs.name}`);
    } else {
      // Dry run - simulate creation
      ctx.workspaceMap.set(mondayWs.id, `dry-run-ws-${mondayWs.id}`);
      ctx.stats.workspaces.created++;
      ctx.report.workspaceMapping.push({
        mondayId: mondayWs.id,
        mondayName: mondayWs.name,
        appId: `dry-run-ws-${mondayWs.id}`,
        status: 'would create',
      });
      console.log(`   [DRY] Would create: ${mondayWs.name}`);
    }
  }
}

async function ensureWorkspaceMember(workspaceId: string, userId: string, dryRun: boolean): Promise<void> {
  if (dryRun) return;
  
  const existing = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId } },
  });
  
  if (!existing) {
    await prisma.workspaceMember.create({
      data: { userId, workspaceId, role: 'OWNER' },
    });
  }
}

// ============================================================================
// STEP 5: BOARD IMPORT WITH RETRY
// ============================================================================

const MAX_RETRY_PASSES = 3; // Maximum number of retry passes for failed boards

/**
 * Import boards with automatic retry passes for failed boards
 * This ensures 100% completion by retrying failed boards multiple times
 */
async function importBoardsWithRetry(ctx: MigrationContext): Promise<void> {
  let pass = 0;
  let boardsToImport = ctx.mondayBoards.filter(b => !ctx.completedBoardIds.has(b.id));
  
  while (boardsToImport.length > 0 && pass < MAX_RETRY_PASSES) {
    pass++;
    ctx.stats.retryPasses = pass;
    
    const isRetryPass = pass > 1;
    if (isRetryPass) {
      console.log(`\n   🔄 RETRY PASS ${pass}/${MAX_RETRY_PASSES} - ${boardsToImport.length} boards remaining`);
      console.log(`   ⏳ Waiting ${TIMING.RETRY_PASS_DELAY/1000}s before retry pass...`);
      await new Promise(resolve => setTimeout(resolve, TIMING.RETRY_PASS_DELAY));
    }
    
    // Clear failed boards for this pass
    ctx.failedBoardIds.clear();
    
    // Import boards for this pass
    await importBoardsPass(ctx, boardsToImport, pass);
    
    // Save checkpoint after each pass
    saveCheckpoint(ctx, pass);
    
    // Get boards that failed this pass for retry
    boardsToImport = ctx.mondayBoards.filter(b => ctx.failedBoardIds.has(b.id));
    
    if (boardsToImport.length === 0) {
      console.log(`\n   ✅ All boards imported successfully after ${pass} pass(es)!`);
      break;
    }
    
    if (pass < MAX_RETRY_PASSES) {
      console.log(`\n   ⚠️ ${boardsToImport.length} boards failed, will retry...`);
    }
  }
  
  if (boardsToImport.length > 0) {
    console.log(`\n   ❌ ${boardsToImport.length} boards still failed after ${MAX_RETRY_PASSES} passes`);
    console.log(`   💡 Run with --resume to continue later, or check the report for details`);
  }
}

/**
 * Single pass of board imports
 */
async function importBoardsPass(
  ctx: MigrationContext, 
  boards: MondayBoardSummary[],
  passNum: number
): Promise<void> {
  const total = boards.length;
  let current = 0;

  for (const boardSummary of boards) {
    current++;
    const progress = `[${current}/${total}]`;
    
    try {
      // Skip if already completed (from checkpoint)
      if (ctx.completedBoardIds.has(boardSummary.id)) {
        console.log(`   ${progress} ⏭ Skipped: ${boardSummary.name} (already completed)`);
        continue;
      }
      
      // Get workspace ID
      const workspaceId = boardSummary.workspace?.id 
        ? ctx.workspaceMap.get(boardSummary.workspace.id)
        : ctx.workspaceMap.get(0);

      if (!workspaceId) {
        console.log(`   ${progress} ⚠ Skipped: ${boardSummary.name} (no workspace)`);
        ctx.stats.boards.skipped++;
        ctx.report.boardResults.push({
          mondayId: boardSummary.id,
          name: boardSummary.name,
          workspace: boardSummary.workspace?.name || 'Main',
          itemsCount: boardSummary.items_count,
          status: 'skipped',
          error: 'No workspace mapped',
        });
        ctx.completedBoardIds.add(boardSummary.id); // Don't retry
        continue;
      }

      // Check if board already exists in database
      const existingBoard = await prisma.board.findFirst({
        where: { mondayId: boardSummary.id },
      });

      if (existingBoard && !FORCE_REIMPORT) {
        console.log(`   ${progress} ⚠ Skipped: ${boardSummary.name} (already in database, use --force to re-import)`);
        ctx.stats.boards.skipped++;
        ctx.report.boardResults.push({
          mondayId: boardSummary.id,
          name: boardSummary.name,
          workspace: boardSummary.workspace?.name || 'Main',
          itemsCount: boardSummary.items_count,
          status: 'skipped',
          appBoardId: existingBoard.id,
          error: 'Already imported',
        });
        ctx.completedBoardIds.add(boardSummary.id);
        continue;
      }
      
      if (existingBoard && FORCE_REIMPORT) {
        console.log(`   ${progress} 🔄 Re-importing: ${boardSummary.name} (--force mode)`);
      }

      // Calculate delay based on board size
      const boardDelay = calculateBoardDelay(boardSummary.items_count);
      
      console.log(`   ${progress} Importing: ${boardSummary.name} (${boardSummary.items_count} items, ${boardDelay/1000}s delay)...`);
      
      const boardStart = Date.now();

      // Fetch full board data
      const fullBoard = await fetchMondayBoard(boardSummary.id, ctx.apiToken);

      // Import the board
      const result = await importMondayBoard(fullBoard, {
        workspaceId: ctx.dryRun ? 'dry-run-workspace' : workspaceId,
        creatorId: ctx.targetUserId,
        dryRun: ctx.dryRun,
        mode: 'upsert',
        conflictResolution: 'overwrite',
        unknownUserStrategy: 'store_as_text',
        attachmentMode: 'link_only',
        batchSize: 100,
        source: 'api',
        mondayUserMap: ctx.mondayUserMap, // Pass Monday user mapping for proper name resolution
      });

      const duration = Date.now() - boardStart;

      if (result.success) {
        ctx.stats.boards.imported++;
        ctx.stats.items.total += result.stats.items.created;
        ctx.boardMap.set(boardSummary.id, result.boardId || '');
        ctx.completedBoardIds.add(boardSummary.id);
        
        console.log(`   ${progress} ✓ ${boardSummary.name}: ${result.stats.items.created} items (${duration}ms)`);
        
        ctx.report.boardResults.push({
          mondayId: boardSummary.id,
          name: boardSummary.name,
          workspace: boardSummary.workspace?.name || 'Main',
          itemsCount: result.stats.items.created,
          status: 'success',
          appBoardId: result.boardId,
          duration,
        });
      } else {
        ctx.stats.boards.failed++;
        ctx.failedBoardIds.add(boardSummary.id);
        const errorMsg = result.errors.map(e => e.message).join('; ');
        console.log(`   ${progress} ✗ ${boardSummary.name}: ${errorMsg}`);
        
        ctx.report.boardResults.push({
          mondayId: boardSummary.id,
          name: boardSummary.name,
          workspace: boardSummary.workspace?.name || 'Main',
          itemsCount: boardSummary.items_count,
          status: 'failed',
          error: errorMsg,
          duration,
        });
      }

      // Add warnings to report
      result.warnings.forEach(w => ctx.report.warnings.push(`${boardSummary.name}: ${w.message}`));

      // Complexity-based delay between boards
      await new Promise(resolve => setTimeout(resolve, boardDelay));

    } catch (error) {
      ctx.stats.boards.failed++;
      ctx.failedBoardIds.add(boardSummary.id);
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.log(`   ${progress} ✗ ${boardSummary.name}: ${errorMsg}`);
      
      ctx.report.boardResults.push({
        mondayId: boardSummary.id,
        name: boardSummary.name,
        workspace: boardSummary.workspace?.name || 'Main',
        itemsCount: boardSummary.items_count,
        status: 'failed',
        error: errorMsg,
      });
      ctx.report.errors.push(`Board ${boardSummary.name}: ${errorMsg}`);
      
      // Extra delay after error to let API cool down
      await new Promise(resolve => setTimeout(resolve, TIMING.BASE_DELAY * 2));
    }
  }
}

// ============================================================================
// SUMMARY & REPORTING
// ============================================================================

function printSummary(ctx: MigrationContext): void {
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('                      MIGRATION SUMMARY');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log(`Mode: ${ctx.dryRun ? 'DRY RUN' : 'LIVE'}`);
  console.log(`Duration: ${(ctx.stats.duration / 1000).toFixed(1)}s`);
  console.log('');
  console.log('📊 Statistics:');
  console.log(`   Users:`);
  console.log(`     - Mapped: ${ctx.stats.users.mapped}`);
  console.log(`     - Unmapped: ${ctx.stats.users.unmapped}`);
  console.log(`   Workspaces:`);
  console.log(`     - Created: ${ctx.stats.workspaces.created}`);
  console.log(`     - Existing: ${ctx.stats.workspaces.existing}`);
  console.log(`   Boards:`);
  console.log(`     - Imported: ${ctx.stats.boards.imported}`);
  console.log(`     - Failed: ${ctx.stats.boards.failed}`);
  console.log(`     - Skipped: ${ctx.stats.boards.skipped}`);
  console.log(`   Items: ${ctx.stats.items.total}`);
  console.log(`   Retry Passes: ${ctx.stats.retryPasses}`);
  
  if (ctx.report.errors.length > 0) {
    console.log('\n❌ Errors:');
    ctx.report.errors.forEach(e => console.log(`   - ${e}`));
  }
  
  if (ctx.report.warnings.length > 0 && VERBOSE) {
    console.log('\n⚠️ Warnings:');
    ctx.report.warnings.slice(0, 10).forEach(w => console.log(`   - ${w}`));
    if (ctx.report.warnings.length > 10) {
      console.log(`   ... and ${ctx.report.warnings.length - 10} more`);
    }
  }
  
  console.log('═══════════════════════════════════════════════════════════════\n');
}

async function saveReport(ctx: MigrationContext): Promise<void> {
  const reportDir = path.join(__dirname, '../migration-reports');
  if (!fs.existsSync(reportDir)) {
    fs.mkdirSync(reportDir, { recursive: true });
  }
  
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const mode = ctx.dryRun ? 'dry-run' : 'live';
  const filename = `migration-${mode}-${timestamp}.json`;
  const filepath = path.join(reportDir, filename);
  
  fs.writeFileSync(filepath, JSON.stringify(ctx.report, null, 2));
  console.log(`📄 Report saved: ${filepath}`);
}

// ============================================================================
// RUN
// ============================================================================

runFullMigration()
  .then(() => {
    console.log('✅ Migration script completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Migration script failed:', error);
    process.exit(1);
  });
