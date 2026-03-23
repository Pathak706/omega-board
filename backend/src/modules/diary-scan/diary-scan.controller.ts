import type { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types.js';
import * as diaryScanService from './diary-scan.service.js';
import { runAgentPipeline } from './diary-scan.pipeline.js';
import { sendSuccess, sendCreated, sendPaginated } from '../../utils/response.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { emitToScan } from '../../websocket/socket.js';
import { uploadFile } from '../../services/storage.js';

export const uploadScan = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;
    const files = req.files as Express.Multer.File[] | undefined;

    if (!files || files.length === 0) {
      return res.status(400).json({ success: false, message: 'No files uploaded' });
    }

    // Upload each file to MinIO/local via storage service
    const fileUrls: string[] = [];
    for (const file of files) {
      const result = await uploadFile(file, 'diary-scans');
      fileUrls.push(result.url);
    }

    const scan = await diaryScanService.createScan(workspaceId!, userId, fileUrls);
    return sendCreated(res, scan);
  }
);

// Triggers the async agent pipeline — returns immediately
export const processScan = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { scanId } = req.params;
    const { workspaceId } = req.body;
    const userId = req.user!.userId;

    // Verify scan exists and belongs to workspace
    const scan = await diaryScanService.getScan(scanId!);
    if (scan.workspaceId !== workspaceId) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    // Guard: only allow processing from UPLOADED or FAILED status
    if (!['UPLOADED', 'FAILED'].includes(scan.status)) {
      return res.status(400).json({ success: false, message: `Cannot process scan in ${scan.status} status` });
    }

    // Fire-and-forget: pipeline runs async, streams progress via Socket.io
    runAgentPipeline(scanId!, workspaceId, userId).catch((err) => {
      console.error('[Pipeline] Unhandled pipeline error:', err);
    });

    return sendSuccess(res, { status: 'processing', scanId });
  }
);

// Keep old extract endpoint for backward compatibility
export const extractScan = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { scanId } = req.params;
    const { workspaceId } = req.body;

    const result = await diaryScanService.extractFromScan(scanId!, workspaceId);
    return sendSuccess(res, result);
  }
);

export const getScan = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { scanId } = req.params;
    const scan = await diaryScanService.getScanWithDecisions(scanId!);
    return sendSuccess(res, scan);
  }
);

export const getDecisions = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { scanId } = req.params;
    const decisions = await diaryScanService.getPendingDecisions(scanId!);
    return sendSuccess(res, decisions);
  }
);

export const resolveDecisionHandler = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { scanId, decisionId } = req.params;
    const userId = req.user!.userId;
    const { workspaceId, ...resolution } = req.body;

    const result = await diaryScanService.resolveDecision(scanId!, decisionId!, workspaceId, userId, resolution);

    // Emit entity created event via socket
    if (result) {
      emitToScan(scanId!, 'scan:entityCreated', {
        scanId,
        entityType: result.entityType,
        entity: { id: result.id, label: result.label, detail: result.detail },
      });
    }

    return sendSuccess(res, result);
  }
);

export const skipDecisionHandler = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { scanId, decisionId } = req.params;
    await diaryScanService.skipDecision(scanId!, decisionId!);
    return sendSuccess(res, { status: 'skipped' });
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
