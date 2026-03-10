import type { Request, Response } from 'express';
import { prisma } from '../../config/database.js';
import { AppError } from '../../utils/AppError.js';
import { z } from 'zod';

const updateUserSchema = z.object({
  firstName: z.string().min(1).max(50).optional(),
  lastName: z.string().min(1).max(50).optional(),
  avatarUrl: z.string().url().optional().nullable(),
});

export async function getUsers(_req: Request, res: Response) {
  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      avatarUrl: true,
      createdAt: true,
    },
    orderBy: { firstName: 'asc' },
  });

  res.status(200).json({
    status: 'success',
    data: { users },
  });
}

export async function getUserById(req: Request, res: Response) {
  const { id } = req.params;

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      avatarUrl: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw new AppError('User not found', 404);
  }

  res.status(200).json({
    status: 'success',
    data: { user },
  });
}

export async function updateCurrentUser(req: Request, res: Response) {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const data = updateUserSchema.parse(req.body);

  const user = await prisma.user.update({
    where: { id: req.user.userId },
    data,
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      avatarUrl: true,
      createdAt: true,
    },
  });

  res.status(200).json({
    status: 'success',
    data: { user },
  });
}

export async function searchUsers(req: Request, res: Response): Promise<void> {
  const query = (req.query.q as string) || '';
  
  if (query.length < 2) {
    res.status(200).json({
      status: 'success',
      data: [],
    });
    return;
  }

  const users = await prisma.user.findMany({
    where: {
      deletedAt: null,
      OR: [
        { firstName: { contains: query, mode: 'insensitive' } },
        { lastName: { contains: query, mode: 'insensitive' } },
        { email: { contains: query, mode: 'insensitive' } },
      ],
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      avatarUrl: true,
    },
    take: 20,
    orderBy: { firstName: 'asc' },
  });

  res.status(200).json({
    status: 'success',
    data: users,
  });
}
