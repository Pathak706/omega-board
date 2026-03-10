import type { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types.js';
import * as diaryScanService from './diary-scan.service.js';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const uploadScan = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;
    const files = req.files as Express.Multer.File[] | undefined;

    if (!files || files.length === 0) {
      return res.status(400).json({ success: false, message: 'No files uploaded' });
    }

    const fileUrls = files.map((f) => f.path);
    const scan = await diaryScanService.createScan(workspaceId!, userId, fileUrls);
    return sendCreated(res, scan);
  }
);

export const extractScan = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { scanId } = req.params;
    const { workspaceId } = req.body;

    const result = await diaryScanService.extractFromScan(scanId!, workspaceId);
    return sendSuccess(res, result);
  }
);

export const confirmScan = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { scanId } = req.params;
    const userId = req.user!.userId;
    const { workspaceId, ...confirmedData } = req.body;

    const result = await diaryScanService.confirmScan(scanId!, workspaceId, userId, confirmedData);
    return sendSuccess(res, result);
  }
);

export const getScan = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { scanId } = req.params;
    const scan = await diaryScanService.getScan(scanId!);
    return sendSuccess(res, scan);
  }
);

export const listScans = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { page, limit } = req.query;

    const { scans, pagination } = await diaryScanService.listScans(workspaceId!, {
      page: page as string,
      limit: limit as string,
    });

    return sendPaginated(res, scans, pagination);
  }
);
