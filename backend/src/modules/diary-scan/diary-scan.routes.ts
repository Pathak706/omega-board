import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import * as controller from './diary-scan.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { AppError } from '../../utils/AppError.js';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

router.use(authenticate);

// ============================================================================
// MULTER CONFIG (images + PDFs + documents)
// ============================================================================

const uploadsDir = path.join(process.cwd(), 'uploads', 'diary-scans');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `diary-${uniqueSuffix}${ext}`);
  },
});

const fileFilter = (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.gif', '.pdf', '.doc', '.docx'];
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowed.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Supported files: images (jpg, png, webp, heic, gif), PDF, DOC/DOCX'));
  }
};

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter,
});

// ============================================================================
// VALIDATION
// ============================================================================

function validateBody(schema: z.ZodSchema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const message = result.error.errors.map((e) => e.message).join(', ');
      throw new AppError(message, 400);
    }
    req.body = result.data;
    next();
  };
}

const processSchema = z.object({
  workspaceId: z.string().min(1, 'workspaceId is required'),
});

const resolveDecisionSchema = z.object({
  workspaceId: z.string().min(1),
}).passthrough(); // Allow additional fields for resolution data

// ============================================================================
// ROUTES
// ============================================================================

// Multer error handler wrapper
const handleUpload = (req: Request, res: Response, next: NextFunction) => {
  upload.array('files', 10)(req, res, (err: any) => {
    if (err instanceof multer.MulterError) {
      return next(new AppError(err.message, 400));
    }
    if (err) {
      return next(new AppError(err.message || 'File upload error', 400));
    }
    next();
  });
};

// Upload files (up to 10 images/PDFs/docs at once)
router.post('/workspace/:workspaceId/upload', handleUpload, controller.uploadScan);

// Process scan — triggers async agent pipeline, returns immediately
router.post('/:scanId/process', validateBody(processSchema), controller.processScan);

// Get pending decisions for a scan
router.get('/:scanId/decisions', controller.getDecisions);

// Resolve a specific decision
router.post('/:scanId/decisions/:decisionId/resolve', validateBody(resolveDecisionSchema), controller.resolveDecisionHandler);

// Skip a specific decision
router.post('/:scanId/decisions/:decisionId/skip', controller.skipDecisionHandler);

// Get scan by ID (includes decisions and auto-created summary)
router.get('/:scanId', controller.getScan);

// List scans for workspace
router.get('/workspace/:workspaceId', controller.listScans);

export default router;
