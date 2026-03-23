import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types';
import * as formService from './forms.service';
import { sendSuccess, sendCreated, sendNoContent } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';

// ============================================================================
// ADMIN (Authenticated)
// ============================================================================

export const getFormsByBoard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;
    const forms = await formService.getFormsByBoard(boardId!, userId);
    return sendSuccess(res, forms);
  }
);

export const getFormsByWorkspace = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;
    const forms = await formService.getFormsByWorkspace(workspaceId!, userId);
    return sendSuccess(res, forms);
  }
);

export const getFormById = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const form = await formService.getFormById(id!, userId);
    return sendSuccess(res, form);
  }
);

export const createForm = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;
    const form = await formService.createForm(boardId!, userId, req.body);
    return sendCreated(res, form);
  }
);

export const updateForm = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const form = await formService.updateForm(id!, userId, req.body);
    return sendSuccess(res, form);
  }
);

export const deleteForm = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    await formService.deleteForm(id!, userId);
    return sendNoContent(res);
  }
);

export const getSubmissions = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const limit = Number(req.query.limit) || 50;
    const submissions = await formService.getSubmissions(id!, userId, limit);
    return sendSuccess(res, submissions);
  }
);

// ============================================================================
// PUBLIC (No Auth)
// ============================================================================

export const getPublicForm = asyncHandler(
  async (req: Request, res: Response) => {
    const { slug } = req.params;
    const form = await formService.getPublicForm(slug!);
    return sendSuccess(res, form);
  }
);

export const submitForm = asyncHandler(
  async (req: Request, res: Response) => {
    const { slug } = req.params;
    const ip = req.ip || req.socket.remoteAddress;
    const result = await formService.submitForm(slug!, req.body, ip);
    return sendCreated(res, result);
  }
);
