import { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types.js';
import * as auditService from './audit.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

// GET /api/v1/admin/audit
export const getAuditLogs = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { userId, action, entity, startDate, endDate, search, page, limit } = req.query;

  const result = await auditService.getAuditLogs({
    userId: userId as string | undefined,
    action: action as string | undefined,
    entity: entity as string | undefined,
    startDate: startDate as string | undefined,
    endDate: endDate as string | undefined,
    search: search as string | undefined,
    page: page ? parseInt(page as string, 10) : undefined,
    limit: limit ? parseInt(limit as string, 10) : undefined,
  });

  res.json(result);
});

// GET /api/v1/admin/audit/actions
export const getActionTypes = asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  const actions = await auditService.getActionTypes();
  res.json({ actions });
});

// GET /api/v1/admin/audit/entities
export const getEntityTypes = asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  const entities = await auditService.getEntityTypes();
  res.json({ entities });
});

// GET /api/v1/admin/audit/users
export const getAuditUsers = asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  const users = await auditService.getAuditUsers();
  res.json({ users });
});

// GET /api/v1/admin/audit/stats
export const getAuditStats = asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  const stats = await auditService.getAuditStats();
  res.json({ stats });
});
