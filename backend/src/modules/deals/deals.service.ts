import { prisma } from '../../config/database.js';
import { Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError.js';
import { parsePaginationParams, createPaginationMeta } from '../../utils/response.js';
import type { DealStage, DealType } from '@prisma/client';

// ============================================================================
// LIST DEALS (paginated)
// ============================================================================

interface ListDealsFilters {
  search?: string;
  stage?: DealStage;
  type?: DealType;
  ownerId?: string;
  companyId?: string;
  page?: string;
  limit?: string;
}

export async function listDeals(workspaceId: string, filters: ListDealsFilters) {
  const { page, limit, skip } = parsePaginationParams(filters as Record<string, unknown>);

  const where = {
    workspaceId,
    deletedAt: null,
    ...(filters.search
      ? { name: { contains: filters.search, mode: 'insensitive' as const } }
      : {}),
    ...(filters.stage ? { stage: filters.stage } : {}),
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.ownerId ? { ownerId: filters.ownerId } : {}),
    ...(filters.companyId ? { companyId: filters.companyId } : {}),
  };

  const [deals, total] = await Promise.all([
    prisma.deal.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        company: { select: { id: true, name: true } },
        owner: { select: { id: true, firstName: true, lastName: true } },
      },
    }),
    prisma.deal.count({ where }),
  ]);

  const pagination = createPaginationMeta(page, limit, total);
  return { deals, pagination };
}

// ============================================================================
// GET DEAL PIPELINE
// ============================================================================

interface PipelineFilters {
  type?: DealType;
  ownerId?: string;
}

export async function getDealPipeline(workspaceId: string, filters: PipelineFilters) {
  const where = {
    workspaceId,
    deletedAt: null,
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.ownerId ? { ownerId: filters.ownerId } : {}),
  };

  const deals = await prisma.deal.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      company: { select: { id: true, name: true } },
    },
  });

  // Group deals by stage
  const stageMap = new Map<string, { deals: any[]; totalValue: number }>();
  for (const deal of deals) {
    const entry = stageMap.get(deal.stage) ?? { deals: [], totalValue: 0 };
    entry.deals.push(deal);
    entry.totalValue += Number(deal.value ?? 0);
    stageMap.set(deal.stage, entry);
  }

  const pipeline = Array.from(stageMap.entries()).map(([stage, data]) => ({
    stage,
    deals: data.deals,
    count: data.deals.length,
    totalValue: data.totalValue,
  }));

  return pipeline;
}

// ============================================================================
// GET DEAL BY ID
// ============================================================================

export async function getDealById(id: string) {
  const deal = await prisma.deal.findFirst({
    where: { id, deletedAt: null },
    include: {
      company: { select: { id: true, name: true } },
      owner: { select: { id: true, firstName: true, lastName: true } },
      dealContacts: {
        include: {
          contact: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              title: true,
            },
          },
        },
      },
      stageHistory: {
        orderBy: { createdAt: 'desc' },
      },
      _count: {
        select: { activities: true },
      },
    },
  });

  if (!deal) {
    throw new AppError('Deal not found', 404);
  }

  return deal;
}

// ============================================================================
// CREATE DEAL
// ============================================================================

export async function createDeal(
  workspaceId: string,
  userId: string,
  data: {
    name: string;
    type: DealType;
    stage?: DealStage;
    value?: number;
    probability?: number;
    expectedClose?: string;
    description?: string;
    instrument?: string;
    leadInvestor?: string;
    boardSeat?: boolean;
    companyId?: string;
    ownerId?: string;
    tags?: string[];
    customFields?: Record<string, unknown>;
  }
) {
  const deal = await prisma.deal.create({
    data: {
      workspaceId,
      createdById: userId,
      name: data.name,
      type: data.type,
      stage: data.stage ?? 'SOURCING',
      value: data.value,
      probability: data.probability ?? 0,
      expectedClose: data.expectedClose ? new Date(data.expectedClose) : undefined,
      description: data.description,
      instrument: data.instrument,
      leadInvestor: data.leadInvestor,
      boardSeat: data.boardSeat,
      companyId: data.companyId,
      ownerId: data.ownerId ?? userId,
      tags: data.tags ?? [],
      customFields: (data.customFields ?? {}) as Prisma.InputJsonValue,
    },
    include: {
      company: { select: { id: true, name: true } },
      owner: { select: { id: true, firstName: true, lastName: true } },
    },
  });

  return deal;
}

// ============================================================================
// UPDATE DEAL
// ============================================================================

export async function updateDeal(
  id: string,
  data: {
    name?: string;
    type?: DealType;
    value?: number;
    probability?: number;
    expectedClose?: string;
    actualClose?: string;
    description?: string;
    instrument?: string;
    leadInvestor?: string;
    boardSeat?: boolean;
    companyId?: string;
    ownerId?: string;
    tags?: string[];
    customFields?: Record<string, unknown>;
    lostReason?: string;
  }
) {
  const existing = await prisma.deal.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Deal not found', 404);
  }

  const { expectedClose, actualClose, customFields, ...rest } = data;
  const deal = await prisma.deal.update({
    where: { id },
    data: {
      ...rest,
      ...(expectedClose !== undefined && { expectedClose: expectedClose ? new Date(expectedClose) : null }),
      ...(actualClose !== undefined && { actualClose: actualClose ? new Date(actualClose) : null }),
      ...(customFields !== undefined && { customFields: customFields as Prisma.InputJsonValue }),
    } as Prisma.DealUpdateInput,
    include: {
      company: { select: { id: true, name: true } },
      owner: { select: { id: true, firstName: true, lastName: true } },
    },
  });

  return deal;
}

// ============================================================================
// UPDATE DEAL STAGE
// ============================================================================

export async function updateDealStage(
  id: string,
  userId: string,
  stage: DealStage,
  notes?: string
) {
  const existing = await prisma.deal.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Deal not found', 404);
  }

  const [deal] = await prisma.$transaction([
    prisma.deal.update({
      where: { id },
      data: {
        stage,
        ...(stage === 'CLOSED_WON' || stage === 'CLOSED_LOST'
          ? { actualClose: new Date() }
          : {}),
      },
      include: {
        company: { select: { id: true, name: true } },
        owner: { select: { id: true, firstName: true, lastName: true } },
      },
    }),
    prisma.dealStageHistory.create({
      data: {
        dealId: id,
        fromStage: existing.stage,
        toStage: stage,
        changedById: userId,
        notes,
      },
    }),
  ]);

  return deal;
}

// ============================================================================
// DELETE DEAL (soft)
// ============================================================================

export async function deleteDeal(id: string) {
  const existing = await prisma.deal.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Deal not found', 404);
  }

  await prisma.deal.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}

// ============================================================================
// LINK / UNLINK CONTACT
// ============================================================================

export async function linkContact(dealId: string, contactId: string, role?: string) {
  const deal = await prisma.deal.findFirst({
    where: { id: dealId, deletedAt: null },
  });

  if (!deal) {
    throw new AppError('Deal not found', 404);
  }

  const dealContact = await prisma.dealContact.create({
    data: {
      dealId,
      contactId,
      role,
    },
    include: {
      contact: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          title: true,
        },
      },
    },
  });

  return dealContact;
}

export async function unlinkContact(dealId: string, contactId: string) {
  await prisma.dealContact.delete({
    where: {
      dealId_contactId: { dealId, contactId },
    },
  });
}

// ============================================================================
// GET DEAL HISTORY
// ============================================================================

export async function getDealHistory(dealId: string) {
  const history = await prisma.dealStageHistory.findMany({
    where: { dealId },
    orderBy: { createdAt: 'desc' },
    include: {
      changedBy: {
        select: { id: true, firstName: true, lastName: true },
      },
    },
  });

  return history;
}

// ============================================================================
// GET DEAL METRICS
// ============================================================================

export async function getDealMetrics(workspaceId: string) {
  const baseWhere = { workspaceId, deletedAt: null };

  const [
    totalPipeline,
    dealsByStage,
    avgDealSize,
    wonDeals,
    lostDeals,
  ] = await Promise.all([
    // Total pipeline value (exclude closed lost)
    prisma.deal.aggregate({
      where: { ...baseWhere, stage: { not: 'CLOSED_LOST' } },
      _sum: { value: true },
    }),

    // Deals count by stage
    prisma.deal.groupBy({
      by: ['stage'],
      where: baseWhere,
      _count: { id: true },
    }),

    // Average deal size
    prisma.deal.aggregate({
      where: { ...baseWhere, value: { not: null } },
      _avg: { value: true },
    }),

    // Won deals count and value
    prisma.deal.aggregate({
      where: { ...baseWhere, stage: 'CLOSED_WON' },
      _count: { id: true },
      _sum: { value: true },
    }),

    // Lost deals count
    prisma.deal.aggregate({
      where: { ...baseWhere, stage: 'CLOSED_LOST' },
      _count: { id: true },
    }),
  ]);

  return {
    totalPipelineValue: totalPipeline._sum.value ?? 0,
    dealsByStage: dealsByStage.map((s) => ({
      stage: s.stage,
      count: s._count.id,
    })),
    avgDealSize: avgDealSize._avg.value ?? 0,
    wonDeals: {
      count: wonDeals._count.id,
      value: wonDeals._sum.value ?? 0,
    },
    lostDeals: {
      count: lostDeals._count.id,
    },
  };
}
