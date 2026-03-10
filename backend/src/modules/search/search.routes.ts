// ============================================================================
// SEARCH ROUTES
// ============================================================================

import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import * as searchController from './search.controller';

const router = Router();

// All search routes require authentication
router.use(authenticate);

// GET /api/v1/search - Global search
router.get('/', searchController.globalSearch);

// GET /api/v1/search/suggestions - Autocomplete suggestions
router.get('/suggestions', searchController.getSuggestions);

// GET /api/v1/search/status - Check search availability
router.get('/status', searchController.getSearchStatus);

export default router;
