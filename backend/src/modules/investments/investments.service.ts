import { prisma } from '../../config/database.js';
import { Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError.js';
import { parsePaginationParams, createPaginationMeta } from '../../utils/response.js';
import type { InvestmentStatus } from '@prisma/client';

// ============================================================================
// TYPES
// ============================================================================

interface ListInvestmentsFilters {
  contactId?: string;
  productId?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: string;
  limit?: string;
}

interface CreateInvestmentData {
  contactId: string;
  productId: string;
  activityId?: string;
  amount: number;
  purchaseDate: string;
  status?: InvestmentStatus;
  renewalDate?: string;
  maturityDate?: string;
  notes?: string;
  reference?: string;
  customFields?: Record<string, unknown>;
}

interface UpdateInvestmentData {
  contactId?: string;
  productId?: string;
  activityId?: string;
  amount?: number;
  purchaseDate?: string;
  status?: InvestmentStatus;
  renewalDate?: string;
  maturityDate?: string;
  notes?: string;
  reference?: string;
  customFields?: Record<string, unknown>;
}

const investmentIncludes = {
  contact: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
  product: { select: { id: true, name: true, category: true, subCategory: true, provider: true } },
  activity: { select: { id: true, type: true, subject: true, date: true } },
  createdBy: { select: { id: true, firstName: true, lastName: true } },
};

// ============================================================================
// LIST INVESTMENTS
// ============================================================================

export async function listInvestments(workspaceId: string, filters: ListInvestmentsFilters) {
  const { page, limit, skip } = parsePaginationParams(filters as Record<string, unknown>);

  const where: any = {
    workspaceId,
    deletedAt: null,
  };

  if (filters.contactId) where.contactId = filters.contactId;
  if (filters.productId) where.productId = filters.productId;
  if (filters.status) where.status = filters.status;

  if (filters.dateFrom || filters.dateTo) {
    where.purchaseDate = {};
    if (filters.dateFrom) where.purchaseDate.gte = new Date(filters.dateFrom);
    if (filters.dateTo) where.purchaseDate.lte = new Date(filters.dateTo);
  }

  const [investments, total] = await Promise.all([
    prisma.investment.findMany({
      where,
      skip,
      take: limit,
      orderBy: { purchaseDate: 'desc' },
      include: investmentIncludes,
    }),
    prisma.investment.count({ where }),
  ]);

  return { investments, pagination: createPaginationMeta(page, limit, total) };
}

// ============================================================================
// GET SUMMARY (AUM, counts by status/category)
// ============================================================================

export async function getInvestmentSummary(workspaceId: string) {
  const baseWhere = { workspaceId, deletedAt: null };

  const [totalAUM, byStatus, byCategory, totalCount] = await Promise.all([
    prisma.investment.aggregate({
      where: { ...baseWhere, status: 'ACTIVE' },
      _sum: { amount: true },
    }),
    prisma.investment.groupBy({
      by: ['status'],
      where: baseWhere,
      _count: { id: true },
      _sum: { amount: true },
    }),
    prisma.investment.findMany({
      where: baseWhere,
      select: {
        amount: true,
        product: { select: { category: true } },
      },
    }),
    prisma.investment.count({ where: baseWhere }),
  ]);

  // Aggregate by product category
  const categoryMap: Record<string, { count: number; amount: number }> = {};
  for (const inv of byCategory) {
    const cat = inv.product.category;
    if (!categoryMap[cat]) categoryMap[cat] = { count: 0, amount: 0 };
    categoryMap[cat].count++;
    categoryMap[cat].amount += inv.amount;
  }

  return {
    totalAUM: totalAUM._sum.amount ?? 0,
    totalCount,
    byStatus: byStatus.map((s) => ({
      status: s.status,
      count: s._count.id,
      amount: s._sum.amount ?? 0,
    })),
    byCategory: Object.entries(categoryMap).map(([category, data]) => ({
      category,
      ...data,
    })),
  };
}

// ============================================================================
// GET INVESTMENT BY ID
// ============================================================================

export async function getInvestmentById(id: string) {
  const investment = await prisma.investment.findFirst({
    where: { id, deletedAt: null },
    include: investmentIncludes,
  });

  if (!investment) {
    throw new AppError('Investment not found', 404);
  }

  return investment;
}

// ============================================================================
// CREATE INVESTMENT
// ============================================================================

export async function createInvestment(workspaceId: string, userId: string, data: CreateInvestmentData) {
  const investment = await prisma.investment.create({
    data: {
      workspaceId,
      createdById: userId,
      contactId: data.contactId,
      productId: data.productId,
      activityId: data.activityId,
      amount: data.amount,
      purchaseDate: new Date(data.purchaseDate),
      status: data.status ?? 'PENDING',
      renewalDate: data.renewalDate ? new Date(data.renewalDate) : undefined,
      maturityDate: data.maturityDate ? new Date(data.maturityDate) : undefined,
      notes: data.notes,
      reference: data.reference,
      customFields: (data.customFields ?? {}) as Prisma.InputJsonValue,
    },
    include: investmentIncludes,
  });

  return investment;
}

// ============================================================================
// UPDATE INVESTMENT
// ============================================================================

export async function updateInvestment(id: string, data: UpdateInvestmentData) {
  const existing = await prisma.investment.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Investment not found', 404);
  }

  const investment = await prisma.investment.update({
    where: { id },
    data: {
      ...(data.contactId !== undefined && { contactId: data.contactId }),
      ...(data.productId !== undefined && { productId: data.productId }),
      ...(data.activityId !== undefined && { activityId: data.activityId }),
      ...(data.amount !== undefined && { amount: data.amount }),
      ...(data.purchaseDate !== undefined && { purchaseDate: new Date(data.purchaseDate) }),
      ...(data.status !== undefined && { status: data.status }),
      ...(data.renewalDate !== undefined && { renewalDate: new Date(data.renewalDate) }),
      ...(data.maturityDate !== undefined && { maturityDate: new Date(data.maturityDate) }),
      ...(data.notes !== undefined && { notes: data.notes }),
      ...(data.reference !== undefined && { reference: data.reference }),
      ...(data.customFields !== undefined && { customFields: data.customFields as Prisma.InputJsonValue }),
    } as Prisma.InvestmentUpdateInput,
    include: investmentIncludes,
  });

  return investment;
}

// ============================================================================
// DELETE INVESTMENT (soft)
// ============================================================================

export async function deleteInvestment(id: string) {
  const existing = await prisma.investment.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Investment not found', 404);
  }

  await prisma.investment.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}
