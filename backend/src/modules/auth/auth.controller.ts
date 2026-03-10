import type { Request, Response } from 'express';
import * as authService from './auth.service.js';
import { AppError } from '../../utils/AppError.js';
import { registerSchema, loginSchema } from './auth.schemas.js';

export async function register(req: Request, res: Response) {
  const data = registerSchema.parse(req.body);
  const result = await authService.register(data.email, data.password, data.firstName, data.lastName);

  res.cookie('refreshToken', result.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.status(201).json({
    status: 'success',
    data: { user: result.user, accessToken: result.accessToken, refreshToken: result.refreshToken },
  });
}

export async function login(req: Request, res: Response) {
  const data = loginSchema.parse(req.body);
  const result = await authService.login(data.email, data.password);

  res.cookie('refreshToken', result.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.status(200).json({
    status: 'success',
    data: { user: result.user, accessToken: result.accessToken, refreshToken: result.refreshToken },
  });
}

export async function refreshToken(req: Request, res: Response) {
  const token = req.cookies.refreshToken || req.body.refreshToken;
  
  if (!token) {
    throw new AppError('Refresh token required', 401);
  }

  const result = await authService.refreshAccessToken(token);

  res.cookie('refreshToken', result.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.status(200).json({
    status: 'success',
    data: {
      accessToken: result.accessToken,
    },
  });
}

export async function logout(req: Request, res: Response) {
  const token = req.cookies.refreshToken;
  
  if (token) {
    await authService.logout(token);
  }

  res.clearCookie('refreshToken');
  res.status(200).json({
    status: 'success',
    message: 'Logged out successfully',
  });
}

export async function getMe(req: Request, res: Response) {
  if (!req.user) {
    throw new AppError('Not authenticated', 401);
  }

  const user = await authService.getUserById(req.user.userId);
  console.log('\n[GET /me] Returning user:');
  console.log('  Email:', user.email);
  console.log('  isAdmin:', user.isAdmin);
  console.log('  JWT payload:', req.user, '\n');
  
  res.status(200).json({
    status: 'success',
    data: { user },
  });
}
