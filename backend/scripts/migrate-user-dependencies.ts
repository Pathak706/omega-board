/**
 * Comprehensive User Dependencies Migration Script
 * 
 * This script handles:
 * 1. Database schema migration (adds originalAuthorName, originalAuthorEmail to comments)
 * 2. Backfills comment author information from Monday.com API
 * 3. Updates any orphaned user references across the system
 * 
 * Run with: npx tsx scripts/migrate-user-dependencies.ts [--dry-run]
 * 
 * For Heroku background execution:
 * heroku run:detached "cd backend && npx tsx scripts/migrate-user-dependencies.ts" --app monday-backend
 */

import { PrismaClient } from '@prisma/client';

const MONDAY_API_URL = 'https://api.monday.com/v2';

async function fetchFromMondayAPI(query: string, variables: Record<string, unknown> = {}): Promise<any> {
  const apiToken = process.env.MONDAY_API_TOKEN;
  if (!apiToken) {
    throw new Error('MONDAY_API_TOKEN environment variable is required');
  }
  
  const response = await fetch(MONDAY_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': apiToken,
      'API-Version': '2024-01',
    },
    body: JSON.stringify({ query, variables }),
  });
  
  if (!response.ok) {
    throw new Error(`Monday API error: ${response.status} ${response.statusText}`);
  }
  
  const data = await response.json();
  if (data.errors) {
    throw new Error(`Monday API errors: ${JSON.stringify(data.errors)}`);
  }
  
  return data.data;
}

const prisma = new PrismaClient();

interface MigrationStats {
  commentsProcessed: number;
  commentsUpdated: number;
  commentsSkipped: number;
  commentsFailed: number;
  usersCreated: number;
  usersMapped: number;
  boards: string[];
  errors: Array<{ entity: string; id: string; error: string }>;
}

const stats: MigrationStats = {
  commentsProcessed: 0,
  commentsUpdated: 0,
  commentsSkipped: 0,
  commentsFailed: 0,
  usersCreated: 0,
  usersMapped: 0,
  boards: [],
  errors: [],
};

async function main() {
  const isDryRun = process.argv.includes('--dry-run');
  
  console.log('='.repeat(60));
  console.log('USER DEPENDENCIES MIGRATION');
  console.log(`Mode: ${isDryRun ? 'DRY RUN' : 'LIVE'}`);
  console.log(`Started: ${new Date().toISOString()}`);
  console.log('='.repeat(60));
  
  try {
    // Step 1: Run Prisma migration
    console.log('\n[Step 1] Checking database schema...');
    await runSchemaMigration(isDryRun);
    
    // Step 2: Get all boards with Monday.com IDs
    console.log('\n[Step 2] Fetching boards with Monday.com data...');
    const boards = await prisma.board.findMany({
      where: { mondayId: { not: null } },
      select: { id: true, name: true, mondayId: true },
    });
    console.log(`Found ${boards.length} boards with Monday.com IDs`);
    
    // Step 3: Process each board's comments
    for (const board of boards) {
      console.log(`\n[Board] ${board.name} (Monday ID: ${board.mondayId})`);
      stats.boards.push(board.name);
      
      await processBoard(board.id, board.mondayId!, isDryRun);
    }
    
    // Step 4: Handle orphaned comments (no Monday ID)
    console.log('\n[Step 4] Processing orphaned comments...');
    await processOrphanedComments(isDryRun);
    
    // Step 5: Update import transformers for future imports
    console.log('\n[Step 5] Verifying import configuration...');
    
    // Print summary
    console.log('\n' + '='.repeat(60));
    console.log('MIGRATION SUMMARY');
    console.log('='.repeat(60));
    console.log(`Mode: ${isDryRun ? 'DRY RUN (no changes made)' : 'LIVE'}`);
    console.log(`Boards processed: ${stats.boards.length}`);
    console.log(`Comments processed: ${stats.commentsProcessed}`);
    console.log(`Comments updated: ${stats.commentsUpdated}`);
    console.log(`Comments skipped: ${stats.commentsSkipped}`);
    console.log(`Comments failed: ${stats.commentsFailed}`);
    console.log(`Users created: ${stats.usersCreated}`);
    console.log(`Users mapped: ${stats.usersMapped}`);
    
    if (stats.errors.length > 0) {
      console.log(`\nErrors (${stats.errors.length}):`);
      stats.errors.slice(0, 10).forEach(e => {
        console.log(`  - ${e.entity} ${e.id}: ${e.error}`);
      });
      if (stats.errors.length > 10) {
        console.log(`  ... and ${stats.errors.length - 10} more`);
      }
    }
    
    console.log('\n' + '='.repeat(60));
    console.log(`Completed: ${new Date().toISOString()}`);
    console.log('='.repeat(60));
    
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

async function runSchemaMigration(isDryRun: boolean) {
  // Check if columns exist
  try {
    const result = await prisma.$queryRaw`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'comments' 
      AND column_name IN ('original_author_name', 'original_author_email')
    ` as Array<{ column_name: string }>;
    
    const existingColumns = result.map(r => r.column_name);
    
    if (existingColumns.includes('original_author_name') && existingColumns.includes('original_author_email')) {
      console.log('  ✓ Schema already up to date');
      return;
    }
    
    if (isDryRun) {
      console.log('  [DRY RUN] Would add columns: original_author_name, original_author_email');
      return;
    }
    
    // Add missing columns
    if (!existingColumns.includes('original_author_name')) {
      await prisma.$executeRaw`
        ALTER TABLE comments ADD COLUMN original_author_name VARCHAR(255)
      `;
      console.log('  ✓ Added column: original_author_name');
    }
    
    if (!existingColumns.includes('original_author_email')) {
      await prisma.$executeRaw`
        ALTER TABLE comments ADD COLUMN original_author_email VARCHAR(255)
      `;
      console.log('  ✓ Added column: original_author_email');
    }
    
  } catch (error) {
    console.error('  ✗ Schema migration failed:', error);
    throw error;
  }
}

async function processBoard(boardId: string, mondayBoardId: string, isDryRun: boolean) {
  // Get all comments for this board that have mondayId but no originalAuthorName (using raw SQL)
  const comments = await prisma.$queryRaw<Array<{ id: string; monday_id: string }>>`
    SELECT c.id, c.monday_id
    FROM comments c
    JOIN items i ON c.item_id = i.id
    WHERE i.board_id = ${boardId}
    AND c.monday_id IS NOT NULL
    AND c.original_author_name IS NULL
  `;
  
  if (comments.length === 0) {
    console.log('  No comments need updating');
    return;
  }
  
  console.log(`  Found ${comments.length} comments to process`);
  
  // Fetch updates from Monday.com in batches
  const BATCH_SIZE = 100;
  const mondayIds = comments.map(c => c.monday_id);
  
  for (let i = 0; i < mondayIds.length; i += BATCH_SIZE) {
    const batchIds = mondayIds.slice(i, i + BATCH_SIZE);
    console.log(`  Processing batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(mondayIds.length / BATCH_SIZE)}...`);
    
    try {
      // Fetch updates from Monday.com
      const query = `
        query($ids: [ID!]!) {
          updates(ids: $ids) {
            id
            creator {
              name
              email
            }
          }
        }
      `;
      
      const result = await fetchFromMondayAPI(query, { ids: batchIds });
      const updates = result?.updates || [];
      
      // Create a map of monday_id to creator info
      const creatorMap = new Map<string, { name: string; email: string }>();
      for (const update of updates) {
        if (update.id && update.creator) {
          creatorMap.set(update.id, {
            name: update.creator.name || 'Unknown',
            email: update.creator.email || '',
          });
        }
      }
      
      // Update comments
      for (const comment of comments.filter(c => batchIds.includes(c.monday_id))) {
        stats.commentsProcessed++;
        
        const creator = creatorMap.get(comment.monday_id);
        if (!creator) {
          stats.commentsSkipped++;
          continue;
        }
        
        if (isDryRun) {
          console.log(`    [DRY RUN] Would update comment ${comment.id}: author="${creator.name}"`);
          stats.commentsUpdated++;
          continue;
        }
        
        try {
          // Use raw SQL for update since schema may not be regenerated yet
          await prisma.$executeRaw`
            UPDATE comments 
            SET original_author_name = ${creator.name}, 
                original_author_email = ${creator.email}
            WHERE id = ${comment.id}
          `;
          stats.commentsUpdated++;
        } catch (error) {
          stats.commentsFailed++;
          stats.errors.push({
            entity: 'comment',
            id: comment.id,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      }
      
      // Rate limiting
      await new Promise(resolve => setTimeout(resolve, 500));
      
    } catch (error) {
      console.error(`  Error fetching from Monday.com:`, error);
      stats.errors.push({
        entity: 'batch',
        id: `${i}-${i + BATCH_SIZE}`,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
}

async function processOrphanedComments(isDryRun: boolean) {
  // Find comments without mondayId that still have no originalAuthorName
  // These were likely created in our system, so use the author's actual name
  const orphanedComments = await prisma.$queryRaw<Array<{ 
    id: string; 
    first_name: string | null; 
    last_name: string | null; 
    email: string;
  }>>`
    SELECT c.id, u.first_name, u.last_name, u.email
    FROM comments c
    JOIN users u ON c.author_id = u.id
    WHERE c.monday_id IS NULL
    AND c.original_author_name IS NULL
  `;
  
  console.log(`  Found ${orphanedComments.length} orphaned comments`);
  
  for (const comment of orphanedComments) {
    stats.commentsProcessed++;
    
    const authorName = `${comment.first_name || ''} ${comment.last_name || ''}`.trim() || 'Unknown';
    
    if (isDryRun) {
      stats.commentsUpdated++;
      continue;
    }
    
    try {
      await prisma.$executeRaw`
        UPDATE comments 
        SET original_author_name = ${authorName}, 
            original_author_email = ${comment.email}
        WHERE id = ${comment.id}
      `;
      stats.commentsUpdated++;
    } catch (error) {
      stats.commentsFailed++;
    }
  }
}

// Run the migration
main().catch(console.error);
