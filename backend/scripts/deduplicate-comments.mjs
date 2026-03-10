/**
 * Script to deduplicate comments in the database
 * Usage: node scripts/deduplicate-comments.mjs [--execute]
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function findDuplicateComments() {
  const comments = await prisma.comment.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      itemId: true,
      content: true,
      authorId: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'asc' },
  });

  const groups = new Map();
  
  for (const comment of comments) {
    const normalizedContent = comment.content.trim().toLowerCase().substring(0, 200);
    const key = `${comment.itemId}|${comment.authorId}|${normalizedContent}`;
    
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(comment);
  }

  const duplicates = [];
  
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

async function deduplicateComments(dryRun = true) {
  console.log(`\n🔍 Finding duplicate comments... (dry-run: ${dryRun})\n`);
  
  const duplicates = await findDuplicateComments();
  
  if (duplicates.length === 0) {
    console.log('✅ No duplicate comments found!');
    return;
  }

  console.log(`Found ${duplicates.length} groups of duplicate comments:\n`);
  
  let totalToDelete = 0;
  const idsToDelete = [];
  
  for (const group of duplicates) {
    console.log(`  Item: ${group.itemId}`);
    console.log(`  Content: "${group.content}"`);
    console.log(`  Duplicates: ${group.count} (keeping 1, deleting ${group.count - 1})`);
    console.log('');
    
    const toDelete = group.ids.slice(1);
    idsToDelete.push(...toDelete);
    totalToDelete += toDelete.length;
  }

  console.log(`\n📊 Summary:`);
  console.log(`   Total duplicate groups: ${duplicates.length}`);
  console.log(`   Total comments to delete: ${totalToDelete}`);
  
  if (dryRun) {
    console.log('\n⚠️  DRY RUN - No changes made. Run with --execute to apply changes.');
    return;
  }

  console.log('\n🗑️  Deleting duplicate comments...');
  
  const result = await prisma.comment.updateMany({
    where: { id: { in: idsToDelete } },
    data: { deletedAt: new Date() },
  });

  console.log(`\n✅ Soft-deleted ${result.count} duplicate comments.`);
}

const args = process.argv.slice(2);
const dryRun = !args.includes('--execute');

deduplicateComments(dryRun)
  .catch(console.error)
  .finally(() => prisma.$disconnect());
