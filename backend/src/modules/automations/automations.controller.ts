import { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types';
import * as automationService from './automations.service';
import { sendSuccess, sendCreated, sendNoContent } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';

export const getAutomationsByBoard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;
    const automations = await automationService.getAutomationsByBoard(boardId!, userId);
    return sendSuccess(res, automations);
  }
);

export const getAutomation = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const automation = await automationService.getAutomation(id!, userId);
    return sendSuccess(res, automation);
  }
);

export const createAutomation = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;
    const automation = await automationService.createAutomation(boardId!, userId, req.body);
    return sendCreated(res, automation);
  }
);

export const updateAutomation = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const automation = await automationService.updateAutomation(id!, userId, req.body);
    return sendSuccess(res, automation);
  }
);

export const deleteAutomation = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    await automationService.deleteAutomation(id!, userId);
    return sendNoContent(res);
  }
);

export const getAutomationLogs = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const limit = Number(req.query.limit) || 50;
    const logs = await automationService.getAutomationLogs(id!, userId, limit);
    return sendSuccess(res, logs);
  }
);
