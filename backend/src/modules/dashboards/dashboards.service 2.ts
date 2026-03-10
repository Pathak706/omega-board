import { prisma } from '../../config/database.js';
import { Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError.js';

// Helper to log dashboard activity (uses first board in workspace or skips if none)
async function logDashboardActivity(
  workspaceId: string,
  userId: string,
  action: string,
  entity: string,
  changes: Record<string, unknown>
) {
  try {
    // Find any board in the workspace to associate the log with
    const board = await prisma.board.findFirst({
      where: { workspaceId, deletedAt: null },
      select: { id: true },
    });
    if (board) {
      await prisma.activityLog.create({
        data: {
          boardId: board.id,
          userId,
          action,
          entity,
          changes: changes as Prisma.InputJsonValue,
        },
      });
    }
  } catch (error) {
    console.error('Failed to log dashboard activity:', error);
  }
}

export interface CreateDashboardInput {
  name: string;
  description?: string;
  privacy?: 'MAIN' | 'PRIVATE';
}

export interface UpdateDashboardInput {
  name?: string;
  description?: string;
  privacy?: 'MAIN' | 'PRIVATE';
}

export interface CreateWidgetInput {
  name: string;
  type?: string;
  gridX?: number;
  gridY?: number;
  gridW?: number;
  gridH?: number;
  config?: Record<string, unknown>;
}

export interface UpdateWidgetInput {
  name?: string;
  type?: string;
  gridX?: number;
  gridY?: number;
  gridW?: number;
  gridH?: number;
  config?: Record<string, unknown>;
}

// Get all dashboards for a workspace
export async function getDashboardsByWorkspace(workspaceId: string, userId: string) {
  // Get dashboards that are either MAIN (visible to all) or PRIVATE and created by the user
  return prisma.dashboard.findMany({
    where: {
      workspaceId,
      deletedAt: null,
      OR: [
        { privacy: 'MAIN' },
        { privacy: 'PRIVATE', createdById: userId },
      ],
    },
    include: {
      createdBy: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
      _count: {
        select: { widgets: true },
      },
    },
    orderBy: { position: 'asc' },
  });
}

// Get a single dashboard with widgets
export async function getDashboardById(dashboardId: string, userId: string) {
  const dashboard = await prisma.dashboard.findFirst({
    where: {
      id: dashboardId,
      deletedAt: null,
      OR: [
        { privacy: 'MAIN' },
        { privacy: 'PRIVATE', createdById: userId },
      ],
    },
    include: {
      createdBy: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
      widgets: {
        orderBy: [{ gridY: 'asc' }, { gridX: 'asc' }],
      },
      workspace: {
        select: { id: true, name: true },
      },
    },
  });

  if (!dashboard) {
    throw new AppError('Dashboard not found', 404);
  }

  return dashboard;
}

// Create a new dashboard
export async function createDashboard(
  workspaceId: string,
  userId: string,
  data: CreateDashboardInput
) {
  // Get max position
  const maxPosition = await prisma.dashboard.aggregate({
    where: { workspaceId, deletedAt: null },
    _max: { position: true },
  });

  const dashboard = await prisma.dashboard.create({
    data: {
      name: data.name,
      description: data.description,
      privacy: data.privacy || 'MAIN',
      position: (maxPosition._max.position ?? -1) + 1,
      workspaceId,
      createdById: userId,
    },
    include: {
      createdBy: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
    },
  });

  // Log activity
  await logDashboardActivity(workspaceId, userId, 'created', 'dashboard', { name: data.name });

  return dashboard;
}

// Update a dashboard
export async function updateDashboard(
  dashboardId: string,
  userId: string,
  data: UpdateDashboardInput
) {
  const dashboard = await prisma.dashboard.findFirst({
    where: { id: dashboardId, deletedAt: null },
  });

  if (!dashboard) {
    throw new AppError('Dashboard not found', 404);
  }

  // Only creator can update
  if (dashboard.createdById !== userId) {
    throw new AppError('Only the creator can update this dashboard', 403);
  }

  const updatedDashboard = await prisma.dashboard.update({
    where: { id: dashboardId },
    data: {
      name: data.name,
      description: data.description,
      privacy: data.privacy,
    },
    include: {
      createdBy: {
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      },
    },
  });

  // Log activity
  await logDashboardActivity(dashboard.workspaceId, userId, 'updated', 'dashboard', { name: data.name, ...data });

  return updatedDashboard;
}

// Delete a dashboard (soft delete)
export async function deleteDashboard(dashboardId: string, userId: string) {
  const dashboard = await prisma.dashboard.findFirst({
    where: { id: dashboardId, deletedAt: null },
  });

  if (!dashboard) {
    throw new AppError('Dashboard not found', 404);
  }

  // Only creator can delete
  if (dashboard.createdById !== userId) {
    throw new AppError('Only the creator can delete this dashboard', 403);
  }

  const deletedDashboard = await prisma.dashboard.update({
    where: { id: dashboardId },
    data: { deletedAt: new Date() },
  });

  // Log activity
  await logDashboardActivity(dashboard.workspaceId, userId, 'deleted', 'dashboard', { name: dashboard.name });

  return deletedDashboard;
}

// ============================================================================
// WIDGET OPERATIONS
// ============================================================================

// Create a widget
export async function createWidget(
  dashboardId: string,
  userId: string,
  data: CreateWidgetInput
) {
  const dashboard = await prisma.dashboard.findFirst({
    where: { id: dashboardId, deletedAt: null },
  });

  if (!dashboard) {
    throw new AppError('Dashboard not found', 404);
  }

  const widget = await prisma.widget.create({
    data: {
      dashboardId,
      name: data.name,
      type: (data.type as any) || 'BAR',
      gridX: data.gridX ?? 0,
      gridY: data.gridY ?? 0,
      gridW: data.gridW ?? 6,
      gridH: data.gridH ?? 4,
      config: (data.config as Prisma.InputJsonValue) || {},
    },
  });

  // Log activity
  await logDashboardActivity(dashboard.workspaceId, userId, 'created', 'widget', { name: data.name, type: data.type });

  return widget;
}

// Update a widget
export async function updateWidget(
  widgetId: string,
  userId: string,
  data: UpdateWidgetInput
) {
  const widget = await prisma.widget.findUnique({
    where: { id: widgetId },
    include: { dashboard: true },
  });

  if (!widget) {
    throw new AppError('Widget not found', 404);
  }

  const updateData: any = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.type !== undefined) updateData.type = data.type;
  if (data.gridX !== undefined) updateData.gridX = data.gridX;
  if (data.gridY !== undefined) updateData.gridY = data.gridY;
  if (data.gridW !== undefined) updateData.gridW = data.gridW;
  if (data.gridH !== undefined) updateData.gridH = data.gridH;
  if (data.config !== undefined) updateData.config = data.config as Prisma.InputJsonValue;

  const updatedWidget = await prisma.widget.update({
    where: { id: widgetId },
    data: updateData,
  });

  // Log activity
  await logDashboardActivity(widget.dashboard.workspaceId, userId, 'updated', 'widget', { name: data.name, ...data });

  return updatedWidget;
}

// Delete a widget
export async function deleteWidget(widgetId: string, userId: string) {
  const widget = await prisma.widget.findUnique({
    where: { id: widgetId },
    include: { dashboard: true },
  });

  if (!widget) {
    throw new AppError('Widget not found', 404);
  }

  await prisma.widget.delete({
    where: { id: widgetId },
  });

  // Log activity
  await logDashboardActivity(widget.dashboard.workspaceId, userId, 'deleted', 'widget', { name: widget.name });
}

// Get widget data - aggregates data from connected boards using efficient database queries
export async function getWidgetData(widgetId: string, userId: string) {
  const widget = await prisma.widget.findUnique({
    where: { id: widgetId },
    include: { dashboard: true },
  });

  if (!widget) {
    throw new AppError('Widget not found', 404);
  }

  const config = widget.config as any;
  if (!config.boards || config.boards.length === 0) {
    return { labels: [], values: [], colors: [], benchmarks: [] };
  }

  const boardIds = config.boards.map((b: any) => b.boardId);
  const groupIds = config.boards.flatMap((b: any) => b.groupIds || []);
  const xAxisConfig = config.xAxis || { type: 'status' };
  const yAxisConfig = config.yAxis || { type: 'count' };

  let dataArray: { label: string; value: number; color?: string }[] = [];

  // Use database-level aggregation based on x-axis type
  if (xAxisConfig.type === 'group') {
    // Aggregate by group - efficient database query
    const groupAggregation = await prisma.item.groupBy({
      by: ['groupId'],
      where: {
        boardId: { in: boardIds },
        deletedAt: null,
        parentId: null,
        ...(groupIds.length > 0 ? { groupId: { in: groupIds } } : {}),
      },
      _count: { id: true },
    });

    // Get group details (limited query)
    const groupDetails = await prisma.itemGroup.findMany({
      where: { id: { in: groupAggregation.map(g => g.groupId) } },
      select: { id: true, name: true, color: true },
    });

    const groupMap = new Map(groupDetails.map(g => [g.id, g]));
    dataArray = groupAggregation.map(agg => {
      const group = groupMap.get(agg.groupId);
      return {
        label: group?.name || 'Unknown',
        value: agg._count.id,
        color: group?.color || undefined,
      };
    });

  } else if (xAxisConfig.type === 'status' && xAxisConfig.columnId) {
    // Aggregate by status column - use raw query for efficiency
    const results = await prisma.$queryRaw<Array<{ text_value: string | null; json_value: any; count: bigint }>>`
      SELECT 
        cv.text_value,
        cv.value as json_value,
        COUNT(DISTINCT i.id) as count
      FROM items i
      LEFT JOIN item_values cv ON cv.item_id = i.id AND cv.column_id = ${xAxisConfig.columnId}
      WHERE i.board_id = ANY(${boardIds}::text[])
        AND i.deleted_at IS NULL
        AND i.parent_id IS NULL
        ${groupIds.length > 0 ? Prisma.sql`AND i.group_id = ANY(${groupIds}::text[])` : Prisma.empty}
      GROUP BY cv.text_value, cv.value
      LIMIT 100
    `;

    dataArray = results.map(row => {
      const jsonVal = row.json_value as any;
      return {
        label: jsonVal?.label || jsonVal?.text || row.text_value || 'Unknown',
        value: Number(row.count),
        color: jsonVal?.color || undefined,
      };
    });

  } else if (xAxisConfig.type === 'people' && xAxisConfig.columnId) {
    // Aggregate by people column
    const results = await prisma.$queryRaw<Array<{ text_value: string | null; count: bigint }>>`
      SELECT 
        COALESCE(cv.text_value, 'Unassigned') as text_value,
        COUNT(DISTINCT i.id) as count
      FROM items i
      LEFT JOIN item_values cv ON cv.item_id = i.id AND cv.column_id = ${xAxisConfig.columnId}
      WHERE i.board_id = ANY(${boardIds}::text[])
        AND i.deleted_at IS NULL
        AND i.parent_id IS NULL
        ${groupIds.length > 0 ? Prisma.sql`AND i.group_id = ANY(${groupIds}::text[])` : Prisma.empty}
      GROUP BY cv.text_value
      LIMIT 100
    `;

    dataArray = results.map(row => ({
      label: row.text_value || 'Unassigned',
      value: Number(row.count),
    }));

  } else {
    // Fallback: simple count of all items
    const totalCount = await prisma.item.count({
      where: {
        boardId: { in: boardIds },
        deletedAt: null,
        parentId: null,
        ...(groupIds.length > 0 ? { groupId: { in: groupIds } } : {}),
      },
    });

    dataArray = [{ label: 'Total Items', value: totalCount }];
  }

  // Sort results
  const sortBy = config.customize?.sortBy || 'y-desc';
  if (sortBy === 'y-desc') {
    dataArray.sort((a, b) => b.value - a.value);
  } else if (sortBy === 'y-asc') {
    dataArray.sort((a, b) => a.value - b.value);
  } else if (sortBy === 'x-asc') {
    dataArray.sort((a, b) => a.label.localeCompare(b.label));
  } else if (sortBy === 'x-desc') {
    dataArray.sort((a, b) => b.label.localeCompare(a.label));
  }

  // Apply top N filter (max 50 for performance)
  const topN = Math.min(config.customize?.showTopN || 50, 50);
  dataArray = dataArray.slice(0, topN);

  // Filter empty values
  if (!config.customize?.showEmptyValues) {
    dataArray = dataArray.filter(d => d.value > 0);
  }

  return {
    labels: dataArray.map(d => d.label),
    values: dataArray.map(d => d.value),
    colors: dataArray.map(d => d.color),
    benchmarks: config.benchmarks || [],
  };
}

// Get boards available for a dashboard (all boards in workspace)
export async function getAvailableBoards(workspaceId: string, userId: string) {
  return prisma.board.findMany({
    where: {
      workspaceId,
      deletedAt: null,
    },
    select: {
      id: true,
      name: true,
      color: true,
      groups: {
        where: { deletedAt: null },
        select: { id: true, name: true, color: true },
        orderBy: { position: 'asc' },
      },
      columns: {
        where: { deletedAt: null },
        select: { id: true, title: true, type: true },
        orderBy: { position: 'asc' },
      },
    },
    orderBy: { name: 'asc' },
  });
}
