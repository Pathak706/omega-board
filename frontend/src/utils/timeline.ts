// ============================================================================
// TIMELINE UTILITY FUNCTIONS
// ============================================================================

import {
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  addDays,
  addWeeks,
  addMonths,
  differenceInDays,
  differenceInWeeks,
  differenceInMonths,
  format,
  isWithinInterval,
  max,
  min,
  isSameDay,
  getWeek,
} from 'date-fns';
import { ZoomLevel, TimelineRange, ZOOM_CONFIGS } from '../types/timeline';

// Get the start of a time unit based on zoom level
export function getUnitStart(date: Date, zoomLevel: ZoomLevel): Date {
  switch (zoomLevel) {
    case 'day':
      return startOfDay(date);
    case 'week':
      return startOfWeek(date, { weekStartsOn: 1 }); // Monday
    case 'month':
      return startOfMonth(date);
  }
}

// Get the end of a time unit based on zoom level
export function getUnitEnd(date: Date, zoomLevel: ZoomLevel): Date {
  switch (zoomLevel) {
    case 'day':
      return endOfDay(date);
    case 'week':
      return endOfWeek(date, { weekStartsOn: 1 });
    case 'month':
      return endOfMonth(date);
  }
}

// Add time units based on zoom level
export function addUnits(date: Date, count: number, zoomLevel: ZoomLevel): Date {
  switch (zoomLevel) {
    case 'day':
      return addDays(date, count);
    case 'week':
      return addWeeks(date, count);
    case 'month':
      return addMonths(date, count);
  }
}

// Get difference in units between two dates
export function differenceInUnits(end: Date, start: Date, zoomLevel: ZoomLevel): number {
  switch (zoomLevel) {
    case 'day':
      return differenceInDays(end, start);
    case 'week':
      return differenceInWeeks(end, start);
    case 'month':
      return differenceInMonths(end, start);
  }
}

// Generate time columns for the header
export interface TimeColumn {
  date: Date;
  label: string;
  subLabel: string;
  isToday: boolean;
  isWeekend: boolean;
}

export function generateTimeColumns(range: TimelineRange, zoomLevel: ZoomLevel): TimeColumn[] {
  const columns: TimeColumn[] = [];
  const config = ZOOM_CONFIGS[zoomLevel];
  const today = new Date();
  
  let current = getUnitStart(range.start, zoomLevel);
  const end = range.end;
  
  while (current <= end) {
    const dayOfWeek = current.getDay();
    columns.push({
      date: new Date(current),
      label: format(current, config.format),
      subLabel: zoomLevel === 'week' 
        ? `Week ${getWeek(current)}`
        : zoomLevel === 'day' 
          ? format(current, 'EEE')
          : '',
      isToday: isSameDay(current, today),
      isWeekend: zoomLevel === 'day' && (dayOfWeek === 0 || dayOfWeek === 6),
    });
    current = addUnits(current, 1, zoomLevel);
  }
  
  return columns;
}

// Calculate default range based on items
export function calculateDefaultRange(
  items: { start: Date; end: Date }[],
  zoomLevel: ZoomLevel,
  padding: number = 2 // Units of padding on each side
): TimelineRange {
  if (items.length === 0) {
    // Default to current month if no items
    const now = new Date();
    return {
      start: addUnits(getUnitStart(now, zoomLevel), -padding, zoomLevel),
      end: addUnits(getUnitEnd(now, zoomLevel), padding, zoomLevel),
    };
  }

  const validItems = items.filter(item => item.start && item.end);
  if (validItems.length === 0) {
    const now = new Date();
    return {
      start: addUnits(getUnitStart(now, zoomLevel), -padding, zoomLevel),
      end: addUnits(getUnitEnd(now, zoomLevel), padding, zoomLevel),
    };
  }

  const minStart = min(validItems.map(i => i.start));
  const maxEnd = max(validItems.map(i => i.end));

  return {
    start: addUnits(getUnitStart(minStart, zoomLevel), -padding, zoomLevel),
    end: addUnits(getUnitEnd(maxEnd, zoomLevel), padding, zoomLevel),
  };
}

// Calculate bar position and width in pixels
export interface BarDimensions {
  left: number;
  width: number;
  visible: boolean;
}

export function calculateBarDimensions(
  itemStart: Date,
  itemEnd: Date,
  range: TimelineRange,
  zoomLevel: ZoomLevel,
  columnWidth: number
): BarDimensions {
  // Check if item is within visible range
  const isVisible = isWithinInterval(itemStart, { start: range.start, end: range.end }) ||
                    isWithinInterval(itemEnd, { start: range.start, end: range.end }) ||
                    (itemStart <= range.start && itemEnd >= range.end);

  if (!isVisible) {
    return { left: 0, width: 0, visible: false };
  }

  // Clamp dates to visible range
  const visibleStart = max([itemStart, range.start]);
  const visibleEnd = min([itemEnd, range.end]);

  // Calculate position in units from range start
  const startOffset = differenceInUnits(visibleStart, range.start, zoomLevel);
  const duration = differenceInUnits(visibleEnd, visibleStart, zoomLevel) + 1; // +1 to include end day

  // For day view, calculate fractional positions
  let left: number;
  let width: number;

  if (zoomLevel === 'day') {
    left = startOffset * columnWidth;
    width = Math.max(duration * columnWidth, columnWidth); // Minimum 1 column width
  } else if (zoomLevel === 'week') {
    // Calculate day offset within week for more precise positioning
    const daysFromStart = differenceInDays(visibleStart, range.start);
    const daysSpan = differenceInDays(visibleEnd, visibleStart) + 1;
    left = (daysFromStart / 7) * columnWidth;
    width = Math.max((daysSpan / 7) * columnWidth, columnWidth * 0.2);
  } else {
    // Month view
    const daysFromStart = differenceInDays(visibleStart, range.start);
    const daysInRange = differenceInDays(range.end, range.start);
    const totalWidth = (daysInRange / 30) * columnWidth;
    left = (daysFromStart / daysInRange) * totalWidth;
    const daysSpan = differenceInDays(visibleEnd, visibleStart) + 1;
    width = Math.max((daysSpan / daysInRange) * totalWidth, columnWidth * 0.1);
  }

  return { left, width, visible: true };
}

// Convert pixel offset to date
export function pixelToDate(
  pixelX: number,
  range: TimelineRange,
  zoomLevel: ZoomLevel,
  columnWidth: number
): Date {
  if (zoomLevel === 'day') {
    const units = Math.floor(pixelX / columnWidth);
    return addDays(range.start, units);
  } else if (zoomLevel === 'week') {
    const days = Math.floor((pixelX / columnWidth) * 7);
    return addDays(range.start, days);
  } else {
    const totalDays = differenceInDays(range.end, range.start);
    const totalWidth = (totalDays / 30) * columnWidth;
    const days = Math.floor((pixelX / totalWidth) * totalDays);
    return addDays(range.start, days);
  }
}

// Format date for display
export function formatDateRange(start: Date, end: Date): string {
  if (isSameDay(start, end)) {
    return format(start, 'MMM d, yyyy');
  }
  if (start.getFullYear() === end.getFullYear()) {
    if (start.getMonth() === end.getMonth()) {
      return `${format(start, 'MMM d')} - ${format(end, 'd, yyyy')}`;
    }
    return `${format(start, 'MMM d')} - ${format(end, 'MMM d, yyyy')}`;
  }
  return `${format(start, 'MMM d, yyyy')} - ${format(end, 'MMM d, yyyy')}`;
}

// Calculate duration in days
export function getDurationText(start: Date, end: Date): string {
  const days = differenceInDays(end, start) + 1;
  if (days === 1) return '1 day';
  if (days < 7) return `${days} days`;
  const weeks = Math.floor(days / 7);
  const remainingDays = days % 7;
  if (remainingDays === 0) {
    return weeks === 1 ? '1 week' : `${weeks} weeks`;
  }
  return `${weeks}w ${remainingDays}d`;
}

// Get contrasting text color for background
export function getContrastColor(hexColor: string): string {
  // Remove # if present
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.substr(0, 2), 16);
  const g = parseInt(hex.substr(2, 2), 16);
  const b = parseInt(hex.substr(4, 2), 16);
  // Calculate luminance
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? '#1f2937' : '#ffffff';
}
