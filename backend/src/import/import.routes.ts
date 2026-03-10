/**
 * Import Routes
 * API routes for Monday.com data import
 */

import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import * as importController from './import.controller';

const router = Router();

// All routes require authentication
router.use(authenticate);

// POST /api/v1/import/json - Import from Monday.com JSON format
router.post('/json', importController.importFromJson);

// POST /api/v1/import/csv - Import from CSV content
router.post('/csv', importController.importFromCSV);

// POST /api/v1/import/preview - Preview import without committing
router.post('/preview', importController.previewImport);

// GET /api/v1/import/templates - Get import templates/examples
router.get('/templates', importController.getImportTemplates);

// Monday.com API direct import routes
// POST /api/v1/import/monday/verify - Verify Monday.com API token
router.post('/monday/verify', importController.verifyMondayApiToken);

// POST /api/v1/import/monday/boards - List available boards from Monday.com
router.post('/monday/boards', importController.listMondayBoards);

// POST /api/v1/import/monday/preview - Preview a board from Monday.com
router.post('/monday/preview', importController.previewMondayBoard);

// POST /api/v1/import/monday/board - Import a board from Monday.com API
router.post('/monday/board', importController.importFromMondayApi);

export default router;
