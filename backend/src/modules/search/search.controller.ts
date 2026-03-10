// ============================================================================
// SEARCH CONTROLLER - API endpoints for search
// ============================================================================

import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/response';
import * as searchService from './search.service';

// ============================================================================
// GET /api/v1/search - Global search
// ============================================================================

export const globalSearch = asyncHandler(
  async (req: Request, res: Response) => {
    const { query, workspaceId, boardId, type, limit, offset } = req.query;

    if (!query || typeof query !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Query parameter is required',
      });
    }

    const results = await searchService.search({
      query,
      workspaceId: workspaceId as string | undefined,
      boardId: boardId as string | undefined,
      type: type as 'item' | 'comment' | 'all' | undefined,
      limit: limit ? parseInt(limit as string, 10) : 20,
      offset: offset ? parseInt(offset as string, 10) : 0,
    });

    return sendSuccess(res, {
      query,
      results,
      count: results.length,
    });
  }
);

// ============================================================================
// GET /api/v1/search/suggestions - Autocomplete suggestions
// ============================================================================

export const getSuggestions = asyncHandler(
  async (req: Request, res: Response) => {
    const { query, workspaceId } = req.query;

    if (!query || typeof query !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Query parameter is required',
      });
    }

    const suggestions = await searchService.getSuggestions(
      query,
      workspaceId as string | undefined
    );

    return sendSuccess(res, { suggestions });
  }
);

// ============================================================================
// GET /api/v1/search/status - Check search availability
// ============================================================================

export const getSearchStatus = asyncHandler(
  async (_req: Request, res: Response) => {
    const available = await searchService.isSearchAvailable();

    return sendSuccess(res, {
      available,
      engine: 'meilisearch',
    });
  }
);

export default {
  globalSearch,
  getSuggestions,
  getSearchStatus,
};
