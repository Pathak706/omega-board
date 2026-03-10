// ============================================================================
// KANBAN COLUMN - Droppable Column Container
// ============================================================================

import { memo, useEffect, useRef } from 'react';
import { useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Plus, MoreHorizontal } from 'lucide-react';
import { Item } from '../../services/boards';
import { KanbanItem } from './KanbanItem';
import { cn } from '../../lib/utils';

interface Group {
  id: string;
  name: string;
  color: string;
  position: number;
}

interface KanbanColumnProps {
  group: Group;
  items: Item[];
  onItemClick: (item: Item) => void;
  onAddTask: (groupId: string) => void;
  isOver?: boolean;
  newTaskName: { groupId: string; name: string } | null;
  setNewTaskName: (value: { groupId: string; name: string } | null) => void;
  onCreateTask: (groupId: string) => void;
  isCreatingTask: boolean;
}

export const KanbanColumn = memo(function KanbanColumn({
  group,
  items,
  onItemClick,
  isOver = false,
  newTaskName,
  setNewTaskName,
  onCreateTask,
  isCreatingTask,
}: KanbanColumnProps) {
  const didAutoFocusRef = useRef(false);
  const isEditingNewTask = newTaskName?.groupId === group.id;

  useEffect(() => {
    if (isEditingNewTask) {
      didAutoFocusRef.current = false;
    }
  }, [isEditingNewTask]);

  const shouldAutoFocus = isEditingNewTask && !didAutoFocusRef.current;
  useEffect(() => {
    if (shouldAutoFocus) {
      didAutoFocusRef.current = true;
    }
  }, [shouldAutoFocus]);

  const { setNodeRef, isOver: isDropOver } = useDroppable({
    id: group.id,
    data: {
      type: 'column',
      group,
    },
  });

  const itemIds = items.map((item) => item.id);
  const showDropIndicator = isOver || isDropOver;

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'w-80 flex-shrink-0 flex flex-col bg-gray-100 rounded-xl transition-all duration-200',
        showDropIndicator && 'ring-2 ring-blue-500 ring-opacity-50 bg-blue-50'
      )}
    >
      {/* Group Header */}
      <div className="p-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className="w-3 h-3 rounded-full"
            style={{ backgroundColor: group.color || '#6366f1' }}
          />
          <h3 className="font-semibold text-gray-900">{group.name}</h3>
          <span className="text-sm text-gray-500 bg-gray-200 px-2 py-0.5 rounded-full">
            {items.length}
          </span>
        </div>
        <button className="p-1 rounded hover:bg-gray-200">
          <MoreHorizontal className="h-4 w-4 text-gray-500" />
        </button>
      </div>

      {/* Items Container */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3 min-h-[100px]">
        <SortableContext items={itemIds} strategy={verticalListSortingStrategy}>
          {items.length === 0 && !newTaskName ? (
            <div
              className={cn(
                'text-center py-8 text-gray-400 text-sm border-2 border-dashed border-gray-200 rounded-lg',
                showDropIndicator && 'border-blue-400 bg-blue-50 text-blue-500'
              )}
            >
              {showDropIndicator ? 'Drop here' : 'No tasks yet'}
            </div>
          ) : (
            items.map((item) => (
              <KanbanItem key={item.id} item={item} onClick={onItemClick} />
            ))
          )}
        </SortableContext>

        {/* Inline Add Task Input */}
        {newTaskName?.groupId === group.id ? (
          <div className="bg-white rounded-lg p-3 shadow-sm border border-blue-300">
            <input
              type="text"
              className="w-full text-sm border-none outline-none"
              placeholder="Enter task name..."
              value={newTaskName.name}
              onChange={(e) => setNewTaskName({ ...newTaskName, name: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onCreateTask(group.id);
                if (e.key === 'Escape') setNewTaskName(null);
              }}
              onBlur={() => {
                if (!newTaskName.name.trim()) {
                  setNewTaskName(null);
                }
              }}
              autoFocus={shouldAutoFocus}
              disabled={isCreatingTask}
            />
            <div className="flex gap-2 mt-2">
              <button
                onClick={() => onCreateTask(group.id)}
                className="text-xs bg-blue-600 text-white px-2 py-1 rounded hover:bg-blue-700"
                disabled={isCreatingTask}
              >
                {isCreatingTask ? 'Adding...' : 'Add'}
              </button>
              <button
                onClick={() => setNewTaskName(null)}
                className="text-xs text-gray-500 px-2 py-1 rounded hover:bg-gray-100"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setNewTaskName({ groupId: group.id, name: '' })}
            className="w-full py-2 text-sm text-gray-500 hover:text-gray-700 flex items-center justify-center gap-1 rounded-lg hover:bg-gray-200 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Add task
          </button>
        )}
      </div>
    </div>
  );
});

export default KanbanColumn;
