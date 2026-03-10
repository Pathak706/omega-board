/**
 * Script to deduplicate comments in the database
 * Comments may have been duplicated during migration from Monday.com
 * 
 * Usage: npx ts-node scripts/deduplicate-comments.ts [--dry-run]
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface DuplicateGroup {
  itemId: string;
  content: string;
  authorId: string;
  count: number;
  ids: string[];
}

async function findDuplicateComments(): Promise<DuplicateGroup[]> {
  // Find comments with same content, author, and item (potential duplicates)
  const comments = await prisma.comment.findMany({
    where: {
      deletedAt: null,
    },
    select: {
      id: true,
      itemId: true,
      content: true,
      authorId: true,
      createdAt: true,
      mondayId: true,
    },
    orderBy: {
      createdAt: 'asc',
    },
  });

  // Group by itemId + content hash + authorId
  const groups = new Map<string, typeof comments>();
  
  for (const comment of comments) {
    // Normalize content for comparison (trim whitespace, lowercase)
    const normalizedContent = comment.content.trim().toLowerCase().substring(0, 200);
    const key = `${comment.itemId}|${comment.authorId}|${normalizedContent}`;
    
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key)!.push(comment);
  }

  // Find groups with more than 1 comment (duplicates)
  const duplicates: DuplicateGroup[] = [];
  
  for (const [key, commentList] of groups) {
    if (commentList.length > 1) {
      const [itemId, authorId] = key.split('|');
      duplicates.push({
        itemId,
        content: commentList[0].content.substring(0, 100) + '...',
        authorId,
        count: commentList.length,
        ids: commentList.map(c => c.id),
      });
    }
  }

  return duplicates;
}

async function deduplicateComments(dryRun: boolean = true) {
  console.log(`\n🔍 Finding duplicate comments... (dry-run: ${dryRun})\n`);
  
  const duplicates = await findDuplicateComments();
  
  if (duplicates.length === 0) {
    console.log('✅ No duplicate comments found!');
    return;
  }

  console.log(`Found ${duplicates.length} groups of duplicate comments:\n`);
  
  let totalToDelete = 0;
  const idsToDelete: string[] = [];
  
  for (const group of duplicates) {
    console.log(`  Item: ${group.itemId}`);
    console.log(`  Content: "${group.content}"`);
    console.log(`  Duplicates: ${group.count} (keeping 1, deleting ${group.count - 1})`);
    console.log(`  IDs: ${group.ids.join(', ')}`);
    console.log('');
    
    // Keep the first one (oldest), mark the rest for deletion
    const toDelete = group.ids.slice(1);
    idsToDelete.push(...toDelete);
    totalToDelete += toDelete.length;
  }

  console.log(`\n📊 Summary:`);
  console.log(`   Total duplicate groups: ${duplicates.length}`);
  console.log(`   Total comments to delete: ${totalToDelete}`);
  
  if (dryRun) {
    console.log('\n⚠️  DRY RUN - No changes made. Run without --dry-run to apply changes.');
    return;
  }

  // Actually delete duplicates
  console.log('\n🗑️  Deleting duplicate comments...');
  
  const result = await prisma.comment.updateMany({
    where: {
      id: { in: idsToDelete },
    },
    data: {
      deletedAt: new Date(),
    },
  });

  console.log(`\n✅ Soft-deleted ${result.count} duplicate comments.`);
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = !args.includes('--execute');
  
  if (dryRun) {
    console.log('Running in DRY RUN mode. Use --execute to actually delete duplicates.');
  }

  try {
    await deduplicateComments(dryRun);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
