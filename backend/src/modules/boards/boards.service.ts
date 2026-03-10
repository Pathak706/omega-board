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
