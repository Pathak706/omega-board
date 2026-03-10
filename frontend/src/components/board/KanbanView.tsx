import { useState, useCallback, useMemo } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { Item } from '../../services/boards';
import { KanbanColumn } from './KanbanColumn';
import { KanbanItemOverlay } from './KanbanItem';
import { api } from '../../services/api';
import toast from 'react-hot-toast';

interface Group {
  id: string;
  name: string;
  color: string;
  position: number;
}

interface KanbanViewProps {
  groups: Group[];
  items: Item[];
  onItemClick: (item: Item) => void;
  onAddTask?: (groupId: string) => void;
  onAddGroup?: () => void;
  newTaskName: { groupId: string; name: string } | null;
  setNewTaskName: (value: { groupId: string; name: string } | null) => void;
  onCreateTask: (groupId: string) => void;
  isCreatingTask: boolean;
  showAddGroup: boolean;
  setShowAddGroup: (show: boolean) => void;
  newGroupName: string;
  setNewGroupName: (name: string) => void;
  onCreateGroup: () => void;
  isCreatingGroup: boolean;
  onItemsChange?: (items: Item[]) => void;
  readOnly?: boolean;
}

export function KanbanView({
  groups,
  items,
  onItemClick,
  onAddTask: _onAddTask,
  onAddGroup: _onAddGroup,
  newTaskName,
  setNewTaskName,
  onCreateTask,
  isCreatingTask,
  showAddGroup,
  setShowAddGroup,
  newGroupName,
  setNewGroupName,
  onCreateGroup,
  isCreatingGroup,
  onItemsChange,
  readOnly = false,
}: KanbanViewProps) {
  const [activeItem, setActiveItem] = useState<Item | null>(null);
  const [localItems, setLocalItems] = useState<Item[]>(items);
  const [overGroupId, setOverGroupId] = useState<string | null>(null);

  // Keep local items in sync with props
  useMemo(() => {
    setLocalItems(items);
  }, [items]);

  // Configure sensors for mouse/touch and keyboard
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8, // 8px movement before drag starts
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Get items for a specific group, sorted by position
  const getItemsForGroup = useCallback((groupId: string): Item[] => {
    return localItems
      .filter((item) => item.groupId === groupId)
      .sort((a, b) => (a.position || 0) - (b.position || 0));
  }, [localItems]);

  // Find which group contains an item
  const findGroupForItem = useCallback((itemId: string): string | null => {
    const item = localItems.find((i) => i.id === itemId);
    return item?.groupId || null;
  }, [localItems]);

  // Handle drag start
  const handleDragStart = useCallback((event: DragStartEvent) => {
    if (readOnly) {
      toast.error('You have view-only access. Only Editors and Admins can make changes.', {
        icon: '🔒',
        id: 'viewer-restriction',
      });
      return;
    }
    const { active } = event;
    const item = localItems.find((i) => i.id === active.id);
    if (item) {
      setActiveItem(item);
    }
  }, [localItems, readOnly]);

  // Handle drag over - for visual feedback when hovering over columns
  const handleDragOver = useCallback((event: DragOverEvent) => {
    const { over } = event;
    
    if (!over) {
      setOverGroupId(null);
      return;
    }

    // Check if over a column or an item
    const overId = over.id as string;
    const overData = over.data.current;

    if (overData?.type === 'column') {
      setOverGroupId(overId);
    } else {
      // Over an item - find its group
      const groupId = findGroupForItem(overId);
      setOverGroupId(groupId);
    }
  }, [findGroupForItem]);

  // Handle drag end - perform the actual move
  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    const { active, over } = event;
    
    setActiveItem(null);
    setOverGroupId(null);

    if (!over) return;

    const activeId = active.id as string;
    const overId = over.id as string;
    const overData = over.data.current;

    // Find source group
    const sourceGroupId = findGroupForItem(activeId);
    if (!sourceGroupId) return;

    // Determine target group
    let targetGroupId: string;
    if (overData?.type === 'column') {
      targetGroupId = overId;
    } else {
      targetGroupId = findGroupForItem(overId) || sourceGroupId;
    }

    // Get items in source and target groups
    const sourceItems = getItemsForGroup(sourceGroupId);
    const targetItems = sourceGroupId === targetGroupId 
      ? sourceItems 
      : getItemsForGroup(targetGroupId);

    // Calculate new position
    const activeIndex = sourceItems.findIndex((i) => i.id === activeId);
    let newIndex: number;

    if (overData?.type === 'column') {
      // Dropped on column - add to end
      newIndex = targetItems.length;
    } else {
      // Dropped on item - insert at that position
      newIndex = targetItems.findIndex((i) => i.id === overId);
      if (newIndex === -1) newIndex = targetItems.length;
    }

    // If same group and same position, no change needed
    if (sourceGroupId === targetGroupId && activeIndex === newIndex) {
      return;
    }

    // Optimistic update
    const updatedItems = localItems.map((item) => {
      if (item.id === activeId) {
        return {
          ...item,
          groupId: targetGroupId,
          position: newIndex,
        };
      }
      return item;
    });

    // Recalculate positions for target group
    const finalItems = recalculatePositions(updatedItems, targetGroupId, activeId, newIndex);
    setLocalItems(finalItems);
    onItemsChange?.(finalItems);

    // API call to persist
    try {
      await api.patch(`/items/${activeId}/move`, {
        groupId: targetGroupId,
        position: newIndex,
      });
    } catch (error) {
      console.error('Failed to move item:', error);
      toast.error('Failed to move item. Reverting...');
      // Rollback
      setLocalItems(items);
      onItemsChange?.(items);
    }
  }, [findGroupForItem, getItemsForGroup, localItems, items, onItemsChange]);

  // Handle drag cancel
  const handleDragCancel = useCallback(() => {
    setActiveItem(null);
    setOverGroupId(null);
  }, []);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="flex-1 overflow-x-auto">
        <div className="flex gap-6 h-full min-w-max pb-4">
          {groups.map((group) => {
            const groupItems = getItemsForGroup(group.id);
            return (
              <KanbanColumn
                key={group.id}
                group={group}
                items={groupItems}
                onItemClick={onItemClick}
                onAddTask={() => setNewTaskName({ groupId: group.id, name: '' })}
                isOver={overGroupId === group.id}
                newTaskName={newTaskName}
                setNewTaskName={setNewTaskName}
                onCreateTask={onCreateTask}
                isCreatingTask={isCreatingTask}
              />
            );
          })}

        {/* Add Group Button/Input */}
        {!readOnly && (
        <div className="w-80 flex-shrink-0">
          {showAddGroup ? (
            <div className="bg-gray-100 rounded-xl p-4">
              <input
                type="text"
                className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 mb-2"
                placeholder="Enter group name..."
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onCreateGroup();
                  if (e.key === 'Escape') { setShowAddGroup(false); setNewGroupName(''); }
                }}
                autoFocus
                disabled={isCreatingGroup}
              />
              <div className="flex gap-2">
                <button
                  onClick={onCreateGroup}
                  className="text-sm bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700"
                  disabled={isCreatingGroup}
                >
                  {isCreatingGroup ? 'Adding...' : 'Add Group'}
                </button>
                <button
                  onClick={() => { setShowAddGroup(false); setNewGroupName(''); }}
                  className="text-sm text-gray-500 px-3 py-1.5 rounded-lg hover:bg-gray-200"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button 
              onClick={() => setShowAddGroup(true)}
              className="w-full p-4 text-gray-500 hover:text-gray-700 flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 hover:border-gray-400 transition-colors"
            >
              <Plus className="h-5 w-5" />
              Add Group
            </button>
          )}
        </div>
        )}
        </div>
      </div>

      {/* Drag Overlay - Shows the item being dragged */}
      <DragOverlay>
        {activeItem ? <KanbanItemOverlay item={activeItem} /> : null}
      </DragOverlay>
    </DndContext>
  );
}

// Utility function to recalculate positions after a move
function recalculatePositions(
  items: Item[],
  targetGroupId: string,
  movedItemId: string,
  newPosition: number
): Item[] {
  // Get items in target group, excluding the moved item
  const groupItems = items
    .filter((item) => item.groupId === targetGroupId && item.id !== movedItemId)
    .sort((a, b) => (a.position || 0) - (b.position || 0));

  // Insert moved item at new position
  const movedItem = items.find((i) => i.id === movedItemId);
  if (movedItem) {
    groupItems.splice(newPosition, 0, { ...movedItem, groupId: targetGroupId });
  }

  // Recalculate all positions in this group
  const updatedGroupItems = groupItems.map((item, index) => ({
    ...item,
    position: index,
  }));

  // Merge back with other items
  return items.map((item) => {
    if (item.groupId === targetGroupId) {
      const updated = updatedGroupItems.find((u) => u.id === item.id);
      return updated || item;
    }
    return item;
  });
}
