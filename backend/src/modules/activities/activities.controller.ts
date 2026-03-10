import type { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types.js';
import * as activitiesService from './activities.service.js';
import { sendSuccess, sendCreated, sendPaginated, sendNoContent } from '../../utils/response.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

// ============================================================================
// LIST ACTIVITIES
// ============================================================================

export const listActivities = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const { type, dateFrom, dateTo, contactId, dealId, isCompleted, assignedToId, page, limit } = req.query;

    const { activities, pagination } = await activitiesService.listActivities(workspaceId!, {
      type: type as any,
      dateFrom: dateFrom as string,
      dateTo: dateTo as string,
      contactId: contactId as string,
      dealId: dealId as string,
      isCompleted: isCompleted as string,
      assignedToId: assignedToId as string,
      page: page as string,
      limit: limit as string,
    });

    return sendPaginated(res, activities, pagination);
  }
);

// ============================================================================
// GET SCHEDULE
// ============================================================================

export const getSchedule = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;

    const schedule = await activitiesService.getSchedule(workspaceId!, userId);
    return sendSuccess(res, schedule);
  }
);

// ============================================================================
// GET DAILY LOG
// ============================================================================

export const getDailyLog = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId, date } = req.params;

    const activities = await activitiesService.getDailyLog(workspaceId!, date!);
    return sendSuccess(res, activities);
  }
);

// ============================================================================
// GET ACTIVITY METRICS
// ============================================================================

export const getActivityMetrics = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;

    const metrics = await activitiesService.getActivityMetrics(workspaceId!);
    return sendSuccess(res, metrics);
  }
);

// ============================================================================
// CREATE ACTIVITY
// ============================================================================

export const createActivity = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;

    const activity = await activitiesService.createActivity(workspaceId!, userId, req.body);
    return sendCreated(res, activity);
  }
);

// ============================================================================
// GET ACTIVITY BY ID
// ============================================================================

export const getActivityById = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;

    const activity = await activitiesService.getActivityById(id!);
    return sendSuccess(res, activity);
  }
);

// ============================================================================
// UPDATE ACTIVITY
// ============================================================================

export const updateActivity = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;

    const activity = await activitiesService.updateActivity(id!, req.body);
    return sendSuccess(res, activity);
  }
);

// ============================================================================
// TOGGLE COMPLETE
// ============================================================================

export const toggleComplete = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;

    const activity = await activitiesService.toggleComplete(id!);
    return sendSuccess(res, activity);
  }
);

// ============================================================================
// DELETE ACTIVITY
// ============================================================================

export const deleteActivity = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;

    await activitiesService.deleteActivity(id!);
    return sendNoContent(res);
  }
);
