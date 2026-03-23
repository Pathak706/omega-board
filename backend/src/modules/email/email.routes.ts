/**
 * Email routes — inbound email webhook + send email from board.
 *
 * Inbound: POST /api/v1/email/inbound — receives parsed email from Resend/SendGrid
 *          webhook and creates a board item from the email content.
 *
 * Send:    POST /api/v1/email/send — authenticated, sends email from a board context.
 */

import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';
import { authenticate } from '../../middleware/authenticate';
import { AuthenticatedRequest } from '../../types/api.types';
import { sendEmail, notificationEmail } from '../../services/email';
import { sendSuccess, sendCreated } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';

const router = Router();

// ============================================================================
// INBOUND EMAIL → BOARD ITEM (No auth — webhook from email provider)
// ============================================================================

router.post('/inbound', asyncHandler(async (req: Request, res: Response) => {
  const {
    from,
    fromName,
    to,
    subject,
    textBody,
    htmlBody,
    boardId,
  } = req.body;

  if (!boardId || !subject) {
    return res.status(400).json({ success: false, message: 'boardId and subject required' });
  }

  // Find the board and its first group
  const board = await prisma.board.findFirst({
    where: { id: boardId, deletedAt: null },
    select: {
      id: true,
      name: true,
      creatorId: true,
      groups: {
        where: { deletedAt: null },
        select: { id: true },
        orderBy: { position: 'asc' },
        take: 1,
      },
      columns: {
        where: { deletedAt: null, type: { in: ['TEXT', 'LONG_TEXT', 'EMAIL'] } },
        select: { id: true, type: true, title: true },
        orderBy: { position: 'asc' },
      },
    },
  });

  if (!board || board.groups.length === 0) {
    return res.status(404).json({ success: false, message: 'Board or group not found' });
  }

  // Create item
  const item = await prisma.item.create({
    data: {
      boardId: board.id,
      groupId: board.groups[0]!.id,
      name: subject || 'Email item',
      creatorId: board.creatorId,
      position: 0,
    },
  });

  // Auto-fill column values from email
  const emailCol = board.columns.find((c) => c.type === 'EMAIL');
  const textCol = board.columns.find((c) => c.type === 'LONG_TEXT' || c.type === 'TEXT');

  if (emailCol && from) {
    await prisma.itemValue.create({
      data: {
        itemId: item.id,
        columnId: emailCol.id,
        value: { email: from } as Prisma.InputJsonValue,
        textValue: from,
      },
    });
  }

  if (textCol && (textBody || htmlBody)) {
    await prisma.itemValue.create({
      data: {
        itemId: item.id,
        columnId: textCol.id,
        value: { text: textBody || htmlBody } as Prisma.InputJsonValue,
        textValue: (textBody || '').slice(0, 500),
      },
    });
  }

  return sendCreated(res, {
    itemId: item.id,
    boardId: board.id,
    message: `Item created from email: ${subject}`,
  });
}));

// ============================================================================
// SEND EMAIL FROM BOARD (Authenticated)
// ============================================================================

router.post('/send', authenticate, asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.userId;
  const { to, subject, body, boardId, itemId } = req.body;

  if (!to || !subject) {
    return res.status(400).json({ success: false, message: 'to and subject required' });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { firstName: true, lastName: true, email: true },
  });

  const board = boardId
    ? await prisma.board.findUnique({ where: { id: boardId }, select: { name: true } })
    : null;

  const item = itemId
    ? await prisma.item.findUnique({ where: { id: itemId }, select: { name: true } })
    : null;

  const emailContent = notificationEmail({
    recipientName: '',
    title: subject,
    body: body || '',
    boardName: board?.name,
    itemName: item?.name,
  });

  const result = await sendEmail({
    to: Array.isArray(to) ? to : [to],
    subject,
    html: emailContent.html,
    replyTo: user?.email,
  });

  return sendSuccess(res, {
    sent: !result.error,
    messageId: result.id,
    error: result.error,
  });
}));

export default router;
