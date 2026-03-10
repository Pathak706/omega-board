import { Request, Response } from 'express';
import * as syncService from './sync.service';
import { sendSuccess, sendCreated } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';
import { AppError } from '../../utils/AppError';

export const syncProject = asyncHandler(
  async (req: Request, res: Response) => {
    const projectData = req.body;

    if (!projectData.omegaProjectId || !projectData.name) {
      throw new AppError('omegaProjectId and name are required', 400);
    }

    const result = await syncService.syncProject(projectData);
    
    if (result.action === 'created') {
      return sendCreated(res, result);
    }
    return sendSuccess(res, result);
  }
);

export const getProjectByOmegaId = asyncHandler(
  async (req: Request, res: Response) => {
    const omegaId = req.params.omegaId;
    const omegaProjectId = parseInt(omegaId || '', 10);

    if (isNaN(omegaProjectId)) {
      throw new AppError('Invalid omegaId parameter', 400);
    }

    const item = await syncService.getProjectByOmegaId(omegaProjectId);
    
    if (!item) {
      throw new AppError('Project not found', 404);
    }

    return sendSuccess(res, item);
  }
);

export const batchSyncProjects = asyncHandler(
  async (req: Request, res: Response) => {
    const { projects } = req.body;

    if (!Array.isArray(projects) || projects.length === 0) {
      throw new AppError('projects array is required and must not be empty', 400);
    }

    // Validate each project has required fields
    for (const project of projects) {
      if (!project.omegaProjectId || !project.name) {
        throw new AppError('Each project must have omegaProjectId and name', 400);
      }
    }

    const results = await syncService.batchSyncProjects(projects);
    
    return sendSuccess(res, {
      total: results.length,
      created: results.filter(r => r.action === 'created').length,
      updated: results.filter(r => r.action === 'updated').length,
      results
    });
  }
);

export const getSyncInfo = asyncHandler(
  async (_req: Request, res: Response) => {
    return sendSuccess(res, {
      boardId: syncService.getBoardId(),
      status: 'ready'
    });
  }
);
