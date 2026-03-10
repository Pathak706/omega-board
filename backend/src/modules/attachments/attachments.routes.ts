import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { authenticate } from '../../middleware/authenticate';
import { validate } from '../../middleware/validate';
import { createAttachmentSchema, idParamSchema } from '../../schemas';
import * as attachmentController from './attachments.controller';

const router = Router();

// Ensure uploads directory exists
const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `attachment-${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max
  },
});

// GET /api/v1/attachments/item/:itemId - Get attachments for an item
router.get(
  '/item/:itemId',
  authenticate,
  attachmentController.getAttachmentsByItem
);

// POST /api/v1/attachments/item/:itemId - Create attachment for an item (JSON)
router.post(
  '/item/:itemId',
  authenticate,
  validate(createAttachmentSchema),
  attachmentController.createAttachment
);

// POST /api/v1/attachments/item/:itemId/upload - Upload file attachment
router.post(
  '/item/:itemId/upload',
  authenticate,
  upload.single('file'),
  attachmentController.uploadAttachment
);

// DELETE /api/v1/attachments/:id - Delete an attachment
router.delete(
  '/:id',
  authenticate,
  validate(idParamSchema, 'params'),
  attachmentController.deleteAttachment
);

export default router;
