import { Response } from 'express';
import { ApiResponse, ApiError, PaginationMeta } from '../types/api.types';

// ============================================================================
// SUCCESS RESPONSES
// ============================================================================

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode: number = 200
): Response {
  const response: ApiResponse<T> = {
    success: true,
    data,
  };
  return res.status(statusCode).json(response);
}

export function sendCreated<T>(res: Response, data: T): Response {
  return sendSuccess(res, data, 201);
}

export function sendNoContent(res: Response): Response {
  return res.status(204).send();
}

export function sendPaginated<T>(
  res: Response,
  data: T[],
  pagination: PaginationMeta
): Response {
  const response: ApiResponse<T[]> = {
    success: true,
    data,
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total: pagination.total,
      totalPages: pagination.totalPages,
      hasNext: pagination.hasNext,
      hasPrev: pagination.hasPrev,
    },
  };
  return res.status(200).json(response);
}

// ============================================================================
// ERROR RESPONSES
// ============================================================================

export function sendError(
  res: Response,
  code: string,
  message: string,
  statusCode: number = 400,
  details?: Record<string, string[]>
): Response {
  const error: ApiError = { code, message };
  if (details) {
    error.details = details;
  }
  const response: ApiResponse = {
    success: false,
    error,
  };
  return res.status(statusCode).json(response);
}

export function sendBadRequest(
  res: Response,
  message: string = 'Bad request',
  details?: Record<string, string[]>
): Response {
  return sendError(res, 'BAD_REQUEST', message, 400, details);
}

export function sendUnauthorized(
  res: Response,
  message: string = 'Unauthorized'
): Response {
  return sendError(res, 'UNAUTHORIZED', message, 401);
}

export function sendForbidden(
  res: Response,
  message: string = 'Forbidden'
): Response {
  return sendError(res, 'FORBIDDEN', message, 403);
}

export function sendNotFound(
  res: Response,
  resource: string = 'Resource'
): Response {
  return sendError(res, 'NOT_FOUND', `${resource} not found`, 404);
}

export function sendConflict(
  res: Response,
  message: string = 'Resource already exists'
): Response {
  return sendError(res, 'CONFLICT', message, 409);
}

export function sendValidationError(
  res: Response,
  details: Record<string, string[]>
): Response {
  return sendError(res, 'VALIDATION_ERROR', 'Validation failed', 400, details);
}

export function sendInternalError(
  res: Response,
  message: string = 'Internal server error'
): Response {
  return sendError(res, 'INTERNAL_ERROR', message, 500);
}

// ============================================================================
// PAGINATION HELPER
// ============================================================================

export function createPaginationMeta(
  page: number,
  limit: number,
  total: number
): PaginationMeta {
  const totalPages = Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}

export function parsePaginationParams(
  query: Record<string, unknown>
): { page: number; limit: number; skip: number } {
  const page = Math.max(1, parseInt(query.page as string) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit as string) || 20));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}
