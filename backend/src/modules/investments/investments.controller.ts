import type { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types.js';
import * as investmentsService from './investments.service.js';
import { sendSuccess, sendCreated, sendPaginated, sendNoContent } from '../../utils/response.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const listInvestments = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { contactId, productId, status, dateFrom, dateTo, page, limit } = req.query;

    const { investments, pagination } = await investmentsService.listInvestments(workspaceId!, {
      contactId: contactId as string,
      productId: productId as string,
      status: status as string,
      dateFrom: dateFrom as string,
      dateTo: dateTo as string,
      page: page as string,
      limit: limit as string,
    });

    return sendPaginated(res, investments, pagination);
  }
);

export const getInvestmentSummary = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const summary = await investmentsService.getInvestmentSummary(workspaceId!);
    return sendSuccess(res, summary);
  }
);

export const getInvestmentById = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const investment = await investmentsService.getInvestmentById(id!);
    return sendSuccess(res, investment);
  }
);

export const createInvestment = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;
    const investment = await investmentsService.createInvestment(workspaceId!, userId, req.body);
    return sendCreated(res, investment);
  }
);

export const updateInvestment = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const investment = await investmentsService.updateInvestment(id!, req.body);
    return sendSuccess(res, investment);
  }
);

export const deleteInvestment = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    await investmentsService.deleteInvestment(id!);
    return sendNoContent(res);
  }
);
