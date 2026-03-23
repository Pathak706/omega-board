/**
 * Migration Routes
 * Routes for file upload and migration job management
 */

import { Router } from 'express';
import multer from 'multer';
import * as path from 'path';
import * as fs from 'fs';
import { authenticate } from '../middleware/authenticate';
import * as migrationController from './migration.controller';
import { DEFAULT_UPLOAD_CONFIG } from './types';

// Ensure temp directory exists (still needed for parsed data)
const tempDir = DEFAULT_UPLOAD_CONFIG.tempDirectory;
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

const fileFilter = (
  _req: Express.Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (DEFAULT_UPLOAD_CONFIG.allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error(`Invalid file type. Allowed: ${DEFAULT_UPLOAD_CONFIG.allowedExtensions.join(', ')}`));
  }
};

// Migration files are temporary (parsed then discarded) — write to temp disk
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, tempDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `migration-${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: DEFAULT_UPLOAD_CONFIG.maxFileSizeBytes,
  },
});

const router = Router();

// All routes require authentication
router.use(authenticate);

// POST /api/migration/upload - Upload and parse a file
router.post('/upload', upload.single('file'), migrationController.uploadAndParse);

// GET /api/migration/jobs - List migration jobs for a workspace
router.get('/jobs', migrationController.listJobs);

// GET /api/migration/jobs/:jobId - Get a specific job
router.get('/jobs/:jobId', migrationController.getJob);

// GET /api/migration/jobs/:jobId/preview - Get import preview for wizard
router.get('/jobs/:jobId/preview', migrationController.getImportPreview);

// DELETE /api/migration/jobs/:jobId - Delete a job
router.delete('/jobs/:jobId', migrationController.deleteJob);

// POST /api/migration/jobs/:jobId/import - Import a parsed job (legacy, use /execute)
router.post('/jobs/:jobId/import', migrationController.importJob);

// POST /api/migration/jobs/:jobId/execute - Execute import with batch processing
router.post('/jobs/:jobId/execute', migrationController.executeImport);

// POST /api/migration/jobs/:jobId/rollback - Rollback a completed import
router.post('/jobs/:jobId/rollback', migrationController.rollbackJob);

export default router;
