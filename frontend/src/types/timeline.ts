// ============================================================================
// TIMELINE / GANTT VIEW TYPES
// ============================================================================

export type ZoomLevel = 'day' | 'week' | 'month';

export interface TimelineItem {
  id: string;
  name: string;
  start: Date;
  end: Date;
  groupId?: string;
  groupName?: string;
  status?: {
    label: string;
    color: string;
  };
  assignee?: {
    id: string;
    name: string;
    avatarUrl?: string;
  };
  progress?: number; // 0-100
}

export interface TimelineGroup {
  id: string;
  name: string;
  color: string;
  items: TimelineItem[];
}

export interface TimelineRange {
  start: Date;
  end: Date;
}

export interface TimelineConfig {
  zoomLevel: ZoomLevel;
  range: TimelineRange;
  columnWidth: number; // Width of each time unit column in pixels
  rowHeight: number;
  headerHeight: number;
  sidebarWidth: number;
}

export interface DragState {
  itemId: string;
  type: 'move' | 'resize-start' | 'resize-end';
  initialStart: Date;
  initialEnd: Date;
  initialX: number;
}

// Default configurations per zoom level
export const ZOOM_CONFIGS: Record<ZoomLevel, { columnWidth: number; format: string; subFormat: string }> = {
  day: {
    columnWidth: 40,
    format: 'MMM d',
    subFormat: 'EEE',
  },
  week: {
    columnWidth: 100,
    format: 'MMM d',
    subFormat: "'Week' w",
  },
  month: {
    columnWidth: 120,
    format: 'MMM yyyy',
    subFormat: '',
  },
};

export const DEFAULT_CONFIG: Omit<TimelineConfig, 'range'> = {
  zoomLevel: 'week',
  columnWidth: 100,
  rowHeight: 48,
  headerHeight: 60,
  sidebarWidth: 250,
};
