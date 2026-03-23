import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { AppError } from '../utils/AppError.js';
import { config } from '../config/index.js';

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      status: 'error',
      message: err.message,
      ...(config.nodeEnv === 'development' && { stack: err.stack }),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      status: 'error',
      message: 'Validation error',
      errors: err.errors.map(e => ({
        field: e.path.join('.'),
        message: e.message,
      })),
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const status = err.code === 'P2025' ? 404 : err.code === 'P2002' ? 409 : 400;
    let message: string;
    if (err.code === 'P2025') {
      message = 'Record not found';
    } else if (err.code === 'P2002') {
      const fields = (err.meta?.target as string[]) || [];
      const fieldHint = fields.length > 0
        ? fields.filter(f => f !== 'workspaceId' && f !== 'workspace_id').join(', ')
        : 'value';
      message = `A record with this ${fieldHint} already exists in this workspace`;
    } else {
      message = `Database error: ${err.code}`;
    }
    res.status(status).json({ status: 'error', message });
    return;
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    console.error('Database initialization error:', err);
    res.status(503).json({ status: 'error', message: 'Database unavailable' });
    return;
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    res.status(400).json({ status: 'error', message: 'Invalid data provided' });
    return;
  }

  console.error('Unhandled error:', err);

  res.status(500).json({
    status: 'error',
    message: config.nodeEnv === 'production'
      ? 'Internal server error'
      : err.message,
    ...(config.nodeEnv === 'development' && { stack: err.stack }),
  });
}
