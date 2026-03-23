import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError';
import crypto from 'crypto';

type JsonValue = Prisma.InputJsonValue;

// ============================================================================
// ADMIN CRUD (Authenticated)
// ============================================================================

export async function getFormsByBoard(boardId: string, userId: string) {
  await verifyBoardAccess(boardId, userId);
  return prisma.form.findMany({
    where: { boardId },
    orderBy: { createdAt: 'desc' },
    include: {
      createdBy: { select: { id: true, firstName: true, lastName: true } },
    },
  });
}

export async function getFormsByWorkspace(workspaceId: string, userId: string) {
  await verifyWorkspaceAccess(workspaceId, userId);
  return prisma.form.findMany({
    where: { workspaceId },
    orderBy: { createdAt: 'desc' },
    include: {
      board: { select: { id: true, name: true, color: true } },
      createdBy: { select: { id: true, firstName: true, lastName: true } },
    },
  });
}

export async function getFormById(id: string, userId: string) {
  const form = await prisma.form.findUnique({
    where: { id },
    include: {
      board: {
        select: {
          id: true, name: true,
          columns: { where: { deletedAt: null }, select: { id: true, title: true, type: true, settings: true }, orderBy: { position: 'asc' } },
          groups: { where: { deletedAt: null }, select: { id: true, name: true }, orderBy: { position: 'asc' } },
        },
      },
      createdBy: { select: { id: true, firstName: true, lastName: true } },
    },
  });
  if (!form) throw new AppError('Form not found', 404);
  await verifyBoardAccess(form.boardId, userId);
  return form;
}

export async function createForm(
  boardId: string,
  userId: string,
  data: {
    name: string;
    description?: string;
    fields?: unknown[];
    targetGroupId?: string;
    headerColor?: string;
    submitLabel?: string;
    successMessage?: string;
  }
) {
  const board = await prisma.board.findFirst({
    where: { id: boardId, deletedAt: null },
    select: { workspaceId: true },
  });
  if (!board) throw new AppError('Board not found', 404);
  await verifyBoardAccess(boardId, userId, true);

  // Generate a unique slug
  const slug = `${data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30)}-${crypto.randomBytes(4).toString('hex')}`;

  return prisma.form.create({
    data: {
      boardId,
      workspaceId: board.workspaceId,
      slug,
      name: data.name,
      description: data.description,
      fields: (data.fields || []) as JsonValue,
      targetGroupId: data.targetGroupId,
      headerColor: data.headerColor,
      submitLabel: data.submitLabel,
      successMessage: data.successMessage,
      createdById: userId,
    },
    include: {
      createdBy: { select: { id: true, firstName: true, lastName: true } },
    },
  });
}

export async function updateForm(
  id: string,
  userId: string,
  data: {
    name?: string;
    description?: string;
    fields?: unknown[];
    isActive?: boolean;
    targetGroupId?: string;
    headerColor?: string;
    submitLabel?: string;
    successMessage?: string;
    logoUrl?: string;
  }
) {
  const form = await prisma.form.findUnique({ where: { id } });
  if (!form) throw new AppError('Form not found', 404);
  await verifyBoardAccess(form.boardId, userId, true);

  return prisma.form.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.fields !== undefined && { fields: data.fields as JsonValue }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
      ...(data.targetGroupId !== undefined && { targetGroupId: data.targetGroupId }),
      ...(data.headerColor !== undefined && { headerColor: data.headerColor }),
      ...(data.submitLabel !== undefined && { submitLabel: data.submitLabel }),
      ...(data.successMessage !== undefined && { successMessage: data.successMessage }),
      ...(data.logoUrl !== undefined && { logoUrl: data.logoUrl }),
    },
  });
}

export async function deleteForm(id: string, userId: string) {
  const form = await prisma.form.findUnique({ where: { id } });
  if (!form) throw new AppError('Form not found', 404);
  await verifyBoardAccess(form.boardId, userId, true);
  await prisma.form.delete({ where: { id } });
}

export async function getSubmissions(formId: string, userId: string, limit = 50) {
  const form = await prisma.form.findUnique({ where: { id: formId } });
  if (!form) throw new AppError('Form not found', 404);
  await verifyBoardAccess(form.boardId, userId);

  return prisma.formSubmission.findMany({
    where: { formId },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}

// ============================================================================
// PUBLIC FORM (No Auth)
// ============================================================================

export async function getPublicForm(slug: string) {
  const form = await prisma.form.findUnique({
    where: { slug },
    include: {
      board: {
        select: {
          name: true,
          columns: {
            where: { deletedAt: null },
            select: { id: true, title: true, type: true, settings: true },
            orderBy: { position: 'asc' },
          },
        },
      },
    },
  });

  if (!form || !form.isActive) {
    throw new AppError('Form not found or inactive', 404);
  }

  // Only return what the public needs (no internal IDs beyond column mapping)
  const fields = (form.fields as any[]).map((field: any) => {
    const column = form.board.columns.find((c) => c.id === field.columnId);
    return {
      id: field.id,
      label: field.label || column?.title || 'Field',
      type: column?.type || 'TEXT',
      required: field.required ?? false,
      helpText: field.helpText || null,
      settings: column?.settings || {},
      order: field.order ?? 0,
    };
  }).sort((a, b) => a.order - b.order);

  return {
    slug: form.slug,
    name: form.name,
    description: form.description,
    logoUrl: form.logoUrl,
    headerColor: form.headerColor,
    submitLabel: form.submitLabel,
    fields,
  };
}

export async function submitForm(
  slug: string,
  data: {
    values: Record<string, unknown>;
    submitterEmail?: string;
    submitterName?: string;
  },
  ipAddress?: string
) {
  const form = await prisma.form.findUnique({
    where: { slug },
    include: {
      board: {
        select: {
          id: true,
          columns: { where: { deletedAt: null }, select: { id: true, type: true } },
          groups: { where: { deletedAt: null }, select: { id: true }, orderBy: { position: 'asc' }, take: 1 },
        },
      },
    },
  });

  if (!form || !form.isActive) {
    throw new AppError('Form not found or inactive', 404);
  }

  const fields = form.fields as any[];

  // Validate required fields
  for (const field of fields) {
    if (field.required && !data.values[field.columnId]) {
      throw new AppError(`Field "${field.label}" is required`, 400);
    }
  }

  // Determine target group
  const groupId = form.targetGroupId || form.board.groups[0]?.id;
  if (!groupId) throw new AppError('Board has no groups', 400);

  // Build item name from first text-like field, or use form name + timestamp
  const firstTextField = fields.find((f: any) => {
    const col = form.board.columns.find((c) => c.id === f.columnId);
    return col && ['TEXT', 'EMAIL'].includes(col.type);
  });
  const itemName = firstTextField
    ? String(data.values[firstTextField.columnId] || `${form.name} submission`)
    : `${form.name} - ${new Date().toLocaleDateString()}`;

  // Create board item
  const item = await prisma.item.create({
    data: {
      boardId: form.board.id,
      groupId,
      name: itemName,
      creatorId: form.createdById,
      position: 0,
    },
  });

  // Create item values for each submitted field
  const columnMap = new Map(form.board.columns.map((c) => [c.id, c]));

  for (const field of fields) {
    const rawValue = data.values[field.columnId];
    if (rawValue === undefined || rawValue === null) continue;

    const column = columnMap.get(field.columnId);
    if (!column) continue;

    const normalizedValue = normalizeSubmittedValue(rawValue, column.type);

    await prisma.itemValue.create({
      data: {
        itemId: item.id,
        columnId: field.columnId,
        value: normalizedValue as JsonValue,
      },
    });
  }

  // Record submission
  await prisma.formSubmission.create({
    data: {
      formId: form.id,
      itemId: item.id,
      data: data.values as JsonValue,
      submitterEmail: data.submitterEmail,
      submitterName: data.submitterName,
      ipAddress,
    },
  });

  // Update stats
  await prisma.form.update({
    where: { id: form.id },
    data: {
      submissionCount: { increment: 1 },
      lastSubmittedAt: new Date(),
    },
  });

  return { success: true, message: form.successMessage };
}

// ============================================================================
// HELPERS
// ============================================================================

function normalizeSubmittedValue(value: unknown, columnType: string): Record<string, unknown> {
  switch (columnType) {
    case 'TEXT':
    case 'LONG_TEXT':
      return { text: String(value) };
    case 'NUMBER':
      return { number: Number(value) || 0 };
    case 'EMAIL':
      return { email: String(value) };
    case 'PHONE':
      return { phone: String(value) };
    case 'URL':
      return { url: String(value) };
    case 'CHECKBOX':
      return { checked: value === true || value === 'true' || value === 'on' };
    case 'DATE':
      return { date: String(value) };
    case 'RATING':
      return { rating: Number(value) || 0 };
    case 'STATUS':
    case 'PRIORITY':
    case 'DROPDOWN':
      return typeof value === 'object' ? (value as Record<string, unknown>) : { label: String(value) };
    default:
      return { text: String(value) };
  }
}

async function verifyBoardAccess(boardId: string, userId: string, requireEdit = false) {
  const board = await prisma.board.findFirst({ where: { id: boardId, deletedAt: null } });
  if (!board) throw new AppError('Board not found', 404);
  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: board.workspaceId } },
  });
  if (!member) throw new AppError('Access denied', 403);
  if (requireEdit && member.role === 'VIEWER') throw new AppError('Insufficient permissions', 403);
}

async function verifyWorkspaceAccess(workspaceId: string, userId: string) {
  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId } },
  });
  if (!member) throw new AppError('Access denied', 403);
}
