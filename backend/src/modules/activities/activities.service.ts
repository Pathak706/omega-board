import { prisma } from '../../config/database.js';
import { AppError } from '../../utils/AppError.js';
import { parsePaginationParams, createPaginationMeta } from '../../utils/response.js';
import type { ActivityType, ActivityChannel } from '@prisma/client';

// ============================================================================
// LIST ACTIVITIES (paginated)
// ============================================================================

interface ListActivitiesFilters {
  type?: ActivityType;
  dateFrom?: string;
  dateTo?: string;
  contactId?: string;
  dealId?: string;
  isCompleted?: string;
  assignedToId?: string;
  page?: string;
  limit?: string;
}

const activityIncludes = {
  contact: { select: { id: true, firstName: true, lastName: true, email: true } },
  deal: { select: { id: true, name: true } },
  createdBy: { select: { id: true, firstName: true, lastName: true } },
  assignedTo: { select: { id: true, firstName: true, lastName: true } },
};

export async function listActivities(workspaceId: string, filters: ListActivitiesFilters) {
  const { page, limit, skip } = parsePaginationParams(filters as Record<string, unknown>);

  const where: any = {
    workspaceId,
    deletedAt: null,
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.contactId ? { contactId: filters.contactId } : {}),
    ...(filters.dealId ? { dealId: filters.dealId } : {}),
    ...(filters.assignedToId ? { assignedToId: filters.assignedToId } : {}),
  };

  if (filters.isCompleted !== undefined) {
    where.isCompleted = filters.isCompleted === 'true';
  }

  if (filters.dateFrom || filters.dateTo) {
    where.date = {};
    if (filters.dateFrom) where.date.gte = new Date(filters.dateFrom);
    if (filters.dateTo) where.date.lte = new Date(filters.dateTo);
  }

  const [activities, total] = await Promise.all([
    prisma.crmActivity.findMany({
      where,
      skip,
      take: limit,
      orderBy: { date: 'desc' },
      include: activityIncludes,
    }),
    prisma.crmActivity.count({ where }),
  ]);

  const pagination = createPaginationMeta(page, limit, total);
  return { activities, pagination };
}

// ============================================================================
// GET SCHEDULE (upcoming calls/meetings)
// ============================================================================

export async function getSchedule(workspaceId: string, userId?: string) {
  const where: any = {
    workspaceId,
    deletedAt: null,
    isCompleted: false,
    type: { in: ['CALL', 'MEETING'] },
    dueDate: { gte: new Date() },
  };

  if (userId) {
    where.OR = [
      { assignedToId: userId },
      { createdById: userId },
    ];
  }

  const activities = await prisma.crmActivity.findMany({
    where,
    orderBy: { dueDate: 'asc' },
    take: 50,
    include: activityIncludes,
  });

  return activities;
}

// ============================================================================
// GET DAILY LOG
// ============================================================================

export async function getDailyLog(workspaceId: string, dateStr: string) {
  const dayStart = new Date(dateStr);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dateStr);
  dayEnd.setHours(23, 59, 59, 999);

  const activities = await prisma.crmActivity.findMany({
    where: {
      workspaceId,
      deletedAt: null,
      date: { gte: dayStart, lte: dayEnd },
    },
    orderBy: { date: 'desc' },
    include: activityIncludes,
  });

  return activities;
}

// ============================================================================
// GET ACTIVITY METRICS
// ============================================================================

export async function getActivityMetrics(workspaceId: string) {
  const baseWhere = { workspaceId, deletedAt: null };

  const [byType, completed, pending, todayCount] = await Promise.all([
    prisma.crmActivity.groupBy({
      by: ['type'],
      where: baseWhere,
      _count: { id: true },
    }),
    prisma.crmActivity.count({
      where: { ...baseWhere, isCompleted: true },
    }),
    prisma.crmActivity.count({
      where: { ...baseWhere, isCompleted: false },
    }),
    prisma.crmActivity.count({
      where: {
        ...baseWhere,
        date: {
          gte: new Date(new Date().toISOString().split('T')[0]!),
          lte: new Date(new Date().toISOString().split('T')[0]! + 'T23:59:59.999Z'),
        },
      },
    }),
  ]);

  return {
    byType: byType.map((t) => ({ type: t.type, count: t._count.id })),
    completed,
    pending,
    todayCount,
  };
}

// ============================================================================
// CREATE ACTIVITY
// ============================================================================

export async function createActivity(
  workspaceId: string,
  userId: string,
  data: {
    type: ActivityType;
    subject: string;
    description?: string;
    date?: string;
    duration?: number;
    outcome?: string;
    contactId?: string;
    dealId?: string;
    assignedToId?: string;
    dueDate?: string;
    isCompleted?: boolean;
    channel?: ActivityChannel;
  }
) {
  const activity = await prisma.crmActivity.create({
    data: {
      workspaceId,
      createdById: userId,
      type: data.type,
      subject: data.subject,
      description: data.description,
      date: data.date ? new Date(data.date) : new Date(),
      duration: data.duration,
      outcome: data.outcome,
      contactId: data.contactId || undefined,
      dealId: data.dealId || undefined,
      assignedToId: data.assignedToId || userId,
      dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
      isCompleted: data.isCompleted ?? false,
      channel: data.channel,
    },
    include: activityIncludes,
  });

  return activity;
}

// ============================================================================
// GET ACTIVITY BY ID
// ============================================================================

export async function getActivityById(id: string) {
  const activity = await prisma.crmActivity.findFirst({
    where: { id, deletedAt: null },
    include: activityIncludes,
  });

  if (!activity) {
    throw new AppError('Activity not found', 404);
  }

  return activity;
}

// ============================================================================
// UPDATE ACTIVITY
// ============================================================================

export async function updateActivity(
  id: string,
  data: {
    type?: ActivityType;
    subject?: string;
    description?: string;
    date?: string;
    duration?: number;
    outcome?: string;
    contactId?: string;
    dealId?: string;
    assignedToId?: string;
    dueDate?: string;
    isCompleted?: boolean;
    channel?: ActivityChannel;
  }
) {
  const existing = await prisma.crmActivity.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Activity not found', 404);
  }

  const activity = await prisma.crmActivity.update({
    where: { id },
    data: {
      ...data,
      date: data.date ? new Date(data.date) : undefined,
      dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
    },
    include: activityIncludes,
  });

  return activity;
}

// ============================================================================
// TOGGLE COMPLETE
// ============================================================================

export async function toggleComplete(id: string) {
  const existing = await prisma.crmActivity.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Activity not found', 404);
  }

  const activity = await prisma.crmActivity.update({
    where: { id },
    data: { isCompleted: !existing.isCompleted },
    include: activityIncludes,
  });

  return activity;
}

// ============================================================================
// DELETE ACTIVITY (soft)
// ============================================================================

export async function deleteActivity(id: string) {
  const existing = await prisma.crmActivity.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Activity not found', 404);
  }

  await prisma.crmActivity.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}
