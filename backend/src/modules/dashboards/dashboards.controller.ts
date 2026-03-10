import { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types.js';
import * as dashboardService from './dashboards.service.js';
import { sendSuccess, sendCreated } from '../../utils/response.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

// GET /api/v1/dashboards/workspace/:workspaceId
export const getDashboardsByWorkspace = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;

    const dashboards = await dashboardService.getDashboardsByWorkspace(workspaceId!, userId);
    return sendSuccess(res, { dashboards });
  }
);

// GET /api/v1/dashboards/:id
export const getDashboardById = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    const dashboard = await dashboardService.getDashboardById(id!, userId);
    return sendSuccess(res, { dashboard });
  }
);

// POST /api/v1/dashboards/workspace/:workspaceId
export const createDashboard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;

    const dashboard = await dashboardService.createDashboard(workspaceId!, userId, req.body);
    return sendCreated(res, { dashboard });
  }
);

// PATCH /api/v1/dashboards/:id
export const updateDashboard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    const dashboard = await dashboardService.updateDashboard(id!, userId, req.body);
    return sendSuccess(res, { dashboard });
  }
);

// DELETE /api/v1/dashboards/:id
export const deleteDashboard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    await dashboardService.deleteDashboard(id!, userId);
    return sendSuccess(res, { message: 'Dashboard deleted' });
  }
);

// GET /api/v1/dashboards/workspace/:workspaceId/boards
export const getAvailableBoards = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { workspaceId } = req.params;
    const userId = req.user!.userId;

    const boards = await dashboardService.getAvailableBoards(workspaceId!, userId);
    return sendSuccess(res, { boards });
  }
);

// ============================================================================
// WIDGET ENDPOINTS
// ============================================================================

// POST /api/v1/dashboards/:dashboardId/widgets
export const createWidget = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { dashboardId } = req.params;
    const userId = req.user!.userId;

    const widget = await dashboardService.createWidget(dashboardId!, userId, req.body);
    return sendCreated(res, { widget });
  }
);

// PATCH /api/v1/dashboards/widgets/:widgetId
export const updateWidget = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { widgetId } = req.params;
    const userId = req.user!.userId;

    const widget = await dashboardService.updateWidget(widgetId!, userId, req.body);
    return sendSuccess(res, { widget });
  }
);

// DELETE /api/v1/dashboards/widgets/:widgetId
export const deleteWidget = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { widgetId } = req.params;
    const userId = req.user!.userId;

    await dashboardService.deleteWidget(widgetId!, userId);
    return sendSuccess(res, { message: 'Widget deleted' });
  }
);

// GET /api/v1/dashboards/widgets/:widgetId/data
export const getWidgetData = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { widgetId } = req.params;
    const userId = req.user!.userId;

    const data = await dashboardService.getWidgetData(widgetId!, userId);
    return sendSuccess(res, { data });
  }
);
