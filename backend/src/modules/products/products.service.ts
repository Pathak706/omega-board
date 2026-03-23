import { prisma } from '../../config/database.js';
import { Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError.js';
import { parsePaginationParams, createPaginationMeta } from '../../utils/response.js';
import type { ProductCategory, ProductSubCategory } from '@prisma/client';

// ============================================================================
// TYPES
// ============================================================================

interface ListProductsFilters {
  category?: string;
  subCategory?: string;
  isActive?: string;
  search?: string;
  page?: string;
  limit?: string;
}

interface CreateProductData {
  name: string;
  category: ProductCategory;
  subCategory?: ProductSubCategory;
  description?: string;
  provider?: string;
  isActive?: boolean;
  commissionRate?: number;
  commissionStructure?: Record<string, unknown>;
  tags?: string[];
  customFields?: Record<string, unknown>;
}

interface UpdateProductData {
  name?: string;
  category?: ProductCategory;
  subCategory?: ProductSubCategory;
  description?: string;
  provider?: string;
  isActive?: boolean;
  commissionRate?: number;
  commissionStructure?: Record<string, unknown>;
  tags?: string[];
  customFields?: Record<string, unknown>;
}

// ============================================================================
// LIST PRODUCTS
// ============================================================================

export async function listProducts(workspaceId: string, filters: ListProductsFilters) {
  const { page, limit, skip } = parsePaginationParams(filters as Record<string, unknown>);

  const where: any = {
    workspaceId,
    deletedAt: null,
  };

  if (filters.category) {
    where.category = filters.category;
  }

  if (filters.subCategory) {
    where.subCategory = filters.subCategory;
  }

  if (filters.isActive !== undefined) {
    where.isActive = filters.isActive === 'true';
  }

  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search, mode: 'insensitive' } },
      { provider: { contains: filters.search, mode: 'insensitive' } },
      { description: { contains: filters.search, mode: 'insensitive' } },
    ];
  }

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { investments: true } },
        createdBy: { select: { id: true, firstName: true, lastName: true } },
      },
    }),
    prisma.product.count({ where }),
  ]);

  return { products, pagination: createPaginationMeta(page, limit, total) };
}

// ============================================================================
// GET PRODUCT BY ID
// ============================================================================

export async function getProductById(id: string) {
  const product = await prisma.product.findFirst({
    where: { id, deletedAt: null },
    include: {
      _count: { select: { investments: true } },
      createdBy: { select: { id: true, firstName: true, lastName: true } },
    },
  });

  if (!product) {
    throw new AppError('Product not found', 404);
  }

  return product;
}

// ============================================================================
// CREATE PRODUCT
// ============================================================================

export async function createProduct(workspaceId: string, userId: string, data: CreateProductData) {
  // Restore soft-deleted product with same name instead of failing on unique constraint
  const softDeleted = await prisma.product.findFirst({
    where: { workspaceId, name: data.name, deletedAt: { not: null } },
  });
  if (softDeleted) {
    return prisma.product.update({
      where: { id: softDeleted.id },
      data: {
        deletedAt: null,
        createdById: userId,
        category: data.category,
        subCategory: data.subCategory,
        description: data.description,
        provider: data.provider,
        isActive: data.isActive ?? true,
        commissionRate: data.commissionRate,
        commissionStructure: (data.commissionStructure ?? undefined) as any,
        tags: data.tags ?? [],
        customFields: (data.customFields ?? {}) as any,
      },
      include: {
        createdBy: { select: { id: true, firstName: true, lastName: true } },
      },
    });
  }

  const product = await prisma.product.create({
    data: {
      workspaceId,
      createdById: userId,
      name: data.name,
      category: data.category,
      subCategory: data.subCategory,
      description: data.description,
      provider: data.provider,
      isActive: data.isActive ?? true,
      commissionRate: data.commissionRate,
      commissionStructure: (data.commissionStructure ?? undefined) as Prisma.InputJsonValue | undefined,
      tags: data.tags ?? [],
      customFields: (data.customFields ?? {}) as Prisma.InputJsonValue,
    },
    include: {
      createdBy: { select: { id: true, firstName: true, lastName: true } },
    },
  });

  return product;
}

// ============================================================================
// UPDATE PRODUCT
// ============================================================================

export async function updateProduct(id: string, data: UpdateProductData) {
  const existing = await prisma.product.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Product not found', 404);
  }

  const product = await prisma.product.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.category !== undefined && { category: data.category }),
      ...(data.subCategory !== undefined && { subCategory: data.subCategory }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.provider !== undefined && { provider: data.provider }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
      ...(data.commissionRate !== undefined && { commissionRate: data.commissionRate }),
      ...(data.commissionStructure !== undefined && { commissionStructure: data.commissionStructure as Prisma.InputJsonValue }),
      ...(data.tags !== undefined && { tags: data.tags }),
      ...(data.customFields !== undefined && { customFields: data.customFields as Prisma.InputJsonValue }),
    } as Prisma.ProductUpdateInput,
    include: {
      createdBy: { select: { id: true, firstName: true, lastName: true } },
    },
  });

  return product;
}

// ============================================================================
// DELETE PRODUCT (soft)
// ============================================================================

export async function deleteProduct(id: string) {
  const existing = await prisma.product.findFirst({
    where: { id, deletedAt: null },
  });

  if (!existing) {
    throw new AppError('Product not found', 404);
  }

  await prisma.product.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}
