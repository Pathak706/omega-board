import { prisma } from '../../config/database';
import { AutomationTrigger, Prisma } from '@prisma/client';
import * as notificationService from '../notifications/notifications.service';
import { sendEmail, notificationEmail } from '../../services/email';
import { AppError } from '../../utils/AppError';

type JsonValue = Prisma.InputJsonValue;

// ============================================================================
// CRUD
// ============================================================================

export async function getAutomationsByBoard(boardId: string, userId: string) {
  await verifyBoardAccess(boardId, userId);
  return prisma.automation.findMany({
    where: { boardId },
    orderBy: { createdAt: 'desc' },
    include: {
      createdBy: { select: { id: true, firstName: true, lastName: true } },
      _count: { select: { logs: true } },
    },
  });
}

export async function getAutomation(id: string, userId: string) {
  const automation = await prisma.automation.findUnique({
    where: { id },
    include: {
      createdBy: { select: { id: true, firstName: true, lastName: true } },
      logs: { orderBy: { executedAt: 'desc' }, take: 20 },
    },
  });
  if (!automation) throw new AppError('Automation not found', 404);
  await verifyBoardAccess(automation.boardId, userId);
  return automation;
}

export async function createAutomation(
  boardId: string,
  userId: string,
  data: {
    name: string;
    description?: string;
    triggerType: AutomationTrigger;
    triggerConfig: Record<string, unknown>;
    conditions?: unknown[];
    actions: unknown[];
  }
) {
  await verifyBoardAccess(boardId, userId, true);
  return prisma.automation.create({
    data: {
      boardId,
      createdById: userId,
      name: data.name,
      description: data.description,
      triggerType: data.triggerType,
      triggerConfig: data.triggerConfig as JsonValue,
      conditions: (data.conditions || []) as JsonValue,
      actions: data.actions as JsonValue,
    },
    include: {
      createdBy: { select: { id: true, firstName: true, lastName: true } },
    },
  });
}

export async function updateAutomation(
  id: string,
  userId: string,
  data: {
    name?: string;
    description?: string;
    isActive?: boolean;
    triggerType?: AutomationTrigger;
    triggerConfig?: Record<string, unknown>;
    conditions?: unknown[];
    actions?: unknown[];
  }
) {
  const automation = await prisma.automation.findUnique({ where: { id } });
  if (!automation) throw new AppError('Automation not found', 404);
  await verifyBoardAccess(automation.boardId, userId, true);

  return prisma.automation.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
      ...(data.triggerType !== undefined && { triggerType: data.triggerType }),
      ...(data.triggerConfig !== undefined && { triggerConfig: data.triggerConfig as JsonValue }),
      ...(data.conditions !== undefined && { conditions: data.conditions as JsonValue }),
      ...(data.actions !== undefined && { actions: data.actions as JsonValue }),
    },
  });
}

export async function deleteAutomation(id: string, userId: string) {
  const automation = await prisma.automation.findUnique({ where: { id } });
  if (!automation) throw new AppError('Automation not found', 404);
  await verifyBoardAccess(automation.boardId, userId, true);
  await prisma.automation.delete({ where: { id } });
}

export async function getAutomationLogs(automationId: string, userId: string, limit = 50) {
  const automation = await prisma.automation.findUnique({ where: { id: automationId } });
  if (!automation) throw new AppError('Automation not found', 404);
  await verifyBoardAccess(automation.boardId, userId);
  return prisma.automationLog.findMany({
    where: { automationId },
    orderBy: { executedAt: 'desc' },
    take: limit,
  });
}

// ============================================================================
// TRIGGER EVALUATION ENGINE
// ============================================================================

/**
 * Called by item/column mutation handlers. Finds matching automations and executes them.
 */
export async function evaluateTrigger(
  boardId: string,
  trigger: AutomationTrigger,
  context: TriggerContext
) {
  try {
    const automations = await prisma.automation.findMany({
      where: { boardId, isActive: true, triggerType: trigger },
    });

    for (const automation of automations) {
      try {
        const matched = matchesTriggerConfig(automation.triggerConfig as Record<string, unknown>, context);
        if (!matched) continue;

        const conditionsPassed = evaluateConditions(automation.conditions as unknown[], context);
        if (!conditionsPassed) {
          await logExecution(automation.id, context.itemId, 'SKIPPED', context, [], 'Conditions not met');
          continue;
        }

        const actions = automation.actions as unknown as ActionConfig[];
        const results = await executeActions(actions, context, boardId);

        await prisma.automation.update({
          where: { id: automation.id },
          data: { executionCount: { increment: 1 }, lastExecutedAt: new Date() },
        });

        await logExecution(automation.id, context.itemId, 'SUCCESS', context, results);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        await logExecution(automation.id, context.itemId, 'FAILED', context, [], msg);
      }
    }
  } catch (err) {
    console.error('[Automations] evaluateTrigger error:', err);
  }
}

// ============================================================================
// TYPES
// ============================================================================

export interface TriggerContext {
  itemId?: string;
  itemName?: string;
  columnId?: string;
  columnType?: string;
  oldValue?: unknown;
  newValue?: unknown;
  userId: string;       // who triggered
  userFullName?: string;
  groupId?: string;
  oldGroupId?: string;
}

interface ActionConfig {
  type: string;
  config: Record<string, unknown>;
}

// ============================================================================
// TRIGGER MATCHING
// ============================================================================

function matchesTriggerConfig(config: Record<string, unknown>, ctx: TriggerContext): boolean {
  // If config specifies a columnId, must match
  if (config.columnId && config.columnId !== ctx.columnId) return false;

  // If config specifies a target value, check if newValue matches
  if (config.value !== undefined) {
    const newLabel = (ctx.newValue as any)?.label || (ctx.newValue as any)?.statusId;
    if (newLabel !== config.value) return false;
  }

  // If config specifies a groupId (for ITEM_MOVED_TO_GROUP), check match
  if (config.groupId && config.groupId !== ctx.groupId) return false;

  return true;
}

// ============================================================================
// CONDITION EVALUATION
// ============================================================================

function evaluateConditions(conditions: unknown[], ctx: TriggerContext): boolean {
  if (!Array.isArray(conditions) || conditions.length === 0) return true;

  // AND logic: all conditions must pass
  return conditions.every((cond) => {
    const c = cond as { columnId?: string; op?: string; value?: unknown; field?: string };
    // For now, support simple field comparisons on the trigger context
    if (c.field === 'columnId' && c.op === 'eq') return ctx.columnId === c.value;
    if (c.field === 'groupId' && c.op === 'eq') return ctx.groupId === c.value;
    // If condition references a column value, we'd need to fetch it — skip for now
    return true;
  });
}

// ============================================================================
// ACTION EXECUTION
// ============================================================================

async function executeActions(
  actions: ActionConfig[],
  ctx: TriggerContext,
  boardId: string
): Promise<unknown[]> {
  const results: unknown[] = [];

  for (const action of actions) {
    const result = await executeAction(action, ctx, boardId);
    results.push({ type: action.type, result });
  }

  return results;
}

async function executeAction(
  action: ActionConfig,
  ctx: TriggerContext,
  boardId: string
): Promise<unknown> {
  switch (action.type) {
    case 'notify': {
      const userIds = (action.config.userIds || []) as string[];
      const message = interpolateTemplate(
        (action.config.message as string) || 'Automation triggered',
        ctx
      );
      await notificationService.notifyMany(userIds, {
        actorId: ctx.userId,
        type: 'STATUS_CHANGE',
        title: message,
        body: ctx.itemName ? `On "${ctx.itemName}"` : undefined,
        boardId,
        itemId: ctx.itemId,
      });
      return { notified: userIds.length };
    }

    case 'change_status': {
      if (!ctx.itemId) return { skipped: 'no item' };
      const columnId = action.config.columnId as string;
      const value = action.config.value as Record<string, unknown>;
      await prisma.itemValue.upsert({
        where: { itemId_columnId: { itemId: ctx.itemId, columnId } },
        create: { itemId: ctx.itemId, columnId, value: value as JsonValue },
        update: { value: value as JsonValue },
      });
      return { updated: columnId };
    }

    case 'assign_person': {
      if (!ctx.itemId) return { skipped: 'no item' };
      const userId = action.config.userId as string;
      const columnId = action.config.columnId as string;
      await prisma.itemAssignee.upsert({
        where: { itemId_userId_columnId: { itemId: ctx.itemId, userId, columnId } },
        create: { itemId: ctx.itemId, userId, columnId },
        update: {},
      });
      // Also notify the assigned person
      const actor = await prisma.user.findUnique({
        where: { id: ctx.userId },
        select: { firstName: true, lastName: true },
      });
      await notificationService.notifyAssignment(
        userId, ctx.userId, ctx.itemId, boardId,
        ctx.itemName || 'item',
        actor ? `${actor.firstName} ${actor.lastName}` : 'Automation'
      );
      return { assigned: userId };
    }

    case 'create_item': {
      const groupId = (action.config.groupId as string) || ctx.groupId;
      const name = interpolateTemplate(
        (action.config.name as string) || 'New item',
        ctx
      );
      if (!groupId) return { skipped: 'no group' };
      const item = await prisma.item.create({
        data: { boardId, groupId, name, creatorId: ctx.userId, position: 0 },
      });
      return { createdItemId: item.id };
    }

    case 'move_to_group': {
      if (!ctx.itemId) return { skipped: 'no item' };
      const targetGroupId = action.config.groupId as string;
      await prisma.item.update({
        where: { id: ctx.itemId },
        data: { groupId: targetGroupId },
      });
      return { movedTo: targetGroupId };
    }

    case 'send_email': {
      const toEmails = (action.config.to || []) as string[];
      const subject = interpolateTemplate(
        (action.config.subject as string) || 'Update from Omega Board',
        ctx
      );
      const body = interpolateTemplate(
        (action.config.body as string) || '{itemName} was updated by {userName}',
        ctx
      );

      if (toEmails.length === 0) return { skipped: 'no recipients' };

      // Look up board name for the email template
      const board = await prisma.board.findUnique({ where: { id: boardId }, select: { name: true } });

      const emailContent = notificationEmail({
        recipientName: 'Team',
        title: subject,
        body,
        boardName: board?.name,
        itemName: ctx.itemName,
      });

      const result = await sendEmail({
        to: toEmails,
        subject: emailContent.subject,
        html: emailContent.html,
      });

      return { emailed: toEmails.length, messageId: result.id, error: result.error };
    }

    default:
      return { skipped: `unknown action type: ${action.type}` };
  }
}

// ============================================================================
// HELPERS
// ============================================================================

function interpolateTemplate(template: string, ctx: TriggerContext): string {
  return template
    .replace(/\{itemName\}/g, ctx.itemName || 'item')
    .replace(/\{userName\}/g, ctx.userFullName || 'someone')
    .replace(/\{columnId\}/g, ctx.columnId || '')
    .replace(/\{newValue\}/g, JSON.stringify(ctx.newValue || ''))
    .replace(/\{oldValue\}/g, JSON.stringify(ctx.oldValue || ''));
}

async function logExecution(
  automationId: string,
  itemId: string | undefined,
  status: 'SUCCESS' | 'FAILED' | 'SKIPPED',
  triggerData: unknown,
  actionResults: unknown[],
  errorMessage?: string
) {
  await prisma.automationLog.create({
    data: {
      automationId,
      itemId: itemId || null,
      status,
      triggerData: (triggerData || {}) as JsonValue,
      actionResults: actionResults as JsonValue,
      errorMessage: errorMessage || null,
    },
  });
}

async function verifyBoardAccess(boardId: string, userId: string, requireEdit = false) {
  const board = await prisma.board.findFirst({ where: { id: boardId, deletedAt: null } });
  if (!board) throw new AppError('Board not found', 404);
  const member = await prisma.workspaceMember.findUnique({
    where: { userId_workspaceId: { userId, workspaceId: board.workspaceId } },
  });
  if (!member) throw new AppError('Access denied', 403);
  if (requireEdit && member.role === 'VIEWER') throw new AppError('Insufficient permissions', 403);
  return { board, member };
}
