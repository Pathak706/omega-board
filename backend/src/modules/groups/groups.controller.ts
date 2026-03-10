import { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types';
import * as groupService from './groups.service';
import { sendSuccess, sendCreated, sendNoContent } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';

export const getGroupsByBoard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;

    const groups = await groupService.getGroupsByBoard(boardId!, userId);
    return sendSuccess(res, groups);
  }
);

export const createGroup = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;

    const group = await groupService.createGroup(boardId!, userId, req.body);
    return sendCreated(res, group);
  }
);

export const updateGroup = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    const group = await groupService.updateGroup(id!, userId, req.body);
    return sendSuccess(res, group);
  }
);

export const deleteGroup = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    await groupService.deleteGroup(id!, userId);
    return sendNoContent(res);
  }
);

export const reorderGroups = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;
    const { groupIds } = req.body;

    const groups = await groupService.reorderGroups(boardId!, userId, groupIds);
    return sendSuccess(res, groups);
  }
);
