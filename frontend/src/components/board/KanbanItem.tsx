// ============================================================================
// KANBAN ITEM - Draggable Item Component
// ============================================================================

import { memo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { Item } from '../../services/boards';
import { cn } from '../../lib/utils';

interface KanbanItemProps {
  item: Item;
  onClick: (item: Item) => void;
  isDragOverlay?: boolean;
}

export const KanbanItem = memo(function KanbanItem({
  item,
  onClick,
  isDragOverlay = false,
}: KanbanItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    data: {
      type: 'item',
      item,
      groupId: item.groupId,
    },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'bg-white rounded-lg p-4 shadow-sm border border-gray-200 cursor-pointer hover:shadow-md transition-shadow',
        isDragging && 'ring-2 ring-blue-500 shadow-lg',
        isDragOverlay && 'shadow-xl rotate-2 scale-105'
      )}
      onClick={() => !isDragging && onClick(item)}
    >
      <div className="flex items-start gap-2">
        <button
          {...attributes}
          {...listeners}
          className="touch-none p-1 -ml-1 rounded hover:bg-gray-100 cursor-grab active:cursor-grabbing"
          onClick={(e) => e.stopPropagation()}
        >
          <GripVertical className="h-4 w-4 text-gray-400" />
        </button>
        <div className="flex-1 min-w-0">
          <h4 className="font-medium text-gray-900 truncate">{item.name}</h4>
          {item.values && item.values.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {item.values.slice(0, 3).map((val) => (
                val.textValue && (
                  <span
                    key={val.columnId}
                    className="inline-flex items-center px-2 py-0.5 text-xs bg-gray-100 text-gray-600 rounded"
                  >
                    {val.textValue}
                  </span>
                )
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

// Drag overlay version - shown while dragging
export function KanbanItemOverlay({ item }: { item: Item }) {
  return (
    <div className="bg-white rounded-lg p-4 shadow-xl border-2 border-blue-500 rotate-3 scale-105 cursor-grabbing">
      <div className="flex items-start gap-2">
        <GripVertical className="h-4 w-4 text-gray-400 mt-0.5" />
        <div className="flex-1 min-w-0">
          <h4 className="font-medium text-gray-900 truncate">{item.name}</h4>
        </div>
      </div>
    </div>
  );
}

export default KanbanItem;
