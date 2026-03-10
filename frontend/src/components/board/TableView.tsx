import { useState, useRef, useMemo, useCallback, memo, useEffect, useLayoutEffect } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronDown, ChevronRight, Plus, MoreHorizontal, Trash2, Edit2, EyeOff, Settings, CornerDownRight, MessageSquare } from 'lucide-react';
import { Item, Column, SubItem, ItemValue } from '../../services/boards';
import { PeopleCell } from './PeopleCell';
import { DateCell } from './DateCell';
import { StatusDropdown } from './StatusDropdown';
import toast from 'react-hot-toast';

// Helper to create a solid tint color (20% color, 80% white)
const createTint = (hex: string, percent = 0.2) => {
  const num = parseInt(hex.slice(1), 16);
  const amt = Math.round(2.55 * (100 - percent * 100));
  const R = (num >> 16) + amt;
  const G = (num >> 8 & 0x00FF) + amt;
  const B = (num & 0x0000FF) + amt;
  return '#' + (0x1000000 + (R < 255 ? R < 1 ? 0 : R : 255) * 0x10000 +
    (G < 255 ? G < 1 ? 0 : G : 255) * 0x100 +
    (B < 255 ? B < 1 ? 0 : B : 255))
    .toString(16).slice(1);
};

const truncateText = (value: string, max = 50): string => {
  if (!value) return '';
  const text = value.toString();
  if (text.length <= max) return text;
  return `${text.slice(0, max)}...`;
};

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

const dateDisplayFormatter = new Intl.DateTimeFormat(undefined, {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const formatDateForDisplay = (date: Date): string => dateDisplayFormatter.format(date);

const formatDateDisplay = (input: string): string => {
  const parsed = parseDateInput(input);
  if (!parsed) return input;
  return formatDateForDisplay(parsed);
};

const COMPACT_COLUMN_TYPES = new Set(['STATUS', 'LABEL', 'PEOPLE', 'DATE']);
const DEFAULT_COLUMN_WIDTH = 200;
const COMPACT_COLUMN_WIDTH = 165;

const getColumnWidthValue = (type: string): number => (
  COMPACT_COLUMN_TYPES.has(type) ? COMPACT_COLUMN_WIDTH : DEFAULT_COLUMN_WIDTH
);

const getColumnWidthClass = (type: string): string => (
  COMPACT_COLUMN_TYPES.has(type) ? 'w-[165px]' : 'w-[200px]'
);

// Status color mapping for probability and other status columns
const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  // Probability ranges (Monday.com style)
  '<25%': { bg: '#fdab3d', text: '#000' },        // Orange
  '25-50%': { bg: '#ffcb00', text: '#000' },      // Yellow
  '50-75%': { bg: '#cab641', text: '#000' },      // Gold
  '75-100%': { bg: '#00c875', text: '#fff' },     // Green
  '100%': { bg: '#00c875', text: '#fff' },        // Green
  // Common status values
  'done': { bg: '#00c875', text: '#fff' },        // Green
  'working on it': { bg: '#fdab3d', text: '#000' },
  'stuck': { bg: '#e2445c', text: '#fff' },       // Red
  'not started': { bg: '#c4c4c4', text: '#000' }, // Gray
  // Health status
  'green': { bg: '#00c875', text: '#fff' },
  'yellow': { bg: '#ffcb00', text: '#000' },
  'red': { bg: '#e2445c', text: '#fff' },
  'safe': { bg: '#00c875', text: '#fff' },
  // Default
  'default': { bg: '#e0e0e0', text: '#333' },
};

function getStatusColor(value: string): { bg: string; text: string } {
  if (!value) return STATUS_COLORS['default'];
  const lowerValue = value.toLowerCase().trim();
  return STATUS_COLORS[lowerValue] || STATUS_COLORS['default'];
}

function getContrastColor(hexColor: string): string {
  const hex = (hexColor || '').replace('#', '').trim();
  if (hex.length !== 6) return '#000';
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#000' : '#fff';
}

function getStatusColorFromColumnSettings(
  value: string,
  columnSettings?: Record<string, unknown>
): { bg: string; text: string } {
  if (!value) return STATUS_COLORS['default'];

  const rawLabels = (columnSettings as { labels?: unknown; options?: unknown } | undefined)?.labels;
  const rawOptions = (columnSettings as { labels?: unknown; options?: unknown } | undefined)?.options;

  const normalizeList = (raw: unknown) => {
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object') return Object.values(raw as Record<string, unknown>);
    return [];
  };

  const candidates = [...normalizeList(rawLabels), ...normalizeList(rawOptions)] as Array<
    { name?: unknown; label?: unknown; color?: unknown }
  >;

  const target = value.toLowerCase().trim();
  for (const c of candidates) {
    const labelText = (c?.label ?? c?.name ?? '').toString().toLowerCase().trim();
    if (labelText && labelText === target) {
      const bg = (c?.color ?? '').toString();
      if (bg) {
        return { bg, text: getContrastColor(bg) };
      }
    }
  }

  return getStatusColor(value);
}

function resolveStatusValueFromSettings(
  labelText: string,
  columnSettings?: Record<string, unknown>
): { statusId: string | null; label: string; color?: string } {
  const rawLabels = (columnSettings as { labels?: unknown; options?: unknown } | undefined)?.labels;
  const rawOptions = (columnSettings as { labels?: unknown; options?: unknown } | undefined)?.options;
  const normalizeList = (raw: unknown) => {
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object') return Object.values(raw as Record<string, unknown>);
    return [];
  };

  // Check both labels (for STATUS) and options (for DROPDOWN)
  const candidates = [...normalizeList(rawLabels), ...normalizeList(rawOptions)] as Array<{ id?: unknown; label?: unknown; name?: unknown; color?: unknown }>;
  const target = (labelText || '').toLowerCase().trim();
  for (const c of candidates) {
    const candidateLabel = (c?.label ?? c?.name ?? '').toString();
    if (candidateLabel.toLowerCase().trim() === target) {
      const statusId = (c?.id ?? null) as string | null;
      const color = (c?.color ?? undefined) as string | undefined;
      return { statusId, label: candidateLabel, color };
    }
  }

  return { statusId: null, label: labelText };
}

interface Group {
  id: string;
  name: string;
  color: string;
  position: number;
}

interface TableViewProps {
  groups: Group[];
  items: Item[];
  columns: Column[];  // Master columns (filtered, no subitem columns)
  allColumns?: Column[];  // All columns including subitem columns
  onItemClick: (item: Item) => void;
  onAddTask: (groupId: string) => void;
  newTaskName: { groupId: string; name: string } | null;
  setNewTaskName: (value: { groupId: string; name: string } | null) => void;
  onCreateTask: (groupId: string) => void;
  isCreatingTask: boolean;
  // Subitem props
  onCreateSubitem?: (parentItemId: string, name: string) => Promise<void>;
  onUpdateSubitemName?: (subitemId: string, name: string) => Promise<void>;
  onUpdateSubitemValue?: (subitemId: string, columnId: string, value: string) => Promise<void>;
  onDeleteSubitems?: (subitemIds: string[]) => Promise<void>;
  // Column management props
  onAddColumn?: () => void;
  onAddSubitemColumn?: () => void;  // Separate handler for adding subitem columns
  onRenameColumn?: (columnId: string, newTitle: string) => void;
  onDeleteColumn?: (columnId: string) => void;
  onHideColumn?: (columnId: string) => void;
  onReorderColumns?: (columnIds: string[]) => void;
  onOpenColumnSettings?: (column: Column) => void;
  // Item editing
  onUpdateItemName?: (itemId: string, name: string) => void;
  onUpdateItemValue?: (itemId: string, columnId: string, value: string) => void;
  // Bulk actions
  onDeleteItems?: (itemIds: string[]) => Promise<void>;
  onMoveItem?: (item: Item) => void;
  // Group management
  onAddGroup?: () => void;
  onDeleteGroup?: (groupId: string) => Promise<void>;
  // Admin mode (for showing admin-only features)
  isAdmin?: boolean;
  // Read-only mode (for Viewers)
  readOnly?: boolean;
  // Infinite scroll props
  onLoadMore?: () => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  totalItems?: number;
  // Hide empty groups when filtering/searching
  hideEmptyGroups?: boolean;
}

// Row height constants for virtualization
const ROW_HEIGHT = 44;
const GROUP_HEADER_HEIGHT = 48;
const ADD_TASK_ROW_HEIGHT = 40;

export function TableView({
  groups,
  items,
  columns,
  allColumns,
  onItemClick,
  newTaskName,
  setNewTaskName,
  onCreateTask,
  isCreatingTask,
  onCreateSubitem,
  onUpdateSubitemName,
  onUpdateSubitemValue,
  onDeleteSubitems,
  onAddColumn,
  onAddSubitemColumn,
  onRenameColumn,
  onDeleteColumn,
  onHideColumn,
  onReorderColumns,
  onOpenColumnSettings,
  onUpdateItemName,
  onUpdateItemValue,
  onDeleteItems,
  onMoveItem,
  onAddGroup,
  onDeleteGroup,
  isAdmin = false,
  readOnly = false,
  onLoadMore,
  hasMore,
  isLoadingMore,
  totalItems,
  hideEmptyGroups = false,
}: TableViewProps) {
  // Show toast when viewer tries to edit
  const handleViewerEditAttempt = useCallback(() => {
    toast.error('You have view-only access. Only Editors and Admins can make changes.', {
      icon: '🔒',
      id: 'viewer-restriction', // Prevent duplicate toasts
    });
  }, []);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());
  const [editingCell, setEditingCell] = useState<{ itemId: string; columnId: string | 'name' } | null>(null);
  const [editingColumnId, setEditingColumnId] = useState<string | null>(null);
  const [editingColumnTitle, setEditingColumnTitle] = useState('');
  const [columnMenuOpen, setColumnMenuOpen] = useState<string | null>(null);
  const [draggedColumnId, setDraggedColumnId] = useState<string | null>(null);
  const [dragOverColumnId, setDragOverColumnId] = useState<string | null>(null);
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());
  const [isDeletingSelected, setIsDeletingSelected] = useState(false);
  const [stickyGroupId, setStickyGroupId] = useState<string | null>(null);
  const stickyGroupRafRef = useRef<number | null>(null);
  const flatRowsRef = useRef<any[]>([]);
  const rowVirtualizerRef = useRef<any>(null);
  const groupHeaderIndexByRowIndexRef = useRef<number[]>([]);
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);

  const lastNewTaskAutoFocusGroupIdRef = useRef<string | null>(null);
  const shouldAutoFocusNewTask =
    !!newTaskName?.groupId && lastNewTaskAutoFocusGroupIdRef.current !== newTaskName.groupId;

  // Subitem state
  const [newSubitemName, setNewSubitemName] = useState<{ parentItemId: string; name: string } | null>(null);
  const [isCreatingSubitem, setIsCreatingSubitem] = useState(false);
  const [editingSubitemId, setEditingSubitemId] = useState<string | null>(null);
  const [editingSubitemName, setEditingSubitemName] = useState('');
  const [editingSubitemCell, setEditingSubitemCell] = useState<{ subitemId: string; columnId: string } | null>(null);
  const [selectedSubitems, setSelectedSubitems] = useState<Set<string>>(new Set());
  const [isDeletingSubitems, setIsDeletingSubitems] = useState(false);

  useEffect(() => {
    if (newTaskName?.groupId) {
      lastNewTaskAutoFocusGroupIdRef.current = newTaskName.groupId;
    } else {
      lastNewTaskAutoFocusGroupIdRef.current = null;
    }
  }, [newTaskName?.groupId]);

  const parentRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;

    const measure = () => {
      setHeaderHeight(el.getBoundingClientRect().height);
    };

    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Infinite scroll + sticky group header detection
  const handleScroll = useCallback(() => {
    if (!parentRef.current) return;

    const { scrollTop, scrollHeight, clientHeight } = parentRef.current;

    // Update sticky group header
    if (stickyGroupRafRef.current) {
      cancelAnimationFrame(stickyGroupRafRef.current);
    }

    stickyGroupRafRef.current = requestAnimationFrame(() => {
      const rv = rowVirtualizerRef.current;
      const rows = flatRowsRef.current;
      const groupHeaderIndexByRowIndex = groupHeaderIndexByRowIndexRef.current;
      const virtualItems = rv?.getVirtualItems?.() ?? [];
      const firstVirtual = virtualItems[0];
      if (!firstVirtual) return;

      const firstRow = rows[firstVirtual.index];
      if (!firstRow) return;

      const headerRowIndex = groupHeaderIndexByRowIndex[firstVirtual.index];
      const headerRow = rows[headerRowIndex];
      const nextGroupId = headerRow?.group?.id ?? null;

      // Show sticky group bar only when the real group header is not visible
      let shouldShow = false;
      const headerVirtual = virtualItems.find((v: any) => v.index === headerRowIndex);
      if (!headerVirtual) {
        // Header row is not in virtual items -> scrolled far above
        shouldShow = true;
      } else {
        // Show sticky only when the group header has scrolled past the header
        const groupHeaderHeight = 48; // GROUP_HEADER_HEIGHT
        shouldShow = (headerVirtual.start + groupHeaderHeight) < scrollTop;
      }

      const finalGroupId = shouldShow ? nextGroupId : null;
      setStickyGroupId((prev) => (prev === finalGroupId ? prev : finalGroupId));
    });

    // Infinite scroll - load more when within 200px of bottom
    if (!hasMore || isLoadingMore) return;
    if (scrollHeight - scrollTop - clientHeight < 200) {
      onLoadMore?.();
    }
  }, [onLoadMore, hasMore, isLoadingMore, headerHeight]);

  useEffect(() => {
    return () => {
      if (stickyGroupRafRef.current) {
        cancelAnimationFrame(stickyGroupRafRef.current);
      }
    };
  }, []);

  // Build flat row structure for virtualization
  const flatRows = useMemo(() => {
    const rows: Array<
      | { type: 'group-header'; group: Group; itemCount: number }
      | { type: 'item'; item: Item; group: Group }
      | { type: 'subitem-header'; parentItem: Item; group: Group }
      | { type: 'subitem'; subitem: SubItem; parentItem: Item; group: Group }
      | { type: 'add-subitem'; parentItem: Item; group: Group }
      | { type: 'add-task'; group: Group }
      | { type: 'group-summary'; group: Group; groupItems: Item[] }
    > = [];

    groups.forEach((group) => {
      const groupItems = items.filter(item => item.groupId === group.id);
      const isCollapsed = collapsedGroups.has(group.id);

      // Skip empty groups when hideEmptyGroups is true
      if (hideEmptyGroups && groupItems.length === 0) {
        return;
      }

      // Group header
      rows.push({ type: 'group-header', group, itemCount: groupItems.length });

      if (!isCollapsed) {
        // Items
        groupItems.forEach((item) => {
          rows.push({ type: 'item', item, group });
          
          // Subitems if expanded
          const isExpanded = expandedItems.has(item.id);
          if (isExpanded) {
            // Add subitem header row if there are subitems
            if (item.subitems && item.subitems.length > 0) {
              rows.push({ type: 'subitem-header', parentItem: item, group });
              item.subitems.forEach((subitem) => {
                rows.push({ type: 'subitem', subitem, parentItem: item, group });
              });
            }
            // Always show add-subitem row when expanded
            rows.push({ type: 'add-subitem', parentItem: item, group });
          }
        });

        // Group summary row (shows sum for numeric columns) - only if group has items
        if (groupItems.length > 0) {
          rows.push({ type: 'group-summary', group, groupItems });
        }

        // Add task row (only show if not hiding empty groups or group has items)
        if (!hideEmptyGroups) {
          rows.push({ type: 'add-task', group });
        } else if (groupItems.length > 0) {
          rows.push({ type: 'add-task', group });
        }
      }
    });

    return rows;
  }, [groups, items, collapsedGroups, expandedItems, hideEmptyGroups]);

  const groupHeaderIndexByRowIndex = useMemo(() => {
    const map: number[] = new Array(flatRows.length);
    let currentHeaderIndex = 0;
    for (let i = 0; i < flatRows.length; i++) {
      const row = flatRows[i];
      if (row?.type === 'group-header') {
        currentHeaderIndex = i;
      }
      map[i] = currentHeaderIndex;
    }
    return map;
  }, [flatRows]);

  useEffect(() => {
    flatRowsRef.current = flatRows;
  }, [flatRows]);

  useEffect(() => {
    groupHeaderIndexByRowIndexRef.current = groupHeaderIndexByRowIndex;
  }, [groupHeaderIndexByRowIndex]);

  // Get row height based on type
  const getRowHeight = useCallback((index: number) => {
    const row = flatRows[index];
    if (!row) return ROW_HEIGHT;
    if (row.type === 'group-header') return GROUP_HEADER_HEIGHT;
    if (row.type === 'add-task') return ADD_TASK_ROW_HEIGHT;
    return ROW_HEIGHT;
  }, [flatRows]);

  // Virtual row setup
  const rowVirtualizer = useVirtualizer({
    count: flatRows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: getRowHeight,
    overscan: 15,
  });

  useEffect(() => {
    rowVirtualizerRef.current = rowVirtualizer;
    // Initialize sticky group after first render
    handleScroll();
  }, [rowVirtualizer, handleScroll]);

  const toggleGroup = (groupId: string) => {
    const newCollapsed = new Set(collapsedGroups);
    if (newCollapsed.has(groupId)) {
      newCollapsed.delete(groupId);
    } else {
      newCollapsed.add(groupId);
    }
    setCollapsedGroups(newCollapsed);
  };

  // Collapse/expand all groups
  const toggleCollapseAll = useCallback(() => {
    const allGroupIds = groups.map(g => g.id);
    if (collapsedGroups.size === allGroupIds.length) {
      // All collapsed, expand all
      setCollapsedGroups(new Set());
    } else {
      // Some or none collapsed, collapse all
      setCollapsedGroups(new Set(allGroupIds));
    }
  }, [groups, collapsedGroups.size]);

  const toggleItemExpand = (itemId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const newExpanded = new Set(expandedItems);
    if (newExpanded.has(itemId)) {
      newExpanded.delete(itemId);
    } else {
      newExpanded.add(itemId);
    }
    setExpandedItems(newExpanded);
  };

  const getColumnValue = (item: Item | SubItem, columnId: string): string => {
    const value = item.values?.find(v => v.columnId === columnId);
    if (!value) return '-';
    
    if (value.dateValue) return formatDateDisplay(value.dateValue);
    if (value.textValue) return value.textValue;
    if (value.numValue !== null && value.numValue !== undefined) return String(value.numValue);
    if (value.selectedOptions?.length) return value.selectedOptions.join(', ');

    // Handle STATUS stored as JSON { label, statusId, color }
    if (value.value) {
      try {
        const parsed = typeof value.value === 'string' ? JSON.parse(value.value) : value.value;
        if (parsed && typeof parsed === 'object' && (parsed as { label?: unknown }).label) {
          return String((parsed as { label?: unknown }).label);
        }
      } catch {
        // Ignore parse errors
      }
    }
    
    // Handle PEOPLE column - parse JSON value
    if (value.value) {
      try {
        const parsed = typeof value.value === 'string' ? JSON.parse(value.value) : value.value;
        if (parsed?.people && Array.isArray(parsed.people)) {
          return parsed.people.map((p: { name?: string; firstName?: string; lastName?: string }) => 
            p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'User'
          ).join(', ');
        }
      } catch {
        // Ignore parse errors
      }
    }
    return '-';
  };

  // Default columns if none defined
  const displayColumns = columns.length > 0 ? columns : [
    { id: 'status', title: 'Status', type: 'STATUS', position: 0 },
    { id: 'priority', title: 'Priority', type: 'STATUS', position: 1 },
    { id: 'dueDate', title: 'Due Date', type: 'DATE', position: 2 },
  ];

  const columnsWidth = useMemo(
    () => displayColumns.reduce((sum, column) => sum + getColumnWidthValue(column.type), 0),
    [displayColumns]
  );

  const allItemIds = useMemo(() => items.map((i) => i.id), [items]);
  const selectedCount = selectedItemIds.size;

  useEffect(() => {
    setSelectedItemIds((prev) => {
      if (prev.size === 0) return prev;
      const allowed = new Set(allItemIds);
      const next = new Set<string>();
      for (const id of prev) {
        if (allowed.has(id)) next.add(id);
      }
      return next.size === prev.size ? prev : next;
    });
  }, [allItemIds]);

  const toggleSelectItem = useCallback((itemId: string) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }, []);

  // Group-level selection helpers
  const getGroupItemIds = useCallback((groupId: string) => {
    return items.filter(item => item.groupId === groupId).map(item => item.id);
  }, [items]);

  const getGroupSelectionState = useCallback((groupId: string) => {
    const groupItemIds = getGroupItemIds(groupId);
    if (groupItemIds.length === 0) return { isAllSelected: false, isSomeSelected: false };
    const selectedCount = groupItemIds.filter(id => selectedItemIds.has(id)).length;
    return {
      isAllSelected: selectedCount === groupItemIds.length,
      isSomeSelected: selectedCount > 0 && selectedCount < groupItemIds.length,
    };
  }, [getGroupItemIds, selectedItemIds]);

  const toggleSelectGroup = useCallback((groupId: string) => {
    const groupItemIds = getGroupItemIds(groupId);
    const { isAllSelected } = getGroupSelectionState(groupId);
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (isAllSelected) {
        groupItemIds.forEach(id => next.delete(id));
      } else {
        groupItemIds.forEach(id => next.add(id));
      }
      return next;
    });
  }, [getGroupItemIds, getGroupSelectionState]);

  const clearSelection = useCallback(() => {
    setSelectedItemIds(new Set());
  }, []);

  const handleDeleteSelected = useCallback(async () => {
    if (!onDeleteItems) return;
    if (selectedItemIds.size === 0) return;

    const confirmMsg = `Delete ${selectedItemIds.size} selected task(s)?`;
    if (!window.confirm(confirmMsg)) return;

    setIsDeletingSelected(true);
    try {
      await onDeleteItems(Array.from(selectedItemIds));
      clearSelection();
    } finally {
      setIsDeletingSelected(false);
    }
  }, [onDeleteItems, selectedItemIds, clearSelection]);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {selectedCount > 0 && (
        <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200 bg-white">
          <div className="text-sm text-gray-700">
            {selectedCount} selected
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={clearSelection}
              className="px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100 rounded"
            >
              Clear
            </button>
            <button
              onClick={handleDeleteSelected}
              disabled={readOnly || !onDeleteItems || isDeletingSelected}
              className="px-3 py-1.5 text-sm bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isDeletingSelected ? 'Deleting...' : 'Delete selected'}
            </button>
          </div>
        </div>
      )}

      {/* Selected Subitems Bar */}
      {selectedSubitems.size > 0 && !readOnly && (
        <div className="flex items-center justify-between px-4 py-2 bg-purple-50 border-b border-purple-200">
          <span className="text-sm text-purple-700 font-medium">
            {selectedSubitems.size} subitem{selectedSubitems.size > 1 ? 's' : ''} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedSubitems(new Set())}
              className="px-3 py-1.5 text-sm text-gray-700 hover:bg-purple-100 rounded"
            >
              Clear
            </button>
            <button
              onClick={async () => {
                if (!onDeleteSubitems) return;
                setIsDeletingSubitems(true);
                try {
                  await onDeleteSubitems(Array.from(selectedSubitems));
                  setSelectedSubitems(new Set());
                  toast.success(`Deleted ${selectedSubitems.size} subitem(s)`);
                } catch (error) {
                  console.error('Failed to delete subitems:', error);
                  toast.error('Failed to delete subitems');
                } finally {
                  setIsDeletingSubitems(false);
                }
              }}
              disabled={!onDeleteSubitems || isDeletingSubitems}
              className="px-3 py-1.5 text-sm bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isDeletingSubitems ? 'Deleting...' : 'Delete selected subitems'}
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-auto" ref={parentRef} onScroll={handleScroll}>
        <div
          style={{
            minWidth: `max(${40 + 400 + columnsWidth + 40}px, 100%)`,
            width: '100%',
          }}
        >
        {/* Sticky Table Header */}
        <div ref={headerRef} className="flex items-stretch bg-gray-100 sticky top-0 z-40 w-full border-b-2 border-gray-300">
          <div className="w-10 flex-shrink-0 px-2 py-3 sticky left-0 z-50 bg-gray-100 border-l-2 border-r-2 border-gray-200 flex items-center justify-center">
            <button
              onClick={toggleCollapseAll}
              className="p-1 rounded hover:bg-gray-200 transition-colors"
              title={collapsedGroups.size === groups.length ? 'Expand all groups' : 'Collapse all groups'}
            >
              <ChevronDown 
                className={`h-4 w-4 text-gray-500 transition-transform ${collapsedGroups.size === groups.length ? '-rotate-90' : ''}`} 
              />
            </button>
          </div>
          <div className="w-[400px] flex-shrink-0 px-3 py-3 text-xs font-bold text-gray-700 sticky left-10 z-50 bg-gray-100 border-r-2 border-gray-200">
            <span className="whitespace-normal">Task</span>
          </div>
          {displayColumns.map((column) => (
            <div
              key={column.id}
              className={`${getColumnWidthClass(column.type)} flex-shrink-0 px-2 py-2 text-xs font-bold text-gray-700 group relative border-r-2 border-gray-200
                ${draggedColumnId === column.id ? 'opacity-50' : ''}
                ${dragOverColumnId === column.id ? 'bg-blue-100 border-l-2 border-l-blue-400' : ''}
              `}
              draggable={!editingColumnId}
              onDragStart={(e) => {
                setDraggedColumnId(column.id);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (draggedColumnId && draggedColumnId !== column.id) {
                  setDragOverColumnId(column.id);
                }
              }}
              onDragLeave={() => setDragOverColumnId(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (draggedColumnId && draggedColumnId !== column.id && onReorderColumns) {
                  const currentIds = displayColumns.map(c => c.id);
                  const fromIndex = currentIds.indexOf(draggedColumnId);
                  const toIndex = currentIds.indexOf(column.id);
                  const newOrder = [...currentIds];
                  newOrder.splice(fromIndex, 1);
                  newOrder.splice(toIndex, 0, draggedColumnId);
                  onReorderColumns(newOrder);
                }
                setDraggedColumnId(null);
                setDragOverColumnId(null);
              }}
              onDragEnd={() => {
                setDraggedColumnId(null);
                setDragOverColumnId(null);
              }}
            >
              {editingColumnId === column.id ? (
                <input
                  type="text"
                  value={editingColumnTitle}
                  onChange={(e) => setEditingColumnTitle(e.target.value)}
                  onBlur={() => {
                    if (editingColumnTitle.trim() && onRenameColumn) {
                      onRenameColumn(column.id, editingColumnTitle.trim());
                    }
                    setEditingColumnId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (editingColumnTitle.trim() && onRenameColumn) {
                        onRenameColumn(column.id, editingColumnTitle.trim());
                      }
                      setEditingColumnId(null);
                    } else if (e.key === 'Escape') {
                      setEditingColumnId(null);
                    }
                  }}
                  className="w-full px-1 py-0.5 text-xs border border-blue-400 rounded outline-none"
                  autoFocus
                />
              ) : (
                <div className="flex items-center gap-1">
                  <span className="flex-1 whitespace-normal break-words" title={column.title}>{column.title}</span>
                  {!readOnly && (
                  <div className="relative">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setColumnMenuOpen(columnMenuOpen === column.id ? null : column.id);
                      }}
                      className="p-0.5 rounded hover:bg-gray-200 opacity-0 group-hover:opacity-100"
                    >
                      <MoreHorizontal className="h-3 w-3 text-gray-500" />
                    </button>
                    {columnMenuOpen === column.id && (
                      <div className="absolute right-0 top-full mt-1 w-44 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50">
                        <button
                          onClick={() => {
                            setEditingColumnId(column.id);
                            setEditingColumnTitle(column.title);
                            setColumnMenuOpen(null);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
                        >
                          <Edit2 className="h-4 w-4" /> Rename
                        </button>
                        {onOpenColumnSettings && (
                          <button
                            onClick={() => {
                              onOpenColumnSettings(column);
                              setColumnMenuOpen(null);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          >
                            <Settings className="h-4 w-4" /> Settings
                          </button>
                        )}
                        <div className="border-t border-gray-100 my-1" />
                        {onHideColumn && (
                          <button
                            onClick={() => {
                              onHideColumn(column.id);
                              setColumnMenuOpen(null);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          >
                            <EyeOff className="h-4 w-4" /> Hide column
                          </button>
                        )}
                        {onDeleteColumn && (
                          <button
                            onClick={() => {
                              onDeleteColumn(column.id);
                              setColumnMenuOpen(null);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" /> Delete
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  )}
                </div>
              )}
            </div>
          ))}
          {/* Add Column Button - hidden for viewers */}
          <div className="min-w-[40px] flex-1 border-l-2 border-r-2 border-gray-200 self-stretch relative bg-gray-100">
            {onAddColumn && !readOnly && (
              <button
                onClick={onAddColumn}
                className="absolute inset-y-0 left-0 right-0 flex items-center justify-start pl-3 hover:bg-gray-100 transition-colors z-0"
                title="Add column"
              >
                <Plus className="h-4 w-4 text-gray-500" strokeWidth={2.5} />
              </button>
            )}
          </div>
        </div>

        {/* Sticky Group Bar */}
        {stickyGroupId && (() => {
          const group = groups.find(g => g.id === stickyGroupId);
          if (!group) return null;
          const groupColor = group.color || '#6366f1';
          const { isAllSelected, isSomeSelected } = getGroupSelectionState(stickyGroupId);
          
          return (
            <div 
              className="flex items-stretch border-b-2 transition-all duration-150 sticky z-30 w-full"
              style={{ 
                top: headerHeight,
                borderBottomColor: groupColor,
                backgroundColor: createTint(groupColor, 0.15),
              }}
            >
              <div
                className="w-10 flex-shrink-0 px-2 flex items-center justify-center sticky left-0 z-40 border-l-2 border-r-2 border-gray-200"
                style={{ backgroundColor: createTint(groupColor, 0.15) }}
              >
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = isSomeSelected;
                  }}
                  onChange={(e) => {
                    e.stopPropagation();
                    toggleSelectGroup(stickyGroupId);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="h-3.5 w-3.5"
                  title={`Select all in ${group.name}`}
                />
              </div>
              <div
                className="w-[400px] flex-shrink-0 px-3 flex items-center gap-3 sticky left-10 z-40 border-r-2 border-gray-200"
                style={{ backgroundColor: createTint(groupColor, 0.15) }}
              >
                <span 
                  className="font-bold text-base"
                  style={{ color: groupColor }}
                >
                  {group.name}
                </span>
              </div>
              <div
                className="flex-1 min-w-[40px] border-r-2 border-gray-200 self-stretch"
                style={{ backgroundColor: createTint(groupColor, 0.15) }}
              />
            </div>
          );
        })()}

        {/* Virtualized Rows */}
        <div
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            position: 'relative',
            width: '100%',
          }}
        >
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const row = flatRows[virtualRow.index];
            if (!row) return null;

            return (
              <div
                key={virtualRow.key}
                data-index={virtualRow.index}
                ref={rowVirtualizer.measureElement}
                style={{
                  position: 'absolute',
                  top: virtualRow.start,
                  left: 0,
                  width: '100%',
                }}
              >
                {row.type === 'group-header' && (() => {
                  const { isAllSelected, isSomeSelected } = getGroupSelectionState(row.group.id);
                  return (
                    <GroupHeaderRow
                      group={row.group}
                      itemCount={row.itemCount}
                      isCollapsed={collapsedGroups.has(row.group.id)}
                      onToggle={() => toggleGroup(row.group.id)}
                      isAllSelected={isAllSelected}
                      isSomeSelected={isSomeSelected}
                      onToggleSelectAll={() => toggleSelectGroup(row.group.id)}
                      onDeleteGroup={onDeleteGroup ? () => onDeleteGroup(row.group.id) : undefined}
                      isAdmin={isAdmin}
                    />
                  );
                })()}

                {row.type === 'item' && (
                  <ItemRowComponent
                    item={row.item}
                    group={row.group}
                    columns={displayColumns}
                    isExpanded={expandedItems.has(row.item.id)}
                    editingCell={editingCell}
                    onItemClick={onItemClick}
                    onToggleExpand={toggleItemExpand}
                    isSelected={selectedItemIds.has(row.item.id)}
                    onToggleSelected={toggleSelectItem}
                    onStartEdit={(itemId: string, columnId: string | 'name') => {
                      if (readOnly) {
                        handleViewerEditAttempt();
                        return;
                      }
                      setEditingCell({ itemId, columnId });
                    }}
                    onSaveEdit={(itemId: string, columnId: string | 'name', value: string) => {
                      if (readOnly) return;
                      if (columnId === 'name' && onUpdateItemName) {
                        onUpdateItemName(itemId, value);
                      } else if (columnId !== 'name' && onUpdateItemValue) {
                        onUpdateItemValue(itemId, columnId, value);
                      }
                      setEditingCell(null);
                    }}
                    onCancelEdit={() => setEditingCell(null)}
                    getColumnValue={getColumnValue}
                    onUpdateItemValue={onUpdateItemValue}
                    onOpenColumnSettings={onOpenColumnSettings}
                    onMoveItem={onMoveItem}
                    readOnly={readOnly}
                  />
                )}

                {row.type === 'subitem-header' && (
                  <SubitemHeaderRow 
                    parentItem={row.parentItem}
                    boardColumns={allColumns || columns}
                    onAddColumn={onAddSubitemColumn}
                    onDeleteColumn={onDeleteColumn}
                    readOnly={readOnly}
                  />
                )}

                {row.type === 'subitem' && (
                  <SubitemRow
                    subitem={row.subitem}
                    parentItem={row.parentItem}
                    boardColumns={allColumns || columns}
                    isEditing={editingSubitemId === row.subitem.id}
                    editingName={editingSubitemName}
                    onStartEdit={() => {
                      if (readOnly) return;
                      setEditingSubitemId(row.subitem.id);
                      setEditingSubitemName(row.subitem.name);
                    }}
                    onSaveEdit={async () => {
                      if (onUpdateSubitemName && editingSubitemName.trim()) {
                        await onUpdateSubitemName(row.subitem.id, editingSubitemName.trim());
                      }
                      setEditingSubitemId(null);
                      setEditingSubitemName('');
                    }}
                    onCancelEdit={() => {
                      setEditingSubitemId(null);
                      setEditingSubitemName('');
                    }}
                    setEditingName={setEditingSubitemName}
                    readOnly={readOnly}
                    editingCell={editingSubitemCell}
                    onStartCellEdit={(subitemId, columnId) => {
                      if (readOnly) return;
                      setEditingSubitemCell({ subitemId, columnId });
                    }}
                    onSaveCellEdit={async (subitemId, columnId, value) => {
                      if (onUpdateSubitemValue) {
                        await onUpdateSubitemValue(subitemId, columnId, value);
                      }
                      setEditingSubitemCell(null);
                    }}
                    onCancelCellEdit={() => setEditingSubitemCell(null)}
                    isSelected={selectedSubitems.has(row.subitem.id)}
                    onToggleSelected={(subitemId) => {
                      setSelectedSubitems(prev => {
                        const next = new Set(prev);
                        if (next.has(subitemId)) {
                          next.delete(subitemId);
                        } else {
                          next.add(subitemId);
                        }
                        return next;
                      });
                    }}
                  />
                )}

                {row.type === 'add-subitem' && !readOnly && (
                  <AddSubitemRow
                    parentItem={row.parentItem}
                    isEditing={newSubitemName?.parentItemId === row.parentItem.id}
                    newSubitemName={newSubitemName}
                    setNewSubitemName={setNewSubitemName}
                    onCreateSubitem={async (parentItemId: string) => {
                      if (!onCreateSubitem || !newSubitemName?.name.trim()) return;
                      setIsCreatingSubitem(true);
                      try {
                        await onCreateSubitem(parentItemId, newSubitemName.name.trim());
                        setNewSubitemName(null);
                      } finally {
                        setIsCreatingSubitem(false);
                      }
                    }}
                    isCreatingSubitem={isCreatingSubitem}
                  />
                )}

                {row.type === 'group-summary' && (
                  <GroupSummaryRow
                    group={row.group}
                    groupItems={row.groupItems}
                    columns={displayColumns}
                  />
                )}

                {row.type === 'add-task' && !readOnly && (
                  <AddTaskRow
                    group={row.group}
                    columns={displayColumns}
                    isEditing={newTaskName?.groupId === row.group.id}
                    newTaskName={newTaskName}
                    setNewTaskName={setNewTaskName}
                    onCreateTask={onCreateTask}
                    isCreatingTask={isCreatingTask}
                    shouldAutoFocus={shouldAutoFocusNewTask}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Empty State */}
        {groups.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            No groups yet. Add a group to get started.
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            {hideEmptyGroups ? 'No data for selected filter.' : 'No items yet. Add a task to get started.'}
          </div>
        ) : null}

        {/* Summary Row */}
        {items.length > 0 && (
          <SummaryRow 
            items={items} 
            columns={displayColumns}
            getColumnValue={(item: Item, columnId: string): string => {
              const val = item.values?.find((v) => v.columnId === columnId);
              if (!val) return '';
              // Prefer textValue for STATUS/LABEL columns
              if (val.textValue && typeof val.textValue === 'string') {
                return val.textValue;
              }
              // Parse value if it's JSON
              if (val.value) {
                try {
                  const parsed = typeof val.value === 'string' ? JSON.parse(val.value) : val.value;
                  if (typeof parsed === 'string') return parsed;
                  if (parsed && typeof parsed === 'object') {
                    return parsed.label || parsed.text || parsed.name || '';
                  }
                } catch {
                  if (typeof val.value === 'string') return val.value;
                }
              }
              return '';
            }}
          />
        )}

        {/* Infinite Scroll Loading Indicator */}
        {isLoadingMore && (
          <div className="flex items-center justify-center py-4 text-gray-500">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600 mr-2"></div>
            Loading more items...
          </div>
        )}

        {/* Items count indicator */}
        {totalItems !== undefined && items.length > 0 && (
          <div className="text-center py-2 text-xs text-gray-400">
            Showing {items.length} of {totalItems} items
            {hasMore && !isLoadingMore && (
              <button
                onClick={onLoadMore}
                className="ml-2 text-blue-500 hover:text-blue-700 underline"
              >
                Load more
              </button>
            )}
          </div>
        )}

        {/* Add New Group Button */}
        {!readOnly && onAddGroup && (
          <div className="py-4 px-4 border-t border-gray-200">
            <button
              onClick={onAddGroup}
              className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>Add new group</span>
            </button>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// STATUS CELL COMPONENT
// ============================================================================

interface StatusCellProps {
  value: string;
  statusColor: { bg: string; text: string };
  isDropdownOpen: boolean;
  readOnly: boolean;
  columnSettings?: Record<string, unknown>;
  widthClass: string;
  onOpenDropdown: () => void;
  onCloseDropdown: () => void;
  onSelect: (value: string) => void;
  onViewerEditAttempt: () => void;
  onEditLabels?: () => void;
}

function StatusCell({
  value,
  statusColor,
  isDropdownOpen,
  readOnly,
  columnSettings,
  widthClass,
  onOpenDropdown,
  onCloseDropdown,
  onSelect,
  onViewerEditAttempt,
  onEditLabels,
}: StatusCellProps) {
  const cellRef = useRef<HTMLDivElement>(null);
  const [anchorRect, setAnchorRect] = useState<{ top: number; left: number; bottom: number; right: number } | null>(null);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (readOnly) {
      onViewerEditAttempt();
      return;
    }
    if (isDropdownOpen) {
      onCloseDropdown();
    } else {
      // Capture the rect before opening
      if (cellRef.current) {
        const rect = cellRef.current.getBoundingClientRect();
        setAnchorRect({ top: rect.top, left: rect.left, bottom: rect.bottom, right: rect.right });
      }
      onOpenDropdown();
    }
  };

  return (
    <div
      ref={cellRef}
      className={`${widthClass} flex-shrink-0 px-2 flex items-center relative z-0 border-r-2 border-gray-200`}
      onClick={handleClick}
    >
      <div className="w-full cursor-pointer hover:opacity-80 transition-opacity">
        {value ? (
          <span 
            className="px-3 py-1.5 rounded text-sm font-semibold block text-center"
            style={{ 
              backgroundColor: statusColor.bg,
              color: statusColor.text,
            }}
          >
            {value}
          </span>
        ) : (
          <span className="text-gray-500 text-sm font-semibold block text-center py-1.5 bg-gray-100 rounded hover:bg-gray-200">-</span>
        )}
      </div>
      {isDropdownOpen && anchorRect && (
        <StatusDropdown
          value={value}
          anchorRect={anchorRect}
          columnSettings={columnSettings as { labels?: Array<{ id: number; name: string; color: string }> }}
          onSelect={onSelect}
          onClose={onCloseDropdown}
          onEditLabels={onEditLabels}
        />
      )}
    </div>
  );
}

// ============================================================================
// MEMOIZED ROW COMPONENTS
// ============================================================================

interface GroupHeaderRowProps {
  group: Group;
  itemCount: number;
  isCollapsed: boolean;
  onToggle: () => void;
  isAllSelected: boolean;
  isSomeSelected: boolean;
  onToggleSelectAll: () => void;
  onDeleteGroup?: () => void;
  isAdmin?: boolean;
}

const GroupHeaderRow = memo(function GroupHeaderRow({
  group,
  itemCount,
  isCollapsed,
  onToggle,
  isAllSelected,
  isSomeSelected,
  onToggleSelectAll,
  onDeleteGroup,
  isAdmin,
}: GroupHeaderRowProps) {
  const groupColor = group.color || '#6366f1';
  const bgColor = createTint(groupColor, 0.08);
  
  return (
    <div
      className="flex items-stretch cursor-pointer border-b-2 transition-all duration-150 w-full"
      style={{ 
        height: GROUP_HEADER_HEIGHT,
        borderBottomColor: groupColor,
        backgroundColor: bgColor,
      }}
    >
      <div
        className="w-10 flex-shrink-0 px-2 flex items-center justify-center sticky left-0 z-10 border-l-2 border-r-2 border-gray-200 h-full"
        style={{ backgroundColor: bgColor }}
      >
        <input
          type="checkbox"
          checked={isAllSelected}
          ref={(el) => {
            if (el) el.indeterminate = isSomeSelected;
          }}
          onChange={(e) => {
            e.stopPropagation();
            onToggleSelectAll();
          }}
          onClick={(e) => e.stopPropagation()}
          className="h-3.5 w-3.5"
          title={`Select all in ${group.name}`}
        />
      </div>
      <div
        className="min-w-[400px] flex-shrink-0 px-3 flex items-center gap-3 sticky left-10 z-10 border-r-2 border-gray-200 h-full"
        style={{ backgroundColor: bgColor }}
        onClick={onToggle}
      >
        <div 
          className="w-6 h-6 rounded flex items-center justify-center transition-transform duration-150 flex-shrink-0"
          style={{ 
            backgroundColor: groupColor,
            transform: isCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)',
          }}
        >
          <ChevronDown className="h-4 w-4 text-white" />
        </div>
        <span 
          className="font-bold text-base whitespace-nowrap"
          style={{ color: groupColor }}
        >
          {group.name}
        </span>
        <span 
          className="text-sm font-medium px-2 py-0.5 rounded-full flex-shrink-0"
          style={{ 
            backgroundColor: `${groupColor}20`,
            color: groupColor,
          }}
        >
          {itemCount}
        </span>
        {isAdmin && onDeleteGroup && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (itemCount > 0) {
                toast.error(`Cannot delete group "${group.name}" - it has ${itemCount} item(s). Delete or move items first.`);
                return;
              }
              if (confirm(`Delete group "${group.name}"?`)) {
                onDeleteGroup();
              }
            }}
            className="ml-2 p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded opacity-0 group-hover:opacity-100 transition-all"
            title="Delete group (Admin only)"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      <div
        className="flex-1 min-w-[40px] border-r-2 border-gray-200 self-stretch"
        style={{ backgroundColor: bgColor }}
      />
    </div>
  );
});

interface ItemRowComponentProps {
  item: Item;
  group: Group;
  columns: Array<{ id: string; title: string; type: string; position: number }>;
  isExpanded: boolean;
  editingCell: { itemId: string; columnId: string | 'name' } | null;
  onItemClick: (item: Item) => void;
  onToggleExpand: (itemId: string, e: React.MouseEvent) => void;
  isSelected: boolean;
  onToggleSelected: (itemId: string) => void;
  onStartEdit: (itemId: string, columnId: string | 'name') => void;
  onSaveEdit: (itemId: string, columnId: string | 'name', value: string) => void;
  onCancelEdit: () => void;
  getColumnValue: (item: Item | SubItem, columnId: string) => string;
  onUpdateItemValue?: (itemId: string, columnId: string, value: string) => void;
  onOpenColumnSettings?: (column: Column) => void;
  onMoveItem?: (item: Item) => void;
  readOnly?: boolean;
}

const ItemRowComponent = memo(function ItemRowComponent({
  item,
  columns,
  isExpanded,
  editingCell,
  onItemClick,
  onToggleExpand,
  isSelected,
  onToggleSelected,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  getColumnValue,
  onUpdateItemValue,
  onOpenColumnSettings,
  onMoveItem,
  readOnly = false,
}: ItemRowComponentProps) {
  const hasSubitems = item.subitems && item.subitems.length > 0;
  const [statusDropdown, setStatusDropdown] = useState<string | null>(null);
  
  const handleViewerEditAttempt = useCallback(() => {
    toast.error('You have view-only access. Only Editors and Admins can make changes.', {
      icon: '🔒',
      id: 'viewer-restriction',
    });
  }, []);
  const [editValue, setEditValue] = useState('');

  const isEditingName = editingCell?.itemId === item.id && editingCell?.columnId === 'name';
  const isEditingCell = (columnId: string) => 
    editingCell?.itemId === item.id && editingCell?.columnId === columnId;

  const handleStartEdit = (columnId: string | 'name', currentValue: string) => {
    setEditValue(currentValue);
    onStartEdit(item.id, columnId);
  };

  const handleSave = (columnId: string | 'name') => {
    onSaveEdit(item.id, columnId, editValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent, columnId: string | 'name') => {
    if (e.key === 'Enter') {
      handleSave(columnId);
    } else if (e.key === 'Escape') {
      onCancelEdit();
    }
  };

  return (
    <div
      className="flex items-stretch border-b-2 border-gray-200 hover:bg-blue-50 cursor-pointer group w-full"
      style={{ height: ROW_HEIGHT }}
    >
      <div 
        className="w-10 flex-shrink-0 px-2 flex items-center justify-center sticky left-0 z-20 border-l-2 border-r-2 border-gray-200"
        style={{ backgroundColor: 'white' }}
        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#eff6ff'}
        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'white'}
      >
        <button
          onClick={(e) => { e.stopPropagation(); onToggleExpand(item.id, e); }}
          className="p-0.5 hover:bg-gray-200 rounded"
          title={isExpanded ? 'Collapse subitems' : 'Expand to add/view subitems'}
        >
          {isExpanded ? (
            <ChevronDown className="h-4 w-4 text-gray-500" />
          ) : (
            <ChevronRight className={`h-4 w-4 ${hasSubitems ? 'text-gray-500' : 'text-gray-300'}`} />
          )}
        </button>
      </div>
      <div 
        className="w-[400px] flex-shrink-0 px-3 flex items-center gap-2 sticky left-10 z-20 border-r-2 border-gray-200"
        style={{ backgroundColor: 'white' }}
        onDoubleClick={(e) => { e.stopPropagation(); handleStartEdit('name', item.name); }}
        onClick={(e) => { if (!isEditingName) { e.stopPropagation(); onItemClick(item); } }}
        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#eff6ff'}
        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'white'}
      >
        <input
          type="checkbox"
          checked={isSelected}
          onChange={(e) => {
            e.stopPropagation();
            onToggleSelected(item.id);
          }}
          onClick={(e) => e.stopPropagation()}
          className="h-3.5 w-3.5"
        />
        {isEditingName ? (
          <input
            type="text"
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onKeyDown={(e) => handleKeyDown(e, 'name')}
            onBlur={() => handleSave('name')}
            className="w-full px-1 py-0.5 text-sm border border-blue-400 rounded outline-none"
            autoFocus
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <>
            <span className="font-medium text-gray-900 truncate" title={item.name}>
              {truncateText(item.name, 50)}
            </span>
            {hasSubitems && (
              <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">
                {item.subitems!.length}
              </span>
            )}
            {(item._count?.comments ?? 0) > 0 && (
              <span className="flex items-center gap-0.5 text-xs text-blue-500" title={`${item._count?.comments} updates`}>
                <MessageSquare className="h-3 w-3" />
                {item._count?.comments}
              </span>
            )}
            {!readOnly && onMoveItem && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveItem(item);
                }}
                className="ml-auto p-1 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded opacity-0 group-hover:opacity-100 transition-all"
                title="Move to another group"
              >
                <CornerDownRight className="h-3.5 w-3.5" />
              </button>
            )}
          </>
        )}
      </div>
      {columns.map((column) => {
        const cellValue = item.values?.find(v => v.columnId === column.id);
        
        // PEOPLE column - render with avatars
        if (column.type === 'PEOPLE') {
          return (
            <div
              key={column.id}
              className={`${getColumnWidthClass(column.type)} flex-shrink-0 px-2 flex items-center relative z-0 border-r-2 border-gray-200`}
              onClick={(e) => e.stopPropagation()}
            >
              <PeopleCell
                value={cellValue?.value}
                itemId={item.id}
                columnId={column.id}
                onUpdate={onUpdateItemValue ? (itemId, columnId, value) => {
                  onUpdateItemValue(itemId, columnId, JSON.stringify(value));
                } : undefined}
                readOnly={readOnly}
              />
            </div>
          );
        }
        
        // STATUS column - render with color background and dropdown
        if (column.type === 'STATUS' || column.type === 'LABEL') {
          const value = getColumnValue(item, column.id);
          const isDropdownOpen = statusDropdown === column.id;
          
          // Parse column settings to get labels
          let columnSettings: Record<string, unknown> | undefined;
          try {
            const col = column as { settings?: string | Record<string, unknown> };
            if (col.settings) {
              columnSettings = typeof col.settings === 'string' ? JSON.parse(col.settings) : col.settings;
            }
          } catch {
            // Settings parsing failed, use default
          }

          const statusColor = getStatusColorFromColumnSettings(value, columnSettings);
          
          return (
            <StatusCell
              key={column.id}
              value={value}
              statusColor={statusColor}
              isDropdownOpen={isDropdownOpen}
              readOnly={readOnly}
              columnSettings={columnSettings}
              widthClass={getColumnWidthClass(column.type)}
              onOpenDropdown={() => setStatusDropdown(column.id)}
              onCloseDropdown={() => setStatusDropdown(null)}
              onSelect={(newValue) => {
                if (onUpdateItemValue) {
                  const resolved = resolveStatusValueFromSettings(newValue, columnSettings);
                  onUpdateItemValue(item.id, column.id, JSON.stringify({
                    statusId: resolved.statusId,
                    label: resolved.label,
                    color: resolved.color,
                  }));
                }
              }}
              onViewerEditAttempt={handleViewerEditAttempt}
              onEditLabels={onOpenColumnSettings ? () => onOpenColumnSettings(column) : undefined}
            />
          );
        }

        // DATE column - render with date picker
        if (column.type === 'DATE') {
          const dateValue = cellValue?.textValue || cellValue?.dateValue || null;
          return (
            <div
              key={column.id}
              className={`${getColumnWidthClass(column.type)} flex-shrink-0 px-2 flex items-center relative z-0 border-r-2 border-gray-200`}
              onClick={(e) => e.stopPropagation()}
            >
              <DateCell
                value={dateValue}
                itemId={item.id}
                columnId={column.id}
                onUpdate={onUpdateItemValue ? (itemId, columnId, value) => {
                  onUpdateItemValue(itemId, columnId, JSON.stringify(value));
                } : undefined}
                readOnly={readOnly}
              />
            </div>
          );
        }

        // Other columns - default text rendering
        const rawValue = getColumnValue(item, column.id);
        const displayValue = truncateText(rawValue, 50);
        const isLongText = column.type === 'LONG_TEXT';
        return (
          <div
            key={column.id}
            className={`${getColumnWidthClass(column.type)} flex-shrink-0 px-3 text-sm font-semibold text-gray-800 relative z-0 border-r-2 border-gray-200 flex items-center`}
            title={rawValue}
            onDoubleClick={(e) => { e.stopPropagation(); handleStartEdit(column.id, rawValue); }}
            onClick={(e) => e.stopPropagation()}
          >
            {isEditingCell(column.id) ? (
              isLongText ? (
                <textarea
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      onCancelEdit();
                    }
                    // Allow Enter for new lines, use Ctrl+Enter or Cmd+Enter to save
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      handleSave(column.id);
                    }
                  }}
                  onBlur={() => handleSave(column.id)}
                  className="w-full min-h-[80px] max-h-[150px] px-2 py-1 text-sm border border-blue-400 rounded outline-none resize-y overflow-auto"
                  autoFocus
                  placeholder="Press Ctrl+Enter to save"
                />
              ) : (
                <input
                  type="text"
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onKeyDown={(e) => handleKeyDown(e, column.id)}
                  onBlur={() => handleSave(column.id)}
                  className="w-full px-1 py-0.5 text-sm border border-blue-400 rounded outline-none"
                  autoFocus
                />
              )
            ) : (
              <span className="truncate block flex-1 min-w-0">{displayValue}</span>
            )}
          </div>
        );
      })}
      <div className="min-w-[40px] flex-1 border-r-2 border-gray-200 self-stretch" />
    </div>
  );
}, (prev, next) => {
  return (
    prev.item.id === next.item.id &&
    prev.item.name === next.item.name &&
    prev.item.values === next.item.values &&
    prev.isExpanded === next.isExpanded &&
    prev.columns === next.columns &&
    prev.editingCell?.itemId === next.editingCell?.itemId &&
    prev.editingCell?.columnId === next.editingCell?.columnId &&
    prev.isSelected === next.isSelected
  );
});

// Subitem Header Row - shows column names for subitems
interface SubitemHeaderRowProps {
  parentItem: Item;
  boardColumns: Column[]; // Use board columns instead of extracting from values
  onAddColumn?: () => void;
  onDeleteColumn?: (columnId: string) => void;
  readOnly?: boolean;
}

const SubitemHeaderRow = memo(function SubitemHeaderRow({ boardColumns, onAddColumn, onDeleteColumn, readOnly }: SubitemHeaderRowProps) {
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  
  // Show only subitem columns (isSubitemColumn=true), exclude SUBITEMS type
  const subitemColumns = boardColumns
    .filter(col => col.isSubitemColumn === true && col.type !== 'SUBITEMS')
    .map(col => ({
      id: col.id,
      title: col.title,
      type: col.type || 'TEXT'
    }));

  return (
    <div
      className="flex items-stretch border-b-2 border-gray-200 bg-gray-100 w-full"
      style={{ height: ROW_HEIGHT }}
    >
      <div className="w-10 flex-shrink-0 px-2 sticky left-0 z-10 bg-gray-100 border-l-2 border-r-2 border-gray-200"></div>
      <div className="w-[400px] flex-shrink-0 px-3 flex items-center sticky left-10 z-10 bg-gray-100 border-r-2 border-gray-200">
        <span className="text-xs font-bold text-gray-700">Subitem</span>
      </div>
      {subitemColumns.slice(0, 8).map((col) => (
        <div
          key={col.id}
          className={`${getColumnWidthClass(col.type)} flex-shrink-0 px-3 text-xs font-bold text-gray-700 border-r-2 border-gray-200 flex items-center relative group`}
          title={col.title}
        >
          <span className="truncate block flex-1 min-w-0">{col.title}</span>
          {!readOnly && onDeleteColumn && (
            <div className="relative">
              <button
                onClick={() => setMenuOpen(menuOpen === col.id ? null : col.id)}
                className="opacity-0 group-hover:opacity-100 p-1 hover:bg-gray-200 rounded transition-opacity"
              >
                <MoreHorizontal className="h-3 w-3 text-gray-500" />
              </button>
              {menuOpen === col.id && (
                <div className="absolute right-0 top-full mt-1 bg-white border rounded-lg shadow-lg z-50 py-1 min-w-[120px]">
                  <button
                    onClick={() => {
                      onDeleteColumn(col.id);
                      setMenuOpen(null);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
      <div className="min-w-[40px] flex-1 border-r-2 border-gray-200 self-stretch flex items-center px-3">
        {!readOnly && onAddColumn && (
          <button
            onClick={onAddColumn}
            className="flex items-center gap-1 text-xs text-gray-400 hover:text-blue-500 transition-colors"
            title="Add column to subitems"
          >
            <Plus className="h-3 w-3" />
            <span>Add Column</span>
          </button>
        )}
      </div>
    </div>
  );
});

interface SubitemRowProps {
  subitem: SubItem;
  parentItem: Item;
  boardColumns: Column[]; // Use board columns
  isEditing?: boolean;
  editingName?: string;
  onStartEdit?: () => void;
  onSaveEdit?: () => void;
  onCancelEdit?: () => void;
  setEditingName?: (name: string) => void;
  readOnly?: boolean;
  editingCell?: { subitemId: string; columnId: string } | null;
  onStartCellEdit?: (subitemId: string, columnId: string) => void;
  onSaveCellEdit?: (subitemId: string, columnId: string, value: string) => void;
  onCancelCellEdit?: () => void;
  isSelected?: boolean;
  onToggleSelected?: (subitemId: string) => void;
}

const SubitemRow = memo(function SubitemRow({
  subitem,
  parentItem: _parentItem,
  boardColumns,
  isEditing = false,
  editingName = '',
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  setEditingName,
  readOnly = false,
  editingCell,
  onStartCellEdit,
  onSaveCellEdit,
  onCancelCellEdit,
  isSelected = false,
  onToggleSelected,
}: SubitemRowProps) {
  const [cellEditValue, setCellEditValue] = useState('');
  // Get display value from a value object
  const getSubitemDisplayValue = (val: { textValue?: string | null; numValue?: number | null; dateValue?: string | null; value?: unknown } | undefined): string => {
    if (!val) return '-';
    if (val.dateValue) return formatDateDisplay(val.dateValue);
    if (val.textValue) return val.textValue;
    if (val.numValue !== null && val.numValue !== undefined) return String(val.numValue);
    if (val.value) {
      const v = val.value as { label?: string; text?: string; names?: string[] };
      if (v.label) return v.label;
      if (v.text) return v.text;
      if (v.names?.length) return v.names.join(', ');
    }
    return '-';
  };

  // Show only subitem columns (isSubitemColumn=true), exclude SUBITEMS type
  const subitemColumns = boardColumns
    .filter(col => col.isSubitemColumn === true && col.type !== 'SUBITEMS')
    .map(col => ({
      id: col.id,
      title: col.title,
      type: col.type || 'TEXT'
    }));

  // Create value lookup by column ID
  const valueByColumnId = new Map<string, ItemValue>();
  subitem.values?.forEach(val => {
    // Check both val.column.id (from API) and val.columnId (from local updates)
    const colId = val.column?.id || (val as any).columnId;
    if (colId) {
      valueByColumnId.set(colId, val);
    }
  });

  return (
    <div
      className="flex items-stretch border-b-2 border-gray-200 bg-gray-50/50 hover:bg-blue-50/50 cursor-pointer w-full"
      style={{ height: ROW_HEIGHT }}
      onDoubleClick={() => !readOnly && onStartEdit?.()}
    >
      <div className="w-10 flex-shrink-0 px-2 border-l-2 border-r-2 border-gray-200 flex items-center justify-center">
        {!readOnly && onToggleSelected && (
          <input
            type="checkbox"
            checked={isSelected}
            onChange={(e) => {
              e.stopPropagation();
              onToggleSelected(subitem.id);
            }}
            onClick={(e) => e.stopPropagation()}
            className="h-3 w-3"
          />
        )}
      </div>
      <div className="w-[400px] flex-shrink-0 px-3 flex items-center gap-2 border-r-2 border-gray-200">
        <CornerDownRight className="h-3 w-3 text-gray-400 flex-shrink-0" />
        {isEditing ? (
          <input
            type="text"
            className="flex-1 text-sm border border-blue-300 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
            value={editingName}
            onChange={(e) => setEditingName?.(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSaveEdit?.();
              if (e.key === 'Escape') onCancelEdit?.();
            }}
            onBlur={() => onSaveEdit?.()}
            autoFocus
          />
        ) : (
          <span className="text-sm text-gray-700 truncate" title={subitem.name}>
            {truncateText(subitem.name, 50)}
          </span>
        )}
      </div>
      {subitemColumns.slice(0, 8).map((col) => {
        const val = valueByColumnId.get(col.id);
        const isEditingThisCell = editingCell?.subitemId === subitem.id && editingCell?.columnId === col.id;
        
        // PEOPLE column - render with avatars
        if (col.type === 'PEOPLE') {
          return (
            <div
              key={col.id}
              className={`${getColumnWidthClass(col.type)} flex-shrink-0 px-2 flex items-center border-r-2 border-gray-200`}
            >
              <PeopleCell
                value={val?.value}
                itemId={subitem.id}
                columnId={col.id}
                readOnly
              />
            </div>
          );
        }
        
        // DATE column - render with DateCell
        if (col.type === 'DATE') {
          const dateValue = val?.dateValue || (val?.value as { date?: string })?.date || null;
          return (
            <div
              key={col.id}
              className={`${getColumnWidthClass(col.type)} flex-shrink-0 px-2 flex items-center border-r-2 border-gray-200`}
            >
              <DateCell
                value={dateValue}
                itemId={subitem.id}
                columnId={col.id}
                onUpdate={(_itemId, _columnId, newValue) => {
                  if (!readOnly && onSaveCellEdit) {
                    const dateObj = newValue as { date?: string };
                    onSaveCellEdit(subitem.id, col.id, dateObj?.date || '');
                  }
                }}
                readOnly={readOnly}
              />
            </div>
          );
        }

        const rawDisplayValue = getSubitemDisplayValue(val);
        const displayValue = truncateText(rawDisplayValue, 50);

        // Editable cell
        if (isEditingThisCell) {
          return (
            <div
              key={col.id}
              className={`${getColumnWidthClass(col.type)} flex-shrink-0 px-2 border-r-2 border-gray-200 flex items-center`}
            >
              <input
                type={col.type === 'NUMBER' ? 'number' : 'text'}
                className="w-full text-sm border border-blue-300 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
                value={cellEditValue}
                onChange={(e) => setCellEditValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onSaveCellEdit?.(subitem.id, col.id, cellEditValue);
                  }
                  if (e.key === 'Escape') {
                    onCancelCellEdit?.();
                  }
                }}
                onBlur={() => onSaveCellEdit?.(subitem.id, col.id, cellEditValue)}
                autoFocus
              />
            </div>
          );
        }

        return (
          <div
            key={col.id}
            className={`${getColumnWidthClass(col.type)} flex-shrink-0 px-3 text-sm font-semibold text-gray-700 border-r-2 border-gray-200 flex items-center cursor-pointer hover:bg-gray-100`}
            title={`${col.title}: ${rawDisplayValue}`}
            onDoubleClick={() => {
              if (!readOnly && onStartCellEdit) {
                setCellEditValue(rawDisplayValue === '-' ? '' : rawDisplayValue);
                onStartCellEdit(subitem.id, col.id);
              }
            }}
          >
            <span className="truncate block flex-1 min-w-0">{displayValue}</span>
          </div>
        );
      })}
      <div className="min-w-[40px] flex-1 border-r-2 border-gray-200 self-stretch"></div>
    </div>
  );
});

// Add Subitem Row Component
interface AddSubitemRowProps {
  parentItem: Item;
  isEditing: boolean;
  newSubitemName: { parentItemId: string; name: string } | null;
  setNewSubitemName: (value: { parentItemId: string; name: string } | null) => void;
  onCreateSubitem: (parentItemId: string) => void;
  isCreatingSubitem: boolean;
}

const AddSubitemRow = memo(function AddSubitemRow({
  parentItem,
  isEditing,
  newSubitemName,
  setNewSubitemName,
  onCreateSubitem,
  isCreatingSubitem,
}: AddSubitemRowProps) {
  if (isEditing && newSubitemName) {
    return (
      <div
        className="flex items-center border-b border-gray-100 bg-blue-50/50"
        style={{ height: ROW_HEIGHT }}
      >
        <div className="w-10 flex-shrink-0 px-2"></div>
        <div className="w-[250px] flex-shrink-0 px-3 flex items-center gap-2">
          <CornerDownRight className="h-3 w-3 text-gray-400 flex-shrink-0" />
          <input
            type="text"
            className="flex-1 text-sm border border-blue-300 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Enter subitem name..."
            value={newSubitemName.name}
            onChange={(e) => setNewSubitemName({ ...newSubitemName, name: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newSubitemName.name.trim()) {
                onCreateSubitem(parentItem.id);
              }
              if (e.key === 'Escape') setNewSubitemName(null);
            }}
            onBlur={() => {
              if (!newSubitemName.name.trim()) {
                setNewSubitemName(null);
              }
            }}
            autoFocus
            disabled={isCreatingSubitem}
          />
        </div>
        <div className="flex-1 flex items-center">
          {isCreatingSubitem && (
            <span className="text-xs text-gray-400 ml-2">Creating...</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex items-center border-b border-gray-100 hover:bg-gray-50 cursor-pointer group"
      style={{ height: ROW_HEIGHT }}
      onClick={() => setNewSubitemName({ parentItemId: parentItem.id, name: '' })}
    >
      <div className="w-10 flex-shrink-0 px-2"></div>
      <div className="w-[250px] flex-shrink-0 px-3 flex items-center gap-2 text-gray-400 group-hover:text-blue-500">
        <CornerDownRight className="h-3 w-3 flex-shrink-0" />
        <Plus className="h-3 w-3 flex-shrink-0" />
        <span className="text-sm">Add subitem</span>
      </div>
    </div>
  );
});

interface AddTaskRowProps {
  group: Group;
  columns: Array<{ id: string; title: string; type: string; position: number }>;
  isEditing: boolean;
  newTaskName: { groupId: string; name: string } | null;
  setNewTaskName: (value: { groupId: string; name: string } | null) => void;
  onCreateTask: (groupId: string) => void;
  isCreatingTask: boolean;
  shouldAutoFocus: boolean;
}

const AddTaskRow = memo(function AddTaskRow({
  group,
  columns,
  isEditing,
  newTaskName,
  setNewTaskName,
  onCreateTask,
  isCreatingTask,
  shouldAutoFocus,
}: AddTaskRowProps) {
  if (isEditing && newTaskName) {
    return (
      <div
        className="flex items-stretch border-b-2 border-gray-200 bg-blue-50 w-full"
        style={{ height: ADD_TASK_ROW_HEIGHT }}
      >
        <div className="w-10 flex-shrink-0 px-2 sticky left-0 z-20 border-l-2 border-r-2 border-gray-200 bg-blue-50 h-full self-stretch flex items-center justify-center"></div>
        <div className="w-[400px] flex-shrink-0 px-3 sticky left-10 z-20 border-r-2 border-gray-200 bg-blue-50 h-full self-stretch flex items-center">
          <input
            type="text"
            className="w-full text-sm border border-blue-300 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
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
        </div>
        {columns.map((column) => (
          <div key={column.id} className={`${getColumnWidthClass(column.type)} flex-shrink-0 px-2 border-r-2 border-gray-200 self-stretch`}></div>
        ))}
        <div className="min-w-[40px] flex-1 border-r-2 border-gray-200 self-stretch"></div>
      </div>
    );
  }

  return (
    <div
      onClick={() => setNewTaskName({ groupId: group.id, name: '' })}
      className="flex items-stretch border-b-2 border-gray-200 hover:bg-gray-50 cursor-pointer text-gray-400 hover:text-gray-600 w-full"
      style={{ height: ADD_TASK_ROW_HEIGHT }}
    >
      <div className="w-10 flex-shrink-0 px-2 sticky left-0 z-20 border-l-2 border-r-2 border-gray-200 bg-white h-full self-stretch flex items-center justify-center">
        <Plus className="h-4 w-4" strokeWidth={2.5} />
      </div>
      <div className="w-[400px] flex-shrink-0 px-3 sticky left-10 z-20 border-r-2 border-gray-200 bg-white h-full self-stretch flex items-center">
        <span className="text-sm font-semibold">Add task</span>
      </div>
      {columns.map((column) => (
        <div key={column.id} className={`${getColumnWidthClass(column.type)} flex-shrink-0 px-2 border-r-2 border-gray-200 self-stretch`}></div>
      ))}
      <div className="min-w-[40px] flex-1 border-r-2 border-gray-200 self-stretch"></div>
    </div>
  );
});

// Helper to get color from column settings for a status/label value
function getColorFromSettings(
  value: string,
  columnSettings?: Record<string, unknown>
): { bg: string; text: string } {
  if (!columnSettings) return { bg: '#c4c4c4', text: '#ffffff' };
  
  // Get labels array from settings (handles various formats)
  const rawLabels = columnSettings.labels;
  const rawOptions = columnSettings.options;
  
  const normalizeList = (raw: unknown): Array<{ label?: string; name?: string; color?: string }> => {
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object') return Object.values(raw as Record<string, unknown>) as Array<{ label?: string; name?: string; color?: string }>;
    return [];
  };
  
  const candidates = [...normalizeList(rawLabels), ...normalizeList(rawOptions)];
  const target = (value || '').toLowerCase().trim();
  
  for (const c of candidates) {
    const candidateLabel = (c?.label ?? c?.name ?? '').toString().toLowerCase().trim();
    if (candidateLabel === target && c?.color) {
      return { bg: c.color, text: '#ffffff' };
    }
  }
  
  // Fallback to generic status colors
  return getStatusColor(value);
}

// Group Summary Row - shows sum/count for numeric columns and distribution bars for STATUS/LABEL columns
interface GroupSummaryRowProps {
  group: Group;
  groupItems: Item[];
  columns: Array<{ id: string; title: string; type: string; position: number; settings?: Record<string, unknown> }>;
}

const GroupSummaryRow = memo(function GroupSummaryRow({
  group,
  groupItems,
  columns,
}: GroupSummaryRowProps) {
  const [hoveredSegment, setHoveredSegment] = useState<{ columnId: string; value: string } | null>(null);

  // Calculate summary statistics for numeric and status columns
  const summaryData = useMemo(() => {
    const numericStats: Record<string, { sum: number; count: number; avg: number }> = {};
    const statusStats: Record<string, { counts: Record<string, number>; total: number }> = {};
    
    columns.forEach(column => {
      if (column.type === 'NUMBER') {
        let sum = 0;
        let count = 0;
        
        groupItems.forEach(item => {
          const val = item.values?.find(v => v.columnId === column.id);
          if (val?.numValue !== null && val?.numValue !== undefined) {
            sum += val.numValue;
            count++;
          }
        });
        
        if (count > 0) {
          numericStats[column.id] = { sum, count, avg: sum / count };
        }
      } else if (column.type === 'STATUS' || column.type === 'LABEL' || column.type === 'DROPDOWN') {
        const counts: Record<string, number> = {};
        let total = 0;
        
        groupItems.forEach(item => {
          const val = item.values?.find(v => v.columnId === column.id);
          let value = '';
          
          // Try textValue first
          if (val?.textValue && typeof val.textValue === 'string') {
            value = val.textValue;
          } else if (val?.value) {
            // Parse value JSON
            try {
              const parsed = typeof val.value === 'string' ? JSON.parse(val.value) : val.value;
              if (typeof parsed === 'string') {
                value = parsed;
              } else if (parsed && typeof parsed === 'object') {
                value = parsed.label || parsed.text || parsed.name || '';
              }
            } catch {
              if (typeof val.value === 'string') {
                value = val.value;
              }
            }
          }
          
          if (value && typeof value === 'string' && value.trim()) {
            counts[value] = (counts[value] || 0) + 1;
            total++;
          }
        });
        
        if (total > 0) {
          statusStats[column.id] = { counts, total };
        }
      }
    });
    
    return { numericStats, statusStats };
  }, [groupItems, columns]);

  // Check if there's any data to show
  const hasNumericData = Object.keys(summaryData.numericStats).length > 0;
  const hasStatusData = Object.keys(summaryData.statusStats).length > 0;
  if ((!hasNumericData && !hasStatusData) || groupItems.length === 0) return null;

  const groupColor = group.color || '#6366f1';

  return (
    <div 
      className="flex items-stretch border-b-2 border-gray-200 w-full"
      style={{ 
        height: ROW_HEIGHT,
        backgroundColor: createTint(groupColor, 0.08),
      }}
    >
      {/* Checkbox placeholder */}
      <div 
        className="w-10 flex-shrink-0 px-2 sticky left-0 z-20 border-l-2 border-r-2 border-gray-200"
        style={{ backgroundColor: createTint(groupColor, 0.08) }}
      ></div>
      
      {/* Task name column - show group item count */}
      <div 
        className="w-[400px] flex-shrink-0 px-3 py-2 sticky left-10 z-20 border-r-2 border-gray-200 flex items-center"
        style={{ backgroundColor: createTint(groupColor, 0.08) }}
      >
        <span className="text-xs font-medium text-gray-500">
          {groupItems.length} {groupItems.length === 1 ? 'item' : 'items'}
        </span>
      </div>
      
      {/* Column summaries */}
      {columns.map((column) => {
        const numStats = summaryData.numericStats[column.id];
        const statusStats = summaryData.statusStats[column.id];
        
        // NUMBER columns - show sum
        if (column.type === 'NUMBER' && numStats) {
          return (
            <div 
              key={column.id} 
              className={`${getColumnWidthClass(column.type)} flex-shrink-0 px-2 py-1 border-r-2 border-gray-200 flex items-center`}
            >
              <div className="flex flex-col">
                <span 
                  className="text-xs font-semibold"
                  style={{ color: groupColor }}
                  title={`Sum: ${numStats.sum.toLocaleString()} (${numStats.count} items, avg: ${numStats.avg.toFixed(1)})`}
                >
                  Σ {numStats.sum.toLocaleString()}
                </span>
              </div>
            </div>
          );
        }
        
        // STATUS/LABEL/DROPDOWN columns - show distribution bar like monday.com
        if ((column.type === 'STATUS' || column.type === 'LABEL' || column.type === 'DROPDOWN') && statusStats) {
          const sortedEntries = Object.entries(statusStats.counts)
            .sort((a, b) => b[1] - a[1]);
          
          // Parse column settings
          let columnSettings: Record<string, unknown> | undefined;
          try {
            if (typeof column.settings === 'string') {
              columnSettings = JSON.parse(column.settings);
            } else {
              columnSettings = column.settings;
            }
          } catch {
            columnSettings = undefined;
          }
          
          return (
            <div 
              key={column.id} 
              className={`${getColumnWidthClass(column.type)} flex-shrink-0 px-1 py-2 border-r-2 border-gray-200 flex items-center relative group`}
              style={{ overflow: 'visible' }}
            >
              {/* Distribution bar */}
              <div className="w-full h-5 rounded overflow-hidden flex relative">
                {sortedEntries.map(([value, count]) => {
                  const percentage = (count / statusStats.total) * 100;
                  const color = getColorFromSettings(value, columnSettings);
                  const isHovered = hoveredSegment?.columnId === column.id && hoveredSegment?.value === value;
                  
                  return (
                    <div
                      key={value}
                      className="h-full relative transition-opacity cursor-pointer"
                      style={{ 
                        width: `${percentage}%`,
                        backgroundColor: color.bg,
                        opacity: hoveredSegment && hoveredSegment.columnId === column.id && !isHovered ? 0.5 : 1,
                        minWidth: percentage > 0 ? '4px' : '0',
                      }}
                      onMouseEnter={() => setHoveredSegment({ columnId: column.id, value })}
                      onMouseLeave={() => setHoveredSegment(null)}
                    >
                      {/* Tooltip on hover - positioned above with fixed positioning */}
                      {isHovered && (
                        <div 
                          className="fixed px-2 py-1 bg-gray-900 text-white text-xs rounded shadow-lg whitespace-nowrap pointer-events-none"
                          style={{ 
                            zIndex: 9999,
                            transform: 'translateX(-50%) translateY(-100%)',
                            marginTop: '-8px',
                            left: '50%',
                            top: '0',
                            position: 'absolute',
                          }}
                        >
                          <span style={{ color: color.bg }}>●</span> {value} {count}/{statusStats.total} ({percentage.toFixed(1)}%)
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        }
        
        // Empty cell for other column types
        return (
          <div 
            key={column.id} 
            className={`${getColumnWidthClass(column.type)} flex-shrink-0 px-2 py-2 border-r-2 border-gray-200 flex items-center`}
          >
            <span className="text-xs text-gray-400">-</span>
          </div>
        );
      })}
      <div className="min-w-[40px] flex-1 border-r-2 border-gray-200 self-stretch"></div>
    </div>
  );
});

// Summary Row - shows cumulative counts and percentages for STATUS columns
interface SummaryRowProps {
  items: Item[];
  columns: Array<{ id: string; title: string; type: string; position: number }>;
  getColumnValue: (item: Item, columnId: string) => string;
}

const SummaryRow = memo(function SummaryRow({
  items,
  columns,
  getColumnValue,
}: SummaryRowProps) {
  // Calculate summary statistics for each column
  const summaryData = useMemo(() => {
    const stats: Record<string, { counts: Record<string, number>; total: number; sum?: number; numCount?: number }> = {};
    
    columns.forEach(column => {
      if (column.type === 'STATUS' || column.type === 'LABEL') {
        const counts: Record<string, number> = {};
        let total = 0;
        
        items.forEach(item => {
          const value = getColumnValue(item, column.id);
          if (value) {
            counts[value] = (counts[value] || 0) + 1;
            total++;
          }
        });
        
        stats[column.id] = { counts, total };
      } else if (column.type === 'NUMBER') {
        let sum = 0;
        let numCount = 0;
        
        items.forEach(item => {
          const val = item.values?.find(v => v.columnId === column.id);
          if (val?.numValue !== null && val?.numValue !== undefined) {
            sum += val.numValue;
            numCount++;
          }
        });
        
        if (numCount > 0) {
          stats[column.id] = { counts: {}, total: numCount, sum, numCount };
        }
      }
    });
    
    return stats;
  }, [items, columns, getColumnValue]);

  // Check if there's any summary data to show
  const hasData = Object.keys(summaryData).length > 0;
  if (!hasData) return null;

  return (
    <div className="flex items-stretch bg-gray-100 border-t-2 border-gray-300 border-b-2 border-gray-200 sticky bottom-0 z-20 w-full">
      {/* Checkbox + Expand placeholder */}
      <div className="w-10 flex-shrink-0 px-2 sticky left-0 z-30 bg-gray-100 border-l-2 border-r-2 border-gray-200"></div>
      
      {/* Task name column - show total count */}
      <div className="w-[400px] flex-shrink-0 px-3 py-2 sticky left-10 z-30 bg-gray-100 border-r-2 border-gray-200">
        <span className="text-sm font-medium text-gray-600">
          Total: {items.length} items
        </span>
      </div>
      
      {/* Column summaries */}
      {columns.map((column) => {
        const stats = summaryData[column.id];
        
        // Handle NUMBER columns - show sum
        if (column.type === 'NUMBER' && stats?.sum !== undefined) {
          return (
            <div key={column.id} className={`${getColumnWidthClass(column.type)} flex-shrink-0 px-2 py-2 border-r-2 border-gray-200`}>
              <div className="flex flex-col">
                <span 
                  className="text-xs font-semibold text-blue-600"
                  title={`Sum: ${stats.sum.toLocaleString()} (${stats.numCount} items)`}
                >
                  Σ {stats.sum.toLocaleString()}
                </span>
              </div>
            </div>
          );
        }
        
        if (!stats || stats.total === 0) {
          return (
            <div key={column.id} className={`${getColumnWidthClass(column.type)} flex-shrink-0 px-2 py-2 border-r-2 border-gray-200`}>
              <span className="text-xs text-gray-400">-</span>
            </div>
          );
        }

        // Get top 3 values for display (STATUS/LABEL columns)
        const sortedValues = Object.entries(stats.counts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3);

        return (
          <div key={column.id} className={`${getColumnWidthClass(column.type)} flex-shrink-0 px-1 py-2 border-r-2 border-gray-200`}>
            <div className="flex flex-wrap gap-1">
              {sortedValues.map(([value, count]) => {
                const percentage = Math.round((count / stats.total) * 100);
                const color = getStatusColor(value);
                return (
                  <span
                    key={value}
                    className="text-xs px-1.5 py-0.5 rounded whitespace-nowrap"
                    style={{ backgroundColor: color.bg, color: color.text }}
                    title={`${value}: ${count}/${stats.total} (${percentage}%)`}
                  >
                    {value.length > 6 ? value.substring(0, 6) + '…' : value} {count}
                  </span>
                );
              })}
            </div>
            {stats.total > 0 && (
              <div className="text-xs text-gray-500 mt-1">
                {stats.total} total
              </div>
            )}
          </div>
        );
      })}
      <div className="min-w-[40px] flex-1 border-r-2 border-gray-200 bg-gray-100 self-stretch"></div>
    </div>
  );
});
