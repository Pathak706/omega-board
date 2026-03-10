import { prisma } from '../../config/database';
import { CreateGroupInput, UpdateGroupInput } from '../../schemas';
import { AppError } from '../../utils/AppError';

async function verifyBoardAccess(boardId: string, userId: string, requireEdit = false) {
  const board = await prisma.board.findFirst({
    where: { id: boardId, deletedAt: null },
  });
  if (!board) {
    throw new AppError('Board not found', 404);
  }

  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: board.workspaceId } },
  });
  if (!member) {
    throw new AppError('Access denied', 403);
  }
  if (requireEdit && member.role === 'VIEWER') {
    throw new AppError('Viewers cannot modify groups', 403);
  }

  return { board, member };
}

export async function getGroupsByBoard(boardId: string, userId: string) {
  await verifyBoardAccess(boardId, userId);

  return prisma.itemGroup.findMany({
    where: { boardId, deletedAt: null },
    orderBy: { position: 'asc' },
    include: { _count: { select: { items: true } } },
  });
}

export async function createGroup(
  boardId: string,
  userId: string,
  data: CreateGroupInput
) {
  await verifyBoardAccess(boardId, userId, true);

  let position = data.position;
  if (position === undefined) {
    const maxPos = await prisma.itemGroup.aggregate({
      where: { boardId },
      _max: { position: true },
    });
    position = (maxPos._max.position ?? -1) + 1;
  }

  return prisma.itemGroup.create({
    data: {
      boardId,
      name: data.name,
      color: data.color,
      position,
    },
  });
}

export async function updateGroup(
  groupId: string,
  userId: string,
  data: UpdateGroupInput
) {
  const group = await prisma.itemGroup.findFirst({
    where: { id: groupId, deletedAt: null },
  });
  if (!group) {
    throw new AppError('Group not found', 404);
  }

  await verifyBoardAccess(group.boardId, userId, true);

  return prisma.itemGroup.update({
    where: { id: groupId },
    data,
  });
}

export async function deleteGroup(groupId: string, userId: string) {
  const group = await prisma.itemGroup.findFirst({
    where: { id: groupId, deletedAt: null },
  });
  if (!group) {
    throw new AppError('Group not found', 404);
  }

  await verifyBoardAccess(group.boardId, userId, true);

  // Check if group has items
  const itemCount = await prisma.item.count({
    where: { groupId, deletedAt: null },
  });
  if (itemCount > 0) {
    throw new AppError('Cannot delete group with items. Move or delete items first.', 400);
  }

  await prisma.itemGroup.update({
    where: { id: groupId },
    data: { deletedAt: new Date() },
  });
}

export async function reorderGroups(
  boardId: string,
  userId: string,
  groupIds: string[]
) {
  await verifyBoardAccess(boardId, userId, true);

  await prisma.$transaction(
    groupIds.map((id, index) =>
      prisma.itemGroup.update({
        where: { id },
        data: { position: index },
      })
    )
  );

  return prisma.itemGroup.findMany({
    where: { boardId, deletedAt: null },
    orderBy: { position: 'asc' },
  });
}
