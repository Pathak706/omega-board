import { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types';
import * as itemService from './items.service';
import { sendSuccess, sendCreated, sendNoContent, sendPaginated } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';

export const getItemsByBoard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;
    const { page, limit, groupId, search, parentId } = req.query;

    const result = await itemService.getItemsByBoard(
      boardId!,
      userId,
      {
        groupId: groupId as string,
        search: search as string,
        parentId: parentId as string | undefined,
      },
      Number(page) || 1,
      Number(limit) || 20
    );

    return sendPaginated(res, result.items, result.pagination);
  }
);

export const getItemById = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    const item = await itemService.getItemById(id!, userId);
    return sendSuccess(res, item);
  }
);

export const createItem = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;

    const item = await itemService.createItem(boardId!, userId, req.body);
    return sendCreated(res, item);
  }
);

export const updateItem = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    const item = await itemService.updateItem(id!, userId, req.body);
    return sendSuccess(res, item);
  }
);

export const deleteItem = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    await itemService.deleteItem(id!, userId);
    return sendNoContent(res);
  }
);

export const updateItemValue = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id, columnId } = req.params;
    const userId = req.user!.userId;
    const { value } = req.body;

    const itemValue = await itemService.updateItemValue(id!, columnId!, userId, value);
    return sendSuccess(res, itemValue);
  }
);

export const batchUpdateItemValues = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const { values } = req.body;

    const item = await itemService.batchUpdateItemValues(id!, userId, values);
    return sendSuccess(res, item);
  }
);

export const moveItem = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const { groupId, position } = req.body;

    const item = await itemService.moveItem(id!, userId, groupId, position);
    return sendSuccess(res, item);
  }
);

export const reorderItems = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { groupId, itemIds } = req.body;

    const result = await itemService.reorderItems(groupId, userId, itemIds);
    return sendSuccess(res, result);
  }
);
