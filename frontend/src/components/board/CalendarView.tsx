// ============================================================================
// CALENDAR VIEW COMPONENT
// ============================================================================

import { useState, useCallback, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { Item } from '../../services/boards';
import {
  CalendarItem,
  CalendarViewType,
  CalendarFilters,
  CalendarDay,
  DEFAULT_FILTERS,
  WEEKDAYS,
} from '../../types/calendar';
import {
  generateMonthDays,
  generateWeekDays,
  groupDaysIntoWeeks,
  assignItemsToDays,
  navigatePrevious,
  navigateNext,
  formatViewHeader,
  parseDate,
  getContrastColor,
} from '../../utils/calendar';
import { api } from '../../services/api';
import toast from 'react-hot-toast';
import { cn } from '../../lib/utils';
import { format, isSameDay } from 'date-fns';

interface Group {
  id: string;
  name: string;
  color: string;
}

interface CalendarViewProps {
  groups: Group[];
  items: Item[];
  onItemClick: (item: Item) => void;
  onCreateItem?: (date: Date, groupId?: string) => void;
  currentUserId?: string;
}

// Extract date from item values
function extractItemDate(item: Item): Date | null {
  if (!item.values) return null;

  for (const value of item.values) {
    const val = value.value as Record<string, unknown> | undefined;
    if (!val) continue;

    // Check for date field
    if (val.date) {
      return parseDate(val.date);
    }
    // Check for due date
    if (val.dueDate) {
      return parseDate(val.dueDate);
    }
    // Check for start date (timeline)
    if (val.startDate) {
      return parseDate(val.startDate);
    }
  }

  return null;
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

// Transform board items to calendar items
function transformToCalendarItems(items: Item[], groups: Group[]): CalendarItem[] {
  const result: CalendarItem[] = [];

  for (const item of items) {
    const date = extractItemDate(item);
    if (!date) continue;

    const group = groups.find((g) => g.id === item.groupId);
    const status = extractStatus(item);

    result.push({
      id: item.id,
      title: item.name,
      date,
      status,
      groupId: item.groupId,
      groupName: group?.name,
      groupColor: group?.color,
    });
  }

  return result;
}

export function CalendarView({
  groups,
  items,
  onItemClick,
  onCreateItem,
}: CalendarViewProps) {
  const [viewType, setViewType] = useState<CalendarViewType>('month');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [filters, setFilters] = useState<CalendarFilters>(DEFAULT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [draggedItem, setDraggedItem] = useState<CalendarItem | null>(null);
  const [dragOverDate, setDragOverDate] = useState<Date | null>(null);

  // Transform items to calendar format
  const calendarItems = useMemo(() => {
    let filtered = transformToCalendarItems(items, groups);

    // Apply filters
    if (filters.statusFilter) {
      filtered = filtered.filter((item) => item.status?.label === filters.statusFilter);
    }
    if (filters.groupFilter) {
      filtered = filtered.filter((item) => item.groupId === filters.groupFilter);
    }
    // Note: "showOnlyMyItems" would need assignee data

    return filtered;
  }, [items, groups, filters]);

  // Get unique statuses for filter dropdown
  const availableStatuses = useMemo(() => {
    const statuses = new Set<string>();
    calendarItems.forEach((item) => {
      if (item.status?.label) statuses.add(item.status.label);
    });
    return Array.from(statuses);
  }, [calendarItems]);

  // Generate days based on view type
  const days = useMemo(() => {
    if (viewType === 'month') {
      return generateMonthDays(currentDate);
    } else if (viewType === 'week') {
      return generateWeekDays(currentDate);
    } else {
      // Day view - single day
      const today = new Date();
      return [{
        date: currentDate,
        isCurrentMonth: true,
        isToday: isSameDay(currentDate, today),
        isWeekend: currentDate.getDay() === 0 || currentDate.getDay() === 6,
        items: [],
      }];
    }
  }, [viewType, currentDate]);

  // Assign items to days
  const daysWithItems = useMemo(() => {
    return assignItemsToDays(days, calendarItems);
  }, [days, calendarItems]);

  // Group days into weeks for month view
  const weeks = useMemo(() => {
    if (viewType === 'month') {
      return groupDaysIntoWeeks(daysWithItems);
    }
    return [];
  }, [viewType, daysWithItems]);

  // Navigation
  const goToPrevious = useCallback(() => {
    setCurrentDate((prev) => navigatePrevious(prev, viewType));
  }, [viewType]);

  const goToNext = useCallback(() => {
    setCurrentDate((prev) => navigateNext(prev, viewType));
  }, [viewType]);

  const goToToday = useCallback(() => {
    setCurrentDate(new Date());
  }, []);

  // Drag and drop handlers
  const handleDragStart = useCallback((item: CalendarItem) => {
    setDraggedItem(item);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, date: Date) => {
    e.preventDefault();
    setDragOverDate(date);
  }, []);

  const handleDragLeave = useCallback(() => {
    setDragOverDate(null);
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent, targetDate: Date) => {
    e.preventDefault();
    setDragOverDate(null);

    if (!draggedItem) return;

    // Don't update if same date
    if (isSameDay(draggedItem.date, targetDate)) {
      setDraggedItem(null);
      return;
    }

    // Find the original item and its date column
    const originalItem = items.find((i) => i.id === draggedItem.id);
    if (!originalItem?.values) {
      setDraggedItem(null);
      return;
    }

    // Find the date column
    const dateValue = originalItem.values.find((v) => {
      const val = v.value as Record<string, unknown> | undefined;
      return val?.date || val?.dueDate || val?.startDate;
    });

    if (!dateValue) {
      toast.error('No date column found');
      setDraggedItem(null);
      return;
    }

    // Determine which date field to update
    const val = dateValue.value as Record<string, unknown>;
    const dateField = val.date ? 'date' : val.dueDate ? 'dueDate' : 'startDate';

    try {
      await api.put(`/items/${draggedItem.id}/values/${dateValue.columnId}`, {
        value: {
          ...val,
          [dateField]: format(targetDate, 'yyyy-MM-dd'),
        },
      });
      toast.success('Date updated');
    } catch (error) {
      console.error('Failed to update date:', error);
      toast.error('Failed to update date');
    }

    setDraggedItem(null);
  }, [draggedItem, items]);

  // Handle day click (create new item)
  const handleDayClick = useCallback((date: Date) => {
    if (onCreateItem) {
      onCreateItem(date, groups[0]?.id);
    }
  }, [onCreateItem, groups]);

  // Handle item click
  const handleItemClick = useCallback((calendarItem: CalendarItem) => {
    const originalItem = items.find((i) => i.id === calendarItem.id);
    if (originalItem) {
      onItemClick(originalItem);
    }
  }, [items, onItemClick]);

  // Items without dates count
  const itemsWithoutDates = useMemo(() => {
    return items.filter((item) => !extractItemDate(item)).length;
  }, [items]);

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-white">
      {/* Calendar Toolbar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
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

          {/* Current Date Display */}
          <h2 className="text-lg font-semibold text-gray-900">
            {formatViewHeader(currentDate, viewType)}
          </h2>
        </div>

        <div className="flex items-center gap-3">
          {/* View Type Selector */}
          <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden">
            {(['month', 'week', 'day'] as CalendarViewType[]).map((type) => (
              <button
                key={type}
                onClick={() => setViewType(type)}
                className={cn(
                  'px-3 py-1.5 text-sm font-medium capitalize',
                  viewType === type
                    ? 'bg-blue-600 text-white'
                    : 'bg-white text-gray-600 hover:bg-gray-50'
                )}
              >
                {type}
              </button>
            ))}
          </div>

          {/* Filters Button */}
          <div className="relative">
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={cn(
                'flex items-center gap-2 px-3 py-1.5 text-sm border rounded-lg',
                showFilters || filters.statusFilter || filters.groupFilter
                  ? 'border-blue-500 text-blue-600 bg-blue-50'
                  : 'border-gray-200 text-gray-600 hover:bg-gray-50'
              )}
            >
              <Filter className="h-4 w-4" />
              Filters
              {(filters.statusFilter || filters.groupFilter) && (
                <span className="bg-blue-600 text-white text-xs px-1.5 py-0.5 rounded-full">
                  {(filters.statusFilter ? 1 : 0) + (filters.groupFilter ? 1 : 0)}
                </span>
              )}
            </button>

            {/* Filters Dropdown */}
            {showFilters && (
              <div className="absolute right-0 top-full mt-1 w-64 bg-white rounded-lg shadow-lg border border-gray-200 z-50 p-3">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-gray-700">Filters</span>
                  {(filters.statusFilter || filters.groupFilter) && (
                    <button
                      onClick={() => setFilters(DEFAULT_FILTERS)}
                      className="text-xs text-blue-600 hover:underline"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {/* Status Filter */}
                <div className="mb-3">
                  <label className="block text-xs font-medium text-gray-500 mb-1">
                    Status
                  </label>
                  <select
                    value={filters.statusFilter || ''}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        statusFilter: e.target.value || null,
                      }))
                    }
                    className="w-full px-2 py-1.5 text-sm border border-gray-200 rounded"
                  >
                    <option value="">All statuses</option>
                    {availableStatuses.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Group Filter */}
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">
                    Group
                  </label>
                  <select
                    value={filters.groupFilter || ''}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        groupFilter: e.target.value || null,
                      }))
                    }
                    className="w-full px-2 py-1.5 text-sm border border-gray-200 rounded"
                  >
                    <option value="">All groups</option>
                    {groups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Items without dates indicator */}
          {itemsWithoutDates > 0 && (
            <span className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded">
              {itemsWithoutDates} items without dates
            </span>
          )}
        </div>
      </div>

      {/* Calendar Content */}
      <div className="flex-1 overflow-auto">
        {viewType === 'month' && (
          <MonthView
            weeks={weeks}
            onDayClick={handleDayClick}
            onItemClick={handleItemClick}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            dragOverDate={dragOverDate}
            draggedItem={draggedItem}
          />
        )}

        {viewType === 'week' && (
          <WeekView
            days={daysWithItems}
            onDayClick={handleDayClick}
            onItemClick={handleItemClick}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            dragOverDate={dragOverDate}
          />
        )}

        {viewType === 'day' && (
          <DayView
            day={daysWithItems[0]}
            onItemClick={handleItemClick}
            onDragStart={handleDragStart}
          />
        )}
      </div>
    </div>
  );
}

// ============================================================================
// MONTH VIEW
// ============================================================================

interface MonthViewProps {
  weeks: { days: CalendarDay[]; weekNumber: number }[];
  onDayClick: (date: Date) => void;
  onItemClick: (item: CalendarItem) => void;
  onDragStart: (item: CalendarItem) => void;
  onDragOver: (e: React.DragEvent, date: Date) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent, date: Date) => void;
  dragOverDate: Date | null;
  draggedItem: CalendarItem | null;
}

function MonthView({
  weeks,
  onDayClick,
  onItemClick,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  dragOverDate,
}: MonthViewProps) {
  return (
    <div className="h-full flex flex-col">
      {/* Weekday Headers */}
      <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="px-2 py-2 text-center text-xs font-medium text-gray-500 uppercase"
          >
            {day}
          </div>
        ))}
      </div>

      {/* Weeks Grid */}
      <div className="flex-1 grid auto-rows-fr">
        {weeks.map((week, weekIndex) => (
          <div key={weekIndex} className="grid grid-cols-7 border-b border-gray-100">
            {week.days.map((day) => (
              <CalendarDayCell
                key={day.date.toISOString()}
                day={day}
                onClick={() => onDayClick(day.date)}
                onItemClick={onItemClick}
                onDragStart={onDragStart}
                onDragOver={(e) => onDragOver(e, day.date)}
                onDragLeave={onDragLeave}
                onDrop={(e) => onDrop(e, day.date)}
                isDragOver={dragOverDate ? isSameDay(dragOverDate, day.date) : false}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// WEEK VIEW
// ============================================================================

interface WeekViewProps {
  days: CalendarDay[];
  onDayClick: (date: Date) => void;
  onItemClick: (item: CalendarItem) => void;
  onDragStart: (item: CalendarItem) => void;
  onDragOver: (e: React.DragEvent, date: Date) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent, date: Date) => void;
  dragOverDate: Date | null;
}

function WeekView({
  days,
  onDayClick,
  onItemClick,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  dragOverDate,
}: WeekViewProps) {
  return (
    <div className="h-full flex flex-col">
      {/* Day Headers */}
      <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50">
        {days.map((day) => (
          <div
            key={day.date.toISOString()}
            className={cn(
              'px-2 py-3 text-center border-r border-gray-100 last:border-r-0',
              day.isToday && 'bg-blue-50'
            )}
          >
            <div className="text-xs font-medium text-gray-500 uppercase">
              {format(day.date, 'EEE')}
            </div>
            <div
              className={cn(
                'text-2xl font-semibold mt-1',
                day.isToday ? 'text-blue-600' : 'text-gray-900'
              )}
            >
              {format(day.date, 'd')}
            </div>
          </div>
        ))}
      </div>

      {/* Day Columns */}
      <div className="flex-1 grid grid-cols-7 overflow-auto">
        {days.map((day) => (
          <div
            key={day.date.toISOString()}
            className={cn(
              'border-r border-gray-100 last:border-r-0 p-2 min-h-[400px]',
              day.isToday && 'bg-blue-50/30',
              day.isWeekend && 'bg-gray-50/50',
              dragOverDate && isSameDay(dragOverDate, day.date) && 'bg-blue-100'
            )}
            onClick={() => onDayClick(day.date)}
            onDragOver={(e) => onDragOver(e, day.date)}
            onDragLeave={onDragLeave}
            onDrop={(e) => onDrop(e, day.date)}
          >
            <div className="space-y-1">
              {day.items.map((item) => (
                <CalendarItemCard
                  key={item.id}
                  item={item}
                  onClick={() => onItemClick(item)}
                  onDragStart={() => onDragStart(item)}
                  compact={false}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// DAY VIEW
// ============================================================================

interface DayViewProps {
  day: CalendarDay;
  onItemClick: (item: CalendarItem) => void;
  onDragStart: (item: CalendarItem) => void;
}

function DayView({ day, onItemClick, onDragStart }: DayViewProps) {
  return (
    <div className="h-full overflow-auto">
      {/* Day Header */}
      <div
        className={cn(
          'px-4 py-4 border-b border-gray-200 text-center',
          day.isToday && 'bg-blue-50'
        )}
      >
        <div className="text-sm font-medium text-gray-500 uppercase">
          {format(day.date, 'EEEE')}
        </div>
        <div
          className={cn(
            'text-4xl font-bold mt-1',
            day.isToday ? 'text-blue-600' : 'text-gray-900'
          )}
        >
          {format(day.date, 'd')}
        </div>
        <div className="text-sm text-gray-500 mt-1">
          {format(day.date, 'MMMM yyyy')}
        </div>
      </div>

      {/* All Day Items */}
      <div className="p-4">
        <div className="text-sm font-medium text-gray-500 mb-2">
          {day.items.length} item{day.items.length !== 1 ? 's' : ''} on this day
        </div>
        <div className="space-y-2">
          {day.items.map((item) => (
            <CalendarItemCard
              key={item.id}
              item={item}
              onClick={() => onItemClick(item)}
              onDragStart={() => onDragStart(item)}
              compact={false}
              showDetails
            />
          ))}
          {day.items.length === 0 && (
            <div className="text-center py-12 text-gray-400">
              No items scheduled for this day
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// CALENDAR DAY CELL (for month view)
// ============================================================================

interface CalendarDayCellProps {
  day: CalendarDay;
  onClick: () => void;
  onItemClick: (item: CalendarItem) => void;
  onDragStart: (item: CalendarItem) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  isDragOver: boolean;
}

function CalendarDayCell({
  day,
  onClick,
  onItemClick,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  isDragOver,
}: CalendarDayCellProps) {
  const maxVisibleItems = 3;
  const hiddenCount = Math.max(0, day.items.length - maxVisibleItems);

  return (
    <div
      className={cn(
        'min-h-[100px] p-1 border-r border-gray-100 last:border-r-0 transition-colors cursor-pointer',
        !day.isCurrentMonth && 'bg-gray-50/50',
        day.isToday && 'bg-blue-50/50',
        day.isWeekend && day.isCurrentMonth && 'bg-gray-50/30',
        isDragOver && 'bg-blue-100 ring-2 ring-blue-500 ring-inset'
      )}
      onClick={onClick}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* Day Number */}
      <div
        className={cn(
          'text-sm font-medium mb-1 px-1',
          day.isToday
            ? 'text-blue-600'
            : day.isCurrentMonth
            ? 'text-gray-900'
            : 'text-gray-400'
        )}
      >
        {format(day.date, 'd')}
      </div>

      {/* Items */}
      <div className="space-y-0.5">
        {day.items.slice(0, maxVisibleItems).map((item) => (
          <CalendarItemCard
            key={item.id}
            item={item}
            onClick={() => onItemClick(item)}
            onDragStart={() => onDragStart(item)}
            compact
          />
        ))}
        {hiddenCount > 0 && (
          <div className="text-xs text-gray-500 px-1 py-0.5">
            +{hiddenCount} more
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// CALENDAR ITEM CARD
// ============================================================================

interface CalendarItemCardProps {
  item: CalendarItem;
  onClick: () => void;
  onDragStart: () => void;
  compact?: boolean;
  showDetails?: boolean;
}

function CalendarItemCard({
  item,
  onClick,
  onDragStart,
  compact = false,
  showDetails = false,
}: CalendarItemCardProps) {
  const bgColor = item.status?.color || item.groupColor || '#6366f1';
  const textColor = getContrastColor(bgColor);

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.stopPropagation();
        onDragStart();
      }}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn(
        'rounded cursor-pointer transition-all hover:shadow-md',
        compact ? 'px-1.5 py-0.5' : 'px-2 py-1.5'
      )}
      style={{ backgroundColor: bgColor }}
    >
      <div
        className={cn(
          'font-medium truncate',
          compact ? 'text-xs' : 'text-sm'
        )}
        style={{ color: textColor }}
      >
        {item.title}
      </div>

      {showDetails && (
        <div className="mt-1 space-y-1">
          {item.status && (
            <div className="text-xs opacity-90" style={{ color: textColor }}>
              Status: {item.status.label}
            </div>
          )}
          {item.groupName && (
            <div className="text-xs opacity-90" style={{ color: textColor }}>
              Group: {item.groupName}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default CalendarView;
