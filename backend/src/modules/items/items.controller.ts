import { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types';
import * as itemService from './items.service';
import * as notificationService from '../notifications/notifications.service';
import { evaluateTrigger } from '../automations/automations.service';
import { sendSuccess, sendCreated, sendNoContent, sendPaginated } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';
import { prisma } from '../../config/database';

export const getItemsByBoard = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;
    const { page, limit, groupId, search, parentId } = req.query;

    const result = await itemService.getItemsByBoard(
      boardId!,
      userId,
      {
        groupId: groupId as string,
        search: search as string,
        parentId: parentId as string | undefined,
      },
      Number(page) || 1,
      Number(limit) || 20
    );

    return sendPaginated(res, result.items, result.pagination);
  }
);

export const getItemById = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    const item = await itemService.getItemById(id!, userId);
    return sendSuccess(res, item);
  }
);

export const createItem = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;

    const item = await itemService.createItem(boardId!, userId, req.body);

    // Fire-and-forget: evaluate ITEM_CREATED automations
    evaluateTrigger(boardId!, 'ITEM_CREATED', {
      itemId: item.id,
      itemName: item.name,
      groupId: item.groupId,
      userId,
    });

    return sendCreated(res, item);
  }
);

export const updateItem = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    const item = await itemService.updateItem(id!, userId, req.body);
    return sendSuccess(res, item);
  }
);

export const deleteItem = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;

    await itemService.deleteItem(id!, userId);
    return sendNoContent(res);
  }
);

export const updateItemValue = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id, columnId } = req.params;
    const userId = req.user!.userId;
    const { value } = req.body;

    // Capture old value for diff notifications (fire-and-forget)
    const [oldValue, column, item, actor] = await Promise.all([
      prisma.itemValue.findUnique({ where: { itemId_columnId: { itemId: id!, columnId: columnId! } }, select: { value: true } }),
      prisma.column.findFirst({ where: { id: columnId!, deletedAt: null }, select: { type: true, title: true } }),
      prisma.item.findFirst({ where: { id: id!, deletedAt: null }, select: { name: true, boardId: true, assignees: { select: { userId: true } } } }),
      prisma.user.findUnique({ where: { id: userId }, select: { firstName: true, lastName: true } }),
    ]);

    const itemValue = await itemService.updateItemValue(id!, columnId!, userId, value);

    // Fire-and-forget notifications
    if (item && column && actor) {
      const actorName = `${actor.firstName} ${actor.lastName}`;

      // STATUS column changed → notify assignees
      if (column.type === 'STATUS') {
        const oldLabel = (oldValue?.value as any)?.label || '';
        const newLabel = (value as any)?.label || '';
        if (oldLabel !== newLabel) {
          const assigneeIds = item.assignees.map((a) => a.userId);
          notificationService.notifyStatusChange(
            assigneeIds, userId, id!, item.boardId, item.name, actorName, oldLabel, newLabel
          );
        }
      }

      // PEOPLE column changed → notify newly assigned users
      if (column.type === 'PEOPLE') {
        const oldPeople = ((oldValue?.value as any)?.people || []) as { id: string }[];
        const newPeople = ((value as any)?.people || []) as { id: string }[];
        const oldIds = new Set(oldPeople.map((p) => p.id));
        const newIds = newPeople.map((p) => p.id);
        for (const newId of newIds) {
          if (!oldIds.has(newId)) {
            notificationService.notifyAssignment(newId, userId, id!, item.boardId, item.name, actorName);
          }
        }
      }

      // Evaluate automations (fire-and-forget)
      const triggerType = column.type === 'STATUS' ? 'STATUS_CHANGE'
        : column.type === 'PEOPLE' ? 'PERSON_ASSIGNED'
        : 'COLUMN_CHANGED';
      evaluateTrigger(item.boardId, triggerType as any, {
        itemId: id!,
        itemName: item.name,
        columnId: columnId!,
        columnType: column.type,
        oldValue: oldValue?.value,
        newValue: value,
        userId,
        userFullName: actorName,
      });
    }

    return sendSuccess(res, itemValue);
  }
);

export const batchUpdateItemValues = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const { values } = req.body;

    const item = await itemService.batchUpdateItemValues(id!, userId, values);
    return sendSuccess(res, item);
  }
);

export const moveItem = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const { groupId, position } = req.body;

    // Capture old group for automation context
    const oldItem = await prisma.item.findUnique({ where: { id: id! }, select: { groupId: true, boardId: true, name: true } });
    const item = await itemService.moveItem(id!, userId, groupId, position);

    // Fire-and-forget: evaluate ITEM_MOVED_TO_GROUP automations
    if (oldItem && oldItem.groupId !== groupId) {
      evaluateTrigger(oldItem.boardId, 'ITEM_MOVED_TO_GROUP', {
        itemId: id!,
        itemName: oldItem.name,
        groupId,
        oldGroupId: oldItem.groupId,
        userId,
      });
    }

    return sendSuccess(res, item);
  }
);

export const reorderItems = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;
    const { groupId, itemIds } = req.body;

    const result = await itemService.reorderItems(groupId, userId, itemIds);
    return sendSuccess(res, result);
  }
);
