import { prisma } from '../../config/database.js';
import { Prisma } from '@prisma/client';

export interface AuditLogFilters {
  userId?: string;
  action?: string;
  entity?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
  page?: number;
  limit?: number;
}

// Get all audit logs with filters and pagination
export async function getAuditLogs(filters: AuditLogFilters = {}) {
  const {
    userId,
    action,
    entity,
    startDate,
    endDate,
    search,
    page = 1,
    limit = 50,
  } = filters;

  const where: Prisma.ActivityLogWhereInput = {};

  if (userId) {
    where.userId = userId;
  }

  if (action) {
    where.action = action;
  }

  if (entity) {
    where.entity = entity;
  }

  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) {
      where.createdAt.gte = new Date(startDate);
    }
    if (endDate) {
      where.createdAt.lte = new Date(endDate);
    }
  }

  if (search) {
    where.OR = [
      { action: { contains: search, mode: 'insensitive' } },
      { entity: { contains: search, mode: 'insensitive' } },
      { user: { is: { firstName: { contains: search, mode: 'insensitive' } } } },
      { user: { is: { lastName: { contains: search, mode: 'insensitive' } } } },
      { user: { is: { email: { contains: search, mode: 'insensitive' } } } },
    ];
  }

  const skip = (page - 1) * limit;

  const [logs, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            avatarUrl: true,
          },
        },
        board: {
          select: {
            id: true,
            name: true,
          },
        },
        item: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.activityLog.count({ where }),
  ]);

  return {
    logs,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// Get unique action types for filter dropdown
export async function getActionTypes() {
  const actions = await prisma.activityLog.findMany({
    select: { action: true },
    distinct: ['action'],
    orderBy: { action: 'asc' },
  });
  return actions.map((a: { action: string }) => a.action);
}

// Get unique entity types for filter dropdown
export async function getEntityTypes() {
  const entities = await prisma.activityLog.findMany({
    select: { entity: true },
    distinct: ['entity'],
    orderBy: { entity: 'asc' },
  });
  return entities.map((e: { entity: string }) => e.entity);
}

// Get all users for filter dropdown
export async function getAuditUsers() {
  return prisma.user.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      avatarUrl: true,
    },
    orderBy: { firstName: 'asc' },
  });
}

// Create audit log entry (used by other services)
export async function createAuditLog(data: {
  boardId: string;
  itemId?: string;
  userId: string;
  action: string;
  entity: string;
  changes?: Record<string, unknown>;
}) {
  return prisma.activityLog.create({
    data: {
      boardId: data.boardId,
      itemId: data.itemId,
      userId: data.userId,
      action: data.action,
      entity: data.entity,
      changes: (data.changes || {}) as Prisma.InputJsonValue,
    },
  });
}

// Get audit log stats
export async function getAuditStats() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);

  const [totalLogs, todayLogs, weekLogs, topUsers] = await Promise.all([
    prisma.activityLog.count(),
    prisma.activityLog.count({ where: { createdAt: { gte: today } } }),
    prisma.activityLog.count({ where: { createdAt: { gte: weekAgo } } }),
    prisma.activityLog.groupBy({
      by: ['userId'],
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 5,
    }),
  ]);

  return {
    totalLogs,
    todayLogs,
    weekLogs,
    topUsers,
  };
}
