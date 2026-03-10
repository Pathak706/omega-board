import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { 
  ChevronLeft, 
  ChevronRight, 
  ZoomIn, 
  ZoomOut,
  Calendar,
  Clock,
} from 'lucide-react';
import { Item } from '../../services/boards';
import { 
  ZoomLevel, 
  TimelineItem, 
  TimelineRange,
  ZOOM_CONFIGS,
  DEFAULT_CONFIG,
} from '../../types/timeline';
import {
  generateTimeColumns,
  calculateDefaultRange,
  calculateBarDimensions,
  formatDateRange,
  getDurationText,
  getContrastColor,
  addUnits,
  TimeColumn,
} from '../../utils/timeline';
import { api } from '../../services/api';
import toast from 'react-hot-toast';
import { cn } from '../../lib/utils';
import { format } from 'date-fns';

interface Group {
  id: string;
  name: string;
  color: string;
  position: number;
}

interface TimelineViewProps {
  groups: Group[];
  items: Item[];
  onItemClick: (item: Item) => void;
  onItemUpdate?: (itemId: string, updates: Partial<Item>) => void;
}

const parseDateInput = (input: string): Date | null => {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const dmyMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    const date = new Date(year, month - 1, day);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const date = new Date(year, month - 1, day);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const isoPrefixMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T\s].*$/);
  if (isoPrefixMatch) {
    const year = Number(isoPrefixMatch[1]);
    const month = Number(isoPrefixMatch[2]);
    const day = Number(isoPrefixMatch[3]);
    const date = new Date(year, month - 1, day);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

// Extract timeline dates from item values
function extractTimelineDates(item: Item): { start: Date | null; end: Date | null } {
  let start: Date | null = null;
  let end: Date | null = null;

  if (!item.values) return { start, end };

  for (const value of item.values) {
    const val = value.value as Record<string, unknown> | undefined;
    if (!val) continue;

    // Check for timeline column type (has startDate and endDate)
    if (val.startDate && val.endDate) {
      start = parseDateInput(String(val.startDate));
      end = parseDateInput(String(val.endDate));
      if (start && end) {
        break;
      }
    }

    // Check for date column (could be start or due date)
    if (val.date) {
      const date = parseDateInput(String(val.date));
      if (date) {
        if (!start) start = date;
        else if (!end) end = date;
      }
    }
  }

  // If only start date, use same day for end
  if (start && !end) {
    end = new Date(start);
  }

  return { start, end };
}

// Extract status from item values
function extractStatus(item: Item): { label: string; color: string } | undefined {
  if (!item.values) return undefined;

  for (const value of item.values) {
    const val = value.value as Record<string, unknown> | undefined;
    if (val?.label && val?.color) {
      return {
        label: val.label as string,
        color: val.color as string,
      };
    }
  }
  return undefined;
}

// Transform board items to timeline items
function transformToTimelineItems(items: Item[], groups: Group[]): TimelineItem[] {
  const result: TimelineItem[] = [];
  
  for (const item of items) {
    const { start, end } = extractTimelineDates(item);
    if (!start || !end) continue;

    const group = groups.find((g) => g.id === item.groupId);
    const status = extractStatus(item);

    result.push({
      id: item.id,
      name: item.name,
      start,
      end,
      groupId: item.groupId,
      groupName: group?.name,
      status,
      progress: 0,
    });
  }
  
  return result;
}

export function TimelineView({
  groups,
  items,
  onItemClick,
  onItemUpdate,
}: TimelineViewProps) {
  const [zoomLevel, setZoomLevel] = useState<ZoomLevel>('week');
  const [range, setRange] = useState<TimelineRange>(() => {
    const timelineItems = transformToTimelineItems(items, groups);
    return calculateDefaultRange(timelineItems, 'week', 2);
  });
  
  const [hoveredItem, setHoveredItem] = useState<TimelineItem | null>(null);
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });
  const [dragState, setDragState] = useState<{
    itemId: string;
    type: 'move' | 'resize-start' | 'resize-end';
    initialStart: Date;
    initialEnd: Date;
    initialX: number;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const config = useMemo(() => ({
    ...DEFAULT_CONFIG,
    zoomLevel,
    columnWidth: ZOOM_CONFIGS[zoomLevel].columnWidth,
    range,
  }), [zoomLevel, range]);

  // Transform items to timeline format
  const timelineItems = useMemo(() => 
    transformToTimelineItems(items, groups),
    [items, groups]
  );

  // Generate time columns
  const columns = useMemo(() => 
    generateTimeColumns(range, zoomLevel),
    [range, zoomLevel]
  );

  // Calculate total grid width
  const gridWidth = columns.length * config.columnWidth;

  // Build flat row structure for virtualization
  const flatRows = useMemo(() => {
    const rows: Array<
      | { type: 'group-header'; group: Group; itemCount: number }
      | { type: 'item'; item: Item; group: Group; timelineItem: TimelineItem | undefined }
      | { type: 'empty-group'; group: Group }
    > = [];

    for (const group of groups) {
      const groupItems = items.filter((i) => i.groupId === group.id);
      rows.push({ type: 'group-header', group, itemCount: groupItems.length });

      if (groupItems.length === 0) {
        rows.push({ type: 'empty-group', group });
      } else {
        for (const item of groupItems) {
          const timelineItem = timelineItems.find((ti) => ti.id === item.id);
          rows.push({ type: 'item', item, group, timelineItem });
        }
      }
    }

    return rows;
  }, [groups, items, timelineItems]);

  // Virtual list for rows
  const parentRef = useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: flatRows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (index) => {
      const row = flatRows[index];
      if (row.type === 'group-header') return 36;
      return config.rowHeight;
    },
    overscan: 10,
  });

  // Recalculate range when items or zoom changes
  useEffect(() => {
    if (timelineItems.length > 0) {
      setRange(calculateDefaultRange(timelineItems, zoomLevel, 2));
    }
  }, [zoomLevel]);

  // Navigation handlers
  const goToPrevious = useCallback(() => {
    setRange((prev) => ({
      start: addUnits(prev.start, -4, zoomLevel),
      end: addUnits(prev.end, -4, zoomLevel),
    }));
  }, [zoomLevel]);

  const goToNext = useCallback(() => {
    setRange((prev) => ({
      start: addUnits(prev.start, 4, zoomLevel),
      end: addUnits(prev.end, 4, zoomLevel),
    }));
  }, [zoomLevel]);

  const goToToday = useCallback(() => {
    const today = new Date();
    setRange(calculateDefaultRange([{ start: today, end: today }], zoomLevel, 4));
  }, [zoomLevel]);

  // Zoom handlers
  const zoomIn = useCallback(() => {
    if (zoomLevel === 'month') setZoomLevel('week');
    else if (zoomLevel === 'week') setZoomLevel('day');
  }, [zoomLevel]);

  const zoomOut = useCallback(() => {
    if (zoomLevel === 'day') setZoomLevel('week');
    else if (zoomLevel === 'week') setZoomLevel('month');
  }, [zoomLevel]);

  // Drag handlers for resizing bars
  const handleDragStart = useCallback((
    e: React.MouseEvent,
    item: TimelineItem,
    type: 'move' | 'resize-start' | 'resize-end'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    
    setDragState({
      itemId: item.id,
      type,
      initialStart: item.start,
      initialEnd: item.end,
      initialX: e.clientX,
    });
  }, []);

  const handleDrag = useCallback((e: MouseEvent) => {
    if (!dragState || !gridRef.current) return;

    const deltaX = e.clientX - dragState.initialX;
    const daysDelta = Math.round(deltaX / (config.columnWidth / (zoomLevel === 'day' ? 1 : zoomLevel === 'week' ? 7 : 30)));

    // Find and update the item locally
    const item = timelineItems.find((i) => i.id === dragState.itemId);
    if (!item) return;

    let newStart = dragState.initialStart;
    let newEnd = dragState.initialEnd;

    if (dragState.type === 'move') {
      newStart = new Date(dragState.initialStart);
      newStart.setDate(newStart.getDate() + daysDelta);
      newEnd = new Date(dragState.initialEnd);
      newEnd.setDate(newEnd.getDate() + daysDelta);
    } else if (dragState.type === 'resize-start') {
      newStart = new Date(dragState.initialStart);
      newStart.setDate(newStart.getDate() + daysDelta);
      if (newStart >= dragState.initialEnd) {
        newStart = new Date(dragState.initialEnd);
        newStart.setDate(newStart.getDate() - 1);
      }
    } else if (dragState.type === 'resize-end') {
      newEnd = new Date(dragState.initialEnd);
      newEnd.setDate(newEnd.getDate() + daysDelta);
      if (newEnd <= dragState.initialStart) {
        newEnd = new Date(dragState.initialStart);
        newEnd.setDate(newEnd.getDate() + 1);
      }
    }

    // Update local state for visual feedback
    item.start = newStart;
    item.end = newEnd;
  }, [dragState, config.columnWidth, zoomLevel, timelineItems]);

  const handleDragEnd = useCallback(async () => {
    if (!dragState) return;

    const item = timelineItems.find((i) => i.id === dragState.itemId);
    if (!item) {
      setDragState(null);
      return;
    }

    // Only update if dates changed
    if (
      item.start.getTime() !== dragState.initialStart.getTime() ||
      item.end.getTime() !== dragState.initialEnd.getTime()
    ) {
      try {
        // Find the timeline column and update it
        const boardItem = items.find((i) => i.id === dragState.itemId);
        if (boardItem?.values) {
          const timelineValue = boardItem.values.find((v) => {
            const val = v.value as Record<string, unknown> | undefined;
            return val?.startDate && val?.endDate;
          });

          if (timelineValue) {
            await api.put(`/items/${dragState.itemId}/values/${timelineValue.columnId}`, {
              value: {
                startDate: format(item.start, 'yyyy-MM-dd'),
                endDate: format(item.end, 'yyyy-MM-dd'),
              },
            });
            toast.success('Timeline updated');
            onItemUpdate?.(dragState.itemId, {});
          }
        }
      } catch (error) {
        console.error('Failed to update timeline:', error);
        toast.error('Failed to update dates');
        // Rollback
        item.start = dragState.initialStart;
        item.end = dragState.initialEnd;
      }
    }

    setDragState(null);
  }, [dragState, timelineItems, items, onItemUpdate]);

  // Add/remove drag listeners
  useEffect(() => {
    if (dragState) {
      window.addEventListener('mousemove', handleDrag);
      window.addEventListener('mouseup', handleDragEnd);
      return () => {
        window.removeEventListener('mousemove', handleDrag);
        window.removeEventListener('mouseup', handleDragEnd);
      };
    }
  }, [dragState, handleDrag, handleDragEnd]);

  // Get items without dates
  const itemsWithoutDates = useMemo(() => {
    return items.filter((item) => {
      const { start, end } = extractTimelineDates(item);
      return !start || !end;
    });
  }, [items]);

  return (
    <div className="flex-1 flex flex-col overflow-hidden" ref={containerRef}>
      {/* Timeline Controls */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-white">
        <div className="flex items-center gap-4">
          {/* Navigation */}
          <div className="flex items-center gap-1">
            <button
              onClick={goToPrevious}
              className="p-1.5 rounded hover:bg-gray-100"
              title="Previous"
            >
              <ChevronLeft className="h-5 w-5 text-gray-600" />
            </button>
            <button
              onClick={goToToday}
              className="px-3 py-1 text-sm font-medium text-blue-600 hover:bg-blue-50 rounded"
            >
              Today
            </button>
            <button
              onClick={goToNext}
              className="p-1.5 rounded hover:bg-gray-100"
              title="Next"
            >
              <ChevronRight className="h-5 w-5 text-gray-600" />
            </button>
          </div>

          {/* Date Range Display */}
          <span className="text-sm font-medium text-gray-700">
            {format(range.start, 'MMM d, yyyy')} - {format(range.end, 'MMM d, yyyy')}
          </span>
        </div>

        <div className="flex items-center gap-4">
          {/* Zoom Controls */}
          <div className="flex items-center gap-1 border border-gray-200 rounded-lg">
            <button
              onClick={zoomOut}
              disabled={zoomLevel === 'month'}
              className="p-1.5 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed rounded-l-lg"
              title="Zoom out"
            >
              <ZoomOut className="h-4 w-4 text-gray-600" />
            </button>
            <span className="px-3 py-1 text-sm font-medium text-gray-700 border-x border-gray-200 min-w-[60px] text-center capitalize">
              {zoomLevel}
            </span>
            <button
              onClick={zoomIn}
              disabled={zoomLevel === 'day'}
              className="p-1.5 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed rounded-r-lg"
              title="Zoom in"
            >
              <ZoomIn className="h-4 w-4 text-gray-600" />
            </button>
          </div>

          {/* Items without dates indicator */}
          {itemsWithoutDates.length > 0 && (
            <span className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded">
              {itemsWithoutDates.length} items without dates
            </span>
          )}
        </div>
      </div>

      {/* Timeline Grid - Virtualized */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {/* Sticky Header */}
        <div className="flex-shrink-0 flex sticky top-0 z-20 bg-white border-b border-gray-200" style={{ width: config.sidebarWidth + gridWidth }}>
          <div 
            className="flex-shrink-0 px-4 py-3 border-r border-gray-200 bg-gray-50 font-medium text-sm text-gray-600"
            style={{ width: config.sidebarWidth }}
          >
            Task
          </div>
          <div className="flex" ref={gridRef} style={{ width: gridWidth }}>
            {columns.map((column, index) => (
              <TimeColumnHeader
                key={index}
                column={column}
                width={config.columnWidth}
                zoomLevel={zoomLevel}
              />
            ))}
          </div>
        </div>

        {/* Virtualized Content */}
        <div ref={parentRef} className="flex-1 overflow-auto">
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: config.sidebarWidth + gridWidth,
              position: 'relative',
            }}
          >
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const row = flatRows[virtualRow.index];

              return (
                <div
                  key={virtualRow.key}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: `${virtualRow.size}px`,
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                >
                  {row.type === 'group-header' && (
                    <div className="flex bg-gray-50 border-b border-gray-100" style={{ height: virtualRow.size }}>
                      <div 
                        className="flex-shrink-0 px-4 py-2 border-r border-gray-200 flex items-center gap-2"
                        style={{ width: config.sidebarWidth }}
                      >
                        <div
                          className="w-3 h-3 rounded-full flex-shrink-0"
                          style={{ backgroundColor: row.group.color || '#6366f1' }}
                        />
                        <span className="font-medium text-gray-900 text-sm truncate">
                          {row.group.name}
                        </span>
                        <span className="text-xs text-gray-500">
                          ({row.itemCount})
                        </span>
                      </div>
                      <div style={{ width: gridWidth }} className="relative">
                        <div className="absolute inset-0 flex">
                          {columns.map((col, i) => (
                            <div
                              key={i}
                              className={cn(
                                'border-r border-gray-100',
                                col.isWeekend && 'bg-gray-50/50'
                              )}
                              style={{ width: config.columnWidth }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {row.type === 'item' && (
                    <TimelineRow
                      item={row.item}
                      timelineItem={row.timelineItem}
                      columns={columns}
                      config={config}
                      groupColor={row.group.color}
                      gridWidth={gridWidth}
                      onItemClick={onItemClick}
                      onDragStart={handleDragStart}
                      isDragging={dragState?.itemId === row.item.id}
                      hoveredItem={hoveredItem}
                      setHoveredItem={setHoveredItem}
                      setTooltipPosition={setTooltipPosition}
                    />
                  )}

                  {row.type === 'empty-group' && (
                    <div className="flex border-b border-gray-100" style={{ height: virtualRow.size }}>
                      <div 
                        className="flex-shrink-0 px-4 py-3 border-r border-gray-200"
                        style={{ width: config.sidebarWidth }}
                      >
                        <span className="text-sm text-gray-400 italic">No tasks</span>
                      </div>
                      <div style={{ width: gridWidth }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Empty State */}
          {groups.length === 0 && (
            <div className="text-center py-12 text-gray-400">
              No groups yet. Add a group to see the timeline.
            </div>
          )}
        </div>
      </div>

      {/* Tooltip */}
      {hoveredItem && !dragState && (
        <TimelineTooltip
          item={hoveredItem}
          position={tooltipPosition}
        />
      )}
    </div>
  );
}

// Time Column Header Component
interface TimeColumnHeaderProps {
  column: TimeColumn;
  width: number;
  zoomLevel: ZoomLevel;
}

function TimeColumnHeader({ column, width }: TimeColumnHeaderProps) {
  return (
    <div
      className={cn(
        'flex-shrink-0 px-1 py-2 text-center border-r border-gray-100',
        column.isToday && 'bg-blue-50',
        column.isWeekend && !column.isToday && 'bg-gray-50'
      )}
      style={{ width }}
    >
      <div className={cn(
        'text-xs font-medium',
        column.isToday ? 'text-blue-600' : 'text-gray-600'
      )}>
        {column.label}
      </div>
      {column.subLabel && (
        <div className={cn(
          'text-[10px]',
          column.isToday ? 'text-blue-500' : 'text-gray-400'
        )}>
          {column.subLabel}
        </div>
      )}
    </div>
  );
}

// Timeline Row Component
interface TimelineRowProps {
  item: Item;
  timelineItem: TimelineItem | undefined;
  columns: TimeColumn[];
  config: typeof DEFAULT_CONFIG & { range: TimelineRange };
  groupColor: string;
  gridWidth: number;
  onItemClick: (item: Item) => void;
  onDragStart: (e: React.MouseEvent, item: TimelineItem, type: 'move' | 'resize-start' | 'resize-end') => void;
  isDragging: boolean;
  hoveredItem: TimelineItem | null;
  setHoveredItem: (item: TimelineItem | null) => void;
  setTooltipPosition: (pos: { x: number; y: number }) => void;
}

function TimelineRow({
  item,
  timelineItem,
  columns,
  config,
  groupColor,
  gridWidth,
  onItemClick,
  onDragStart,
  isDragging,
  setHoveredItem,
  setTooltipPosition,
}: TimelineRowProps) {
  const barDimensions = timelineItem
    ? calculateBarDimensions(
        timelineItem.start,
        timelineItem.end,
        config.range,
        config.zoomLevel,
        config.columnWidth
      )
    : null;

  const barColor = timelineItem?.status?.color || groupColor || '#6366f1';

  return (
    <div 
      className={cn(
        'flex border-b border-gray-100 hover:bg-blue-50/30 transition-colors',
        isDragging && 'bg-blue-50/50'
      )}
    >
      {/* Item Name Sidebar */}
      <div 
        className="flex-shrink-0 px-4 py-2 border-r border-gray-200 cursor-pointer hover:bg-gray-50"
        style={{ width: config.sidebarWidth, height: config.rowHeight }}
        onClick={() => onItemClick(item)}
      >
        <span className="text-sm text-gray-900 truncate block leading-8">
          {item.name}
        </span>
      </div>

      {/* Timeline Grid */}
      <div 
        className="relative"
        style={{ width: gridWidth, height: config.rowHeight }}
      >
        {/* Grid Background */}
        <div className="absolute inset-0 flex pointer-events-none">
          {columns.map((col, i) => (
            <div
              key={i}
              className={cn(
                'border-r border-gray-100',
                col.isToday && 'bg-blue-50/50',
                col.isWeekend && !col.isToday && 'bg-gray-50/50'
              )}
              style={{ width: config.columnWidth }}
            />
          ))}
        </div>

        {/* Today Indicator Line */}
        {columns.some((c) => c.isToday) && (
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-blue-500 z-10 pointer-events-none"
            style={{
              left: columns.findIndex((c) => c.isToday) * config.columnWidth + config.columnWidth / 2,
            }}
          />
        )}

        {/* Timeline Bar */}
        {timelineItem && barDimensions?.visible && (
          <div
            className={cn(
              'absolute top-1/2 -translate-y-1/2 h-7 rounded-md cursor-pointer transition-shadow group',
              isDragging ? 'shadow-lg ring-2 ring-blue-500' : 'hover:shadow-md'
            )}
            style={{
              left: barDimensions.left,
              width: Math.max(barDimensions.width, 20),
              backgroundColor: barColor,
            }}
            onMouseEnter={(e) => {
              setHoveredItem(timelineItem);
              setTooltipPosition({ x: e.clientX, y: e.clientY });
            }}
            onMouseLeave={() => setHoveredItem(null)}
            onMouseMove={(e) => {
              setTooltipPosition({ x: e.clientX, y: e.clientY });
            }}
            onClick={(e) => {
              e.stopPropagation();
              onItemClick(item);
            }}
          >
            {/* Resize Handle - Start */}
            <div
              className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize opacity-0 group-hover:opacity-100 bg-black/20 rounded-l-md"
              onMouseDown={(e) => onDragStart(e, timelineItem, 'resize-start')}
            />

            {/* Bar Content */}
            <div
              className="px-2 h-full flex items-center overflow-hidden"
              onMouseDown={(e) => onDragStart(e, timelineItem, 'move')}
            >
              <span 
                className="text-xs font-medium truncate"
                style={{ color: getContrastColor(barColor) }}
              >
                {timelineItem.name}
              </span>
            </div>

            {/* Resize Handle - End */}
            <div
              className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize opacity-0 group-hover:opacity-100 bg-black/20 rounded-r-md"
              onMouseDown={(e) => onDragStart(e, timelineItem, 'resize-end')}
            />
          </div>
        )}

        {/* No dates indicator */}
        {!timelineItem && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-xs text-gray-400 italic">No dates set</span>
          </div>
        )}
      </div>
    </div>
  );
}

// Tooltip Component
interface TimelineTooltipProps {
  item: TimelineItem;
  position: { x: number; y: number };
}

function TimelineTooltip({ item, position }: TimelineTooltipProps) {
  return (
    <div
      className="fixed z-50 bg-white rounded-lg shadow-xl border border-gray-200 p-3 pointer-events-none"
      style={{
        left: position.x + 10,
        top: position.y + 10,
        maxWidth: 280,
      }}
    >
      <div className="font-medium text-gray-900 mb-2">{item.name}</div>
      
      <div className="space-y-1.5 text-sm">
        <div className="flex items-center gap-2 text-gray-600">
          <Calendar className="h-4 w-4" />
          <span>{formatDateRange(item.start, item.end)}</span>
        </div>
        
        <div className="flex items-center gap-2 text-gray-600">
          <Clock className="h-4 w-4" />
          <span>{getDurationText(item.start, item.end)}</span>
        </div>

        {item.status && (
          <div className="flex items-center gap-2">
            <div
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: item.status.color }}
            />
            <span className="text-gray-700">{item.status.label}</span>
          </div>
        )}

        {item.groupName && (
          <div className="text-gray-500 text-xs mt-1">
            Group: {item.groupName}
          </div>
        )}
      </div>
    </div>
  );
}
