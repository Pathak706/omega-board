/**
 * Import Controller
 * API endpoints for importing Monday.com data
 */

import { Response } from 'express';
import { AuthenticatedRequest } from '../types/api.types';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess, sendCreated } from '../utils/response';
import { AppError } from '../utils/AppError';
import { importMondayBoard } from './import.service';
import { parseCSV, parseExcel } from './csv-parser';
import { MondayBoard, ImportConfig, DEFAULT_IMPORT_CONFIG } from './types';
import { fetchMondayBoard, fetchMondayBoards, verifyMondayToken } from './monday-api';

/**
 * POST /api/v1/import/json
 * Import a board from Monday.com JSON format
 */
export const importFromJson = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { workspaceId, boardData, options } = req.body;

    if (!workspaceId) {
      throw new AppError('workspaceId is required', 400);
    }

    if (!boardData) {
      throw new AppError('boardData is required', 400);
    }

    // Validate board data structure
    const mondayBoard = boardData as MondayBoard;
    if (!mondayBoard.name || !mondayBoard.columns || !mondayBoard.groups) {
      throw new AppError('Invalid board data structure. Required: name, columns, groups', 400);
    }

    // Merge options with defaults
    const importOptions: Partial<ImportConfig> & { workspaceId: string; creatorId: string } = {
      ...DEFAULT_IMPORT_CONFIG,
      ...options,
      workspaceId,
      creatorId: userId,
    };

    const result = await importMondayBoard(mondayBoard, importOptions);

    return sendCreated(res, {
      message: result.success ? 'Import completed successfully' : 'Import completed with errors',
      boardId: result.boardId,
      stats: result.stats,
      errors: result.errors,
      warnings: result.warnings,
      duration: `${result.duration}ms`,
    });
  }
);

/**
 * POST /api/v1/import/csv
 * Import a board from CSV content
 */
export const importFromCSV = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { 
      workspaceId, 
      csvContent,
      excelContent,
      boardName, 
      boardDescription,
      inferColumnTypes = true,
      importOptions 
    } = req.body;

    if (!workspaceId) {
      throw new AppError('workspaceId is required', 400);
    }

    if (!csvContent && !excelContent) {
      throw new AppError('csvContent or excelContent is required', 400);
    }

    if (!boardName) {
      throw new AppError('boardName is required', 400);
    }

    // Parse content to Monday.com format
    const mondayBoard = excelContent 
      ? parseExcel(excelContent, { boardName, boardDescription, inferColumnTypes })
      : parseCSV(csvContent, { boardName, boardDescription, inferColumnTypes });

    // Import the parsed board
    const options: Partial<ImportConfig> & { workspaceId: string; creatorId: string } = {
      ...DEFAULT_IMPORT_CONFIG,
      ...importOptions,
      workspaceId,
      creatorId: userId,
    };

    const result = await importMondayBoard(mondayBoard, options);

    return sendCreated(res, {
      message: result.success ? 'CSV import completed successfully' : 'CSV import completed with errors',
      boardId: result.boardId,
      stats: result.stats,
      errors: result.errors,
      warnings: result.warnings,
      duration: `${result.duration}ms`,
    });
  }
);

/**
 * POST /api/v1/import/preview
 * Preview import without committing (dry run)
 */
export const previewImport = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { workspaceId, boardData, csvContent, excelContent, boardName } = req.body;

    if (!workspaceId) {
      throw new AppError('workspaceId is required', 400);
    }

    let mondayBoard: MondayBoard;

    if (excelContent && boardName) {
      // Parse Excel (base64 encoded)
      mondayBoard = parseExcel(excelContent, {
        boardName,
        inferColumnTypes: true,
      });
    } else if (csvContent && boardName) {
      // Parse CSV
      mondayBoard = parseCSV(csvContent, {
        boardName,
        inferColumnTypes: true,
      });
    } else if (boardData) {
      mondayBoard = boardData as MondayBoard;
    } else {
      throw new AppError('Either csvContent/excelContent with boardName or boardData is required', 400);
    }

    // Run import in dry-run mode
    const result = await importMondayBoard(mondayBoard, {
      workspaceId,
      creatorId: userId,
      dryRun: true,
      mode: 'upsert',
      conflictResolution: 'overwrite',
      unknownUserStrategy: 'store_as_text',
      attachmentMode: 'link_only',
      batchSize: 100,
      source: 'json',
    });

    // Return preview data
    return sendSuccess(res, {
      preview: {
        boardName: mondayBoard.name,
        description: mondayBoard.description,
        columnsCount: mondayBoard.columns.length,
        groupsCount: mondayBoard.groups.length,
        itemsCount: (mondayBoard.items_page?.items || mondayBoard.items || []).length,
        columns: mondayBoard.columns.map(c => ({
          title: c.title,
          type: c.type,
        })),
        groups: mondayBoard.groups.map(g => ({
          name: g.title,
          color: g.color,
        })),
      },
      dryRunResult: {
        wouldCreate: result.stats,
        warnings: result.warnings,
        errors: result.errors,
      },
    });
  }
);

/**
 * GET /api/v1/import/templates
 * Get available import templates/examples
 */
export const getImportTemplates = asyncHandler(
  async (_req: AuthenticatedRequest, res: Response) => {
    const templates = [
      {
        id: 'basic_tasks',
        name: 'Basic Task List',
        description: 'Simple task list with status, assignee, and due date',
        csvExample: `Name,Group,Status,Assignee,Due Date,Priority
"Design homepage","To Do","Working on it","john@example.com","2024-02-15","High"
"Implement API","In Progress","Done","jane@example.com","2024-02-10","Medium"
"Write tests","Done","Stuck","bob@example.com","2024-02-20","Low"`,
        columns: ['Status', 'Assignee', 'Due Date', 'Priority'],
      },
      {
        id: 'project_board',
        name: 'Project Board',
        description: 'Full project board with timeline, budget, and progress',
        csvExample: `Name,Group,Status,Owner,Timeline,Budget,Progress,Notes
"Project Alpha","Active","On Track","alice@example.com","2024-01-01 - 2024-03-31","50000","75","Proceeding well"
"Project Beta","Planning","At Risk","bob@example.com","2024-02-01 - 2024-06-30","120000","25","Need more resources"`,
        columns: ['Status', 'Owner', 'Timeline', 'Budget', 'Progress', 'Notes'],
      },
      {
        id: 'crm_leads',
        name: 'CRM Leads',
        description: 'Sales leads with contact info and deal value',
        csvExample: `Name,Group,Status,Contact Email,Phone,Company,Deal Value,Next Follow-up
"Acme Corp Deal","Hot Leads","Negotiating","john@acme.com","+1-555-0100","Acme Corporation","75000","2024-02-01"
"Tech Startup","New Leads","Initial Contact","jane@startup.io","+1-555-0200","StartupIO","25000","2024-02-05"`,
        columns: ['Status', 'Contact Email', 'Phone', 'Company', 'Deal Value', 'Next Follow-up'],
      },
    ];

    return sendSuccess(res, { templates });
  }
);

/**
 * POST /api/v1/import/monday/verify
 * Verify Monday.com API token
 */
export const verifyMondayApiToken = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { apiToken } = req.body;

    if (!apiToken) {
      throw new AppError('apiToken is required', 400);
    }

    const result = await verifyMondayToken(apiToken);

    if (!result.valid) {
      throw new AppError('Invalid Monday.com API token', 401);
    }

    return sendSuccess(res, {
      valid: true,
      user: result.user,
      account: result.account,
    });
  }
);

/**
 * POST /api/v1/import/monday/boards
 * List available boards from Monday.com
 */
export const listMondayBoards = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { apiToken } = req.body;

    if (!apiToken) {
      throw new AppError('apiToken is required', 400);
    }

    const boards = await fetchMondayBoards(apiToken);

    return sendSuccess(res, { boards });
  }
);

/**
 * POST /api/v1/import/monday/board
 * Import a board directly from Monday.com API
 */
export const importFromMondayApi = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { workspaceId, apiToken, boardId, options } = req.body;

    if (!workspaceId) {
      throw new AppError('workspaceId is required', 400);
    }

    if (!apiToken) {
      throw new AppError('apiToken is required', 400);
    }

    if (!boardId) {
      throw new AppError('boardId is required', 400);
    }

    // Fetch board data from Monday.com
    const mondayBoard = await fetchMondayBoard(boardId, apiToken);

    // Import the board
    const importOptions: Partial<ImportConfig> & { workspaceId: string; creatorId: string } = {
      ...DEFAULT_IMPORT_CONFIG,
      ...options,
      workspaceId,
      creatorId: userId,
      source: 'api',
    };

    const result = await importMondayBoard(mondayBoard, importOptions);

    return sendCreated(res, {
      message: result.success ? 'Board imported successfully from Monday.com' : 'Import completed with errors',
      boardId: result.boardId,
      stats: result.stats,
      errors: result.errors,
      warnings: result.warnings,
      duration: `${result.duration}ms`,
    });
  }
);

/**
 * POST /api/v1/import/monday/preview
 * Preview a board from Monday.com before importing
 */
export const previewMondayBoard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { workspaceId, apiToken, boardId } = req.body;

    if (!workspaceId) {
      throw new AppError('workspaceId is required', 400);
    }

    if (!apiToken) {
      throw new AppError('apiToken is required', 400);
    }

    if (!boardId) {
      throw new AppError('boardId is required', 400);
    }

    // Fetch board data from Monday.com
    const mondayBoard = await fetchMondayBoard(boardId, apiToken);

    // Run import in dry-run mode
    const result = await importMondayBoard(mondayBoard, {
      workspaceId,
      creatorId: userId,
      dryRun: true,
      mode: 'upsert',
      conflictResolution: 'overwrite',
      unknownUserStrategy: 'store_as_text',
      attachmentMode: 'link_only',
      batchSize: 100,
      source: 'api',
    });

    // Return preview data
    return sendSuccess(res, {
      preview: {
        boardName: mondayBoard.name,
        description: mondayBoard.description,
        columnsCount: mondayBoard.columns.length,
        groupsCount: mondayBoard.groups.length,
        itemsCount: (mondayBoard.items || []).length,
        columns: mondayBoard.columns.map(c => ({
          title: c.title,
          type: c.type,
        })),
        groups: mondayBoard.groups.map(g => ({
          name: g.title,
          color: g.color,
        })),
      },
      dryRunResult: {
        wouldCreate: result.stats,
        warnings: result.warnings,
        errors: result.errors,
      },
    });
  }
);
