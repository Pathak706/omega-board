// ============================================================================
// VIRTUALIZED TABLE VIEW - High-performance table with virtual scrolling
// ============================================================================

import React, { useRef, useCallback, useMemo, memo } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Item, Column } from '../../services/boards';
import { cn } from '../../lib/utils';
import { Loader2, ChevronDown, Plus } from 'lucide-react';

// ============================================================================
// TYPES
// ============================================================================

interface Group {
  id: string;
  name: string;
  color: string;
  position: number;
}

interface VirtualizedTableViewProps {
  groups: Group[];
  items: Item[];
  columns: Column[];
  isLoading?: boolean;
  onItemClick: (item: Item) => void;
  onCellUpdate: (itemId: string, columnId: string, value: unknown) => void;
  onItemCreate?: (groupId: string, name: string) => void;
  onColumnHeaderClick?: (column: Column) => void;
}

// Row height constants
const ROW_HEIGHT = 40;
const GROUP_HEADER_HEIGHT = 48;
const COLUMN_HEADER_HEIGHT = 44;
const NAME_COLUMN_WIDTH = 300;
const DEFAULT_COLUMN_WIDTH = 150;

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export const VirtualizedTableView = memo(function VirtualizedTableView({
  groups,
  items,
  columns,
  isLoading = false,
  onItemClick,
  onCellUpdate,
  onItemCreate,
  onColumnHeaderClick,
}: VirtualizedTableViewProps) {
  const parentRef = useRef<HTMLDivElement>(null);

  // Create flat list of rows (groups + items)
  const flatRows = useMemo(() => {
    const rows: Array<
      | { type: 'group'; group: Group; itemCount: number }
      | { type: 'item'; item: Item; group: Group }
      | { type: 'add-item'; group: Group }
    > = [];

    groups.forEach((group) => {
      const groupItems = items.filter((item) => item.groupId === group.id);
      
      // Group header row
      rows.push({ type: 'group', group, itemCount: groupItems.length });
      
      // Item rows
      groupItems.forEach((item) => {
        rows.push({ type: 'item', item, group });
      });
      
      // Add item row
      if (onItemCreate) {
        rows.push({ type: 'add-item', group });
      }
    });

    return rows;
  }, [groups, items, onItemCreate]);

  // Get row height based on type
  const getRowHeight = useCallback((index: number) => {
    const row = flatRows[index];
    if (row.type === 'group') return GROUP_HEADER_HEIGHT;
    return ROW_HEIGHT;
  }, [flatRows]);

  // Virtual row setup
  const rowVirtualizer = useVirtualizer({
    count: flatRows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: getRowHeight,
    overscan: 10, // Render 10 extra rows above/below viewport
  });

  // Calculate total width
  const totalWidth = useMemo(() => {
    return NAME_COLUMN_WIDTH + columns.reduce((sum, col) => {
      return sum + ((col as any).width || DEFAULT_COLUMN_WIDTH);
    }, 0);
  }, [columns]);

  // Stable callbacks for cell updates
  const handleCellUpdate = useCallback(
    (itemId: string, columnId: string, value: unknown) => {
      onCellUpdate(itemId, columnId, value);
    },
    [onCellUpdate]
  );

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
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Column Headers - Fixed */}
      <div 
        className="flex-shrink-0 border-b border-gray-200 bg-gray-50 overflow-x-auto"
        style={{ minWidth: totalWidth }}
      >
        <div className="flex" style={{ height: COLUMN_HEADER_HEIGHT }}>
          {/* Name column header */}
          <div
            className="flex items-center px-4 font-medium text-sm text-gray-600 border-r border-gray-200 sticky left-0 bg-gray-50 z-10"
            style={{ width: NAME_COLUMN_WIDTH, minWidth: NAME_COLUMN_WIDTH }}
          >
            Item
          </div>
          
          {/* Dynamic column headers */}
          {columns.map((column) => (
            <ColumnHeader
              key={column.id}
              column={column}
              onClick={onColumnHeaderClick}
            />
          ))}
        </div>
      </div>

      {/* Virtualized Rows */}
      <div
        ref={parentRef}
        className="flex-1 overflow-auto"
        style={{ contain: 'strict' }}
      >
        <div
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            width: totalWidth,
            position: 'relative',
          }}
        >
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const row = flatRows[virtualRow.index];
            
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
                  height: `${virtualRow.size}px`,
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                {row.type === 'group' && (
                  <GroupHeaderRow
                    group={row.group}
                    itemCount={row.itemCount}
                    columns={columns}
                  />
                )}
                
                {row.type === 'item' && (
                  <ItemRow
                    item={row.item}
                    group={row.group}
                    columns={columns}
                    onClick={onItemClick}
                    onCellUpdate={handleCellUpdate}
                  />
                )}
                
                {row.type === 'add-item' && onItemCreate && (
                  <AddItemRow
                    group={row.group}
                    columns={columns}
                    onCreate={onItemCreate}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});

// ============================================================================
// COLUMN HEADER (Memoized)
// ============================================================================

interface ColumnHeaderProps {
  column: Column;
  onClick?: (column: Column) => void;
}

const ColumnHeader = memo(function ColumnHeader({
  column,
  onClick,
}: ColumnHeaderProps) {
  const handleClick = useCallback(() => {
    onClick?.(column);
  }, [column, onClick]);

  return (
    <div
      className="flex items-center px-3 font-medium text-sm text-gray-600 border-r border-gray-200 cursor-pointer hover:bg-gray-100"
      style={{ width: (column as any).width || DEFAULT_COLUMN_WIDTH }}
      onClick={handleClick}
    >
      <span className="truncate">{column.title}</span>
    </div>
  );
});

// ============================================================================
// GROUP HEADER ROW (Memoized)
// ============================================================================

interface GroupHeaderRowProps {
  group: Group;
  itemCount: number;
  columns: Column[];
}

const GroupHeaderRow = memo(function GroupHeaderRow({
  group,
  itemCount,
  columns,
}: GroupHeaderRowProps) {
  const totalWidth = NAME_COLUMN_WIDTH + columns.reduce(
    (sum, col) => sum + ((col as any).width || DEFAULT_COLUMN_WIDTH),
    0
  );

  return (
    <div
      className="flex items-center h-full border-b border-gray-100"
      style={{ 
        backgroundColor: `${group.color}15`,
        borderLeft: `4px solid ${group.color}`,
      }}
    >
      <div
        className="flex items-center gap-2 px-4 font-semibold text-gray-900"
        style={{ width: totalWidth }}
      >
        <ChevronDown className="h-4 w-4 text-gray-500" />
        <span style={{ color: group.color }}>{group.name}</span>
        <span className="text-sm font-normal text-gray-500">
          ({itemCount} items)
        </span>
      </div>
    </div>
  );
});

// ============================================================================
// ITEM ROW (Memoized) - Critical for performance
// ============================================================================

interface ItemRowProps {
  item: Item;
  group: Group;
  columns: Column[];
  onClick: (item: Item) => void;
  onCellUpdate: (itemId: string, columnId: string, value: unknown) => void;
}

const ItemRow = memo(function ItemRow({
  item,
  group,
  columns,
  onClick,
  onCellUpdate,
}: ItemRowProps) {
  const handleClick = useCallback(() => {
    onClick(item);
  }, [item, onClick]);

  return (
    <div className="flex items-center h-full border-b border-gray-100 hover:bg-blue-50/30 transition-colors">
      {/* Name cell - sticky */}
      <div
        className="flex items-center px-4 border-r border-gray-100 sticky left-0 bg-white z-10 cursor-pointer hover:bg-gray-50"
        style={{ 
          width: NAME_COLUMN_WIDTH, 
          minWidth: NAME_COLUMN_WIDTH,
          borderLeftColor: group.color,
          borderLeftWidth: 3,
        }}
        onClick={handleClick}
      >
        <span className="text-sm text-gray-900 truncate">{item.name}</span>
      </div>
      
      {/* Dynamic cells */}
      {columns.map((column) => (
        <TableCell
          key={`${item.id}-${column.id}`}
          item={item}
          column={column}
          onUpdate={onCellUpdate}
        />
      ))}
    </div>
  );
}, (prevProps, nextProps) => {
  // Custom comparison for better memoization
  // Only re-render if item data actually changed
  return (
    prevProps.item.id === nextProps.item.id &&
    prevProps.item.name === nextProps.item.name &&
    prevProps.columns === nextProps.columns &&
    prevProps.group.id === nextProps.group.id
  );
});

// ============================================================================
// TABLE CELL (Memoized) - Renders individual column values
// ============================================================================

interface TableCellProps {
  item: Item;
  column: Column;
  onUpdate: (itemId: string, columnId: string, value: unknown) => void;
}

const TableCell = memo(function TableCell({
  item,
  column,
  onUpdate,
}: TableCellProps) {
  // Find the value for this column
  const cellValue = useMemo(() => {
    return item.values?.find((v) => v.columnId === column.id);
  }, [item.values, column.id]);

  const handleUpdate = useCallback(
    (value: unknown) => {
      onUpdate(item.id, column.id, value);
    },
    [item.id, column.id, onUpdate]
  );

  return (
    <div
      className="flex items-center px-2 border-r border-gray-100 text-sm"
      style={{ width: (column as any).width || DEFAULT_COLUMN_WIDTH }}
    >
      <CellRenderer
        column={column}
        value={cellValue?.value}
        onUpdate={handleUpdate}
      />
    </div>
  );
}, (prevProps, nextProps) => {
  // Only re-render if this specific cell's value changed
  const prevValue = prevProps.item.values?.find((v) => v.columnId === prevProps.column.id);
  const nextValue = nextProps.item.values?.find((v) => v.columnId === nextProps.column.id);
  
  return (
    prevProps.item.id === nextProps.item.id &&
    prevProps.column.id === nextProps.column.id &&
    JSON.stringify(prevValue?.value) === JSON.stringify(nextValue?.value)
  );
});

// ============================================================================
// CELL RENDERER - Renders value based on column type
// ============================================================================

interface CellRendererProps {
  column: Column;
  value: unknown;
  onUpdate: (value: unknown) => void;
}

const CellRenderer = memo(function CellRenderer({
  column,
  value,
  onUpdate,
}: CellRendererProps) {
  const val = value as Record<string, unknown> | undefined;

  switch (column.type) {
    case 'STATUS': {
      const label = val?.label as string;
      const color = val?.color as string;
      return label ? (
        <span
          className="px-2 py-0.5 rounded text-xs font-medium"
          style={{ backgroundColor: color, color: '#fff' }}
        >
          {label}
        </span>
      ) : (
        <span className="text-gray-400">-</span>
      );
    }

    case 'TEXT':
    case 'LONG_TEXT': {
      const text = val?.text as string;
      return (
        <span className="truncate text-gray-700">
          {text || <span className="text-gray-400">-</span>}
        </span>
      );
    }

    case 'NUMBER': {
      const num = val?.number as number;
      return (
        <span className="text-gray-700">
          {num !== undefined ? num : <span className="text-gray-400">-</span>}
        </span>
      );
    }

    case 'DATE': {
      const date = val?.date as string;
      return (
        <span className="text-gray-700">
          {date ? new Date(date).toLocaleDateString() : <span className="text-gray-400">-</span>}
        </span>
      );
    }

    case 'CHECKBOX': {
      const checked = val?.checked as boolean;
      return (
        <input
          type="checkbox"
          checked={checked || false}
          onChange={(e) => onUpdate({ checked: e.target.checked })}
          className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          onClick={(e) => e.stopPropagation()}
        />
      );
    }

    case 'RATING': {
      const rating = (val?.rating as number) || 0;
      return (
        <div className="flex gap-0.5">
          {[1, 2, 3, 4, 5].map((star) => (
            <span
              key={star}
              className={cn(
                'cursor-pointer',
                star <= rating ? 'text-yellow-400' : 'text-gray-300'
              )}
              onClick={(e) => {
                e.stopPropagation();
                onUpdate({ rating: star === rating ? 0 : star });
              }}
            >
              ★
            </span>
          ))}
        </div>
      );
    }

    case 'PEOPLE': {
      const people = val?.people as Array<{
        id: string;
        name?: string;
        firstName?: string;
        lastName?: string;
        avatarUrl?: string;
      }> | undefined;
      
      if (!people || people.length === 0) {
        return <span className="text-gray-400">-</span>;
      }

      return (
        <div className="flex -space-x-2 overflow-hidden">
          {people.slice(0, 3).map((person) => {
            const displayName = person.name || 
              `${person.firstName || ''} ${person.lastName || ''}`.trim() || 
              'User';
            const initials = displayName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
            
            return person.avatarUrl ? (
              <img
                key={person.id}
                src={person.avatarUrl}
                alt={displayName}
                title={displayName}
                className="w-6 h-6 rounded-full border-2 border-white object-cover"
              />
            ) : (
              <div
                key={person.id}
                title={displayName}
                className="w-6 h-6 rounded-full border-2 border-white bg-blue-500 flex items-center justify-center"
              >
                <span className="text-[10px] font-medium text-white">{initials}</span>
              </div>
            );
          })}
          {people.length > 3 && (
            <div className="w-6 h-6 rounded-full border-2 border-white bg-gray-200 flex items-center justify-center">
              <span className="text-[10px] font-medium text-gray-600">+{people.length - 3}</span>
            </div>
          )}
        </div>
      );
    }

    default:
      return <span className="text-gray-400">-</span>;
  }
});

// ============================================================================
// ADD ITEM ROW
// ============================================================================

interface AddItemRowProps {
  group: Group;
  columns: Column[];
  onCreate: (groupId: string, name: string) => void;
}

const AddItemRow = memo(function AddItemRow({
  group,
  columns,
  onCreate,
}: AddItemRowProps) {
  const [isAdding, setIsAdding] = React.useState(false);
  const [name, setName] = React.useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const totalWidth = NAME_COLUMN_WIDTH + columns.reduce(
    (sum, col) => sum + ((col as any).width || DEFAULT_COLUMN_WIDTH),
    0
  );

  const handleSubmit = useCallback(() => {
    if (name.trim()) {
      onCreate(group.id, name.trim());
      setName('');
      setIsAdding(false);
    }
  }, [name, group.id, onCreate]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSubmit();
    } else if (e.key === 'Escape') {
      setIsAdding(false);
      setName('');
    }
  }, [handleSubmit]);

  React.useEffect(() => {
    if (isAdding && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isAdding]);

  if (!isAdding) {
    return (
      <div
        className="flex items-center h-full border-b border-gray-100 cursor-pointer hover:bg-gray-50 text-gray-400"
        onClick={() => setIsAdding(true)}
        style={{ width: totalWidth }}
      >
        <div className="flex items-center gap-2 px-4" style={{ width: NAME_COLUMN_WIDTH }}>
          <Plus className="h-4 w-4" />
          <span className="text-sm">Add item</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center h-full border-b border-gray-100 bg-blue-50/30">
      <div
        className="flex items-center px-4"
        style={{ width: NAME_COLUMN_WIDTH }}
      >
        <input
          ref={inputRef}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (!name.trim()) {
              setIsAdding(false);
            }
          }}
          placeholder="Enter item name..."
          className="w-full px-2 py-1 text-sm border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
    </div>
  );
});

export default VirtualizedTableView;
