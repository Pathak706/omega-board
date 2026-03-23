import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError';
import crypto from 'crypto';

type JsonValue = Prisma.InputJsonValue;

// ============================================================================
// CRUD
// ============================================================================

export async function getWebhooksByBoard(boardId: string, userId: string) {
  await verifyBoardAccess(boardId, userId);
  return prisma.webhook.findMany({
    where: { boardId },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createWebhook(
  boardId: string,
  userId: string,
  data: { url: string; eventType: string; config?: Record<string, unknown> }
) {
  await verifyBoardAccess(boardId, userId, true);
  const secret = crypto.randomBytes(32).toString('hex');

  return prisma.webhook.create({
    data: {
      boardId,
      url: data.url,
      eventType: data.eventType,
      secret,
      config: (data.config || {}) as JsonValue,
      createdById: userId,
    },
  });
}

export async function deleteWebhook(id: string, userId: string) {
  const webhook = await prisma.webhook.findUnique({ where: { id } });
  if (!webhook) throw new AppError('Webhook not found', 404);
  await verifyBoardAccess(webhook.boardId, userId, true);
  await prisma.webhook.delete({ where: { id } });
}

export async function toggleWebhook(id: string, userId: string) {
  const webhook = await prisma.webhook.findUnique({ where: { id } });
  if (!webhook) throw new AppError('Webhook not found', 404);
  await verifyBoardAccess(webhook.boardId, userId, true);
  return prisma.webhook.update({
    where: { id },
    data: { isActive: !webhook.isActive },
  });
}

// ============================================================================
// DELIVERY ENGINE (fire-and-forget)
// ============================================================================

/**
 * Called from item/column mutation handlers to deliver webhook payloads.
 * Non-blocking — failures are logged but don't affect the main request.
 */
export async function deliverWebhooks(
  boardId: string,
  eventType: string,
  payload: Record<string, unknown>
) {
  try {
    const webhooks = await prisma.webhook.findMany({
      where: { boardId, isActive: true, eventType },
    });

    for (const webhook of webhooks) {
      // Check config filters
      const config = webhook.config as Record<string, unknown>;
      if (config.columnId && payload.columnId !== config.columnId) continue;

      deliverSingle(webhook.url, webhook.secret, eventType, payload).catch((err) => {
        console.error(`[Webhook] Delivery failed for ${webhook.id}:`, err.message);
      });
    }
  } catch (err) {
    console.error('[Webhook] deliverWebhooks error:', err);
  }
}

async function deliverSingle(
  url: string,
  secret: string | null,
  eventType: string,
  payload: Record<string, unknown>
) {
  const body = JSON.stringify({
    event: eventType,
    timestamp: new Date().toISOString(),
    data: payload,
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'OmegaBoard-Webhook/1.0',
  };

  // HMAC signature for verification
  if (secret) {
    const signature = crypto
      .createHmac('sha256', secret)
      .update(body)
      .digest('hex');
    headers['X-Webhook-Signature'] = `sha256=${signature}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000); // 10s timeout

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
    });

    if (!response.ok) {
      console.warn(`[Webhook] ${url} returned ${response.status}`);
    }
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// HELPERS
// ============================================================================

async function verifyBoardAccess(boardId: string, userId: string, requireEdit = false) {
  const board = await prisma.board.findFirst({ where: { id: boardId, deletedAt: null } });
  if (!board) throw new AppError('Board not found', 404);
  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: board.workspaceId } },
  });
  if (!member) throw new AppError('Access denied', 403);
  if (requireEdit && member.role === 'VIEWER') throw new AppError('Insufficient permissions', 403);
}
