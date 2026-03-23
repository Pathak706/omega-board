import { prisma } from '../../config/database.js';
import { Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError.js';
import { parsePaginationParams, createPaginationMeta } from '../../utils/response.js';
import { PaginationMeta } from '../../types/api.types.js';

// ============================================================================
// TYPES
// ============================================================================

interface ContactFilters {
  search?: string;
  type?: string;
  status?: string;
  companyId?: string;
  ownerId?: string;
  tags?: string[];
  page?: string;
  limit?: string;
}

interface CreateContactData {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  title?: string;
  type?: string;
  status?: string;
  source?: string;
  leadScore?: number;
  avatarUrl?: string;
  linkedinUrl?: string;
  notes?: string;
  tags?: string[];
  customFields?: Record<string, unknown>;
  companyId?: string;
  ownerId?: string;
  referredById?: string;
  portalAccess?: boolean;
  customerPortalId?: string;
}

interface UpdateContactData {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  title?: string;
  type?: string;
  status?: string;
  source?: string;
  leadScore?: number;
  avatarUrl?: string;
  linkedinUrl?: string;
  notes?: string;
  tags?: string[];
  customFields?: Record<string, unknown>;
  companyId?: string;
  ownerId?: string;
  referredById?: string;
  portalAccess?: boolean;
  customerPortalId?: string;
}

// ============================================================================
// CRUD OPERATIONS
// ============================================================================

export async function listContacts(
  workspaceId: string,
  filters: ContactFilters
): Promise<{ contacts: any[]; pagination: PaginationMeta }> {
  const { page, limit, skip } = parsePaginationParams(filters as Record<string, unknown>);

  const where: any = {
    workspaceId,
    deletedAt: null,
  };

  if (filters.search) {
    where.OR = [
      { firstName: { contains: filters.search, mode: 'insensitive' } },
      { lastName: { contains: filters.search, mode: 'insensitive' } },
      { email: { contains: filters.search, mode: 'insensitive' } },
    ];
  }

  if (filters.type) {
    where.type = filters.type;
  }

  if (filters.status) {
    where.status = filters.status;
  }

  if (filters.companyId) {
    where.companyId = filters.companyId;
  }

  if (filters.ownerId) {
    where.ownerId = filters.ownerId;
  }

  if (filters.tags && filters.tags.length > 0) {
    where.tags = { hasSome: filters.tags };
  }

  const [contacts, total] = await Promise.all([
    prisma.contact.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        company: {
          select: { id: true, name: true },
        },
      },
    }),
    prisma.contact.count({ where }),
  ]);

  return {
    contacts,
    pagination: createPaginationMeta(page, limit, total),
  };
}

export async function getContactById(id: string) {
  const contact = await prisma.contact.findFirst({
    where: { id, deletedAt: null },
    include: {
      company: {
        select: { id: true, name: true },
      },
      dealContacts: {
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          deal: {
            select: {
              id: true,
              name: true,
              stage: true,
              value: true,
            },
          },
        },
      },
      _count: {
        select: { activities: true, investments: true, serviceTasks: true },
      },
    },
  });

  if (!contact) {
    throw new AppError('Contact not found', 404);
  }

  return contact;
}

export async function createContact(
  workspaceId: string,
  userId: string,
  data: CreateContactData
) {
  // Restore soft-deleted contact with same email instead of failing on unique constraint
  if (data.email) {
    const softDeleted = await prisma.contact.findFirst({
      where: { workspaceId, email: data.email, deletedAt: { not: null } },
    });
    if (softDeleted) {
      return prisma.contact.update({
        where: { id: softDeleted.id },
        data: {
          deletedAt: null,
          createdById: userId,
          firstName: data.firstName,
          lastName: data.lastName,
          phone: data.phone,
          title: data.title,
          type: data.type as any,
          status: data.status as any,
          source: data.source as any,
          leadScore: data.leadScore,
          avatarUrl: data.avatarUrl,
          linkedinUrl: data.linkedinUrl,
          notes: data.notes,
          tags: data.tags ?? [],
          customFields: (data.customFields ?? {}) as any,
          companyId: data.companyId || undefined,
          ownerId: data.ownerId || undefined,
          referredById: data.referredById || undefined,
          portalAccess: data.portalAccess,
          customerPortalId: data.customerPortalId,
        } as any,
        include: {
          company: { select: { id: true, name: true } },
        },
      });
    }
  }

  const contact = await prisma.contact.create({
    data: {
      workspaceId,
      createdById: userId,
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      phone: data.phone,
      title: data.title,
      type: data.type as any,
      status: data.status as any,
      source: data.source as any,
      leadScore: data.leadScore,
      avatarUrl: data.avatarUrl,
      linkedinUrl: data.linkedinUrl,
      notes: data.notes,
      tags: data.tags ?? [],
      customFields: (data.customFields ?? {}) as Prisma.InputJsonValue,
      companyId: data.companyId,
      ownerId: data.ownerId,
      referredById: data.referredById,
      portalAccess: data.portalAccess,
      customerPortalId: data.customerPortalId,
    },
    include: {
      company: {
        select: { id: true, name: true },
      },
    },
  });

  return contact;
}

export async function updateContact(id: string, data: UpdateContactData) {
  const existing = await prisma.contact.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Contact not found', 404);
  }

  const updateData: Record<string, unknown> = {};
  if (data.firstName !== undefined) updateData.firstName = data.firstName;
  if (data.lastName !== undefined) updateData.lastName = data.lastName;
  if (data.email !== undefined) updateData.email = data.email;
  if (data.phone !== undefined) updateData.phone = data.phone;
  if (data.title !== undefined) updateData.title = data.title;
  if (data.type !== undefined) updateData.type = data.type;
  if (data.status !== undefined) updateData.status = data.status;
  if (data.source !== undefined) updateData.source = data.source;
  if (data.leadScore !== undefined) updateData.leadScore = data.leadScore;
  if (data.avatarUrl !== undefined) updateData.avatarUrl = data.avatarUrl;
  if (data.linkedinUrl !== undefined) updateData.linkedinUrl = data.linkedinUrl;
  if (data.notes !== undefined) updateData.notes = data.notes;
  if (data.tags !== undefined) updateData.tags = data.tags;
  if (data.customFields !== undefined) updateData.customFields = data.customFields as Prisma.InputJsonValue;
  if (data.companyId !== undefined) updateData.companyId = data.companyId;
  if (data.ownerId !== undefined) updateData.ownerId = data.ownerId;
  if (data.referredById !== undefined) updateData.referredById = data.referredById;
  if (data.portalAccess !== undefined) updateData.portalAccess = data.portalAccess;
  if (data.customerPortalId !== undefined) updateData.customerPortalId = data.customerPortalId;

  const contact = await prisma.contact.update({
    where: { id },
    data: updateData as Prisma.ContactUpdateInput,
    include: {
      company: {
        select: { id: true, name: true },
      },
    },
  });

  return contact;
}

export async function listReferrals(workspaceId: string) {
  const contacts = await prisma.contact.findMany({
    where: {
      workspaceId,
      deletedAt: null,
      source: 'REFERRAL',
    },
    orderBy: { createdAt: 'desc' },
    include: {
      company: { select: { id: true, name: true } },
      referredBy: { select: { id: true, firstName: true, lastName: true, phone: true, email: true } },
    },
  });

  return contacts;
}

export async function deleteContact(id: string) {
  const existing = await prisma.contact.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Contact not found', 404);
  }

  await prisma.contact.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}
