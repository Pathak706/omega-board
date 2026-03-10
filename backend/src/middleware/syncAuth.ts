import { Request, Response, NextFunction } from 'express';
import { config } from '../config/index.js';
import { AppError } from '../utils/AppError.js';

export const syncApiKeyAuth = (req: Request, _res: Response, next: NextFunction) => {
  const apiKey = req.headers['x-api-key'] || req.headers['authorization']?.replace('Bearer ', '');

  if (!apiKey) {
    throw new AppError('API key is required for sync operations', 401);
  }

  const validApiKey = config.omegaSyncApiKey;

  if (!validApiKey) {
    console.error('OMEGA_SYNC_API_KEY is not configured');
    throw new AppError('Sync API is not configured', 500);
  }

  if (apiKey !== validApiKey) {
    throw new AppError('Invalid API key', 403);
  }

  next();
};
