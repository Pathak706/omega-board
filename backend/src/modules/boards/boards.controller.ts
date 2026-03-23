import { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types.js';
import * as boardService from './boards.service.js';
import { getCrmBoards as getCrmBoardsService } from '../crm-templates/crm-templates.service.js';
import { sendSuccess, sendCreated, sendNoContent } from '../../utils/response.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { getBoardRole } from '../../middleware/checkRole.js';

export const getCrmBoards = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;
    const boards = await getCrmBoardsService(workspaceId!, userId);
    return sendSuccess(res, { boards });
  }
);

export const getBoardsByWorkspace = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;

    const boards = await boardService.getBoardsByWorkspace(workspaceId!, userId);
    return sendSuccess(res, boards);
  }
);

export const getBoardById = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    
    // Check query params to control item loading
    const includeItems = req.query.includeItems === 'true';
    const itemLimit = req.query.itemLimit ? Number(req.query.itemLimit) : 100;

    const board = await boardService.getBoardById(id!, userId, { includeItems, itemLimit });
    
    // Get user's role for this board
    const { role } = await getBoardRole(userId, id!);
    
    return sendSuccess(res, { ...board, userRole: role });
  }
);

export const createBoard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;

    const board = await boardService.createBoard(workspaceId!, userId, req.body);
    return sendCreated(res, board);
  }
);

export const updateBoard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    const board = await boardService.updateBoard(id!, userId, req.body);
    return sendSuccess(res, board);
  }
);

export const deleteBoard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    await boardService.deleteBoard(id!, userId);
    return sendNoContent(res);
  }
);

export const duplicateBoard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const { name } = req.body;

    const board = await boardService.duplicateBoard(id!, userId, name);
    return sendCreated(res, board);
  }
);

export const syncSubitems = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    const result = await boardService.syncSubitemsForBoard(id!, userId);
    return sendSuccess(res, result);
  }
);

export const searchBoards = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const query = (req.query.q as string) || '';

    const boards = await boardService.searchBoards(query, userId);
    return sendSuccess(res, { boards });
  }
);

export const copyBoardToWorkspace = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const { targetWorkspaceId, name } = req.body;

    const board = await boardService.copyBoardToWorkspace(id!, targetWorkspaceId, userId, name);
    return sendCreated(res, { board });
  }
);

// ============================================================================
// TEMPLATES
// ============================================================================

export const getTemplates = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;
    const templates = await boardService.getTemplates(workspaceId!, userId);
    return sendSuccess(res, { templates, builtIn: boardService.BUILT_IN_TEMPLATES });
  }
);

export const saveAsTemplate = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const { name } = req.body;
    const template = await boardService.saveAsTemplate(id!, userId, name);
    return sendCreated(res, template);
  }
);

export const createFromTemplate = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;
    const { templateId, name } = req.body;
    const board = await boardService.createFromTemplate(templateId, workspaceId!, userId, name);
    return sendCreated(res, board);
  }
);

export const createFromBuiltInTemplate = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;
    const { templateIndex, name } = req.body;

    const template = boardService.BUILT_IN_TEMPLATES[templateIndex];
    if (!template) {
      return res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Invalid template index' } });
    }

    // Create board
    const board = await boardService.createBoard(workspaceId!, userId, {
      name: name || template.name,
      description: template.description,
      color: template.color,
      isTemplate: false,
    });

    // Add columns
    const { prisma } = await import('../../config/database.js');
    for (let i = 0; i < template.columns.length; i++) {
      const col = template.columns[i]!;
      await prisma.column.create({
        data: {
          boardId: board.id,
          title: col.title,
          type: col.type,
          position: i,
          settings: (col as any).settings || {},
        },
      });
    }

    // Add groups
    for (let i = 0; i < template.groups.length; i++) {
      await prisma.itemGroup.create({
        data: {
          boardId: board.id,
          name: template.groups[i]!,
          position: i,
          color: ['#579bfc', '#00c875', '#fdab3d', '#a25ddc', '#ff642e'][i % 5]!,
        },
      });
    }

    const fullBoard = await boardService.getBoardById(board.id, userId);
    return sendCreated(res, fullBoard);
  }
);

export const deleteTemplate = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    await boardService.deleteTemplate(id!, userId);
    return sendNoContent(res);
  }
);
