/**
 * Script to delete duplicate comments where author is "mayur beldar" 
 * but the original author exists (from Monday.com import)
 * 
 * These are old import duplicates where Mayur was incorrectly set as author
 * 
 * Usage: node scripts/delete-mayur-duplicates.mjs [--execute]
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function findMayurDuplicates() {
  // First, find Mayur's user ID
  const mayur = await prisma.user.findFirst({
    where: {
      OR: [
        { email: { contains: 'mayur', mode: 'insensitive' } },
        { firstName: { contains: 'mayur', mode: 'insensitive' } },
      ],
    },
  });

  if (!mayur) {
    console.log('❌ Could not find user "mayur" in the database');
    return [];
  }

  console.log(`Found Mayur: ${mayur.firstName} ${mayur.lastName} (ID: ${mayur.id}, Email: ${mayur.email})`);

  // Find all comments by Mayur that are not deleted
  const mayurComments = await prisma.comment.findMany({
    where: {
      authorId: mayur.id,
      deletedAt: null,
    },
    select: {
      id: true,
      itemId: true,
      content: true,
      createdAt: true,
    },
  });

  console.log(`\nFound ${mayurComments.length} comments by Mayur\n`);

  const duplicatesToDelete = [];

  // For each Mayur comment, check if there's another comment with same content but different author
  for (const mayurComment of mayurComments) {
    const normalizedContent = mayurComment.content.trim().toLowerCase().substring(0, 200);
    
    // Find matching comments from other authors
    const matchingComments = await prisma.comment.findMany({
      where: {
        itemId: mayurComment.itemId,
        deletedAt: null,
        authorId: { not: mayur.id },
        content: { not: '' },
      },
      include: {
        author: {
          select: { firstName: true, lastName: true },
        },
      },
    });

    // Check if any of these have matching content
    for (const otherComment of matchingComments) {
      const otherNormalized = otherComment.content.trim().toLowerCase().substring(0, 200);
      if (normalizedContent === otherNormalized) {
        duplicatesToDelete.push({
          mayurCommentId: mayurComment.id,
          itemId: mayurComment.itemId,
          content: mayurComment.content.substring(0, 80) + '...',
          originalAuthor: `${otherComment.author.firstName} ${otherComment.author.lastName}`,
        });
        break; // Only need to find one match
      }
    }
  }

  return duplicatesToDelete;
}

async function deleteMayurDuplicates(dryRun = true) {
  console.log(`\n🔍 Finding Mayur's duplicate comments... (dry-run: ${dryRun})\n`);
  
  const duplicates = await findMayurDuplicates();
  
  if (duplicates.length === 0) {
    console.log('✅ No duplicate comments found where Mayur is incorrectly set as author!');
    return;
  }

  console.log(`Found ${duplicates.length} comments to delete:\n`);
  
  // Show first 20 examples
  const examples = duplicates.slice(0, 20);
  for (const dup of examples) {
    console.log(`  Content: "${dup.content}"`);
    console.log(`  Original Author: ${dup.originalAuthor}`);
    console.log('');
  }
  
  if (duplicates.length > 20) {
    console.log(`  ... and ${duplicates.length - 20} more`);
  }

  console.log(`\n📊 Summary:`);
  console.log(`   Total comments to delete: ${duplicates.length}`);
  
  if (dryRun) {
    console.log('\n⚠️  DRY RUN - No changes made. Run with --execute to apply changes.');
    return;
  }

  console.log('\n🗑️  Deleting Mayur duplicate comments...');
  
  const idsToDelete = duplicates.map(d => d.mayurCommentId);
  
  const result = await prisma.comment.updateMany({
    where: { id: { in: idsToDelete } },
    data: { deletedAt: new Date() },
  });

  console.log(`\n✅ Soft-deleted ${result.count} duplicate comments.`);
}

const args = process.argv.slice(2);
const dryRun = !args.includes('--execute');

deleteMayurDuplicates(dryRun)
  .catch(console.error)
  .finally(() => prisma.$disconnect());
