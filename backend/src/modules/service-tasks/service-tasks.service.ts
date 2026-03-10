import { prisma } from '../../config/database.js';
import { AppError } from '../../utils/AppError.js';
import { parsePaginationParams, createPaginationMeta } from '../../utils/response.js';
import type { ServiceTaskType, ServiceTaskStatus, Priority, RecurrenceFrequency } from '@prisma/client';

// ============================================================================
// TYPES
// ============================================================================

interface ListServiceTasksFilters {
  contactId?: string;
  type?: string;
  status?: string;
  priority?: string;
  assignedToId?: string;
  dueDateFrom?: string;
  dueDateTo?: string;
  page?: string;
  limit?: string;
}

interface CreateServiceTaskData {
  contactId: string;
  type?: ServiceTaskType;
  priority?: Priority;
  title: string;
  description?: string;
  dueDate: string;
  isRecurring?: boolean;
  recurrenceFrequency?: RecurrenceFrequency;
  assignedToId?: string;
}

interface UpdateServiceTaskData {
  contactId?: string;
  type?: ServiceTaskType;
  status?: ServiceTaskStatus;
  priority?: Priority;
  title?: string;
  description?: string;
  dueDate?: string;
  isRecurring?: boolean;
  recurrenceFrequency?: RecurrenceFrequency;
  assignedToId?: string;
}

const serviceTaskIncludes = {
  contact: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
  assignedTo: { select: { id: true, firstName: true, lastName: true } },
  createdBy: { select: { id: true, firstName: true, lastName: true } },
};

// ============================================================================
// LIST SERVICE TASKS
// ============================================================================

export async function listServiceTasks(workspaceId: string, filters: ListServiceTasksFilters) {
  const { page, limit, skip } = parsePaginationParams(filters as Record<string, unknown>);

  const where: any = {
    workspaceId,
    deletedAt: null,
  };

  if (filters.contactId) where.contactId = filters.contactId;
  if (filters.type) where.type = filters.type;
  if (filters.status) where.status = filters.status;
  if (filters.priority) where.priority = filters.priority;
  if (filters.assignedToId) where.assignedToId = filters.assignedToId;

  if (filters.dueDateFrom || filters.dueDateTo) {
    where.dueDate = {};
    if (filters.dueDateFrom) where.dueDate.gte = new Date(filters.dueDateFrom);
    if (filters.dueDateTo) where.dueDate.lte = new Date(filters.dueDateTo);
  }

  const [tasks, total] = await Promise.all([
    prisma.serviceTask.findMany({
      where,
      skip,
      take: limit,
      orderBy: { dueDate: 'asc' },
      include: serviceTaskIncludes,
    }),
    prisma.serviceTask.count({ where }),
  ]);

  return { tasks, pagination: createPaginationMeta(page, limit, total) };
}

// ============================================================================
// LIST OVERDUE TASKS
// ============================================================================

export async function listOverdueTasks(workspaceId: string) {
  const tasks = await prisma.serviceTask.findMany({
    where: {
      workspaceId,
      deletedAt: null,
      dueDate: { lt: new Date() },
      status: { notIn: ['COMPLETED'] },
    },
    orderBy: { dueDate: 'asc' },
    include: serviceTaskIncludes,
  });

  return tasks;
}

// ============================================================================
// GET SERVICE TASK BY ID
// ============================================================================

export async function getServiceTaskById(id: string) {
  const task = await prisma.serviceTask.findFirst({
    where: { id, deletedAt: null },
    include: serviceTaskIncludes,
  });

  if (!task) {
    throw new AppError('Service task not found', 404);
  }

  return task;
}

// ============================================================================
// CREATE SERVICE TASK
// ============================================================================

export async function createServiceTask(workspaceId: string, userId: string, data: CreateServiceTaskData) {
  const task = await prisma.serviceTask.create({
    data: {
      workspaceId,
      createdById: userId,
      contactId: data.contactId,
      type: data.type ?? 'GENERAL',
      priority: data.priority ?? 'MEDIUM',
      title: data.title,
      description: data.description,
      dueDate: new Date(data.dueDate),
      isRecurring: data.isRecurring ?? false,
      recurrenceFrequency: data.recurrenceFrequency,
      assignedToId: data.assignedToId || userId,
    },
    include: serviceTaskIncludes,
  });

  return task;
}

// ============================================================================
// UPDATE SERVICE TASK
// ============================================================================

export async function updateServiceTask(id: string, data: UpdateServiceTaskData) {
  const existing = await prisma.serviceTask.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Service task not found', 404);
  }

  const task = await prisma.serviceTask.update({
    where: { id },
    data: {
      ...(data.contactId !== undefined && { contactId: data.contactId }),
      ...(data.type !== undefined && { type: data.type }),
      ...(data.status !== undefined && { status: data.status }),
      ...(data.priority !== undefined && { priority: data.priority }),
      ...(data.title !== undefined && { title: data.title }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.dueDate !== undefined && { dueDate: new Date(data.dueDate) }),
      ...(data.isRecurring !== undefined && { isRecurring: data.isRecurring }),
      ...(data.recurrenceFrequency !== undefined && { recurrenceFrequency: data.recurrenceFrequency }),
      ...(data.assignedToId !== undefined && { assignedToId: data.assignedToId }),
    },
    include: serviceTaskIncludes,
  });

  return task;
}

// ============================================================================
// COMPLETE SERVICE TASK (+ auto-create next if recurring)
// ============================================================================

function getNextDueDate(currentDue: Date, frequency: RecurrenceFrequency): Date {
  const next = new Date(currentDue);
  switch (frequency) {
    case 'WEEKLY':
      next.setDate(next.getDate() + 7);
      break;
    case 'MONTHLY':
      next.setMonth(next.getMonth() + 1);
      break;
    case 'QUARTERLY':
      next.setMonth(next.getMonth() + 3);
      break;
    case 'ANNUALLY':
      next.setFullYear(next.getFullYear() + 1);
      break;
  }
  return next;
}

export async function completeServiceTask(id: string) {
  const existing = await prisma.serviceTask.findFirst({
    where: { id, deletedAt: null },
    include: serviceTaskIncludes,
  });

  if (!existing) {
    throw new AppError('Service task not found', 404);
  }

  if (existing.status === 'COMPLETED') {
    throw new AppError('Task is already completed', 400);
  }

  const now = new Date();

  // Complete the current task
  const completed = await prisma.serviceTask.update({
    where: { id },
    data: {
      status: 'COMPLETED',
      completionDate: now,
    },
    include: serviceTaskIncludes,
  });

  let nextTask = null;

  // Auto-create next recurring task
  if (existing.isRecurring && existing.recurrenceFrequency) {
    const nextDueDate = getNextDueDate(existing.dueDate, existing.recurrenceFrequency);

    nextTask = await prisma.serviceTask.create({
      data: {
        workspaceId: existing.workspaceId,
        createdById: existing.createdById,
        contactId: existing.contactId,
        type: existing.type,
        priority: existing.priority,
        title: existing.title,
        description: existing.description,
        dueDate: nextDueDate,
        isRecurring: true,
        recurrenceFrequency: existing.recurrenceFrequency,
        assignedToId: existing.assignedToId,
      },
      include: serviceTaskIncludes,
    });
  }

  return { completed, nextTask };
}

// ============================================================================
// DELETE SERVICE TASK (soft)
// ============================================================================

export async function deleteServiceTask(id: string) {
  const existing = await prisma.serviceTask.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Service task not found', 404);
  }

  await prisma.serviceTask.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}
