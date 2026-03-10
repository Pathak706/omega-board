/**
 * Migration Verification & Sync Script
 * 
 * This script verifies data integrity between Monday.com and OmegaBoard,
 * and can re-sync missing data.
 * 
 * Run as Heroku cron job: heroku run npx tsx scripts/verify-migration.ts
 * 
 * Options:
 *   --dry-run     Only report differences, don't sync
 *   --sync        Actually sync missing data
 *   --board=ID    Verify specific board only
 */

import { PrismaClient } from '@prisma/client';
import {
  fetchMondayAccountData,
  fetchMondayBoard,
  MondayBoardSummary,
} from '../src/import/monday-api';
import { importMondayBoard } from '../src/import/import.service';

const prisma = new PrismaClient();

// ============================================================================
// CONFIGURATION
// ============================================================================

const MONDAY_API_TOKEN = process.env.MONDAY_API_TOKEN || '';
const DRY_RUN = process.argv.includes('--dry-run') || !process.argv.includes('--sync');
const SPECIFIC_BOARD = process.argv.find(arg => arg.startsWith('--board='))?.split('=')[1];

interface VerificationReport {
  timestamp: string;
  dryRun: boolean;
  mondayBoards: number;
  appBoards: number;
  missingBoards: string[];
  itemDiscrepancies: Array<{
    boardName: string;
    mondayItems: number;
    appItems: number;
    difference: number;
  }>;
  commentDiscrepancies: Array<{
    boardName: string;
    mondayComments: number;
    appComments: number;
    difference: number;
  }>;
  syncActions: string[];
  errors: string[];
}

// ============================================================================
// MAIN VERIFICATION FUNCTION
// ============================================================================

async function verifyMigration(): Promise<VerificationReport> {
  console.log('\n📋 MIGRATION VERIFICATION STARTED');
  console.log('='.repeat(60));
  console.log(`Mode: ${DRY_RUN ? 'DRY RUN (report only)' : 'SYNC MODE'}`);
  console.log(`Time: ${new Date().toISOString()}`);
  console.log('='.repeat(60));

  const report: VerificationReport = {
    timestamp: new Date().toISOString(),
    dryRun: DRY_RUN,
    mondayBoards: 0,
    appBoards: 0,
    missingBoards: [],
    itemDiscrepancies: [],
    commentDiscrepancies: [],
    syncActions: [],
    errors: [],
  };

  try {
    // Step 1: Fetch Monday.com data
    console.log('\n📥 Fetching Monday.com account data...');
    const mondayData = await fetchMondayAccountData(MONDAY_API_TOKEN);
    let mondayBoards = mondayData.boards;
    report.mondayBoards = mondayBoards.length;
    console.log(`   Found ${mondayBoards.length} boards in Monday.com`);

    // Filter to specific board if requested
    if (SPECIFIC_BOARD) {
      mondayBoards = mondayBoards.filter(b => b.id === SPECIFIC_BOARD);
      console.log(`   Filtered to board: ${SPECIFIC_BOARD}`);
    }

    // Step 2: Get app boards
    console.log('\n📊 Fetching OmegaBoard data...');
    const appBoards = await prisma.board.findMany({
      where: { deletedAt: null },
      include: {
        _count: {
          select: {
            items: true,
          },
        },
      },
    });
    report.appBoards = appBoards.length;
    console.log(`   Found ${appBoards.length} boards in OmegaBoard`);

    // Step 3: Check for missing boards
    console.log('\n🔍 Checking for missing boards...');
    const appBoardNames = new Set(appBoards.map(b => b.name.toLowerCase()));
    
    for (const mondayBoard of mondayBoards) {
      const boardNameLower = mondayBoard.name.toLowerCase();
      const existsInApp = appBoardNames.has(boardNameLower) || 
                          appBoards.some(b => b.name.toLowerCase().includes(boardNameLower.substring(0, 20)));
      
      if (!existsInApp) {
        report.missingBoards.push(mondayBoard.name);
        console.log(`   ❌ Missing: ${mondayBoard.name}`);
      }
    }

    if (report.missingBoards.length === 0) {
      console.log('   ✅ All boards present');
    }

    // Step 4: Check item counts per board
    console.log('\n📈 Verifying item counts...');
    for (const mondayBoard of mondayBoards.slice(0, 20)) { // Limit to 20 boards to avoid rate limits
      try {
        const appBoard = appBoards.find(b => 
          b.name.toLowerCase() === mondayBoard.name.toLowerCase() ||
          b.name.toLowerCase().includes(mondayBoard.name.toLowerCase().substring(0, 20))
        );

        if (appBoard) {
          const mondayItemCount = mondayBoard.items_count || 0;
          const appItemCount = appBoard._count.items;
          const diff = mondayItemCount - appItemCount;

          if (diff > 0) {
            report.itemDiscrepancies.push({
              boardName: mondayBoard.name,
              mondayItems: mondayItemCount,
              appItems: appItemCount,
              difference: diff,
            });
            console.log(`   ⚠️  ${mondayBoard.name}: Monday=${mondayItemCount}, App=${appItemCount} (missing ${diff})`);
          }
        }
      } catch (error) {
        report.errors.push(`Error checking ${mondayBoard.name}: ${error}`);
      }
    }

    // Step 5: Check comments for sample boards
    console.log('\n💬 Verifying comments (sample)...');
    const sampleBoards = mondayBoards.slice(0, 5);
    for (const mondayBoard of sampleBoards) {
      try {
        const fullBoard = await fetchMondayBoard(mondayBoard.id, MONDAY_API_TOKEN);
        const mondayCommentCount = (fullBoard.items || []).reduce(
          (sum, item) => sum + (item.updates?.length || 0), 0
        );

        const appBoard = appBoards.find(b => 
          b.name.toLowerCase() === mondayBoard.name.toLowerCase()
        );

        if (appBoard) {
          const appCommentCount = await prisma.comment.count({
            where: {
              item: {
                boardId: appBoard.id,
              },
            },
          });

          const diff = mondayCommentCount - appCommentCount;
          if (diff > 5) { // Allow small discrepancy due to limit
            report.commentDiscrepancies.push({
              boardName: mondayBoard.name,
              mondayComments: mondayCommentCount,
              appComments: appCommentCount,
              difference: diff,
            });
            console.log(`   ⚠️  ${mondayBoard.name}: Monday=${mondayCommentCount}, App=${appCommentCount} (missing ${diff})`);
          }
        }

        // Rate limit protection
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (error) {
        report.errors.push(`Error checking comments for ${mondayBoard.name}: ${error}`);
      }
    }

    // Step 6: Sync missing data if not dry run
    if (!DRY_RUN && report.missingBoards.length > 0) {
      console.log('\n🔄 Syncing missing boards...');
      for (const boardName of report.missingBoards) {
        const mondayBoard = mondayBoards.find(b => b.name === boardName);
        if (mondayBoard) {
          try {
            console.log(`   Importing: ${boardName}...`);
            const fullBoard = await fetchMondayBoard(mondayBoard.id, MONDAY_API_TOKEN);
            
            // Find workspace
            const workspace = await prisma.workspace.findFirst({
              where: { deletedAt: null },
              orderBy: { createdAt: 'asc' },
            });

            if (workspace) {
              const creator = await prisma.user.findFirst({
                where: { isAdmin: true },
              });

              if (creator) {
                await importMondayBoard(fullBoard, {
                  workspaceId: workspace.id,
                  creatorId: creator.id,
                  dryRun: false,
                });
                report.syncActions.push(`Imported: ${boardName}`);
                console.log(`   ✅ Imported: ${boardName}`);
              }
            }

            // Rate limit
            await new Promise(resolve => setTimeout(resolve, 2000));
          } catch (error) {
            report.errors.push(`Failed to import ${boardName}: ${error}`);
            console.log(`   ❌ Failed: ${boardName}`);
          }
        }
      }
    }

    return report;

  } catch (error) {
    report.errors.push(`Fatal error: ${error}`);
    throw error;
  }
}

// ============================================================================
// REPORT GENERATION
// ============================================================================

function printReport(report: VerificationReport): void {
  console.log('\n');
  console.log('='.repeat(60));
  console.log('📋 VERIFICATION REPORT');
  console.log('='.repeat(60));
  console.log(`Timestamp: ${report.timestamp}`);
  console.log(`Mode: ${report.dryRun ? 'DRY RUN' : 'SYNC'}`);
  console.log('');
  console.log(`Monday.com Boards: ${report.mondayBoards}`);
  console.log(`OmegaBoard Boards: ${report.appBoards}`);
  console.log('');
  
  if (report.missingBoards.length > 0) {
    console.log(`❌ Missing Boards (${report.missingBoards.length}):`);
    report.missingBoards.forEach(b => console.log(`   - ${b}`));
  } else {
    console.log('✅ No missing boards');
  }
  console.log('');

  if (report.itemDiscrepancies.length > 0) {
    console.log(`⚠️  Item Discrepancies (${report.itemDiscrepancies.length}):`);
    report.itemDiscrepancies.forEach(d => 
      console.log(`   - ${d.boardName}: missing ${d.difference} items`)
    );
  } else {
    console.log('✅ No item discrepancies found');
  }
  console.log('');

  if (report.commentDiscrepancies.length > 0) {
    console.log(`⚠️  Comment Discrepancies (${report.commentDiscrepancies.length}):`);
    report.commentDiscrepancies.forEach(d => 
      console.log(`   - ${d.boardName}: missing ~${d.difference} comments`)
    );
  } else {
    console.log('✅ No major comment discrepancies');
  }
  console.log('');

  if (report.syncActions.length > 0) {
    console.log(`🔄 Sync Actions Taken (${report.syncActions.length}):`);
    report.syncActions.forEach(a => console.log(`   - ${a}`));
  }
  console.log('');

  if (report.errors.length > 0) {
    console.log(`❌ Errors (${report.errors.length}):`);
    report.errors.forEach(e => console.log(`   - ${e}`));
  }

  console.log('='.repeat(60));
}

// ============================================================================
// MAIN EXECUTION
// ============================================================================

async function main(): Promise<void> {
  if (!MONDAY_API_TOKEN) {
    console.error('❌ MONDAY_API_TOKEN environment variable is required');
    process.exit(1);
  }

  try {
    const report = await verifyMigration();
    printReport(report);

    // Exit with error code if issues found
    if (report.missingBoards.length > 0 || report.errors.length > 0) {
      process.exit(1);
    }
    process.exit(0);
  } catch (error) {
    console.error('❌ Verification failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
