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
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB per file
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

const extractSchema = z.object({
  workspaceId: z.string().min(1, 'workspaceId is required'),
});

const confirmedContactSchema = z.object({
  existingContactId: z.string().optional(),
  firstName: z.string().min(1),
  lastName: z.string(),
  email: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  type: z.string().optional(),
  notes: z.string().optional().nullable(),
});

const confirmedInvestmentSchema = z.object({
  contactIndex: z.number().int().min(0),
  productId: z.string().optional(),
  amount: z.number().positive(),
  purchaseDate: z.string().optional(),
  notes: z.string().optional().nullable(),
});

const confirmedServiceTaskSchema = z.object({
  contactIndex: z.number().int().min(0),
  title: z.string().min(1),
  type: z.string().optional(),
  priority: z.string().optional(),
  dueDate: z.string(),
  description: z.string().optional().nullable(),
});

const confirmedDealSchema = z.object({
  name: z.string().min(1),
  type: z.string(),
  value: z.number().optional().nullable(),
  stage: z.string().optional(),
});

const confirmScanSchema = z.object({
  workspaceId: z.string().min(1),
  activity: z.object({
    type: z.string(),
    subject: z.string().min(1),
    description: z.string().optional().nullable(),
    date: z.string().optional().nullable(),
    channel: z.string().optional().nullable(),
    duration: z.number().optional().nullable(),
    outcome: z.string().optional().nullable(),
  }),
  contacts: z.array(confirmedContactSchema),
  investments: z.array(confirmedInvestmentSchema),
  serviceTasks: z.array(confirmedServiceTaskSchema),
  deals: z.array(confirmedDealSchema),
});

// ============================================================================
// ROUTES
// ============================================================================

// Upload files (up to 10 images/PDFs/docs at once)
router.post('/workspace/:workspaceId/upload', upload.array('files', 10), controller.uploadScan);

// Extract data from uploaded image (calls Claude API)
router.post('/:scanId/extract', validateBody(extractSchema), controller.extractScan);

// Confirm and create entities from reviewed data
router.post('/:scanId/confirm', validateBody(confirmScanSchema), controller.confirmScan);

// Get scan by ID
router.get('/:scanId', controller.getScan);

// List scans for workspace
router.get('/workspace/:workspaceId', controller.listScans);

export default router;
