import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';
import { CreateBoardInput, UpdateBoardInput } from '../../schemas';
import { AppError } from '../../utils/AppError';

export async function getBoardsByWorkspace(workspaceId: string, userId: string) {
  // Verify user has access to workspace
  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId } },
  });
  if (!member) {
    throw new AppError('Not a member of this workspace', 403);
  }

  return prisma.board.findMany({
    where: { workspaceId, deletedAt: null },
    orderBy: { position: 'asc' },
    include: {
      _count: { select: { items: true, columns: true } },
    },
  });
}

export async function getBoardById(boardId: string, userId: string, options?: { includeItems?: boolean; itemLimit?: number }) {
  const includeItems = options?.includeItems ?? false;
  const itemLimit = options?.itemLimit ?? 100;

  const board = await prisma.board.findFirst({
    where: { id: boardId, deletedAt: null },
    include: {
      columns: { orderBy: { position: 'asc' } },
      groups: {
        where: { deletedAt: null },
        orderBy: { position: 'asc' },
        include: { _count: { select: { items: true } } },
      },
      // Only include items if explicitly requested (for small boards)
      ...(includeItems ? {
        items: {
          where: { deletedAt: null, parentId: null },
          orderBy: { position: 'asc' },
          take: itemLimit,
          include: {
            values: true,
            subitems: {
              where: { deletedAt: null },
              orderBy: { position: 'asc' },
              take: 50,
              include: { values: true },
            },
          },
        },
      } : {}),
      _count: { select: { items: true } },
    },
  });

  if (!board) {
    throw new AppError('Board not found', 404);
  }

  // Verify user has access
  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: board.workspaceId } },
  });
  if (!member) {
    throw new AppError('Access denied', 403);
  }

  return board;
}

export async function createBoard(
  workspaceId: string,
  userId: string,
  data: CreateBoardInput
) {
  // Verify user has access and can create boards
  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId } },
  });
  if (!member) {
    throw new AppError('Not a member of this workspace', 403);
  }
  if (member.role === 'VIEWER') {
    throw new AppError('Viewers cannot create boards', 403);
  }

  // Get max position
  const maxPos = await prisma.board.aggregate({
    where: { workspaceId },
    _max: { position: true },
  });

  const board = await prisma.board.create({
    data: {
      ...data,
      workspaceId,
      creatorId: userId,
      position: (maxPos._max.position ?? -1) + 1,
    },
    include: {
      columns: true,
      groups: true,
    },
  });

  // Create default group
  await prisma.itemGroup.create({
    data: {
      boardId: board.id,
      name: 'New Group',
      color: '#579bfc',
      position: 0,
    },
  });

  // Create default columns
  await prisma.column.createMany({
    data: [
      {
        boardId: board.id,
        title: 'Status',
        type: 'STATUS',
        position: 0,
        settings: {
          labels: [
            { id: 'status_1', label: 'Not Started', color: '#c4c4c4' },
            { id: 'status_2', label: 'Working on it', color: '#fdab3d' },
            { id: 'status_3', label: 'Done', color: '#00c875' },
          ],
        },
      },
      {
        boardId: board.id,
        title: 'Owner',
        type: 'PEOPLE',
        position: 1,
        settings: { allowMultiple: true },
      },
      {
        boardId: board.id,
        title: 'Due Date',
        type: 'DATE',
        position: 2,
        settings: {},
      },
    ],
  });

  return getBoardById(board.id, userId);
}

export async function updateBoard(
  boardId: string,
  userId: string,
  data: UpdateBoardInput
) {
  const board = await prisma.board.findFirst({
    where: { id: boardId, deletedAt: null },
  });
  if (!board) {
    throw new AppError('Board not found', 404);
  }

  // Verify user has access
  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: board.workspaceId } },
  });
  if (!member) {
    throw new AppError('Access denied', 403);
  }
  if (member.role === 'VIEWER') {
    throw new AppError('Viewers cannot update boards', 403);
  }

  return prisma.board.update({
    where: { id: boardId },
    data,
    include: {
      columns: { orderBy: { position: 'asc' } },
      groups: { where: { deletedAt: null }, orderBy: { position: 'asc' } },
    },
  });
}

export async function deleteBoard(boardId: string, userId: string) {
  const board = await prisma.board.findFirst({
    where: { id: boardId, deletedAt: null },
  });
  if (!board) {
    throw new AppError('Board not found', 404);
  }

  // Verify user has access
  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: board.workspaceId } },
  });
  if (!member) {
    throw new AppError('Access denied', 403);
  }
  if (member.role !== 'OWNER' && member.role !== 'ADMIN') {
    throw new AppError('Only owners and admins can delete boards', 403);
  }

  // Soft delete
  await prisma.board.update({
    where: { id: boardId },
    data: { deletedAt: new Date() },
  });
}

export async function duplicateBoard(boardId: string, userId: string, newName?: string) {
  const original = await getBoardById(boardId, userId);

  // Create new board
  const newBoard = await prisma.board.create({
    data: {
      name: newName || `${original.name} (Copy)`,
      description: original.description,
      color: original.color,
      icon: original.icon,
      workspaceId: original.workspaceId,
      creatorId: userId,
      position: original.position + 1,
    },
  });

  // Copy columns
  const columnMapping = new Map<string, string>();
  for (const col of original.columns) {
    const newCol = await prisma.column.create({
      data: {
        boardId: newBoard.id,
        title: col.title,
        type: col.type,
        position: col.position,
        width: col.width,
        isRequired: col.isRequired,
        settings: col.settings as object,
      },
    });
    columnMapping.set(col.id, newCol.id);
  }

  // Copy groups
  for (const group of original.groups) {
    await prisma.itemGroup.create({
      data: {
        boardId: newBoard.id,
        name: group.name,
        color: group.color,
        position: group.position,
      },
    });
  }

  return getBoardById(newBoard.id, userId);
}

export async function syncSubitemsForBoard(boardId: string, userId: string) {
  // Verify access
  const parentBoard = await prisma.board.findUnique({
    where: { id: boardId },
    include: { columns: true },
  });

  if (!parentBoard) {
    throw new AppError('Board not found', 404);
  }

  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: parentBoard.workspaceId } },
  });
  if (!member) {
    throw new AppError('Access denied', 403);
  }

  // Find corresponding subitem board
  const subitemBoard = await prisma.board.findFirst({
    where: {
      name: { contains: `Subitems of ${parentBoard.name}` },
      deletedAt: null,
    },
    include: { columns: { orderBy: { position: 'asc' } } },
  });

  const stats = {
    columnsCreated: 0,
    columnsMapped: 0,
    itemsMatched: 0,
    valuesMigrated: 0,
  };

  if (!subitemBoard) {
    return { message: 'No subitem board found', stats };
  }

  // Get existing column titles on parent board
  const existingTitles = new Set(parentBoard.columns.map(c => c.title.toLowerCase()));

  // Create subitem columns on parent board
  const columnsToCreate = subitemBoard.columns.filter(c =>
    !existingTitles.has(c.title.toLowerCase()) && c.type !== 'MIRROR'
  );

  const maxPos = Math.max(...parentBoard.columns.map(c => c.position), 0);
  const columnMapping = new Map<string, string>();

  for (let i = 0; i < columnsToCreate.length; i++) {
    const col = columnsToCreate[i]!;
    const newCol = await prisma.column.create({
      data: {
        boardId: parentBoard.id,
        title: col.title,
        type: col.type,
        position: maxPos + i + 1,
        settings: col.settings || {},
      },
    });
    columnMapping.set(col.id, newCol.id);
    stats.columnsCreated++;
  }

  // Map existing columns by title
  for (const col of subitemBoard.columns) {
    if (!columnMapping.has(col.id)) {
      const existingCol = parentBoard.columns.find(
        c => c.title.toLowerCase() === col.title.toLowerCase()
      );
      if (existingCol) {
        columnMapping.set(col.id, existingCol.id);
        stats.columnsMapped++;
      }
    }
  }

  // Get items from subitem board
  const subitemBoardItems = await prisma.item.findMany({
    where: { boardId: subitemBoard.id, deletedAt: null },
    include: { values: true },
  });

  // Get subitems from parent board
  const parentSubitems = await prisma.item.findMany({
    where: { boardId: parentBoard.id, parentId: { not: null }, deletedAt: null },
  });

  // Name lookup
  const parentSubitemsByName = new Map<string, typeof parentSubitems>();
  for (const sub of parentSubitems) {
    const key = sub.name.toLowerCase().trim();
    if (!parentSubitemsByName.has(key)) {
      parentSubitemsByName.set(key, []);
    }
    parentSubitemsByName.get(key)!.push(sub);
  }

  // Migrate values
  for (const sbItem of subitemBoardItems) {
    const key = sbItem.name.toLowerCase().trim();
    const matches = parentSubitemsByName.get(key) || [];

    if (matches.length === 0) continue;
    stats.itemsMatched++;

    for (const targetSubitem of matches) {
      for (const val of sbItem.values) {
        const newColumnId = columnMapping.get(val.columnId);
        if (!newColumnId) continue;

        await prisma.itemValue.upsert({
          where: {
            itemId_columnId: { itemId: targetSubitem.id, columnId: newColumnId },
          },
          create: {
            itemId: targetSubitem.id,
            columnId: newColumnId,
            value: val.value as Prisma.InputJsonValue,
            textValue: val.textValue,
            numValue: val.numValue,
            dateValue: val.dateValue,
          },
          update: {
            value: val.value as Prisma.InputJsonValue,
            textValue: val.textValue,
            numValue: val.numValue,
            dateValue: val.dateValue,
          },
        });
        stats.valuesMigrated++;
      }
    }
  }

  return {
    message: 'Subitem sync completed',
    subitemBoard: subitemBoard.name,
    stats,
  };
}

export async function copyBoardToWorkspace(
  sourceBoardId: string,
  targetWorkspaceId: string,
  userId: string,
  newName?: string
) {
  // Get source board with all data
  const sourceBoard = await prisma.board.findFirst({
    where: { id: sourceBoardId, deletedAt: null },
    include: {
      columns: { orderBy: { position: 'asc' } },
      groups: {
        where: { deletedAt: null },
        orderBy: { position: 'asc' },
      },
      items: {
        where: { deletedAt: null, parentId: null },
        orderBy: { position: 'asc' },
        include: {
          values: true,
          subitems: {
            where: { deletedAt: null },
            orderBy: { position: 'asc' },
            include: { values: true },
          },
        },
      },
    },
  });

  if (!sourceBoard) {
    throw new AppError('Source board not found', 404);
  }

  // Verify user has access to source board
  const sourceMember = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: sourceBoard.workspaceId } },
  });
  if (!sourceMember) {
    throw new AppError('Access denied to source board', 403);
  }

  // Verify user has access to target workspace and can create boards
  const targetMember = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: targetWorkspaceId } },
  });
  if (!targetMember) {
    throw new AppError('Access denied to target workspace', 403);
  }
  if (targetMember.role === 'VIEWER') {
    throw new AppError('Viewers cannot create boards', 403);
  }

  // Get next position in target workspace
  const lastBoard = await prisma.board.findFirst({
    where: { workspaceId: targetWorkspaceId, deletedAt: null },
    orderBy: { position: 'desc' },
  });
  const nextPosition = (lastBoard?.position ?? 0) + 1;

  // Create new board with transaction (increased timeout for large boards)
  const newBoard = await prisma.$transaction(async (tx) => {
    // Create board
    const board = await tx.board.create({
      data: {
        name: newName || `${sourceBoard.name} (Copy)`,
        description: sourceBoard.description,
        color: sourceBoard.color,
        workspaceId: targetWorkspaceId,
        creatorId: userId,
        position: nextPosition,
      },
    });

    // Map old column IDs to new column IDs
    const columnIdMap = new Map<string, string>();

    // Copy columns
    for (const col of sourceBoard.columns) {
      const newCol = await tx.column.create({
        data: {
          boardId: board.id,
          title: col.title,
          type: col.type,
          position: col.position,
          settings: col.settings ?? Prisma.JsonNull,
        },
      });
      columnIdMap.set(col.id, newCol.id);
    }

    // Map old group IDs to new group IDs
    const groupIdMap = new Map<string, string>();

    // Copy groups
    for (const grp of sourceBoard.groups) {
      const newGrp = await tx.itemGroup.create({
        data: {
          boardId: board.id,
          name: grp.name,
          color: grp.color,
          position: grp.position,
        },
      });
      groupIdMap.set(grp.id, newGrp.id);
    }

    // Map old item IDs to new item IDs
    const itemIdMap = new Map<string, string>();

    // Copy items
    for (const item of sourceBoard.items) {
      const newGroupId = groupIdMap.get(item.groupId);
      if (!newGroupId) continue;

      const newItem = await tx.item.create({
        data: {
          boardId: board.id,
          groupId: newGroupId,
          creatorId: userId,
          name: item.name,
          position: item.position,
        },
      });
      itemIdMap.set(item.id, newItem.id);

      // Copy item values
      for (const val of item.values) {
        const newColId = columnIdMap.get(val.columnId);
        if (!newColId) continue;

        await tx.itemValue.create({
          data: {
            itemId: newItem.id,
            columnId: newColId,
            textValue: val.textValue,
            numValue: val.numValue,
            dateValue: val.dateValue,
            value: val.value ?? Prisma.JsonNull,
          },
        });
      }

      // Copy subitems
      for (const subitem of item.subitems || []) {
        const newSubitem = await tx.item.create({
          data: {
            boardId: board.id,
            groupId: newGroupId,
            parentId: newItem.id,
            creatorId: userId,
            name: subitem.name,
            position: subitem.position,
          },
        });

        // Copy subitem values
        for (const val of subitem.values || []) {
          const newColId = columnIdMap.get(val.columnId);
          if (!newColId) continue;

          await tx.itemValue.create({
            data: {
              itemId: newSubitem.id,
              columnId: newColId,
              textValue: val.textValue,
              numValue: val.numValue,
              dateValue: val.dateValue,
              value: val.value ?? Prisma.JsonNull,
            },
          });
        }
      }
    }

    return board;
  }, { timeout: 60000 }); // 60 second timeout for large boards

  return newBoard;
}

export async function searchBoards(query: string, userId: string) {
  // Get all workspaces the user is a member of
  const memberships = await prisma.workspaceMember.findMany({
    where: { userId },
    select: { workspaceId: true },
  });
  const workspaceIds = memberships.map(m => m.workspaceId);

  if (workspaceIds.length === 0) {
    return [];
  }

  // Search boards in user's workspaces
  const boards = await prisma.board.findMany({
    where: {
      workspaceId: { in: workspaceIds },
      deletedAt: null,
      ...(query ? {
        OR: [
          { name: { contains: query, mode: 'insensitive' } },
          { description: { contains: query, mode: 'insensitive' } },
        ],
      } : {}),
    },
    include: {
      workspace: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: { name: 'asc' },
    take: 50, // Limit results
  });

  return boards;
}

// ============================================================================
// BOARD TEMPLATES
// ============================================================================

export async function getTemplates(workspaceId: string, userId: string) {
  // Verify workspace access
  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId } },
  });
  if (!member) throw new AppError('Access denied', 403);

  return prisma.board.findMany({
    where: { workspaceId, isTemplate: true, deletedAt: null },
    include: {
      columns: { where: { deletedAt: null }, orderBy: { position: 'asc' } },
      groups: { where: { deletedAt: null }, orderBy: { position: 'asc' } },
      _count: { select: { items: true } },
    },
    orderBy: { name: 'asc' },
  });
}

export async function saveAsTemplate(boardId: string, userId: string, templateName?: string) {
  const board = await getBoardById(boardId, userId);

  // Mark the board as a template (or create a copy as template)
  const template = await prisma.board.create({
    data: {
      name: templateName || `${board.name} (Template)`,
      description: board.description,
      color: board.color,
      icon: board.icon,
      workspaceId: board.workspaceId,
      creatorId: userId,
      isTemplate: true,
      position: 0,
    },
  });

  // Copy columns
  for (const col of board.columns) {
    await prisma.column.create({
      data: {
        boardId: template.id,
        title: col.title,
        type: col.type,
        position: col.position,
        width: col.width,
        isRequired: col.isRequired,
        settings: col.settings as object,
      },
    });
  }

  // Copy groups (structure only, no items)
  for (const group of board.groups) {
    await prisma.itemGroup.create({
      data: {
        boardId: template.id,
        name: group.name,
        color: group.color,
        position: group.position,
      },
    });
  }

  return getBoardById(template.id, userId);
}

export async function createFromTemplate(
  templateId: string,
  workspaceId: string,
  userId: string,
  boardName: string
) {
  const template = await prisma.board.findFirst({
    where: { id: templateId, isTemplate: true, deletedAt: null },
    include: {
      columns: { where: { deletedAt: null }, orderBy: { position: 'asc' } },
      groups: { where: { deletedAt: null }, orderBy: { position: 'asc' } },
    },
  });
  if (!template) throw new AppError('Template not found', 404);

  // Verify target workspace access
  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId } },
  });
  if (!member || member.role === 'VIEWER') throw new AppError('Insufficient permissions', 403);

  // Create new board from template
  const newBoard = await prisma.board.create({
    data: {
      name: boardName,
      description: template.description,
      color: template.color,
      icon: template.icon,
      workspaceId,
      creatorId: userId,
      position: 0,
    },
  });

  // Copy columns
  for (const col of template.columns) {
    await prisma.column.create({
      data: {
        boardId: newBoard.id,
        title: col.title,
        type: col.type,
        position: col.position,
        width: col.width,
        isRequired: col.isRequired,
        settings: col.settings as object,
      },
    });
  }

  // Copy groups
  for (const group of template.groups) {
    await prisma.itemGroup.create({
      data: {
        boardId: newBoard.id,
        name: group.name,
        color: group.color,
        position: group.position,
      },
    });
  }

  return getBoardById(newBoard.id, userId);
}

export async function deleteTemplate(templateId: string, userId: string) {
  const template = await prisma.board.findFirst({
    where: { id: templateId, isTemplate: true, deletedAt: null },
  });
  if (!template) throw new AppError('Template not found', 404);

  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: template.workspaceId } },
  });
  if (!member || !['OWNER', 'ADMIN'].includes(member.role)) {
    throw new AppError('Insufficient permissions', 403);
  }

  await prisma.board.update({
    where: { id: templateId },
    data: { deletedAt: new Date() },
  });
}

// Built-in templates for operations, funnels, and team coordination
export const BUILT_IN_TEMPLATES = [
  {
    name: 'Sales Pipeline',
    description: 'Track leads through your sales funnel from first contact to close',
    color: '#00c875',
    groups: ['New Leads', 'Qualified', 'Proposal Sent', 'Negotiation', 'Closed Won', 'Closed Lost'],
    columns: [
      { title: 'Owner', type: 'PEOPLE' as const },
      { title: 'Stage', type: 'STATUS' as const, settings: { labels: [
        { id: 's1', label: 'New', color: '#c4c4c4' },
        { id: 's2', label: 'Qualified', color: '#579bfc' },
        { id: 's3', label: 'Proposal', color: '#fdab3d' },
        { id: 's4', label: 'Negotiation', color: '#a25ddc' },
        { id: 's5', label: 'Won', color: '#00c875' },
        { id: 's6', label: 'Lost', color: '#e2445c' },
      ]}},
      { title: 'Deal Value', type: 'NUMBER' as const },
      { title: 'Company', type: 'TEXT' as const },
      { title: 'Contact Email', type: 'EMAIL' as const },
      { title: 'Expected Close', type: 'DATE' as const },
      { title: 'Priority', type: 'PRIORITY' as const, settings: { labels: [
        { id: 'p1', label: 'Hot', color: '#e2445c' },
        { id: 'p2', label: 'Warm', color: '#fdab3d' },
        { id: 'p3', label: 'Cold', color: '#579bfc' },
      ]}},
      { title: 'Source', type: 'DROPDOWN' as const, settings: { options: [
        { id: 'o1', label: 'Referral' },
        { id: 'o2', label: 'Website' },
        { id: 'o3', label: 'Cold Outreach' },
        { id: 'o4', label: 'Event' },
        { id: 'o5', label: 'Social Media' },
      ]}},
      { title: 'Notes', type: 'LONG_TEXT' as const },
    ],
  },
  {
    name: 'Project Tracker',
    description: 'Plan and track project deliverables, deadlines, and team assignments',
    color: '#579bfc',
    groups: ['Backlog', 'In Progress', 'Review', 'Done'],
    columns: [
      { title: 'Assignee', type: 'PEOPLE' as const },
      { title: 'Status', type: 'STATUS' as const, settings: { labels: [
        { id: 's1', label: 'To Do', color: '#c4c4c4' },
        { id: 's2', label: 'Working', color: '#fdab3d' },
        { id: 's3', label: 'Review', color: '#579bfc' },
        { id: 's4', label: 'Done', color: '#00c875' },
        { id: 's5', label: 'Blocked', color: '#e2445c' },
      ]}},
      { title: 'Timeline', type: 'TIMELINE' as const },
      { title: 'Priority', type: 'PRIORITY' as const, settings: { labels: [
        { id: 'p1', label: 'Critical', color: '#e2445c' },
        { id: 'p2', label: 'High', color: '#fdab3d' },
        { id: 'p3', label: 'Medium', color: '#579bfc' },
        { id: 'p4', label: 'Low', color: '#c4c4c4' },
      ]}},
      { title: 'Effort (hrs)', type: 'NUMBER' as const },
      { title: 'Time Tracked', type: 'TIME_TRACKING' as const },
      { title: 'Tags', type: 'TAGS' as const },
    ],
  },
  {
    name: 'Marketing Funnel',
    description: 'Plan campaigns, track content, and measure marketing activities',
    color: '#a25ddc',
    groups: ['Ideas', 'Planned', 'In Production', 'Published', 'Measuring'],
    columns: [
      { title: 'Owner', type: 'PEOPLE' as const },
      { title: 'Status', type: 'STATUS' as const, settings: { labels: [
        { id: 's1', label: 'Idea', color: '#c4c4c4' },
        { id: 's2', label: 'Approved', color: '#579bfc' },
        { id: 's3', label: 'In Progress', color: '#fdab3d' },
        { id: 's4', label: 'Live', color: '#00c875' },
      ]}},
      { title: 'Channel', type: 'DROPDOWN' as const, settings: { options: [
        { id: 'o1', label: 'Email' },
        { id: 'o2', label: 'Social Media' },
        { id: 'o3', label: 'Blog/SEO' },
        { id: 'o4', label: 'Paid Ads' },
        { id: 'o5', label: 'Webinar' },
        { id: 'o6', label: 'Events' },
      ]}},
      { title: 'Publish Date', type: 'DATE' as const },
      { title: 'Budget', type: 'NUMBER' as const },
      { title: 'Campaign Link', type: 'URL' as const },
      { title: 'Brief', type: 'LONG_TEXT' as const },
    ],
  },
  {
    name: 'Sprint Board',
    description: 'Agile sprint planning with story points and velocity tracking',
    color: '#ff642e',
    groups: ['Sprint Backlog', 'In Dev', 'Code Review', 'QA', 'Done'],
    columns: [
      { title: 'Assignee', type: 'PEOPLE' as const },
      { title: 'Status', type: 'STATUS' as const, settings: { labels: [
        { id: 's1', label: 'To Do', color: '#c4c4c4' },
        { id: 's2', label: 'In Dev', color: '#fdab3d' },
        { id: 's3', label: 'Review', color: '#579bfc' },
        { id: 's4', label: 'QA', color: '#a25ddc' },
        { id: 's5', label: 'Done', color: '#00c875' },
      ]}},
      { title: 'Story Points', type: 'NUMBER' as const },
      { title: 'Type', type: 'DROPDOWN' as const, settings: { options: [
        { id: 'o1', label: 'Feature' },
        { id: 'o2', label: 'Bug' },
        { id: 'o3', label: 'Chore' },
        { id: 'o4', label: 'Spike' },
      ]}},
      { title: 'Priority', type: 'PRIORITY' as const, settings: { labels: [
        { id: 'p1', label: 'Critical', color: '#e2445c' },
        { id: 'p2', label: 'High', color: '#fdab3d' },
        { id: 'p3', label: 'Medium', color: '#579bfc' },
        { id: 'p4', label: 'Low', color: '#c4c4c4' },
      ]}},
      { title: 'Time Tracked', type: 'TIME_TRACKING' as const },
      { title: 'Due Date', type: 'DATE' as const },
    ],
  },
  {
    name: 'Client Onboarding',
    description: 'Standardized checklist for onboarding new clients or customers',
    color: '#037f4c',
    groups: ['Welcome & Setup', 'Discovery & Audit', 'Kickoff', 'Ongoing Support'],
    columns: [
      { title: 'Owner', type: 'PEOPLE' as const },
      { title: 'Status', type: 'STATUS' as const, settings: { labels: [
        { id: 's1', label: 'Not Started', color: '#c4c4c4' },
        { id: 's2', label: 'In Progress', color: '#fdab3d' },
        { id: 's3', label: 'Done', color: '#00c875' },
        { id: 's4', label: 'Blocked', color: '#e2445c' },
      ]}},
      { title: 'Due Date', type: 'DATE' as const },
      { title: 'Priority', type: 'PRIORITY' as const, settings: { labels: [
        { id: 'p1', label: 'Critical', color: '#e2445c' },
        { id: 'p2', label: 'High', color: '#fdab3d' },
        { id: 'p3', label: 'Medium', color: '#579bfc' },
        { id: 'p4', label: 'Low', color: '#c4c4c4' },
      ]}},
      { title: 'Completed', type: 'CHECKBOX' as const },
      { title: 'Notes', type: 'LONG_TEXT' as const },
    ],
  },
  {
    name: 'HR Onboarding',
    description: 'Employee onboarding checklist from offer to first 90 days',
    color: '#9cd326',
    groups: ['Pre-joining', 'Day 1', 'Week 1', 'Month 1', '90-Day Review'],
    columns: [
      { title: 'Responsible', type: 'PEOPLE' as const },
      { title: 'Status', type: 'STATUS' as const, settings: { labels: [
        { id: 's1', label: 'Pending', color: '#c4c4c4' },
        { id: 's2', label: 'In Progress', color: '#fdab3d' },
        { id: 's3', label: 'Complete', color: '#00c875' },
      ]}},
      { title: 'Due Date', type: 'DATE' as const },
      { title: 'Department', type: 'DROPDOWN' as const, settings: { options: [
        { id: 'o1', label: 'HR' },
        { id: 'o2', label: 'IT' },
        { id: 'o3', label: 'Manager' },
        { id: 'o4', label: 'Admin' },
      ]}},
      { title: 'Completed', type: 'CHECKBOX' as const },
      { title: 'Notes', type: 'LONG_TEXT' as const },
    ],
  },
  {
    name: 'Content Calendar',
    description: 'Plan and schedule content across all channels',
    color: '#ff158a',
    groups: ['This Week', 'Next Week', 'This Month', 'Ideas Backlog'],
    columns: [
      { title: 'Author', type: 'PEOPLE' as const },
      { title: 'Status', type: 'STATUS' as const, settings: { labels: [
        { id: 's1', label: 'Draft', color: '#c4c4c4' },
        { id: 's2', label: 'In Review', color: '#fdab3d' },
        { id: 's3', label: 'Approved', color: '#579bfc' },
        { id: 's4', label: 'Published', color: '#00c875' },
      ]}},
      { title: 'Publish Date', type: 'DATE' as const },
      { title: 'Platform', type: 'TAGS' as const, settings: { options: [
        { id: 'o1', label: 'Blog' },
        { id: 'o2', label: 'LinkedIn' },
        { id: 'o3', label: 'Twitter' },
        { id: 'o4', label: 'Newsletter' },
        { id: 'o5', label: 'YouTube' },
      ]}},
      { title: 'Content Link', type: 'URL' as const },
      { title: 'Brief', type: 'LONG_TEXT' as const },
    ],
  },
  {
    name: 'Weekly Operations',
    description: 'Track recurring operational tasks and team accountability',
    color: '#66ccff',
    groups: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    columns: [
      { title: 'Owner', type: 'PEOPLE' as const },
      { title: 'Status', type: 'STATUS' as const, settings: { labels: [
        { id: 's1', label: 'To Do', color: '#c4c4c4' },
        { id: 's2', label: 'Done', color: '#00c875' },
        { id: 's3', label: 'Skipped', color: '#fdab3d' },
      ]}},
      { title: 'Time', type: 'TIME_TRACKING' as const },
      { title: 'Category', type: 'DROPDOWN' as const, settings: { options: [
        { id: 'o1', label: 'Admin' },
        { id: 'o2', label: 'Client Work' },
        { id: 'o3', label: 'Internal' },
        { id: 'o4', label: 'Reporting' },
      ]}},
      { title: 'Recurring', type: 'CHECKBOX' as const },
      { title: 'Notes', type: 'LONG_TEXT' as const },
    ],
  },
];
