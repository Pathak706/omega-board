// ============================================================================
// DRAG AND DROP HOOK - Using @dnd-kit
// ============================================================================

import { useState, useCallback } from 'react';
import {
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
  UniqueIdentifier,
} from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { api } from '../services/api';
import toast from 'react-hot-toast';

// Types for drag operations
export type DragType = 'item' | 'column' | 'group';

export interface DragItem {
  id: string;
  type: DragType;
  groupId?: string;
  position: number;
}

interface UseDragAndDropOptions {
  boardId: string;
  onItemMove?: (itemId: string, newGroupId: string, newPosition: number) => void;
  onColumnReorder?: (columnId: string, newPosition: number) => void;
  onGroupReorder?: (groupId: string, newPosition: number) => void;
}

interface UseDragAndDropReturn {
  activeId: UniqueIdentifier | null;
  activeType: DragType | null;
  overId: UniqueIdentifier | null;
  isDragging: boolean;
  handleDragStart: (event: DragStartEvent) => void;
  handleDragOver: (event: DragOverEvent) => void;
  handleDragEnd: (event: DragEndEvent) => void;
  handleDragCancel: () => void;
  moveItemToGroup: (itemId: string, sourceGroupId: string, targetGroupId: string, newPosition: number) => Promise<boolean>;
  reorderItemsInGroup: (groupId: string, itemIds: string[]) => Promise<boolean>;
  reorderColumns: (columnIds: string[]) => Promise<boolean>;
  reorderGroups: (groupIds: string[]) => Promise<boolean>;
}

export function useDragAndDrop({
  boardId,
  onItemMove,
  onColumnReorder: _onColumnReorder,
  onGroupReorder: _onGroupReorder,
}: UseDragAndDropOptions): UseDragAndDropReturn {
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null);
  const [activeType, setActiveType] = useState<DragType | null>(null);
  const [overId, setOverId] = useState<UniqueIdentifier | null>(null);

  const isDragging = activeId !== null;

  const handleDragStart = useCallback((event: DragStartEvent) => {
    const { active } = event;
    setActiveId(active.id);
    setActiveType((active.data.current?.type as DragType) || 'item');
  }, []);

  const handleDragOver = useCallback((event: DragOverEvent) => {
    const { over } = event;
    setOverId(over?.id || null);
  }, []);

  const handleDragEnd = useCallback((_event: DragEndEvent) => {
    setActiveId(null);
    setActiveType(null);
    setOverId(null);
  }, []);

  const handleDragCancel = useCallback(() => {
    setActiveId(null);
    setActiveType(null);
    setOverId(null);
  }, []);

  // Move item to a different group (Kanban column)
  const moveItemToGroup = useCallback(async (
    itemId: string,
    _sourceGroupId: string,
    targetGroupId: string,
    newPosition: number
  ): Promise<boolean> => {
    try {
      await api.patch(`/items/${itemId}/move`, {
        groupId: targetGroupId,
        position: newPosition,
      });
      
      onItemMove?.(itemId, targetGroupId, newPosition);
      return true;
    } catch (error) {
      console.error('Failed to move item:', error);
      toast.error('Failed to move item');
      return false;
    }
  }, [onItemMove]);

  // Reorder items within a group
  const reorderItemsInGroup = useCallback(async (
    groupId: string,
    itemIds: string[]
  ): Promise<boolean> => {
    try {
      await api.patch(`/items/reorder`, {
        groupId,
        itemIds,
      });
      return true;
    } catch (error) {
      console.error('Failed to reorder items:', error);
      toast.error('Failed to reorder items');
      return false;
    }
  }, []);

  // Reorder columns
  const reorderColumns = useCallback(async (columnIds: string[]): Promise<boolean> => {
    try {
      await api.patch(`/columns/reorder`, {
        boardId,
        columnIds,
      });
      return true;
    } catch (error) {
      console.error('Failed to reorder columns:', error);
      toast.error('Failed to reorder columns');
      return false;
    }
  }, [boardId]);

  // Reorder groups
  const reorderGroups = useCallback(async (groupIds: string[]): Promise<boolean> => {
    try {
      await api.patch(`/groups/reorder`, {
        boardId,
        groupIds,
      });
      return true;
    } catch (error) {
      console.error('Failed to reorder groups:', error);
      toast.error('Failed to reorder groups');
      return false;
    }
  }, [boardId]);

  return {
    activeId,
    activeType,
    overId,
    isDragging,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    handleDragCancel,
    moveItemToGroup,
    reorderItemsInGroup,
    reorderColumns,
    reorderGroups,
  };
}

// Utility function to reorder array items
export function reorderArray<T>(array: T[], fromIndex: number, toIndex: number): T[] {
  return arrayMove(array, fromIndex, toIndex);
}

// Utility to find container (group) of an item
export function findContainer(
  id: UniqueIdentifier,
  items: Record<string, string[]>
): string | null {
  if (id in items) {
    return id as string;
  }

  for (const [containerId, itemIds] of Object.entries(items)) {
    if (itemIds.includes(id as string)) {
      return containerId;
    }
  }

  return null;
}
