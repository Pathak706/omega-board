// ============================================================================
// VIRTUALIZED KANBAN VIEW - High-performance Kanban with virtual scrolling
// ============================================================================
//
// KANBAN VIRTUALIZATION STRATEGY:
// 
// Unlike table views, Kanban has unique challenges:
// 1. Multiple independent scroll containers (each column)
// 2. Cards have variable heights
// 3. Drag-and-drop requires visible items
// 4. Horizontal scrolling of columns themselves
//
// APPROACH:
// - Virtualize items within each column using @tanstack/react-virtual
// - Keep columns themselves non-virtualized (typically <10-20 columns)
// - Use windowing to only render visible cards in each column
// - Maintain drag-and-drop compatibility with visible items
//
// ============================================================================

import React, { useRef, useCallback, useMemo, memo, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Item, Column } from '../../services/boards';
import { Loader2, Plus, MoreHorizontal } from 'lucide-react';

// ============================================================================
// TYPES
// ============================================================================

interface Group {
  id: string;
  name: string;
  color: string;
  position: number;
}

interface VirtualizedKanbanViewProps {
  groups: Group[];
  items: Item[];
  columns: Column[];
  isLoading?: boolean;
  onItemClick: (item: Item) => void;
  onItemCreate?: (groupId: string, name: string) => void;
  onItemMove?: (itemId: string, fromGroupId: string, toGroupId: string) => void;
}

// Card height estimation (for virtualization)
const CARD_HEIGHT = 100;
const CARD_GAP = 8;
const COLUMN_WIDTH = 280;
const COLUMN_HEADER_HEIGHT = 48;

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export const VirtualizedKanbanView = memo(function VirtualizedKanbanView({
  groups,
  items,
  isLoading = false,
  onItemClick,
  onItemCreate,
}: VirtualizedKanbanViewProps) {
  // Group items by groupId
  const itemsByGroup = useMemo(() => {
    const grouped: Record<string, Item[]> = {};
    groups.forEach((g) => {
      grouped[g.id] = [];
    });
    items.forEach((item) => {
      if (grouped[item.groupId]) {
        grouped[item.groupId].push(item);
      }
    });
    return grouped;
  }, [groups, items]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-400">
        No groups yet. Create a group to get started.
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-x-auto p-4">
      <div className="flex gap-4" style={{ minWidth: groups.length * (COLUMN_WIDTH + 16) }}>
        {groups.map((group) => (
          <KanbanColumn
            key={group.id}
            group={group}
            items={itemsByGroup[group.id] || []}
            onItemClick={onItemClick}
            onItemCreate={onItemCreate}
          />
        ))}
      </div>
    </div>
  );
});

// ============================================================================
// KANBAN COLUMN (Virtualized)
// ============================================================================

interface KanbanColumnProps {
  group: Group;
  items: Item[];
  onItemClick: (item: Item) => void;
  onItemCreate?: (groupId: string, name: string) => void;
}

const KanbanColumn = memo(function KanbanColumn({
  group,
  items,
  onItemClick,
  onItemCreate,
}: KanbanColumnProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [newItemName, setNewItemName] = useState('');

  // Virtual list for items in this column
  const rowVirtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => CARD_HEIGHT + CARD_GAP,
    overscan: 5,
  });

  const handleAddItem = useCallback(() => {
    if (newItemName.trim() && onItemCreate) {
      onItemCreate(group.id, newItemName.trim());
      setNewItemName('');
      setIsAddingItem(false);
    }
  }, [newItemName, group.id, onItemCreate]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleAddItem();
    } else if (e.key === 'Escape') {
      setIsAddingItem(false);
      setNewItemName('');
    }
  }, [handleAddItem]);

  return (
    <div
      className="flex flex-col bg-gray-100 rounded-lg"
      style={{ width: COLUMN_WIDTH, minWidth: COLUMN_WIDTH }}
    >
      {/* Column Header */}
      <div
        className="flex items-center justify-between px-3 py-2 border-b border-gray-200"
        style={{ 
          height: COLUMN_HEADER_HEIGHT,
          borderTop: `3px solid ${group.color}`,
        }}
      >
        <div className="flex items-center gap-2">
          <span className="font-semibold text-gray-900">{group.name}</span>
          <span className="text-xs text-gray-500 bg-gray-200 px-1.5 py-0.5 rounded">
            {items.length}
          </span>
        </div>
        <button className="p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-200 rounded">
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>

      {/* Virtualized Items List */}
      <div
        ref={parentRef}
        className="flex-1 overflow-y-auto p-2"
        style={{ maxHeight: 'calc(100vh - 250px)' }}
      >
        <div
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative',
          }}
        >
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const item = items[virtualRow.index];
            return (
              <div
                key={virtualRow.key}
                data-index={virtualRow.index}
                ref={rowVirtualizer.measureElement}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${virtualRow.start}px)`,
                  paddingBottom: CARD_GAP,
                }}
              >
                <KanbanCard item={item} onClick={onItemClick} />
              </div>
            );
          })}
        </div>

        {/* Empty state */}
        {items.length === 0 && !isAddingItem && (
          <div className="text-center py-8 text-gray-400 text-sm">
            No items
          </div>
        )}
      </div>

      {/* Add Item */}
      <div className="p-2 border-t border-gray-200">
        {isAddingItem ? (
          <div className="space-y-2">
            <input
              type="text"
              value={newItemName}
              onChange={(e) => setNewItemName(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter item name..."
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
              autoFocus
            />
            <div className="flex gap-2">
              <button
                onClick={handleAddItem}
                disabled={!newItemName.trim()}
                className="flex-1 px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
              >
                Add
              </button>
              <button
                onClick={() => {
                  setIsAddingItem(false);
                  setNewItemName('');
                }}
                className="px-3 py-1 text-sm text-gray-600 hover:bg-gray-200 rounded"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setIsAddingItem(true)}
            className="w-full flex items-center justify-center gap-1 py-2 text-sm text-gray-500 hover:text-gray-700 hover:bg-gray-200 rounded"
          >
            <Plus className="h-4 w-4" />
            Add item
          </button>
        )}
      </div>
    </div>
  );
});

// ============================================================================
// KANBAN CARD (Memoized)
// ============================================================================

interface KanbanCardProps {
  item: Item;
  onClick: (item: Item) => void;
}

const KanbanCard = memo(function KanbanCard({ item, onClick }: KanbanCardProps) {
  const handleClick = useCallback(() => {
    onClick(item);
  }, [item, onClick]);

  // Extract status from item values
  const status = useMemo(() => {
    const statusValue = item.values?.find((v) => {
      const val = v.value as Record<string, unknown>;
      return val?.label && val?.color;
    });
    if (statusValue) {
      const val = statusValue.value as { label: string; color: string };
      return { label: val.label, color: val.color };
    }
    return null;
  }, [item.values]);

  return (
    <div
      onClick={handleClick}
      className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 cursor-pointer hover:shadow-md transition-shadow"
    >
      <div className="font-medium text-gray-900 text-sm mb-2 line-clamp-2">
        {item.name}
      </div>
      
      {status && (
        <span
          className="inline-block px-2 py-0.5 text-xs font-medium rounded"
          style={{ backgroundColor: status.color, color: '#fff' }}
        >
          {status.label}
        </span>
      )}
    </div>
  );
}, (prevProps, nextProps) => {
  // Custom comparison - only re-render if item changed
  return (
    prevProps.item.id === nextProps.item.id &&
    prevProps.item.name === nextProps.item.name &&
    JSON.stringify(prevProps.item.values) === JSON.stringify(nextProps.item.values)
  );
});

export default VirtualizedKanbanView;

// ============================================================================
// KANBAN VIRTUALIZATION NOTES & CONSTRAINTS
// ============================================================================
//
// WHAT'S VIRTUALIZED:
// - Items within each column (vertical scrolling)
// - Each column has its own virtualizer instance
//
// WHAT'S NOT VIRTUALIZED:
// - The columns themselves (horizontal)
// - Reason: Typically <20 columns, drag-drop complexity
//
// VARIABLE HEIGHT HANDLING:
// - Use `measureElement` ref to measure actual card heights
// - `estimateSize` provides initial estimate
// - Virtualizer adjusts as cards are measured
//
// DRAG-AND-DROP CONSIDERATIONS:
// - Use libraries like dnd-kit or react-beautiful-dnd
// - Ensure dragged items remain rendered during drag
// - May need to temporarily disable virtualization during drag
//
// PERFORMANCE TIPS:
// 1. Keep card components simple and memoized
// 2. Avoid inline functions in card render
// 3. Use stable keys (item.id, not array index)
// 4. Limit overscan to 3-5 items per column
// 5. Debounce rapid updates from WebSocket
//
// ============================================================================
