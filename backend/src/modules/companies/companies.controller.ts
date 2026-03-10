import type { Request, Response } from 'express';
import * as companyService from './companies.service.js';
import { sendSuccess, sendCreated, sendPaginated, sendNoContent } from '../../utils/response.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const listCompanies = asyncHandler(
  async (req: Request, res: Response) => {
    const { workspaceId } = req.params;
    const result = await companyService.listCompanies(workspaceId!, req.query as any);
    return sendPaginated(res, result.data, result.pagination);
  }
);

export const getCompanyById = asyncHandler(
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const company = await companyService.getCompanyById(id!);
    return sendSuccess(res, company);
  }
);

export const createCompany = asyncHandler(
  async (req: Request, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;
    const company = await companyService.createCompany(workspaceId!, userId, req.body);
    return sendCreated(res, company);
  }
);

export const updateCompany = asyncHandler(
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const company = await companyService.updateCompany(id!, req.body);
    return sendSuccess(res, company);
  }
);

export const deleteCompany = asyncHandler(
  async (req: Request, res: Response) => {
    const { id } = req.params;
    await companyService.deleteCompany(id!);
    return sendNoContent(res);
  }
);
