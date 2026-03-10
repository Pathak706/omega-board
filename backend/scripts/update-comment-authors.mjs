/**
 * Cron Job Script: Update Comment Authors from Monday.com
 * 
 * Run via Heroku:
 * heroku run "node scripts/update-comment-authors.mjs" --app monday-backend
 * 
 * Schedule with Heroku Scheduler:
 * heroku addons:create scheduler:standard --app monday-backend
 * Then configure to run: node scripts/update-comment-authors.mjs
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Monday.com API configuration
const MONDAY_API_URL = 'https://api.monday.com/v2';
const MONDAY_API_KEY = process.env.MONDAY_API_KEY;

async function fetchMondayUpdates(boardMondayId) {
  if (!MONDAY_API_KEY) {
    throw new Error('MONDAY_API_KEY environment variable is not set');
  }

  const query = `
    query ($boardId: [ID!]) {
      boards(ids: $boardId) {
        id
        name
        items_page(limit: 500) {
          items {
            id
            updates {
              id
              body
              created_at
              creator {
                id
                name
                email
              }
            }
          }
        }
      }
    }
  `;

  const response = await fetch(MONDAY_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': MONDAY_API_KEY,
    },
    body: JSON.stringify({
      query,
      variables: { boardId: [boardMondayId] },
    }),
  });

  const data = await response.json();
  
  if (data.errors) {
    console.error('Monday.com API errors:', data.errors);
    throw new Error('Failed to fetch updates from Monday.com');
  }

  const board = data.data?.boards?.[0];
  return board?.items_page?.items || [];
}

async function updateCommentAuthors() {
  console.log('='.repeat(60));
  console.log('Starting Comment Author Update Job');
  console.log('Time:', new Date().toISOString());
  console.log('='.repeat(60));

  // Find all comments that need author updates (have mondayId but no originalAuthorName)
  const commentsNeedingUpdate = await prisma.comment.findMany({
    where: {
      mondayId: { not: null },
      originalAuthorName: null,
    },
    select: {
      id: true,
      mondayId: true,
      item: {
        select: {
          boardId: true,
          board: {
            select: {
              id: true,
              name: true,
              mondayId: true,
            },
          },
        },
      },
    },
  });

  console.log(`\nFound ${commentsNeedingUpdate.length} comments needing author update`);

  // Group by board for processing
  const boardsMap = new Map();
  for (const comment of commentsNeedingUpdate) {
    const boardId = comment.item?.boardId;
    if (!boardId) continue;
    
    if (!boardsMap.has(boardId)) {
      boardsMap.set(boardId, {
        id: boardId,
        name: comment.item?.board?.name || 'Unknown',
        mondayId: comment.item?.board?.mondayId,
        comments: [],
      });
    }
    boardsMap.get(boardId).comments.push({
      id: comment.id,
      mondayId: comment.mondayId,
    });
  }

  const importedBoards = Array.from(boardsMap.values());
  console.log(`Found ${importedBoards.length} boards with comments needing updates\n`);

  let totalUpdated = 0;
  let totalSkipped = 0;
  let totalErrors = 0;

  for (const board of importedBoards) {
    console.log(`\nProcessing board: ${board.name} (${board.comments.length} comments)`);
    console.log(`  Monday Board ID: ${board.mondayId || 'not set'}`);

    // If no Monday board ID, we can't fetch from API - skip
    if (!board.mondayId) {
      console.log(`  ⚠ Skipping: No Monday board ID set on this board`);
      console.log(`  💡 The board needs to have mondayId field populated to fetch author data`);
      totalSkipped += board.comments.length;
      continue;
    }

    try {
      // Fetch updates from Monday.com
      const mondayItems = await fetchMondayUpdates(board.mondayId);
      
      // Build a map of monday update ID to author info
      const updateAuthorMap = new Map();
      
      for (const item of mondayItems) {
        for (const update of item.updates) {
          if (update.creator) {
            updateAuthorMap.set(update.id, {
              name: update.creator.name,
              email: update.creator.email,
            });
          }
        }
      }

      console.log(`  Found ${updateAuthorMap.size} updates with author info from Monday.com`);

      // Update each comment with author info using pre-fetched comments
      let boardUpdated = 0;
      let boardSkipped = 0;
      
      for (const comment of board.comments) {
        const authorInfo = updateAuthorMap.get(comment.mondayId);
        
        if (authorInfo) {
          await prisma.comment.update({
            where: { id: comment.id },
            data: {
              originalAuthorName: authorInfo.name,
              originalAuthorEmail: authorInfo.email,
            },
          });
          boardUpdated++;
          totalUpdated++;
        } else {
          boardSkipped++;
          totalSkipped++;
        }
      }

      console.log(`  ✓ Updated: ${boardUpdated}, Skipped: ${boardSkipped}`);

    } catch (error) {
      console.error(`  Error processing board ${board.name}:`, error);
      totalErrors++;
    }

    // Rate limiting - wait 1 second between boards
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  console.log('\n' + '='.repeat(60));
  console.log('Job Complete');
  console.log(`Total Updated: ${totalUpdated}`);
  console.log(`Total Skipped (no author in Monday): ${totalSkipped}`);
  console.log(`Total Errors: ${totalErrors}`);
  console.log('='.repeat(60));
}

// Check for missing columns before running
async function checkMissingColumns() {
  console.log('\n--- Checking for Missing Columns ---\n');

  // Get all imported boards
  const importedBoards = await prisma.board.findMany({
    where: {
      mondayId: { not: null },
      deletedAt: null,
    },
    include: {
      columns: {
        select: {
          id: true,
          title: true,
          type: true,
          mondayId: true,
        },
      },
    },
  });

  console.log(`Checking ${importedBoards.length} imported boards...\n`);

  for (const board of importedBoards) {
    const columnMondayIds = new Set(board.columns.map(c => c.mondayId).filter(Boolean));
    
    // Get distinct columnIds used in item values for this board
    const usedColumnIds = await prisma.itemValue.findMany({
      where: {
        item: {
          boardId: board.id,
        },
      },
      select: {
        columnId: true,
      },
      distinct: ['columnId'],
    });

    const boardColumnIds = new Set(board.columns.map(c => c.id));
    const missingColumnRefs = usedColumnIds.filter(v => !boardColumnIds.has(v.columnId));

    if (missingColumnRefs.length > 0) {
      console.log(`⚠️  Board "${board.name}" has ${missingColumnRefs.length} missing column references`);
      console.log(`   Missing IDs: ${missingColumnRefs.map(v => v.columnId).join(', ')}`);
    } else {
      console.log(`✓  Board "${board.name}" - all columns present`);
    }
  }

  // Get column type distribution
  const columnStats = await prisma.column.groupBy({
    by: ['type'],
    _count: { type: true },
  });

  console.log('\nColumn Type Distribution:');
  for (const stat of columnStats) {
    console.log(`  ${stat.type}: ${stat._count.type}`);
  }

  console.log('\n--- Column Check Complete ---\n');
}

// Main execution
async function main() {
  try {
    await checkMissingColumns();
    await updateCommentAuthors();
  } catch (error) {
    console.error('Fatal error:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
