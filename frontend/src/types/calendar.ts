// ============================================================================
// CALENDAR VIEW TYPES
// ============================================================================

export type CalendarViewType = 'month' | 'week' | 'day';

export interface CalendarItem {
  id: string;
  title: string;
  date: Date;
  endDate?: Date; // For multi-day events
  status?: {
    label: string;
    color: string;
  };
  assignee?: {
    id: string;
    name: string;
    avatarUrl?: string;
  };
  groupId?: string;
  groupName?: string;
  groupColor?: string;
}

export interface CalendarDay {
  date: Date;
  isCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
  items: CalendarItem[];
}

export interface CalendarWeek {
  days: CalendarDay[];
  weekNumber: number;
}

export interface CalendarFilters {
  showOnlyMyItems: boolean;
  statusFilter: string | null; // null = all statuses
  groupFilter: string | null; // null = all groups
}

export interface CalendarConfig {
  viewType: CalendarViewType;
  currentDate: Date;
  filters: CalendarFilters;
}

export const DEFAULT_FILTERS: CalendarFilters = {
  showOnlyMyItems: false,
  statusFilter: null,
  groupFilter: null,
};

// Hour slots for day/week view
export interface HourSlot {
  hour: number; // 0-23
  label: string; // "9:00 AM"
}

export const HOURS: HourSlot[] = Array.from({ length: 24 }, (_, i) => ({
  hour: i,
  label: i === 0 ? '12 AM' : i < 12 ? `${i} AM` : i === 12 ? '12 PM' : `${i - 12} PM`,
}));

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
