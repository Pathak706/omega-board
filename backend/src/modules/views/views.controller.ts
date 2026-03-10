// ============================================================================
// BOARD VIEWS CONTROLLER
// ============================================================================

import { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types';
import * as viewsService from './views.service';
import { BoardQueryParams } from './views.types';
import { sendSuccess, sendCreated, sendNotFound } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';

// GET /api/v1/views/board/:boardId - Get all views for a board
export const getViews = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;
    const views = await viewsService.getViewsForBoard(boardId!, userId);
    return sendSuccess(res, views);
  }
);

// GET /api/v1/views/board/:boardId/default - Get default view
export const getDefaultView = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;
    const view = await viewsService.getDefaultView(boardId!, userId);
    return sendSuccess(res, view);
  }
);

// GET /api/v1/views/:viewId - Get a specific view
export const getView = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { viewId } = req.params;
    const userId = req.user!.userId;
    const view = await viewsService.getViewById(viewId!, userId);
    if (!view) {
      return sendNotFound(res, 'View not found');
    }
    return sendSuccess(res, view);
  }
);

// POST /api/v1/views/board/:boardId - Create a new view
export const createView = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;
    const view = await viewsService.createView(boardId!, userId, req.body);
    return sendCreated(res, view);
  }
);

// PATCH /api/v1/views/:viewId - Update a view
export const updateView = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { viewId } = req.params;
    const userId = req.user!.userId;
    const view = await viewsService.updateView(viewId!, userId, req.body);
    if (!view) {
      return sendNotFound(res, 'View not found or you do not have permission');
    }
    return sendSuccess(res, view);
  }
);

// DELETE /api/v1/views/:viewId - Delete a view
export const deleteView = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { viewId } = req.params;
    const userId = req.user!.userId;
    const deleted = await viewsService.deleteView(viewId!, userId);
    if (!deleted) {
      return sendNotFound(res, 'View not found or you do not have permission');
    }
    return sendSuccess(res, { message: 'View deleted' });
  }
);

// POST /api/v1/views/:viewId/duplicate - Duplicate a view
export const duplicateView = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { viewId } = req.params;
    const { name } = req.body;
    const userId = req.user!.userId;
    const view = await viewsService.duplicateView(viewId!, userId, name);
    if (!view) {
      return sendNotFound(res, 'View not found');
    }
    return sendCreated(res, view);
  }
);

// PUT /api/v1/views/board/:boardId/:viewId/default - Set default view
export const setDefaultView = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId, viewId } = req.params;
    const userId = req.user!.userId;
    const success = await viewsService.setDefaultView(viewId!, userId, boardId!);
    if (!success) {
      return sendNotFound(res, 'View not found');
    }
    return sendSuccess(res, { message: 'Default view set' });
  }
);

// GET/POST /api/v1/views/board/:boardId/items - Query items with filters
export const queryItems = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    
    const params: BoardQueryParams = req.method === 'POST' 
      ? req.body 
      : {
          filters: req.query.filters ? JSON.parse(String(req.query.filters)) : undefined,
          sorts: req.query.sorts ? JSON.parse(String(req.query.sorts)) : undefined,
          page: req.query.page ? Number(req.query.page) : 1,
          pageSize: req.query.pageSize ? Number(req.query.pageSize) : 50,
          search: req.query.search ? String(req.query.search) : undefined,
        };

    const result = await viewsService.getFilteredItems(boardId!, params, req.user?.userId);
    return sendSuccess(res, result);
  }
);
