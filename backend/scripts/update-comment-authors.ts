/**
 * Cron Job Script: Update Comment Authors from Monday.com
 * 
 * This script fetches updates from Monday.com API and updates the 
 * originalAuthorName and originalAuthorEmail fields for existing comments.
 * 
 * Run manually: npx ts-node scripts/update-comment-authors.ts
 * Run via Heroku: heroku run "npx ts-node scripts/update-comment-authors.ts" --app monday-backend
 * 
 * Schedule overnight with Heroku Scheduler:
 * heroku addons:create scheduler:standard --app monday-backend
 * Then configure to run: node dist/scripts/update-comment-authors.js
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Monday.com API configuration
const MONDAY_API_URL = 'https://api.monday.com/v2';
const MONDAY_API_KEY = process.env.MONDAY_API_KEY;

interface MondayUpdate {
  id: string;
  body: string;
  created_at: string;
  creator: {
    id: string;
    name: string;
    email: string;
  } | null;
}

interface MondayItem {
  id: string;
  updates: MondayUpdate[];
}

interface MondayBoard {
  id: string;
  name: string;
  items_page: {
    items: MondayItem[];
  };
}

async function fetchMondayUpdates(boardMondayId: string): Promise<MondayItem[]> {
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

  const board = data.data?.boards?.[0] as MondayBoard | undefined;
  return board?.items_page?.items || [];
}

async function updateCommentAuthors(): Promise<void> {
  console.log('='.repeat(60));
  console.log('Starting Comment Author Update Job');
  console.log('Time:', new Date().toISOString());
  console.log('='.repeat(60));

  // Get all boards that were imported from Monday.com
  const importedBoards = await prisma.board.findMany({
    where: {
      mondayId: { not: null },
      deletedAt: null,
    },
    select: {
      id: true,
      name: true,
      mondayId: true,
    },
  });

  console.log(`\nFound ${importedBoards.length} imported boards to process\n`);

  let totalUpdated = 0;
  let totalSkipped = 0;
  let totalErrors = 0;

  for (const board of importedBoards) {
    console.log(`\nProcessing board: ${board.name} (Monday ID: ${board.mondayId})`);

    try {
      // Fetch updates from Monday.com
      const mondayItems = await fetchMondayUpdates(board.mondayId!);
      
      // Build a map of monday update ID to author info
      const updateAuthorMap = new Map<string, { name: string; email: string }>();
      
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

      console.log(`  Found ${updateAuthorMap.size} updates with author info`);

      // Get all comments for this board that have a mondayId but no originalAuthorName
      const comments = await prisma.comment.findMany({
        where: {
          item: {
            boardId: board.id,
          },
          mondayId: { not: null },
          originalAuthorName: null,
        },
        select: {
          id: true,
          mondayId: true,
        },
      });

      console.log(`  Found ${comments.length} comments needing author update`);

      // Update each comment with author info
      for (const comment of comments) {
        const authorInfo = updateAuthorMap.get(comment.mondayId!);
        
        if (authorInfo) {
          await prisma.comment.update({
            where: { id: comment.id },
            data: {
              originalAuthorName: authorInfo.name,
              originalAuthorEmail: authorInfo.email,
            },
          });
          totalUpdated++;
        } else {
          totalSkipped++;
        }
      }

      console.log(`  Updated: ${comments.length} comments`);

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
async function checkMissingColumns(): Promise<void> {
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
          title: true,
          type: true,
          mondayId: true,
        },
      },
    },
  });

  // Check each board for any items with values that reference non-existent columns
  for (const board of importedBoards) {
    const columnIds = new Set(board.columns.map(c => c.mondayId).filter(Boolean));
    
    // Find item values that might have missing columns
    const allValues = await prisma.itemValue.findMany({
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
    
    // Check which columnIds don't exist in the columns table
    const existingColumnIds = new Set(board.columns.map(c => c.mondayId).filter(Boolean));
    const orphanedValues = allValues.filter(v => !existingColumnIds.has(v.columnId));

    if (orphanedValues.length > 0) {
      console.log(`Board "${board.name}" has ${orphanedValues.length} orphaned column references`);
      console.log(`  Missing column IDs: ${orphanedValues.map(v => v.columnId).join(', ')}`);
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
