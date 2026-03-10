import type { Request, Response } from 'express';
import { prisma } from '../../config/database.js';
import { AppError } from '../../utils/AppError.js';
import { z } from 'zod';

const createWorkspaceSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
});

const updateWorkspaceSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional().nullable(),
});

const addMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(['ADMIN', 'EDITOR', 'VIEWER']).default('EDITOR'),
});

export async function getWorkspaces(req: Request, res: Response) {
  if (!req.user) throw new AppError('Not authenticated', 401);

  const workspaces = await prisma.workspace.findMany({
    where: {
      members: { some: { userId: req.user.userId } },
    },
    include: {
      members: {
        include: {
          user: {
            select: { id: true, firstName: true, lastName: true, avatarUrl: true },
          },
        },
      },
      _count: { select: { boards: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.status(200).json({
    status: 'success',
    data: { workspaces },
  });
}

export async function createWorkspace(req: Request, res: Response) {
  if (!req.user) throw new AppError('Not authenticated', 401);

  const data = createWorkspaceSchema.parse(req.body);

  const workspace = await prisma.workspace.create({
    data: {
      ...data,
      members: {
        create: { userId: req.user.userId, role: 'OWNER' },
      },
    },
    include: {
      members: {
        include: {
          user: {
            select: { id: true, firstName: true, lastName: true, avatarUrl: true },
          },
        },
      },
    },
  });

  res.status(201).json({
    status: 'success',
    data: { workspace },
  });
}

export async function getWorkspaceById(req: Request, res: Response) {
  if (!req.user) throw new AppError('Not authenticated', 401);

  const { id } = req.params;

  const workspace = await prisma.workspace.findFirst({
    where: {
      id,
      members: { some: { userId: req.user.userId } },
    },
    include: {
      members: {
        include: {
          user: {
            select: { id: true, email: true, firstName: true, lastName: true, avatarUrl: true },
          },
        },
      },
      boards: { where: { deletedAt: null }, orderBy: { createdAt: 'desc' } },
    },
  });

  if (!workspace) {
    throw new AppError('Workspace not found', 404);
  }

  res.status(200).json({
    status: 'success',
    data: { workspace },
  });
}

export async function updateWorkspace(req: Request, res: Response) {
  if (!req.user) throw new AppError('Not authenticated', 401);

  const { id } = req.params;
  const data = updateWorkspaceSchema.parse(req.body);

  const member = await prisma.workspaceMember.findFirst({
    where: { workspaceId: id, userId: req.user.userId, role: { in: ['OWNER', 'ADMIN'] } },
  });

  if (!member) {
    throw new AppError('Not authorized to update this workspace', 403);
  }

  const workspace = await prisma.workspace.update({
    where: { id },
    data,
  });

  res.status(200).json({
    status: 'success',
    data: { workspace },
  });
}

export async function deleteWorkspace(req: Request, res: Response) {
  if (!req.user) throw new AppError('Not authenticated', 401);

  const { id } = req.params;

  const member = await prisma.workspaceMember.findFirst({
    where: { workspaceId: id, userId: req.user.userId, role: 'OWNER' },
  });

  if (!member) {
    throw new AppError('Only workspace owner can delete', 403);
  }

  await prisma.workspace.delete({ where: { id } });

  res.status(204).send();
}

export async function addMember(req: Request, res: Response) {
  if (!req.user) throw new AppError('Not authenticated', 401);

  const { id } = req.params;
  const { email, role } = addMemberSchema.parse(req.body);

  const currentMember = await prisma.workspaceMember.findFirst({
    where: { workspaceId: id, userId: req.user.userId, role: { in: ['OWNER', 'ADMIN'] } },
  });

  if (!currentMember) {
    throw new AppError('Not authorized to add members', 403);
  }

  const userToAdd = await prisma.user.findUnique({ where: { email } });
  if (!userToAdd) {
    throw new AppError('User not found', 404);
  }

  const existingMember = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId: userToAdd.id, workspaceId: id! } },
  });

  if (existingMember) {
    throw new AppError('User is already a member', 409);
  }

  await prisma.workspaceMember.create({
    data: { userId: userToAdd.id, workspaceId: id!, role },
  });

  res.status(201).json({
    status: 'success',
    message: 'Member added successfully',
  });
}

export async function removeMember(req: Request, res: Response) {
  if (!req.user) throw new AppError('Not authenticated', 401);

  const { id, userId } = req.params;

  const currentMember = await prisma.workspaceMember.findFirst({
    where: { workspaceId: id, userId: req.user.userId, role: { in: ['OWNER', 'ADMIN'] } },
  });

  if (!currentMember) {
    throw new AppError('Not authorized to remove members', 403);
  }

  const memberToRemove = await prisma.workspaceMember.findFirst({
    where: { workspaceId: id, userId },
  });

  if (!memberToRemove) {
    throw new AppError('Member not found', 404);
  }

  if (memberToRemove.role === 'OWNER') {
    throw new AppError('Cannot remove workspace owner', 400);
  }

  await prisma.workspaceMember.delete({
    where: { id: memberToRemove.id },
  });

  res.status(204).send();
}
