import { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types';
import * as attachmentService from './attachments.service';
import { sendSuccess, sendCreated, sendNoContent, createPaginationMeta } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';
import { uploadFile } from '../../services/storage';

export const getAttachmentsByItem = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { itemId } = req.params;
    const userId = req.user!.userId;
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 20;

    const { attachments, total } = await attachmentService.getAttachmentsByItem(
      itemId!,
      userId,
      page,
      limit
    );
    return sendSuccess(res, {
      attachments,
      pagination: createPaginationMeta(page, limit, total),
    });
  }
);

export const createAttachment = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { itemId } = req.params;
    const userId = req.user!.userId;

    const attachment = await attachmentService.createAttachment(itemId!, userId, req.body);
    return sendCreated(res, attachment);
  }
);

export const deleteAttachment = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    await attachmentService.deleteAttachment(id!, userId);
    return sendNoContent(res);
  }
);

export const uploadAttachment = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { itemId } = req.params;
    const userId = req.user!.userId;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    // Upload to MinIO/local via storage service
    const result = await uploadFile(file, 'attachments');

    // Create the attachment record
    const attachment = await attachmentService.createAttachment(itemId!, userId, {
      fileName: file.originalname,
      fileUrl: result.url,
      fileSize: result.size,
      mimeType: result.mimeType,
    });

    return sendCreated(res, attachment);
  }
);
