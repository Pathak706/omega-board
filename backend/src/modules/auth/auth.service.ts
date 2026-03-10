import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/database.js';
import { config } from '../../config/index.js';
import { AppError } from '../../utils/AppError.js';

export async function register(email: string, password: string, firstName: string, lastName: string) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError('Email already registered', 409);
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: { email, passwordHash, firstName, lastName },
    select: { id: true, email: true, firstName: true, lastName: true, avatarUrl: true },
  });

  const tokens = await generateTokens(user.id, user.email);
  return { user, ...tokens };
}

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, firstName: true, lastName: true, avatarUrl: true, passwordHash: true },
  });

  if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError('Invalid email or password', 401);
  }

  const { passwordHash: _, ...userWithoutPassword } = user;
  const tokens = await generateTokens(user.id, user.email);
  return { user: userWithoutPassword, ...tokens };
}

export async function refreshAccessToken(token: string) {
  const storedToken = await prisma.refreshToken.findUnique({
    where: { token },
    include: { user: true },
  });

  if (!storedToken || storedToken.expiresAt < new Date()) {
    if (storedToken) {
      await prisma.refreshToken.delete({ where: { id: storedToken.id } });
    }
    throw new AppError('Invalid or expired refresh token', 401);
  }

  await prisma.refreshToken.delete({ where: { id: storedToken.id } });

  const { accessToken, refreshToken } = await generateTokens(
    storedToken.user.id,
    storedToken.user.email
  );

  return { accessToken, refreshToken };
}

export async function logout(token: string) {
  await prisma.refreshToken.deleteMany({
    where: { token },
  });
}

export async function getUserById(userId: string) {
  const { checkIsSystemAdminAsync } = await import('../admin/admin.controller.js');
  
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      avatarUrl: true,
      timezone: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw new AppError('User not found', 404);
  }

  // Always check isAdmin dynamically for Azure AD users
  const isAdmin = await checkIsSystemAdminAsync(user.email);

  return {
    ...user,
    isAdmin,
  };
}

export async function generateTokens(userId: string, email: string) {
  const accessToken = jwt.sign(
    { userId, email },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessExpiresIn as jwt.SignOptions['expiresIn'] }
  );

  const refreshToken = jwt.sign(
    { userId, email },
    config.jwt.refreshSecret,
    { expiresIn: config.jwt.refreshExpiresIn as jwt.SignOptions['expiresIn'] }
  );

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);

  await prisma.refreshToken.create({
    data: {
      token: refreshToken,
      userId,
      expiresAt,
    },
  });

  return { accessToken, refreshToken };
}
