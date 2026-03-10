import type { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types.js';
import * as serviceTasksService from './service-tasks.service.js';
import { sendSuccess, sendCreated, sendPaginated, sendNoContent } from '../../utils/response.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const listServiceTasks = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { contactId, type, status, priority, assignedToId, dueDateFrom, dueDateTo, page, limit } = req.query;

    const { tasks, pagination } = await serviceTasksService.listServiceTasks(workspaceId!, {
      contactId: contactId as string,
      type: type as string,
      status: status as string,
      priority: priority as string,
      assignedToId: assignedToId as string,
      dueDateFrom: dueDateFrom as string,
      dueDateTo: dueDateTo as string,
      page: page as string,
      limit: limit as string,
    });

    return sendPaginated(res, tasks, pagination);
  }
);

export const listOverdueTasks = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const tasks = await serviceTasksService.listOverdueTasks(workspaceId!);
    return sendSuccess(res, tasks);
  }
);

export const getServiceTaskById = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const task = await serviceTasksService.getServiceTaskById(id!);
    return sendSuccess(res, task);
  }
);

export const createServiceTask = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;
    const task = await serviceTasksService.createServiceTask(workspaceId!, userId, req.body);
    return sendCreated(res, task);
  }
);

export const updateServiceTask = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const task = await serviceTasksService.updateServiceTask(id!, req.body);
    return sendSuccess(res, task);
  }
);

export const completeServiceTask = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const result = await serviceTasksService.completeServiceTask(id!);
    return sendSuccess(res, result);
  }
);

export const deleteServiceTask = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    await serviceTasksService.deleteServiceTask(id!);
    return sendNoContent(res);
  }
);
