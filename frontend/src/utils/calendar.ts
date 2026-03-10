// ============================================================================
// CALENDAR UTILITY FUNCTIONS
// ============================================================================

import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  startOfDay,
  addDays,
  addWeeks,
  addMonths,
  subDays,
  subWeeks,
  subMonths,
  isSameDay,
  isSameMonth,
  isWeekend,
  format,
  getWeek,
  parseISO,
  isValid,
} from 'date-fns';
import { CalendarDay, CalendarWeek, CalendarItem, CalendarViewType } from '../types/calendar';

// Generate days for month view (includes padding days from prev/next months)
export function generateMonthDays(date: Date): CalendarDay[] {
  const monthStart = startOfMonth(date);
  const monthEnd = endOfMonth(date);
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 }); // Sunday
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

  const days: CalendarDay[] = [];
  let current = calendarStart;
  const today = startOfDay(new Date());

  while (current <= calendarEnd) {
    days.push({
      date: new Date(current),
      isCurrentMonth: isSameMonth(current, date),
      isToday: isSameDay(current, today),
      isWeekend: isWeekend(current),
      items: [],
    });
    current = addDays(current, 1);
  }

  return days;
}

// Generate days for week view
export function generateWeekDays(date: Date): CalendarDay[] {
  const weekStart = startOfWeek(date, { weekStartsOn: 0 });
  const days: CalendarDay[] = [];
  const today = startOfDay(new Date());

  for (let i = 0; i < 7; i++) {
    const day = addDays(weekStart, i);
    days.push({
      date: day,
      isCurrentMonth: true,
      isToday: isSameDay(day, today),
      isWeekend: isWeekend(day),
      items: [],
    });
  }

  return days;
}

// Group days into weeks for month view
export function groupDaysIntoWeeks(days: CalendarDay[]): CalendarWeek[] {
  const weeks: CalendarWeek[] = [];
  
  for (let i = 0; i < days.length; i += 7) {
    const weekDays = days.slice(i, i + 7);
    if (weekDays.length > 0) {
      weeks.push({
        days: weekDays,
        weekNumber: getWeek(weekDays[0].date),
      });
    }
  }

  return weeks;
}

// Assign items to their respective days
export function assignItemsToDays(days: CalendarDay[], items: CalendarItem[]): CalendarDay[] {
  const dayMap = new Map<string, CalendarDay>();
  
  // Create a map of date strings to days
  days.forEach(day => {
    const key = format(day.date, 'yyyy-MM-dd');
    dayMap.set(key, { ...day, items: [] });
  });

  // Assign items to days
  items.forEach(item => {
    const itemDate = startOfDay(item.date);
    const key = format(itemDate, 'yyyy-MM-dd');
    const day = dayMap.get(key);
    if (day) {
      day.items.push(item);
    }
  });

  return Array.from(dayMap.values()).sort((a, b) => a.date.getTime() - b.date.getTime());
}

// Navigation helpers
export function navigatePrevious(date: Date, viewType: CalendarViewType): Date {
  switch (viewType) {
    case 'month':
      return subMonths(date, 1);
    case 'week':
      return subWeeks(date, 1);
    case 'day':
      return subDays(date, 1);
  }
}

export function navigateNext(date: Date, viewType: CalendarViewType): Date {
  switch (viewType) {
    case 'month':
      return addMonths(date, 1);
    case 'week':
      return addWeeks(date, 1);
    case 'day':
      return addDays(date, 1);
  }
}

// Format header based on view type
export function formatViewHeader(date: Date, viewType: CalendarViewType): string {
  switch (viewType) {
    case 'month':
      return format(date, 'MMMM yyyy');
    case 'week': {
      const weekStart = startOfWeek(date, { weekStartsOn: 0 });
      const weekEnd = endOfWeek(date, { weekStartsOn: 0 });
      if (weekStart.getMonth() === weekEnd.getMonth()) {
        return `${format(weekStart, 'MMM d')} - ${format(weekEnd, 'd, yyyy')}`;
      }
      return `${format(weekStart, 'MMM d')} - ${format(weekEnd, 'MMM d, yyyy')}`;
    }
    case 'day':
      return format(date, 'EEEE, MMMM d, yyyy');
  }
}

// Parse date safely (handles strings and Date objects)
export function parseDate(value: unknown): Date | null {
  if (!value) return null;
  
  if (value instanceof Date) {
    return isValid(value) ? value : null;
  }
  
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const dmyMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmyMatch) {
      const day = Number(dmyMatch[1]);
      const month = Number(dmyMatch[2]);
      const year = Number(dmyMatch[3]);
      const dmyDate = new Date(year, month - 1, day);
      if (isValid(dmyDate)) return dmyDate;
    }

    const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymdMatch) {
      const year = Number(ymdMatch[1]);
      const month = Number(ymdMatch[2]);
      const day = Number(ymdMatch[3]);
      const ymdDate = new Date(year, month - 1, day);
      if (isValid(ymdDate)) return ymdDate;
    }

    const isoPrefixMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T\s].*$/);
    if (isoPrefixMatch) {
      const year = Number(isoPrefixMatch[1]);
      const month = Number(isoPrefixMatch[2]);
      const day = Number(isoPrefixMatch[3]);
      const isoDate = new Date(year, month - 1, day);
      if (isValid(isoDate)) return isoDate;
    }

    // Try ISO format first
    const parsed = parseISO(value);
    if (isValid(parsed)) return parsed;
    
    // Try native Date parsing
    const native = new Date(value);
    if (isValid(native)) return native;
  }
  
  return null;
}

// Get time slot for an item (for day/week view)
export function getItemTimeSlot(item: CalendarItem): { hour: number; minute: number } {
  return {
    hour: item.date.getHours(),
    minute: item.date.getMinutes(),
  };
}

// Format time for display
export function formatTime(date: Date): string {
  return format(date, 'h:mm a');
}

// Check if two dates are the same day (timezone-safe)
export function isSameDayUTC(date1: Date, date2: Date): boolean {
  return (
    date1.getUTCFullYear() === date2.getUTCFullYear() &&
    date1.getUTCMonth() === date2.getUTCMonth() &&
    date1.getUTCDate() === date2.getUTCDate()
  );
}

// Convert local date to UTC midnight (for consistent storage)
export function toUTCDate(date: Date): Date {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

// Get contrasting text color
export function getContrastColor(hexColor: string): string {
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.substr(0, 2), 16);
  const g = parseInt(hex.substr(2, 2), 16);
  const b = parseInt(hex.substr(4, 2), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? '#1f2937' : '#ffffff';
}
