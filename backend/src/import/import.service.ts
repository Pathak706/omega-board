/**
 * Monday.com Import Service
 * Main service for importing Monday.com board data into our system
 */

import { prisma } from '../config/database';
import { Prisma } from '@prisma/client';
import {
  MondayBoard,
  MondayItem,
  ImportConfig,
  ImportContext,
  ImportResult,
  ImportStats,
  EntityStats,
  DEFAULT_IMPORT_CONFIG,
} from './types';
import {
  transformBoard,
  transformGroup,
  transformColumn,
  transformItem,
  transformColumnValue,
  transformComment,
  transformAttachment,
  mapColumnType,
} from './transformers';

// ============================================================================
// MAIN IMPORT FUNCTION
// ============================================================================

export async function importMondayBoard(
  mondayBoard: MondayBoard,
  config: Partial<ImportConfig> & { workspaceId: string; creatorId: string }
): Promise<ImportResult> {
  const startTime = Date.now();
  
  // Merge with defaults
  const fullConfig: ImportConfig = {
    ...DEFAULT_IMPORT_CONFIG,
    ...config,
    source: 'json',
  } as ImportConfig;
  
  // Initialize context
  const ctx: ImportContext = {
    config: fullConfig,
    userMap: new Map(),
    mondayUserIdMap: fullConfig.mondayUserMap || new Map(),
    groupMap: new Map(),
    columnMap: new Map(),
    itemMap: new Map(),
    columnTypes: new Map(),
    columnSettings: new Map(),
    stats: createEmptyStats(),
    errors: [],
    warnings: [],
  };
  
  try {
    // Phase 1: Build user lookup map
    emitProgress(ctx, 'users', 0, 1, 'Building user lookup map');
    await buildUserMap(mondayBoard, ctx);
    emitProgress(ctx, 'users', 1, 1, 'User map ready');
    
    // Phase 2: Create/update board
    emitProgress(ctx, 'board', 0, 1, 'Creating board');
    await importBoard(mondayBoard, ctx);
    emitProgress(ctx, 'board', 1, 1, 'Board created');
    
    // Phase 3: Import columns
    const columns = mondayBoard.columns.filter(c => c.type !== 'name'); // Skip name column
    emitProgress(ctx, 'columns', 0, columns.length, 'Importing columns');
    await importColumns(columns, ctx);
    emitProgress(ctx, 'columns', columns.length, columns.length, 'Columns imported');
    
    // Phase 4: Import groups
    emitProgress(ctx, 'groups', 0, mondayBoard.groups.length, 'Importing groups');
    await importGroups(mondayBoard.groups, ctx);
    emitProgress(ctx, 'groups', mondayBoard.groups.length, mondayBoard.groups.length, 'Groups imported');
    
    // Phase 5: Import items
    const items = mondayBoard.items_page?.items || mondayBoard.items || [];
    emitProgress(ctx, 'items', 0, items.length, 'Importing items');
    await importItems(items, ctx);
    emitProgress(ctx, 'items', items.length, items.length, 'Items imported');
    
    // Phase 6: Import item values
    emitProgress(ctx, 'values', 0, items.length, 'Importing values');
    await importItemValues(items, ctx);
    emitProgress(ctx, 'values', items.length, items.length, 'Values imported');
    
    // Phase 7: Import subitems
    const subitems = items.flatMap(i => i.subitems || []);
    if (subitems.length > 0) {
      emitProgress(ctx, 'subitems', 0, subitems.length, 'Importing subitems');
      await importSubitems(items, ctx);
      emitProgress(ctx, 'subitems', subitems.length, subitems.length, 'Subitems imported');
    }
    
    // Phase 8: Import comments
    const updates = items.flatMap(i => i.updates || []);
    if (updates.length > 0) {
      emitProgress(ctx, 'comments', 0, updates.length, 'Importing comments');
      await importComments(items, ctx);
      emitProgress(ctx, 'comments', updates.length, updates.length, 'Comments imported');
    }
    
    // Phase 9: Import attachments (if not skipped)
    if (fullConfig.attachmentMode !== 'skip') {
      const assets = items.flatMap(i => i.assets || []);
      if (assets.length > 0) {
        emitProgress(ctx, 'attachments', 0, assets.length, 'Importing attachments');
        await importAttachments(items, ctx);
        emitProgress(ctx, 'attachments', assets.length, assets.length, 'Attachments imported');
      }
    }
    
    emitProgress(ctx, 'complete', 1, 1, 'Import complete');
    
    return {
      success: ctx.errors.length === 0,
      boardId: ctx.boardId,
      stats: ctx.stats,
      errors: ctx.errors,
      warnings: ctx.warnings,
      duration: Date.now() - startTime,
    };
    
  } catch (error) {
    ctx.errors.push({
      entity: 'board',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
    
    return {
      success: false,
      boardId: ctx.boardId,
      stats: ctx.stats,
      errors: ctx.errors,
      warnings: ctx.warnings,
      duration: Date.now() - startTime,
    };
  }
}

// ============================================================================
// IMPORT PHASES
// ============================================================================

async function buildUserMap(board: MondayBoard, ctx: ImportContext): Promise<void> {
  // Extract all email addresses from the board
  const emails = new Set<string>();
  
  const items = board.items_page?.items || board.items || [];
  for (const item of items) {
    // From column values
    for (const cv of item.column_values) {
      if (cv.text?.includes('@')) {
        cv.text.split(',').forEach(part => {
          const trimmed = part.trim();
          if (trimmed.includes('@')) emails.add(trimmed.toLowerCase());
        });
      }
    }
    
    // From updates/comments
    for (const update of item.updates || []) {
      if (update.creator?.email) {
        emails.add(update.creator.email.toLowerCase());
      }
    }
    
    // From assets
    for (const asset of item.assets || []) {
      if (asset.uploaded_by?.email) {
        emails.add(asset.uploaded_by.email.toLowerCase());
      }
    }
  }
  
  // Lookup existing users
  if (emails.size > 0) {
    const users = await prisma.user.findMany({
      where: { email: { in: Array.from(emails) } },
      select: { id: true, email: true },
    });
    
    for (const user of users) {
      ctx.userMap.set(user.email.toLowerCase(), user.id);
    }
  }
}

async function importBoard(mondayBoard: MondayBoard, ctx: ImportContext): Promise<void> {
  const boardData = transformBoard(
    mondayBoard,
    ctx.config.workspaceId,
    ctx.config.creatorId
  );
  
  // In dry-run mode, just simulate the stats
  if (ctx.config.dryRun) {
    ctx.stats.boards.created++;
    ctx.boardId = 'dry-run-board-id';
    return;
  }
  
  // Check for existing board by mondayId
  const existing = await prisma.board.findFirst({
    where: { 
      workspaceId: ctx.config.workspaceId,
      // Note: mondayId field needs to be added to schema
      // For now, check by name as fallback
      name: boardData.name,
      deletedAt: null,
    },
  });
  
  if (existing) {
    if (ctx.config.mode === 'create_only') {
      ctx.stats.boards.skipped++;
      ctx.boardId = existing.id;
      return;
    }
    
    if (ctx.config.conflictResolution === 'skip') {
      ctx.stats.boards.skipped++;
      ctx.boardId = existing.id;
      return;
    }
    
    // Update existing
    await prisma.board.update({
      where: { id: existing.id },
      data: {
        name: boardData.name,
        description: boardData.description,
        color: boardData.color,
      },
    });
    ctx.stats.boards.updated++;
    ctx.boardId = existing.id;
    
  } else {
    if (ctx.config.mode === 'update_only') {
      ctx.errors.push({
        entity: 'board',
        message: 'Board not found and mode is update_only',
        mondayId: mondayBoard.id,
      });
      return;
    }
    
    // Create new board
    const board = await prisma.board.create({
      data: {
        name: boardData.name,
        description: boardData.description,
        color: boardData.color,
        workspaceId: boardData.workspaceId,
        creatorId: boardData.creatorId,
      },
    });
    ctx.stats.boards.created++;
    ctx.boardId = board.id;
  }
}

async function importColumns(
  mondayColumns: MondayBoard['columns'],
  ctx: ImportContext
): Promise<void> {
  if (!ctx.boardId) return;
  
  let i = 0;
  for (const mondayColumn of mondayColumns) {
    if (!mondayColumn) { i++; continue; }
    
    try {
      const columnData = transformColumn(mondayColumn, ctx.boardId, i);
      
      // Store type and settings for value parsing later
      ctx.columnTypes.set(mondayColumn.id, columnData.type);
      ctx.columnSettings.set(mondayColumn.id, columnData.settings);
      
      // In dry-run mode, just count
      if (ctx.config.dryRun) {
        ctx.stats.columns.created++;
        ctx.columnMap.set(mondayColumn.id, `dry-run-column-${i}`);
        i++;
        continue;
      }
      
      // Check for existing column
      const existing = await prisma.column.findFirst({
        where: {
          boardId: ctx.boardId,
          title: columnData.title,
        },
      });
      
      if (existing) {
        if (ctx.config.conflictResolution !== 'skip') {
          await prisma.column.update({
            where: { id: existing.id },
            data: {
              type: columnData.type,
              position: columnData.position,
              width: columnData.width,
              settings: columnData.settings as Prisma.InputJsonValue,
            },
          });
          ctx.stats.columns.updated++;
        } else {
          ctx.stats.columns.skipped++;
        }
        ctx.columnMap.set(mondayColumn.id, existing.id);
        
      } else {
        const column = await prisma.column.create({
          data: {
            boardId: ctx.boardId,
            title: columnData.title,
            type: columnData.type,
            position: columnData.position,
            width: columnData.width,
            settings: columnData.settings as Prisma.InputJsonValue,
          },
        });
        ctx.stats.columns.created++;
        ctx.columnMap.set(mondayColumn.id, column.id);
      }
      
    } catch (error) {
      ctx.stats.columns.failed++;
      ctx.errors.push({
        entity: 'column',
        mondayId: mondayColumn.id,
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
    i++;
  }
}

async function importGroups(
  mondayGroups: MondayBoard['groups'],
  ctx: ImportContext
): Promise<void> {
  if (!ctx.boardId) return;
  
  let i = 0;
  for (const mondayGroup of mondayGroups) {
    if (!mondayGroup) { i++; continue; }
    
    try {
      const groupData = transformGroup(mondayGroup, ctx.boardId, i);
      
      // In dry-run mode, just count
      if (ctx.config.dryRun) {
        ctx.stats.groups.created++;
        ctx.groupMap.set(mondayGroup.id, `dry-run-group-${i}`);
        i++;
        continue;
      }
      
      // Check for existing group
      const existing = await prisma.itemGroup.findFirst({
        where: {
          boardId: ctx.boardId,
          name: groupData.name,
        },
      });
      
      if (existing) {
        if (ctx.config.conflictResolution !== 'skip') {
          await prisma.itemGroup.update({
            where: { id: existing.id },
            data: {
              color: groupData.color,
              position: groupData.position,
            },
          });
          ctx.stats.groups.updated++;
        } else {
          ctx.stats.groups.skipped++;
        }
        ctx.groupMap.set(mondayGroup.id, existing.id);
        
      } else {
        const group = await prisma.itemGroup.create({
          data: {
            boardId: ctx.boardId,
            name: groupData.name,
            color: groupData.color,
            position: groupData.position,
          },
        });
        ctx.stats.groups.created++;
        ctx.groupMap.set(mondayGroup.id, group.id);
      }
      
    } catch (error) {
      ctx.stats.groups.failed++;
      ctx.errors.push({
        entity: 'group',
        mondayId: mondayGroup.id,
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
    i++;
  }
}

async function importItems(
  mondayItems: MondayItem[],
  ctx: ImportContext
): Promise<void> {
  if (!ctx.boardId) return;
  
  // Group items by their group
  const itemsByGroup = new Map<string, MondayItem[]>();
  for (const item of mondayItems) {
    const groupId = item.group?.id || 'default';
    const existing = itemsByGroup.get(groupId) || [];
    existing.push(item);
    itemsByGroup.set(groupId, existing);
  }
  
  // In dry-run mode, just count items
  if (ctx.config.dryRun) {
    for (const [, items] of itemsByGroup) {
      ctx.stats.items.created += items.length;
      items.forEach((item, idx) => {
        ctx.itemMap.set(item.id, `dry-run-item-${idx}`);
      });
    }
    return;
  }
  
  // Import items maintaining position within groups
  for (const [, items] of itemsByGroup) {
    let i = 0;
    for (const mondayItem of items) {
      if (!mondayItem) { i++; continue; }
      
      try {
        const itemData = transformItem(mondayItem, ctx, i);
        if (!itemData) continue;
        
        // Check for existing item
        const existing = await prisma.item.findFirst({
          where: {
            boardId: ctx.boardId,
            name: itemData.name,
            groupId: itemData.groupId,
            parentId: null,
          },
        });
        
        if (existing) {
          if (ctx.config.conflictResolution !== 'skip') {
            await prisma.item.update({
              where: { id: existing.id },
              data: {
                name: itemData.name,
                position: itemData.position,
                groupId: itemData.groupId,
              },
            });
            ctx.stats.items.updated++;
          } else {
            ctx.stats.items.skipped++;
          }
          ctx.itemMap.set(mondayItem.id, existing.id);
          
        } else {
          const item = await prisma.item.create({
            data: {
              boardId: ctx.boardId,
              groupId: itemData.groupId,
              name: itemData.name,
              position: itemData.position,
              creatorId: itemData.creatorId,
            },
          });
          ctx.stats.items.created++;
          ctx.itemMap.set(mondayItem.id, item.id);
        }
        
      } catch (error) {
        ctx.stats.items.failed++;
        ctx.errors.push({
          entity: 'item',
          mondayId: mondayItem.id,
          message: error instanceof Error ? error.message : 'Unknown error',
        });
      }
      i++;
    }
  }
}

async function importItemValues(
  mondayItems: MondayItem[],
  ctx: ImportContext
): Promise<void> {
  // In dry-run mode, just count values
  if (ctx.config.dryRun) {
    for (const mondayItem of mondayItems) {
      ctx.stats.values.created += mondayItem.column_values.filter(cv => cv.text || cv.value).length;
    }
    return;
  }
  
  for (const mondayItem of mondayItems) {
    const itemId = ctx.itemMap.get(mondayItem.id);
    if (!itemId) continue;
    
    for (const cv of mondayItem.column_values) {
      // Skip empty values
      if (!cv.text && !cv.value) continue;
      
      try {
        const valueData = transformColumnValue(cv, ctx);
        if (!valueData) continue;
        
        // Upsert value
        await prisma.itemValue.upsert({
          where: {
            itemId_columnId: {
              itemId,
              columnId: valueData.columnId,
            },
          },
          create: {
            itemId,
            columnId: valueData.columnId,
            value: valueData.value as Prisma.InputJsonValue,
            textValue: valueData.textValue,
            numValue: valueData.numValue,
            dateValue: valueData.dateValue,
          },
          update: {
            value: valueData.value as Prisma.InputJsonValue,
            textValue: valueData.textValue,
            numValue: valueData.numValue,
            dateValue: valueData.dateValue,
          },
        });
        ctx.stats.values.created++;
        
      } catch (error) {
        ctx.stats.values.failed++;
        ctx.errors.push({
          entity: 'value',
          mondayId: `${mondayItem.id}:${cv.id}`,
          message: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
  }
}

async function importSubitems(
  mondayItems: MondayItem[],
  ctx: ImportContext
): Promise<void> {
  // In dry-run mode, just count subitems
  if (ctx.config.dryRun) {
    for (const mondayItem of mondayItems) {
      ctx.stats.subitems.created += (mondayItem.subitems?.length || 0);
    }
    return;
  }
  
  for (const mondayItem of mondayItems) {
    const parentId = ctx.itemMap.get(mondayItem.id);
    if (!parentId || !mondayItem.subitems) continue;
    
    // Get parent item to inherit board/group
    const parent = await prisma.item.findUnique({
      where: { id: parentId },
      select: { boardId: true, groupId: true },
    });
    if (!parent) continue;
    
    let i = 0;
    for (const subitem of mondayItem.subitems) {
      if (!subitem) { i++; continue; }
      
      try {
        // Check for existing subitem
        const existing = await prisma.item.findFirst({
          where: {
            boardId: parent.boardId,
            parentId,
            name: subitem.name,
          },
        });
        
        if (existing) {
          if (ctx.config.conflictResolution !== 'skip') {
            await prisma.item.update({
              where: { id: existing.id },
              data: { position: i },
            });
            ctx.stats.subitems.updated++;
          } else {
            ctx.stats.subitems.skipped++;
          }
          ctx.itemMap.set(subitem.id, existing.id);
          
        } else {
          const newSubitem = await prisma.item.create({
            data: {
              boardId: parent.boardId,
              groupId: parent.groupId,
              name: subitem.name,
              position: i,
              parentId,
              creatorId: ctx.config.creatorId,
            },
          });
          ctx.stats.subitems.created++;
          ctx.itemMap.set(subitem.id, newSubitem.id);
        }
        
        // Import subitem values
        for (const cv of subitem.column_values) {
          if (!cv.text && !cv.value) continue;
          
          const subitemId = ctx.itemMap.get(subitem.id);
          if (!subitemId) continue;
          
          const valueData = transformColumnValue(cv, ctx);
          if (!valueData) continue;
          
          await prisma.itemValue.upsert({
            where: {
              itemId_columnId: { itemId: subitemId, columnId: valueData.columnId },
            },
            create: {
              itemId: subitemId,
              columnId: valueData.columnId,
              value: valueData.value as Prisma.InputJsonValue,
              textValue: valueData.textValue,
              numValue: valueData.numValue,
              dateValue: valueData.dateValue,
            },
            update: {
              value: valueData.value as Prisma.InputJsonValue,
              textValue: valueData.textValue,
              numValue: valueData.numValue,
              dateValue: valueData.dateValue,
            },
          });
        }
        
      } catch (error) {
        ctx.stats.subitems.failed++;
        ctx.errors.push({
          entity: 'subitem',
          mondayId: subitem.id,
          message: error instanceof Error ? error.message : 'Unknown error',
        });
      }
      i++;
    }
  }
}

async function importComments(
  mondayItems: MondayItem[],
  ctx: ImportContext
): Promise<void> {
  // In dry-run mode, just count comments
  if (ctx.config.dryRun) {
    for (const mondayItem of mondayItems) {
      ctx.stats.comments.created += (mondayItem.updates?.length || 0);
    }
    return;
  }
  
  for (const mondayItem of mondayItems) {
    const itemId = ctx.itemMap.get(mondayItem.id);
    if (!itemId || !mondayItem.updates) continue;
    
    for (const update of mondayItem.updates) {
      try {
        const commentData = transformComment(update, itemId, ctx);
        
        // Check for existing comment (by content similarity is risky, skip for now)
        // Use raw SQL to include originalAuthorName/Email fields which may not be in Prisma types yet
        await prisma.$executeRaw`
          INSERT INTO comments (id, item_id, author_id, content, mentions, created_at, updated_at, original_author_name, original_author_email)
          VALUES (
            ${`cmt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`},
            ${itemId},
            ${commentData.authorId},
            ${commentData.content},
            ${JSON.stringify(commentData.mentions)}::jsonb,
            ${commentData.createdAt},
            NOW(),
            ${commentData.originalAuthorName},
            ${commentData.originalAuthorEmail}
          )
        `;
        ctx.stats.comments.created++;
        
      } catch (error) {
        ctx.stats.comments.failed++;
        ctx.errors.push({
          entity: 'comment',
          mondayId: update.id,
          message: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
  }
}

async function importAttachments(
  mondayItems: MondayItem[],
  ctx: ImportContext
): Promise<void> {
  // In dry-run mode, just count attachments
  if (ctx.config.dryRun) {
    for (const mondayItem of mondayItems) {
      ctx.stats.attachments.created += (mondayItem.assets?.length || 0);
    }
    return;
  }
  
  for (const mondayItem of mondayItems) {
    const itemId = ctx.itemMap.get(mondayItem.id);
    if (!itemId || !mondayItem.assets) continue;
    
    for (const asset of mondayItem.assets) {
      try {
        const attachmentData = transformAttachment(asset, itemId, ctx);
        
        // Create attachment
        await prisma.attachment.create({
          data: {
            itemId,
            uploaderId: attachmentData.uploaderId,
            fileName: attachmentData.fileName,
            url: attachmentData.url,
            fileSize: attachmentData.fileSize,
            mimeType: attachmentData.mimeType,
          },
        });
        ctx.stats.attachments.created++;
        
      } catch (error) {
        ctx.stats.attachments.failed++;
        ctx.errors.push({
          entity: 'attachment',
          mondayId: asset.id,
          message: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
  }
}

// ============================================================================
// HELPERS
// ============================================================================

function createEmptyStats(): ImportStats {
  const empty: EntityStats = { created: 0, updated: 0, skipped: 0, failed: 0 };
  return {
    boards: { ...empty },
    groups: { ...empty },
    columns: { ...empty },
    items: { ...empty },
    values: { ...empty },
    subitems: { ...empty },
    comments: { ...empty },
    attachments: { ...empty },
  };
}

function emitProgress(
  ctx: ImportContext,
  phase: string,
  current: number,
  total: number,
  message?: string
): void {
  ctx.config.onProgress?.({
    phase: phase as any,
    current,
    total,
    message,
  });
}

// ============================================================================
// EXPORTS
// ============================================================================

export { importMondayBoard as importBoard };
