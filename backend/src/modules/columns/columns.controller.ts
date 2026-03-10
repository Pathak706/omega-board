import { Response } from 'express';
import { ColumnType } from '@prisma/client';
import { AuthenticatedRequest } from '../../types/api.types';
import * as columnService from './columns.service';
import { sendSuccess, sendCreated, sendNoContent } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';

// GET /api/v1/columns/board/:boardId
export const getColumnsByBoard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;
    const { withPreferences } = req.query;

    const columns = withPreferences === 'true'
      ? await columnService.getColumnsWithPreferences(boardId!, userId)
      : await columnService.getColumnsByBoard(boardId!, userId);
    return sendSuccess(res, columns);
  }
);

// POST /api/v1/columns/board/:boardId
export const createColumn = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;

    const column = await columnService.createColumn(boardId!, userId, req.body);
    return sendCreated(res, column);
  }
);

// PATCH /api/v1/columns/:id
export const updateColumn = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    const column = await columnService.updateColumn(id!, userId, req.body);
    return sendSuccess(res, column);
  }
);

// DELETE /api/v1/columns/:id
export const deleteColumn = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const hard = req.query.hard === 'true';

    await columnService.deleteColumn(id!, userId, hard);
    return sendNoContent(res);
  }
);

// POST /api/v1/columns/:id/restore
export const restoreColumn = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    const column = await columnService.restoreColumn(id!, userId);
    return sendSuccess(res, column);
  }
);

// PUT /api/v1/columns/board/:boardId/reorder
export const reorderColumns = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;
    const { columnIds } = req.body;

    const columns = await columnService.reorderColumns(boardId!, userId, columnIds);
    return sendSuccess(res, columns);
  }
);

// PATCH /api/v1/columns/:id/visibility
export const setColumnVisibility = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const { isHidden } = req.body;

    const preference = await columnService.setColumnVisibility(id!, userId, isHidden);
    return sendSuccess(res, preference);
  }
);

// PATCH /api/v1/columns/:id/width
export const setColumnWidth = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const { width } = req.body;

    const preference = await columnService.setColumnWidth(id!, userId, width);
    return sendSuccess(res, preference);
  }
);

// GET /api/v1/columns/board/:boardId/preferences
export const getBoardColumnPreferences = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;

    const preferences = await columnService.getBoardColumnPreferences(boardId!, userId);
    return sendSuccess(res, preferences);
  }
);

// GET /api/v1/columns/type-info
export const getTypeChangeInfo = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { fromType, toType } = req.query;

    if (!fromType || !toType) {
      return sendSuccess(res, {
        message: 'Provide fromType and toType query params',
        supportedTypes: Object.keys(ColumnType),
      });
    }

    const info = columnService.getTypeChangeInfo(
      fromType as ColumnType,
      toType as ColumnType
    );
    return sendSuccess(res, info);
  }
);

// GET /api/v1/columns/allowed-changes/:type
export const getAllowedTypeChanges = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { type } = req.params;

    const allowed = columnService.getAllowedTypeChanges(type as ColumnType);
    return sendSuccess(res, { fromType: type, allowedTypes: allowed });
  }
);
