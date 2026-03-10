/**
 * OPTIMIZED: Delete duplicate comments where author is "mayur beldar" 
 * but the original author exists (from Monday.com import)
 * 
 * Usage: node scripts/delete-mayur-duplicates-fast.mjs [--execute]
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function deleteMayurDuplicates(dryRun = true) {
  console.log(`\n🔍 Finding Mayur's duplicate comments... (dry-run: ${dryRun})\n`);

  // Find Mayur's user ID
  const mayur = await prisma.user.findFirst({
    where: {
      OR: [
        { email: { contains: 'mayur', mode: 'insensitive' } },
        { firstName: { contains: 'mayur', mode: 'insensitive' } },
      ],
    },
  });

  if (!mayur) {
    console.log('❌ Could not find user "mayur"');
    return;
  }

  console.log(`Found Mayur: ${mayur.firstName} ${mayur.lastName} (ID: ${mayur.id})`);

  // Get ALL comments in one query
  console.log('\nFetching all comments...');
  const allComments = await prisma.comment.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      itemId: true,
      content: true,
      authorId: true,
    },
  });

  console.log(`Total comments: ${allComments.length}`);

  // Group comments by itemId
  const commentsByItem = new Map();
  for (const c of allComments) {
    if (!commentsByItem.has(c.itemId)) {
      commentsByItem.set(c.itemId, []);
    }
    commentsByItem.get(c.itemId).push(c);
  }

  console.log(`Items with comments: ${commentsByItem.size}`);

  // Find Mayur comments that have duplicates from other authors
  const idsToDelete = [];
  let processed = 0;

  for (const [itemId, comments] of commentsByItem) {
    const mayurComments = comments.filter(c => c.authorId === mayur.id);
    const otherComments = comments.filter(c => c.authorId !== mayur.id);

    for (const mc of mayurComments) {
      const mcNorm = mc.content.trim().toLowerCase().substring(0, 200);
      
      for (const oc of otherComments) {
        const ocNorm = oc.content.trim().toLowerCase().substring(0, 200);
        if (mcNorm === ocNorm && mcNorm.length > 10) {
          idsToDelete.push(mc.id);
          break;
        }
      }
    }

    processed++;
    if (processed % 1000 === 0) {
      console.log(`Processed ${processed}/${commentsByItem.size} items, found ${idsToDelete.length} duplicates`);
    }
  }

  console.log(`\n📊 Summary:`);
  console.log(`   Total Mayur duplicates to delete: ${idsToDelete.length}`);

  if (idsToDelete.length === 0) {
    console.log('✅ No duplicates found!');
    return;
  }

  if (dryRun) {
    console.log('\n⚠️  DRY RUN - No changes made. Run with --execute to apply changes.');
    return;
  }

  console.log('\n🗑️  Deleting duplicates...');
  
  // Delete in batches of 1000
  for (let i = 0; i < idsToDelete.length; i += 1000) {
    const batch = idsToDelete.slice(i, i + 1000);
    await prisma.comment.updateMany({
      where: { id: { in: batch } },
      data: { deletedAt: new Date() },
    });
    console.log(`Deleted batch ${Math.floor(i/1000) + 1}/${Math.ceil(idsToDelete.length/1000)}`);
  }

  console.log(`\n✅ Soft-deleted ${idsToDelete.length} duplicate comments.`);
}

const args = process.argv.slice(2);
const dryRun = !args.includes('--execute');

deleteMayurDuplicates(dryRun)
  .catch(console.error)
  .finally(() => prisma.$disconnect());
