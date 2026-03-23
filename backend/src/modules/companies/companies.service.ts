import { prisma } from '../../config/database.js';
import { Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError.js';
import { createPaginationMeta, parsePaginationParams } from '../../utils/response.js';
import type { CompanyType, CompanyStage } from '@prisma/client';

interface ListCompaniesFilters {
  search?: string;
  type?: CompanyType;
  stage?: CompanyStage;
  page?: string;
  limit?: string;
}

export async function listCompanies(
  workspaceId: string,
  filters: ListCompaniesFilters
) {
  const { page, limit, skip } = parsePaginationParams(filters as unknown as Record<string, unknown>);

  const where: any = {
    workspaceId,
    deletedAt: null,
  };

  if (filters.search) {
    where.name = { contains: filters.search, mode: 'insensitive' };
  }

  if (filters.type) {
    where.type = filters.type;
  }

  if (filters.stage) {
    where.stage = filters.stage;
  }

  const [companies, total] = await Promise.all([
    prisma.company.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            contacts: { where: { deletedAt: null } },
            deals: { where: { deletedAt: null } },
          },
        },
        owner: {
          select: { id: true, firstName: true, lastName: true, avatarUrl: true },
        },
      },
    }),
    prisma.company.count({ where }),
  ]);

  const pagination = createPaginationMeta(page, limit, total);

  const data = companies.map((company) => ({
    ...company,
    contactCount: company._count.contacts,
    dealCount: company._count.deals,
    _count: undefined,
  }));

  return { data, pagination };
}

export async function getCompanyById(id: string) {
  const company = await prisma.company.findFirst({
    where: { id, deletedAt: null },
    include: {
      contacts: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
      },
      deals: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
      },
      owner: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true, email: true },
      },
    },
  });

  if (!company) {
    throw new AppError('Company not found', 404);
  }

  return company;
}

export async function createCompany(
  workspaceId: string,
  userId: string,
  data: {
    name: string;
    type?: CompanyType;
    stage?: CompanyStage;
    industry?: string;
    website?: string;
    description?: string;
    logoUrl?: string;
    foundedYear?: number;
    headquarters?: string;
    employeeCount?: number;
    totalFunding?: number;
    lastRoundSize?: number;
    lastRoundDate?: string;
    valuation?: number;
    ownershipPct?: number;
    commitmentAmount?: number;
    calledAmount?: number;
    tags?: string[];
    customFields?: Record<string, unknown>;
    ownerId?: string;
  }
) {
  // Restore soft-deleted company with same name instead of failing on unique constraint
  const softDeleted = await prisma.company.findFirst({
    where: { workspaceId, name: data.name, deletedAt: { not: null } },
  });
  if (softDeleted) {
    return prisma.company.update({
      where: { id: softDeleted.id },
      data: {
        deletedAt: null,
        createdById: userId,
        type: data.type,
        stage: data.stage,
        industry: data.industry,
        website: data.website,
        description: data.description,
        logoUrl: data.logoUrl,
        foundedYear: data.foundedYear,
        headquarters: data.headquarters,
        employeeCount: data.employeeCount,
        totalFunding: data.totalFunding,
        lastRoundSize: data.lastRoundSize,
        lastRoundDate: data.lastRoundDate ? new Date(data.lastRoundDate) : undefined,
        valuation: data.valuation,
        ownershipPct: data.ownershipPct,
        commitmentAmount: data.commitmentAmount,
        calledAmount: data.calledAmount,
        tags: data.tags,
        customFields: (data.customFields ?? {}) as any,
        ownerId: data.ownerId,
      },
      include: {
        owner: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
      },
    });
  }

  const company = await prisma.company.create({
    data: {
      workspaceId,
      createdById: userId,
      name: data.name,
      type: data.type,
      stage: data.stage,
      industry: data.industry,
      website: data.website,
      description: data.description,
      logoUrl: data.logoUrl,
      foundedYear: data.foundedYear,
      headquarters: data.headquarters,
      employeeCount: data.employeeCount,
      totalFunding: data.totalFunding,
      lastRoundSize: data.lastRoundSize,
      lastRoundDate: data.lastRoundDate ? new Date(data.lastRoundDate) : undefined,
      valuation: data.valuation,
      ownershipPct: data.ownershipPct,
      commitmentAmount: data.commitmentAmount,
      calledAmount: data.calledAmount,
      tags: data.tags,
      customFields: (data.customFields ?? {}) as Prisma.InputJsonValue,
      ownerId: data.ownerId,
    },
    include: {
      owner: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
    },
  });

  return company;
}

export async function updateCompany(
  id: string,
  data: {
    name?: string;
    type?: CompanyType;
    stage?: CompanyStage;
    industry?: string;
    website?: string;
    description?: string;
    logoUrl?: string;
    foundedYear?: number;
    headquarters?: string;
    employeeCount?: number;
    totalFunding?: number;
    lastRoundSize?: number;
    lastRoundDate?: string;
    valuation?: number;
    ownershipPct?: number;
    commitmentAmount?: number;
    calledAmount?: number;
    tags?: string[];
    customFields?: Record<string, unknown>;
    ownerId?: string | null;
  }
) {
  const existing = await prisma.company.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Company not found', 404);
  }

  const updateData: any = { ...data };
  if (data.lastRoundDate !== undefined) {
    updateData.lastRoundDate = data.lastRoundDate ? new Date(data.lastRoundDate) : null;
  }

  const company = await prisma.company.update({
    where: { id },
    data: updateData,
    include: {
      owner: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
    },
  });

  return company;
}

export async function deleteCompany(id: string) {
  const existing = await prisma.company.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Company not found', 404);
  }

  await prisma.company.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}
