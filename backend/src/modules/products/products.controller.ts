import type { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types.js';
import * as productsService from './products.service.js';
import { sendSuccess, sendCreated, sendPaginated, sendNoContent } from '../../utils/response.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const listProducts = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { category, subCategory, isActive, search, page, limit } = req.query;

    const { products, pagination } = await productsService.listProducts(workspaceId!, {
      category: category as string,
      subCategory: subCategory as string,
      isActive: isActive as string,
      search: search as string,
      page: page as string,
      limit: limit as string,
    });

    return sendPaginated(res, products, pagination);
  }
);

export const getProductById = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const product = await productsService.getProductById(id!);
    return sendSuccess(res, product);
  }
);

export const createProduct = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;
    const product = await productsService.createProduct(workspaceId!, userId, req.body);
    return sendCreated(res, product);
  }
);

export const updateProduct = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const product = await productsService.updateProduct(id!, req.body);
    return sendSuccess(res, product);
  }
);

export const deleteProduct = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    await productsService.deleteProduct(id!);
    return sendNoContent(res);
  }
);
