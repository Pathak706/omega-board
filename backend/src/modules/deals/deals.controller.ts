import type { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types.js';
import * as dealsService from './deals.service.js';
import { sendSuccess, sendCreated, sendPaginated, sendNoContent } from '../../utils/response.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

// ============================================================================
// LIST DEALS
// ============================================================================

export const listDeals = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { search, stage, type, ownerId, companyId, page, limit } = req.query;

    const { deals, pagination } = await dealsService.listDeals(workspaceId!, {
      search: search as string,
      stage: stage as any,
      type: type as any,
      ownerId: ownerId as string,
      companyId: companyId as string,
      page: page as string,
      limit: limit as string,
    });

    return sendPaginated(res, deals, pagination);
  }
);

// ============================================================================
// GET DEAL PIPELINE
// ============================================================================

export const getDealPipeline = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { type, ownerId } = req.query;

    const pipeline = await dealsService.getDealPipeline(workspaceId!, {
      type: type as any,
      ownerId: ownerId as string,
    });

    return sendSuccess(res, pipeline);
  }
);

// ============================================================================
// GET DEAL METRICS
// ============================================================================

export const getDealMetrics = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;

    const metrics = await dealsService.getDealMetrics(workspaceId!);
    return sendSuccess(res, metrics);
  }
);

// ============================================================================
// GET DEAL BY ID
// ============================================================================

export const getDealById = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;

    const deal = await dealsService.getDealById(id!);
    return sendSuccess(res, deal);
  }
);

// ============================================================================
// GET DEAL HISTORY
// ============================================================================

export const getDealHistory = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;

    const history = await dealsService.getDealHistory(id!);
    return sendSuccess(res, history);
  }
);

// ============================================================================
// CREATE DEAL
// ============================================================================

export const createDeal = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;

    const deal = await dealsService.createDeal(workspaceId!, userId, req.body);
    return sendCreated(res, deal);
  }
);

// ============================================================================
// UPDATE DEAL
// ============================================================================

export const updateDeal = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;

    const deal = await dealsService.updateDeal(id!, req.body);
    return sendSuccess(res, deal);
  }
);

// ============================================================================
// UPDATE DEAL STAGE
// ============================================================================

export const updateDealStage = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const { stage, notes } = req.body;

    const deal = await dealsService.updateDealStage(id!, userId, stage, notes);
    return sendSuccess(res, deal);
  }
);

// ============================================================================
// DELETE DEAL
// ============================================================================

export const deleteDeal = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;

    await dealsService.deleteDeal(id!);
    return sendNoContent(res);
  }
);

// ============================================================================
// LINK CONTACT
// ============================================================================

export const linkContact = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const { contactId, role } = req.body;

    const dealContact = await dealsService.linkContact(id!, contactId, role);
    return sendCreated(res, dealContact);
  }
);

// ============================================================================
// UNLINK CONTACT
// ============================================================================

export const unlinkContact = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id, contactId } = req.params;

    await dealsService.unlinkContact(id!, contactId!);
    return sendNoContent(res);
  }
);
