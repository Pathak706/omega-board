import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { Plus, Loader2, LayoutGrid, Table, GanttChart, Calendar, Eye, Copy, MoreHorizontal, Trash2, Zap, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { boardsApi, BoardDetails, Item, ItemGroup, Column, UserRole } from '../services/boards';
import { KanbanView, TableView, TimelineView, ItemDetailModal, CopyBoardModal } from '../components/board';
import { MoveItemModal } from '../components/board/MoveItemModal';
import { CalendarView } from '../components/board/CalendarView';
import { ColumnSettingsModal } from '../components/board/ColumnSettingsModal';
import { FilterBar } from '../components/board/FilterBar';
import { useAuthStore } from '../store/authStore';
import { SavedViewsDropdown } from '../components/board/SavedViewsDropdown';
import { useBoardColumns, ColumnType } from '../hooks/useBoardColumns';
import { useWorkspaceMembers } from '../hooks/usePermissions';
import { useFilters } from '../hooks/useFilters';
import { ColumnType as FilterColumnType, OPERATORS_WITHOUT_VALUE } from '../types/filters';
import { cn } from '../lib/utils';
import AutomationPanel from '../components/automations/AutomationPanel';
import { useBoardRealtime } from '../hooks/useBoardRealtime';
import { WorkloadView } from '../components/board/WorkloadView';

type ViewType = 'kanban' | 'table' | 'timeline' | 'calendar' | 'workload';

// Role permission helpers
const ROLE_LEVELS: Record<UserRole, number> = {
  OWNER: 4,
  ADMIN: 3,
  EDITOR: 2,
  VIEWER: 1,
};

const canEdit = (role?: UserRole) => role && ROLE_LEVELS[role] >= ROLE_LEVELS.EDITOR;
const isAdmin = (role?: UserRole) => role && ROLE_LEVELS[role] >= ROLE_LEVELS.ADMIN;

// Helper to handle view switching with lazy loading
const switchView = (view: ViewType, loadedViews: Set<ViewType>, setLoadedViews: React.Dispatch<React.SetStateAction<Set<ViewType>>>, setCurrentView: React.Dispatch<React.SetStateAction<ViewType>>) => {
  if (!loadedViews.has(view)) {
    setLoadedViews(prev => new Set([...prev, view]));
  }
  setCurrentView(view);
};

export function ProjectPage() {
  const { projectId } = useParams();
  const user = useAuthStore((state) => state.user);
  const [board, setBoard] = useState<BoardDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [currentView, setCurrentView] = useState<ViewType>('table');
  const [loadedViews, setLoadedViews] = useState<Set<ViewType>>(new Set(['table']));
  const [newTaskName, setNewTaskName] = useState<{ groupId: string; name: string } | null>(null);
  const [isCreatingTask, setIsCreatingTask] = useState(false);
  const [showAddGroup, setShowAddGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [showAddColumnModal, setShowAddColumnModal] = useState(false);
  const [showAddSubitemColumnModal, setShowAddSubitemColumnModal] = useState(false);
  const [columnSettingsTarget, setColumnSettingsTarget] = useState<Column | null>(null);
  const [showCopyBoardModal, setShowCopyBoardModal] = useState(false);
  const [showBoardMenu, setShowBoardMenu] = useState(false);
  const [showAutomations, setShowAutomations] = useState(false);
  const [itemToMove, setItemToMove] = useState<Item | null>(null);

  // Column management hook
  const {
    columns: allColumns,
    visibleColumns,
    isLoading: _columnsLoading,
    error: columnsError,
    createColumn,
    renameColumn,
    updateColumn,
    deleteColumn,
    reorderColumns,
    setColumnVisibility,
    checkTypeChange,
    getAllowedTypeChanges,
  } = useBoardColumns(projectId);
  const currentUser = useAuthStore((state) => state.user);

  // Merge columns: prefer allColumns (has settings) over board?.columns
  const columnsWithSettings = useMemo(() => {
    const cols = allColumns.length > 0 ? allColumns : (board?.columns || []);
    return cols;
  }, [allColumns, board?.columns]);

  const filterColumns = useMemo(() => {
    const cols = columnsWithSettings as Column[];
    if (cols.some((col) => col.id === '__name__')) return cols;
    return [{ id: '__name__', title: 'Task', type: 'TEXT', position: -1 }, ...cols];
  }, [columnsWithSettings]);

  const hasAnySubitems = useMemo(() => {
    return (board?.items || []).some((it) => (it?.subitems?.length ?? 0) > 0);
  }, [board?.items]);

  const tableColumns = useMemo(() => {
    const cols = (visibleColumns.length > 0 ? (visibleColumns as any) : (columnsWithSettings as any)) as Column[];
    // Filter out subitem columns from master view, also filter out SUBITEMS type column if no subitems exist
    const masterCols = cols.filter((c) => c?.isSubitemColumn !== true);
    if (hasAnySubitems) return masterCols;
    return masterCols.filter((c) => (c?.title || '').toLowerCase().trim() !== 'subitems');
  }, [visibleColumns, columnsWithSettings, hasAnySubitems]);

  // Filter and views hook - use infinite scroll with reasonable page size
  const filterHook = useFilters({
    boardId: projectId || '',
    pageSize: 500, // Load 500 at a time, more loaded on scroll
  });
  const { members: workspaceMembers } = useWorkspaceMembers(board?.workspaceId);
  const peopleOptions = useMemo(() => {
    const options = workspaceMembers.map((member) => {
      const first = member.user.firstName?.trim();
      const last = member.user.lastName?.trim();
      const fullName = [first, last].filter(Boolean).join(' ').trim();
      return fullName || member.user.email;
    });
    return Array.from(new Set(options)).filter(Boolean).sort();
  }, [workspaceMembers]);

  // Real-time collaboration — listen for changes from other users
  const { isConnected: _wsConnected, activeUsers } = useBoardRealtime({
    boardId: projectId || '',
    enabled: !!projectId && !!board,
    handlers: {
      onItemCreated: () => filterHook.fetchItems(),
      onItemUpdated: () => filterHook.fetchItems(),
      onItemDeleted: () => filterHook.fetchItems(),
      onItemMoved: () => filterHook.fetchItems(),
      onItemValueUpdated: () => filterHook.fetchItems(),
      // Group changes are rare — just refetch items which includes group data
      onGroupCreated: () => filterHook.fetchItems(),
      onGroupUpdated: () => filterHook.fetchItems(),
      onGroupDeleted: () => filterHook.fetchItems(),
    },
  });

  // Load views on mount
  useEffect(() => {
    if (projectId) {
      filterHook.loadViews();
    }
  }, [projectId]);

  // Reload items when filters/sorts/search change, or when board is first loaded
  const boardLoadedRef = useRef(false);
  useEffect(() => {
    if (projectId && board && boardLoadedRef.current) {
      // Only fetch if board was already loaded (not the initial load)
      filterHook.fetchItems();
    }
  }, [filterHook.filters, filterHook.sorts, filterHook.search]);

  // Sync allItems to board state
  useEffect(() => {
    const mappedItems = filterHook.allItems.map((item: any) => ({
      ...item,
      groupId: item.groupId || item.group?.id,
    }));
    setBoard(prev => prev ? { ...prev, items: mappedItems } : prev);
  }, [filterHook.allItems]);

  // Load more items handler for infinite scroll
  const handleLoadMore = useCallback(() => {
    if (filterHook.pagination?.hasNext && !filterHook.isLoadingMore) {
      filterHook.fetchMoreItems();
    }
  }, [filterHook]);

  const views: { id: ViewType; name: string; icon: typeof LayoutGrid }[] = [
    { id: 'kanban', name: 'Kanban', icon: LayoutGrid },
    { id: 'table', name: 'Table', icon: Table },
    { id: 'timeline', name: 'Timeline', icon: GanttChart },
    { id: 'calendar', name: 'Calendar', icon: Calendar },
    { id: 'workload', name: 'Workload', icon: Users },
  ];

  const loadingProgress = useMemo(() => {
    const totalItems = filterHook.pagination?.totalItems;
    if (totalItems === undefined || totalItems === null) return 0;
    if (totalItems === 0) return 100;
    const loaded = filterHook.allItems.length;
    return Math.min(100, Math.round((loaded / totalItems) * 100));
  }, [filterHook.pagination?.totalItems, filterHook.allItems.length]);

  useEffect(() => {
    if (projectId) {
      loadBoard();
    }
  }, [projectId]);

  const loadBoard = async () => {
    if (!projectId) return;
    setIsLoading(true);
    try {
      // Load board structure without items (faster for large boards)
      const response = await boardsApi.get(projectId, { includeItems: false });
      if (response.data) {
        // Set board with empty items initially
        setBoard({ ...response.data as BoardDetails, items: [] });
        // Then load items separately with pagination (filter state is already initialized from URL)
        const items = await filterHook.fetchItems();
        // Mark board as loaded so future filter changes trigger refetch
        boardLoadedRef.current = true;
        if (items && Array.isArray(items)) {
          // Map items to ensure groupId is set (paginated API returns group object)
          const mappedItems = items.map((item: any) => ({
            ...item,
            groupId: item.groupId || item.group?.id,
          }));
          setBoard(prev => prev ? { ...prev, items: mappedItems } : null);
        }
      }
    } catch (error) {
      console.error('Failed to load board:', error);
      toast.error('Failed to load project');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateTask = async (groupId: string) => {
    if (!newTaskName?.name.trim() || !projectId) return;

    setIsCreatingTask(true);
    try {
      const ownerColumn = columnsWithSettings.find(
        (col) => (col.type || '').toUpperCase() === 'PEOPLE' && (col.title || '').trim().toLowerCase() === 'owner'
      );
      const ownerName = currentUser
        ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || currentUser.email
        : '';
      const ownerValue = ownerColumn && currentUser && ownerName
        ? {
            people: [{
              id: currentUser.id,
              name: ownerName,
              firstName: currentUser.firstName,
              lastName: currentUser.lastName,
              email: currentUser.email,
              avatarUrl: currentUser.avatarUrl,
            }],
            names: [ownerName],
          }
        : null;
      const response = await boardsApi.createItem({
        boardId: projectId,
        groupId,
        name: newTaskName.name.trim(),
        values: ownerValue && ownerColumn ? [{ columnId: ownerColumn.id, value: ownerValue }] : undefined,
      });
      if (response.data && board) {
        // Backend returns item directly
        const newItem = response.data as unknown as Item;
        // Add to filterHook's allItems so it appears in the table
        filterHook.addItemLocal({ ...newItem, groupId });
        setBoard({
          ...board,
          items: [...(board.items || []), { ...newItem, groupId }],
        });
        toast.success('Task created!');
      }
      setNewTaskName(null);
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to create task';
      toast.error(message);
    } finally {
      setIsCreatingTask(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim() || !projectId) return;

    setIsCreatingGroup(true);
    try {
      const response = await boardsApi.createGroup(projectId, {
        name: newGroupName.trim(),
      });
      if (response.data && board) {
        // Backend returns group directly
        const newGroup = response.data as unknown as { id: string; name: string; color: string; position: number };
        setBoard({
          ...board,
          groups: [...(board.groups || []), newGroup],
        });
        toast.success('Group created!');
      }
      setNewGroupName('');
      setShowAddGroup(false);
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to create group';
      toast.error(message);
    } finally {
      setIsCreatingGroup(false);
    }
  };

  const groups = board?.groups || [];

  // Normalize date values for client-side filters and search.
  const formatDateKey = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const normalizeDateKey = (input: unknown): string => {
    if (!input) return '';
    if (input instanceof Date) return formatDateKey(input);
    if (typeof input === 'string') {
      const trimmed = input.trim();
      if (!trimmed) return '';
      const dmyMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (dmyMatch) {
        const day = String(dmyMatch[1]).padStart(2, '0');
        const month = String(dmyMatch[2]).padStart(2, '0');
        const year = dmyMatch[3];
        return `${year}-${month}-${day}`;
      }
      const datePrefixMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s].*)?$/);
      if (datePrefixMatch) return datePrefixMatch[1];
      const parsed = new Date(trimmed);
      return Number.isNaN(parsed.getTime()) ? '' : formatDateKey(parsed);
    }
    return '';
  };

  const extractDateKeyFromValue = (
    value: { dateValue?: string | null; textValue?: string | null; value?: unknown } | undefined
  ): string => {
    if (!value) return '';

    let raw: Record<string, unknown> | null = null;
    if (typeof value.value === 'string') {
      try {
        raw = JSON.parse(value.value) as Record<string, unknown>;
      } catch {
        raw = null;
        const fromValueString = normalizeDateKey(value.value);
        if (fromValueString) return fromValueString;
      }
    } else if (value.value && typeof value.value === 'object') {
      raw = value.value as Record<string, unknown>;
    }

    if (raw) {
      const fromRaw =
        normalizeDateKey(raw.date) ||
        normalizeDateKey(raw.startDate) ||
        normalizeDateKey(raw.endDate) ||
        normalizeDateKey(raw.dueDate);
      if (fromRaw) return fromRaw;
    }

    const fromDateValue = normalizeDateKey(value.dateValue);
    if (fromDateValue) return fromDateValue;
    const fromTextValue = normalizeDateKey(value.textValue);
    if (fromTextValue) return fromTextValue;
    return '';
  };

  const extractTextFromObject = (obj: Record<string, unknown>): string => {
    if (Array.isArray(obj.people)) {
      const names = (obj.people as unknown[])
        .map((p) => {
          if (!p || typeof p !== 'object') return '';
          const person = p as Record<string, unknown>;
          let name = typeof person.name === 'string'
            ? person.name
            : `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim();
          if (name.startsWith('user ')) {
            const parts = name.split(' ');
            name = parts.slice(2).join(' ');
          }
          return name.trim();
        })
        .filter(Boolean);
      if (names.length > 0) return names.join(' ');
    }
    if (typeof obj.text === 'string') return obj.text;
    if (typeof obj.label === 'string') return obj.label;
    if (typeof obj.name === 'string') return obj.name;
    if (typeof obj.value === 'string') return obj.value;
    if (Array.isArray(obj.names)) {
      return (obj.names as unknown[]).map((n) => String(n)).join(' ');
    }
    return '';
  };

  const getIndexTextValue = (value?: { textValue?: string | null; value?: unknown }): string => {
    if (!value) return '';
    if (typeof value.textValue === 'string' && value.textValue.trim()) {
      return value.textValue.trim().toLowerCase();
    }

    const raw = value.value;
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const extracted = extractTextFromObject(parsed as Record<string, unknown>);
          if (extracted) return extracted.toLowerCase();
        }
      } catch {
        // Use raw string
      }
      return raw.trim().toLowerCase();
    }
    if (Array.isArray(raw)) {
      return raw.map((entry) => String(entry).trim()).join(' ').trim().toLowerCase();
    }
    if (raw && typeof raw === 'object') {
      const extracted = extractTextFromObject(raw as Record<string, unknown>);
      if (extracted) return extracted.trim().toLowerCase();
    }
    if (raw === null || raw === undefined) return '';
    return String(raw).toLowerCase();
  };

  const getItemDateKey = (item: Item, columnId: string): string => {
    const value = item.values?.find((v) => v.columnId === columnId);
    return extractDateKeyFromValue(value);
  };

  const columnTypeMap = useMemo(() => {
    const map = new Map<string, string>();
    (columnsWithSettings as Column[]).forEach((col) => {
      map.set(col.id, String(col.type || '').toUpperCase());
    });
    return map;
  }, [columnsWithSettings]);

  // Optimized: Pre-index item values by columnId for faster lookups
  const itemValueIndex = useMemo(() => {
    const items = board?.items || [];
    const index = new Map<string, Map<string, string>>();
    
    for (const item of items) {
      const valueMap = new Map<string, string>();
      if (item.values) {
        for (const v of item.values) {
          let indexValue = '';
          const colType = columnTypeMap.get(v.columnId);
          
          if (colType === 'DATE' || colType === 'TIMELINE') {
            indexValue = extractDateKeyFromValue(v).toLowerCase();
          } else if (colType === 'PEOPLE') {
            // For PEOPLE columns, prefer textValue (which matches server-side filtering)
            // This ensures client-side filtering matches server-side results
            if (v.textValue) {
              indexValue = v.textValue.toLowerCase();
            } else {
              // Fallback: extract names from JSON value
              try {
                const parsed = typeof v.value === 'string' ? JSON.parse(v.value) : v.value;
                if (parsed?.people && Array.isArray(parsed.people)) {
                  indexValue = parsed.people.map((p: { id?: string; name?: string; firstName?: string; lastName?: string }) => {
                    if (p.name && p.name.startsWith('user ')) {
                      const parts = p.name.split(' ');
                      return parts.slice(2).join(' ');
                    }
                    if (p.id && p.id.startsWith('user ') && p.name) {
                      return p.name;
                    }
                    return p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim();
                  }).join(' ').toLowerCase();
                } else if (parsed?.names && Array.isArray(parsed.names)) {
                  indexValue = parsed.names.join(' ').toLowerCase();
                } else if (Array.isArray(parsed)) {
                  indexValue = parsed.map((p: { id?: string; name?: string; firstName?: string; lastName?: string }) => {
                    if (p.name && p.name.startsWith('user ')) {
                      const parts = p.name.split(' ');
                      return parts.slice(2).join(' ');
                    }
                    if (p.id && p.id.startsWith('user ') && p.name) {
                      return p.name;
                    }
                    return p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim();
                  }).join(' ').toLowerCase();
                }
              } catch {
                indexValue = String(v.value || '').toLowerCase();
              }
            }
          } else {
            indexValue = getIndexTextValue(v);
          }
          
          valueMap.set(v.columnId, indexValue);
        }
      }
      // Also index item name for search
      valueMap.set('__name__', item.name.trim().toLowerCase());
      index.set(item.id, valueMap);
    }
    return index;
  }, [board?.items, columnTypeMap]);

  // Apply client-side filtering, sorting, and search (must be before any early returns)
  const filteredItems = useMemo(() => {
    let items = board?.items || [];
    if (items.length === 0) return items;

    const searchLower = filterHook.search.trim().toLowerCase();
    const hasSearch = searchLower.length > 0;
    const hasFilters = filterHook.filters.groups.some(g => g.conditions.length > 0);

    const sortItems = (list: Item[]) => {
      if (filterHook.sorts.length === 0) return list;
      const compareText = (left: string, right: string) =>
        left.localeCompare(right, undefined, { sensitivity: 'base', numeric: true });
      const getSortTextValue = (item: Item, columnId: string): string => {
        if (columnId === '__name__') return item.name || '';
        const indexed = itemValueIndex.get(item.id)?.get(columnId);
        if (indexed !== undefined && indexed !== '') return indexed;
        const value = item.values?.find(v => v.columnId === columnId);
        if (!value) return '';
        const colType = columnTypeMap.get(columnId);
        if (colType === 'DATE' || colType === 'TIMELINE') {
          return extractDateKeyFromValue(value).toLowerCase();
        }
        return getIndexTextValue(value);
      };
      return [...list].sort((a, b) => {
        for (const sort of filterHook.sorts) {
          const colType = columnTypeMap.get(sort.columnId);
          let comparison = 0;

          if (colType === 'NUMBER' || colType === 'RATING' || colType === 'CHECKBOX') {
            const aValue = a.values?.find(v => v.columnId === sort.columnId);
            const bValue = b.values?.find(v => v.columnId === sort.columnId);
            const aNum = typeof aValue?.numValue === 'number'
              ? aValue.numValue
              : Number(itemValueIndex.get(a.id)?.get(sort.columnId));
            const bNum = typeof bValue?.numValue === 'number'
              ? bValue.numValue
              : Number(itemValueIndex.get(b.id)?.get(sort.columnId));

            const aValid = Number.isFinite(aNum);
            const bValid = Number.isFinite(bNum);
            if (!aValid && !bValid) {
              comparison = 0;
            } else if (!aValid) {
              comparison = 1;
            } else if (!bValid) {
              comparison = -1;
            } else {
              comparison = aNum - bNum;
            }
          } else {
            const aVal = getSortTextValue(a, sort.columnId);
            const bVal = getSortTextValue(b, sort.columnId);
            comparison = compareText(aVal, bVal);
          }

          if (comparison !== 0) {
            return sort.direction === 'asc' ? comparison : -comparison;
          }
        }
        return 0;
      });
    };

    // Skip filtering if nothing to filter
    if (!hasSearch && !hasFilters) {
      return sortItems(items);
    }

    // Pre-compute valid conditions for each group
    const validConditionsByGroup = filterHook.filters.groups.map(group =>
      group.conditions.filter(c => {
        if (OPERATORS_WITHOUT_VALUE.includes(c.operator)) return true;
        if (c.operator === 'between') {
          return (
            c.value !== null && c.value !== undefined && c.value !== '' &&
            c.value2 !== null && c.value2 !== undefined && c.value2 !== ''
          );
        }
        if (Array.isArray(c.value)) {
          return c.value.length > 0;
        }
        return c.value !== null && c.value !== undefined && c.value !== '';
      })
    );

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayKey = formatDateKey(today);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = formatDateKey(yesterday);
    const weekStart = new Date(today);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const weekStartKey = formatDateKey(weekStart);
    const weekEndKey = formatDateKey(weekEnd);
    const lastWeekStart = new Date(weekStart);
    lastWeekStart.setDate(lastWeekStart.getDate() - 7);
    const lastWeekEnd = new Date(weekStart);
    const lastWeekStartKey = formatDateKey(lastWeekStart);
    const lastWeekEndKey = formatDateKey(lastWeekEnd);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    const monthStartKey = formatDateKey(monthStart);
    const monthEndKey = formatDateKey(monthEnd);
    const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 1);
    const lastMonthStartKey = formatDateKey(lastMonthStart);
    const lastMonthEndKey = formatDateKey(lastMonthEnd);

    // Filter items
    items = items.filter(item => {
      const valueMap = itemValueIndex.get(item.id);
      
      // For newly added items without index, check name directly
      if (!valueMap) {
        if (hasSearch) {
          return item.name.toLowerCase().includes(searchLower);
        }
        return true; // Show new items when no search
      }

      // Apply search filter
      if (hasSearch) {
        const nameMatch = valueMap.get('__name__')?.includes(searchLower) || 
                          item.name.toLowerCase().includes(searchLower);
        if (!nameMatch) {
          let valueMatch = false;
          for (const [, val] of valueMap) {
            if (val.includes(searchLower)) {
              valueMatch = true;
              break;
            }
          }
          if (!valueMatch) return false;
        }
      }

      // Apply filter conditions
      if (hasFilters) {
        for (let i = 0; i < filterHook.filters.groups.length; i++) {
          const group = filterHook.filters.groups[i];
          const validConditions = validConditionsByGroup[i];
          
          if (validConditions.length === 0) continue;
          
          const results = validConditions.map(condition => {
            if (condition.columnType === 'DATE' || condition.columnType === 'TIMELINE') {
              const itemDateKey = getItemDateKey(item, condition.columnId);
              const hasDate = itemDateKey !== '';
              const conditionDateKey = normalizeDateKey(condition.value);
              const conditionDateKey2 = normalizeDateKey(condition.value2);
              const rangeStart = conditionDateKey && conditionDateKey2
                ? (conditionDateKey <= conditionDateKey2 ? conditionDateKey : conditionDateKey2)
                : conditionDateKey;
              const rangeEnd = conditionDateKey && conditionDateKey2
                ? (conditionDateKey <= conditionDateKey2 ? conditionDateKey2 : conditionDateKey)
                : conditionDateKey2;

              switch (condition.operator) {
                case 'equals':
                  return hasDate && conditionDateKey && itemDateKey === conditionDateKey;
                case 'notEquals':
                  return !hasDate || (conditionDateKey ? itemDateKey !== conditionDateKey : true);
                case 'before':
                  return hasDate && conditionDateKey && itemDateKey < conditionDateKey;
                case 'after':
                  return hasDate && conditionDateKey && itemDateKey > conditionDateKey;
                case 'between':
                  return hasDate && rangeStart && rangeEnd &&
                    itemDateKey >= rangeStart && itemDateKey <= rangeEnd;
                case 'today':
                  return hasDate && itemDateKey === todayKey;
                case 'yesterday':
                  return hasDate && itemDateKey === yesterdayKey;
                case 'thisWeek':
                  return hasDate && itemDateKey >= weekStartKey && itemDateKey < weekEndKey;
                case 'lastWeek':
                  return hasDate && itemDateKey >= lastWeekStartKey && itemDateKey < lastWeekEndKey;
                case 'thisMonth':
                  return hasDate && itemDateKey >= monthStartKey && itemDateKey < monthEndKey;
                case 'lastMonth':
                  return hasDate && itemDateKey >= lastMonthStartKey && itemDateKey < lastMonthEndKey;
                case 'pastDue':
                  return hasDate && itemDateKey < todayKey;
                case 'isEmpty':
                  return !hasDate;
                case 'isNotEmpty':
                  return hasDate;
                default:
                  return true;
              }
            }

            const value = valueMap.get(condition.columnId) || '';
            const rawConditionValue = condition.value;
            const conditionValues = Array.isArray(rawConditionValue)
              ? rawConditionValue.map((val) => String(val).toLowerCase()).filter(Boolean)
              : [];
            const conditionValue = !Array.isArray(rawConditionValue)
              ? String(rawConditionValue || '').toLowerCase()
              : '';
            
            // For PEOPLE columns, check if any part of the value contains the condition
            // This handles cases where multiple names are joined with spaces
            const isPeopleColumn = condition.columnType?.toUpperCase() === 'PEOPLE';
            const isDateColumn = condition.columnType?.toUpperCase() === 'DATE';
            const matchesPeople = (val: string) =>
              value.split(' ').some((part) => part === val) || value.includes(val);
            const matchesDate = (val: string) =>
              value.includes(val) || val.includes(value);
            const matchesEquals = (val: string) => {
              if (isPeopleColumn) return matchesPeople(val);
              if (isDateColumn) return matchesDate(val);
              return value === val;
            };
            const matchesNotEquals = (val: string) => {
              if (isPeopleColumn) return !matchesPeople(val);
              if (isDateColumn) return !matchesDate(val);
              return value !== val;
            };

            switch (condition.operator) {
              case 'equals':
                return conditionValues.length > 0
                  ? conditionValues.some((val) => matchesEquals(val))
                  : matchesEquals(conditionValue);
              case 'notEquals':
                return conditionValues.length > 0
                  ? conditionValues.every((val) => matchesNotEquals(val))
                  : matchesNotEquals(conditionValue);
              case 'contains':
                return conditionValues.length > 0
                  ? conditionValues.some((val) => value.includes(val))
                  : value.includes(conditionValue);
              case 'notContains':
                return conditionValues.length > 0
                  ? conditionValues.every((val) => !value.includes(val))
                  : !value.includes(conditionValue);
              case 'includes':
                return conditionValues.length > 0
                  ? conditionValues.some((val) => value.includes(val))
                  : value.includes(conditionValue);
              case 'notIncludes':
                return conditionValues.length > 0
                  ? conditionValues.every((val) => !value.includes(val))
                  : !value.includes(conditionValue);
              case 'isEmpty': return !value || value.trim() === '';
              case 'isNotEmpty': return value && value.trim() !== '';
              case 'gt': return Number(value) > Number(conditionValue);
              case 'lt': return Number(value) < Number(conditionValue);
              case 'gte': return Number(value) >= Number(conditionValue);
              case 'lte': return Number(value) <= Number(conditionValue);
              case 'between': {
                const numValue = Number(value);
                const minValue = Number(condition.value);
                const maxValue = Number(condition.value2);
                if (!Number.isFinite(numValue) || !Number.isFinite(minValue) || !Number.isFinite(maxValue)) {
                  return false;
                }
                const rangeMin = Math.min(minValue, maxValue);
                const rangeMax = Math.max(minValue, maxValue);
                return numValue >= rangeMin && numValue <= rangeMax;
              }
              default: return true;
            }
          });
          
          const groupMatch = group.logic === 'AND' 
            ? results.every(r => r) 
            : results.some(r => r);
          
          if (!groupMatch) return false;
        }
      }

      return true;
    });

    // Apply sorting
    return sortItems(items);
  }, [board?.items, filterHook.search, filterHook.filters, filterHook.sorts, itemValueIndex, columnTypeMap]);

  // Loading state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  // Empty state when no groups
  if (groups.length === 0) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{board?.name || 'Project Board'}</h1>
            <p className="text-gray-500 mt-1">{board?.description || 'Manage tasks and track progress'}</p>
          </div>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="p-4 bg-gray-100 rounded-full inline-block mb-4">
              <Plus className="h-8 w-8 text-gray-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No groups yet</h3>
            <p className="text-gray-500 mb-6 max-w-sm">
              Create your first group to start organizing tasks.
            </p>
            <button 
              onClick={() => setShowAddGroup(true)}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              Add First Group
            </button>
            {showAddGroup && (
              <div className="mt-4 bg-gray-100 rounded-xl p-4 max-w-xs mx-auto">
                <input
                  type="text"
                  className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 mb-2"
                  placeholder="Enter group name..."
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreateGroup();
                    if (e.key === 'Escape') { setShowAddGroup(false); setNewGroupName(''); }
                  }}
                  autoFocus
                  disabled={isCreatingGroup}
                />
                <div className="flex gap-2 justify-center">
                  <button
                    onClick={handleCreateGroup}
                    className="text-sm bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700"
                    disabled={isCreatingGroup}
                  >
                    {isCreatingGroup ? 'Adding...' : 'Add Group'}
                  </button>
                  <button
                    onClick={() => { setShowAddGroup(false); setNewGroupName(''); }}
                    className="text-sm text-gray-500 px-3 py-1.5 rounded-lg hover:bg-gray-200"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{board?.name || 'Project Board'}</h1>
            <p className="text-gray-500 mt-1">{board?.description || 'Manage tasks and track progress'}</p>
          </div>
          {board?.userRole && !canEdit(board.userRole) && (
            <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-amber-100 text-amber-800 rounded-full">
              <Eye className="h-3 w-3" />
              View Only
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
        {/* Active users */}
        {activeUsers.length > 0 && (
          <div className="flex -space-x-2 mr-2">
            {activeUsers.slice(0, 5).map((u) => {
              const initials = `${u.firstName?.[0] || ''}${u.lastName?.[0] || ''}`.toUpperCase();
              return u.avatarUrl ? (
                <img key={u.userId} src={u.avatarUrl} alt={`${u.firstName} ${u.lastName}`} title={`${u.firstName} ${u.lastName}`} className="w-7 h-7 rounded-full border-2 border-white object-cover" />
              ) : (
                <div key={u.userId} title={`${u.firstName} ${u.lastName}`} className="w-7 h-7 rounded-full border-2 border-white bg-indigo-500 flex items-center justify-center">
                  <span className="text-[10px] font-medium text-white">{initials}</span>
                </div>
              );
            })}
            {activeUsers.length > 5 && (
              <div className="w-7 h-7 rounded-full border-2 border-white bg-gray-200 flex items-center justify-center">
                <span className="text-[10px] font-medium text-gray-600">+{activeUsers.length - 5}</span>
              </div>
            )}
          </div>
        )}
        {/* Automate button */}
        <button
          onClick={() => setShowAutomations(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
        >
          <Zap className="h-4 w-4 text-yellow-500" />
          Automate
        </button>
        {/* Board Actions Menu */}
        <div className="relative">
          <button
            onClick={() => setShowBoardMenu(!showBoardMenu)}
            className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
            title="Board options"
          >
            <MoreHorizontal className="h-5 w-5 text-gray-500" />
          </button>
          {showBoardMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowBoardMenu(false)} />
              <div className="absolute right-0 top-full mt-1 w-52 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50">
                <button
                  onClick={() => {
                    setShowCopyBoardModal(true);
                    setShowBoardMenu(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                >
                  <Copy className="h-4 w-4 text-blue-600" />
                  <span>Copy to Workspace</span>
                </button>
                {isAdmin(board?.userRole) && (
                  <>
                    <div className="border-t border-gray-100 my-1" />
                    <button
                      onClick={async () => {
                        if (!board || !window.confirm(`Are you sure you want to delete "${board.name}"? This action cannot be undone.`)) {
                          setShowBoardMenu(false);
                          return;
                        }
                        try {
                          await boardsApi.delete(board.id);
                          toast.success('Board deleted');
                          window.location.href = '/';
                        } catch (error) {
                          console.error('Failed to delete board:', error);
                          toast.error('Failed to delete board');
                        }
                        setShowBoardMenu(false);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Delete Board</span>
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
        </div>
      </div>

      {/* Automation Panel */}
      {board && (
        <AutomationPanel
          boardId={board.id}
          isOpen={showAutomations}
          onClose={() => setShowAutomations(false)}
        />
      )}

      {/* View Tabs + Saved Views */}
      <div className="flex items-center justify-between mb-4 border-b border-gray-200">
        <div className="flex items-center gap-1">
          {views.map((view) => (
            <button
              key={view.id}
              onClick={() => switchView(view.id, loadedViews, setLoadedViews, setCurrentView)}
              className={cn(
                "flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
                currentView === view.id
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              )}
            >
              <view.icon className="h-4 w-4" />
              {view.name}
            </button>
          ))}
        </div>
        <div className="pb-2">
          <SavedViewsDropdown
            views={filterHook.views}
            activeView={filterHook.activeView}
            isLoading={filterHook.isLoadingViews}
            onApplyView={filterHook.applyView}
            onSaveView={filterHook.saveView}
            onUpdateView={filterHook.updateView}
            onDeleteView={filterHook.deleteView}
            onSetDefaultView={filterHook.setDefaultView}
            hasUnsavedChanges={filterHook.hasActiveFilters && !filterHook.activeView}
          />
        </div>
      </div>

      {/* Filter Bar - use columnsWithSettings which includes settings for dropdowns */}
      <FilterBar
        columns={filterColumns}
        items={board?.items || []}
        peopleOptions={peopleOptions}
        filters={filterHook.filters}
        sorts={filterHook.sorts}
        search={filterHook.search}
        filterCount={filterHook.filterCount}
        hasActiveFilters={filterHook.hasActiveFilters}
        isFetching={filterHook.isLoading || filterHook.isLoadingMore}
        loadingProgress={loadingProgress}
        onAddFilterGroup={filterHook.addFilterGroup}
        onRemoveFilterGroup={filterHook.removeFilterGroup}
        onSetGroupLogic={filterHook.setGroupLogic}
        onAddCondition={(groupId, columnId, columnType) => 
          filterHook.addCondition(groupId, columnId, columnType as FilterColumnType)
        }
        onAddQuickFilter={(columnId, columnType, columnSettings) =>
          filterHook.addQuickFilter(columnId, columnType as FilterColumnType, columnSettings)
        }
        onUpdateCondition={filterHook.updateCondition}
        onRemoveCondition={filterHook.removeCondition}
        onClearFilters={filterHook.clearFilters}
        onToggleSort={filterHook.toggleSort}
        onClearSorts={filterHook.clearSorts}
        onSetSearch={filterHook.setSearch}
      />

      {/* Board Views - Lazy loaded: only render when view has been activated */}
      {currentView === 'kanban' && loadedViews.has('kanban') && (
        <KanbanView
          groups={groups as ItemGroup[]}
          items={filteredItems}
          onItemClick={(item) => setSelectedItem(item)}
          onAddTask={(groupId) => setNewTaskName({ groupId, name: '' })}
          onAddGroup={() => setShowAddGroup(true)}
          newTaskName={newTaskName}
          setNewTaskName={setNewTaskName}
          onCreateTask={handleCreateTask}
          isCreatingTask={isCreatingTask}
          showAddGroup={showAddGroup}
          setShowAddGroup={setShowAddGroup}
          newGroupName={newGroupName}
          setNewGroupName={setNewGroupName}
          onCreateGroup={handleCreateGroup}
          isCreatingGroup={isCreatingGroup}
          readOnly={!canEdit(board?.userRole)}
        />
      )}

      {currentView === 'table' && (
        <TableView
          groups={groups as ItemGroup[]}
          items={filteredItems}
          columns={tableColumns}
          allColumns={(visibleColumns.length > 0 ? visibleColumns : columnsWithSettings) as any}
          hideEmptyGroups={filterHook.hasActiveFilters || !!filterHook.search}
          onItemClick={(item) => setSelectedItem(item)}
          onAddTask={(groupId) => setNewTaskName({ groupId, name: '' })}
          newTaskName={newTaskName}
          setNewTaskName={setNewTaskName}
          onCreateTask={handleCreateTask}
          isCreatingTask={isCreatingTask}
          onAddColumn={() => setShowAddColumnModal(true)}
          onAddSubitemColumn={() => setShowAddSubitemColumnModal(true)}
          onRenameColumn={(columnId, newTitle) => {
            renameColumn(columnId, newTitle);
            toast.success('Column renamed');
          }}
          onDeleteColumn={async (columnId) => {
            const ok = await deleteColumn(columnId);
            if (ok) {
              toast.success('Column deleted');
            } else {
              toast.error(columnsError || 'Failed to delete column');
            }
          }}
          onHideColumn={(columnId) => {
            setColumnVisibility(columnId, true);
            toast.success('Column hidden');
          }}
          onReorderColumns={(columnIds) => {
            reorderColumns(columnIds);
          }}
          onOpenColumnSettings={(column) => setColumnSettingsTarget(column as Column)}
          onDeleteItems={async (itemIds) => {
            await Promise.all(itemIds.map((id) => boardsApi.deleteItem(id)));

            for (const id of itemIds) {
              filterHook.deleteItemLocal(id);
            }

            if (board) {
              setBoard({
                ...board,
                items: board.items.filter((i) => !itemIds.includes(i.id)),
              });
            }

            setSelectedItem((prev) => {
              if (!prev) return prev;
              return itemIds.includes(prev.id) ? null : prev;
            });

            toast.success(`Deleted ${itemIds.length} task(s)`);
          }}
          onUpdateItemName={async (itemId, name) => {
            if (!board) return;
            await boardsApi.updateItem(itemId, { name });
            setBoard({
              ...board,
              items: board.items.map(i => 
                i.id === itemId ? { ...i, name } : i
              ),
            });
            filterHook.updateItemLocal(itemId, { name });
            toast.success('Task name updated');
          }}
          onUpdateItemValue={async (itemId, columnId, value) => {
            try {
              const column = (columnsWithSettings as Column[]).find((c) => c.id === columnId);

              const deriveTextValue = (obj: Record<string, unknown>) => {
                if (typeof obj.text === 'string') return obj.text;
                if (typeof obj.label === 'string') return obj.label;
                if (Array.isArray(obj.names)) return (obj.names as unknown[]).map(String).join(', ');
                if (typeof obj.date === 'string') return obj.date;
                if (typeof obj.startDate === 'string' && typeof obj.endDate === 'string') {
                  return `${obj.startDate} - ${obj.endDate}`;
                }
                if (typeof obj.startDate === 'string') return obj.startDate;
                if (typeof obj.endDate === 'string') return obj.endDate;
                return null;
              };

              const deriveNumValue = (obj: Record<string, unknown>) => {
                if (typeof obj.number === 'number') return obj.number;
                if (typeof obj.rating === 'number') return obj.rating;
                if (obj.checked === true) return 1;
                if (obj.checked === false) return 0;
                return null;
              };

              const deriveDateValue = (obj: Record<string, unknown>) => {
                if (typeof obj.date === 'string') return obj.date;
                if (typeof obj.startDate === 'string') return obj.startDate;
                return null;
              };

              // Parse value if it's a JSON string
              let valueObj: Record<string, unknown>;
              if (typeof value === 'string') {
                if (column?.type === 'NUMBER') {
                  const trimmed = value.trim();
                  if (!trimmed) {
                    valueObj = {};
                  } else {
                    const num = Number(trimmed);
                    valueObj = Number.isFinite(num) ? { number: num } : { text: value };
                  }
                } else {
                  try {
                    valueObj = JSON.parse(value);
                  } catch {
                    valueObj = { text: value };
                  }
                }
              } else {
                valueObj = value as Record<string, unknown>;
              }
              
              await boardsApi.updateItemValue(itemId, columnId, valueObj);
              
              // Update local state - find item and update its values array
              const currentItem = filterHook.allItems.find((i: Item) => i.id === itemId);
              const existingValues = currentItem?.values || [];
              const valueIndex = existingValues.findIndex((v: any) => v.columnId === columnId);
              
              const updatedValue = {
                columnId,
                value: valueObj,
                textValue: deriveTextValue(valueObj),
                ...(column?.type === 'NUMBER' ? { numValue: deriveNumValue(valueObj) } : {}),
                ...(['DATE', 'TIMELINE'].includes(column?.type ?? '') ? { dateValue: deriveDateValue(valueObj) } : {}),
              };
              
              let newValues;
              if (valueIndex >= 0) {
                newValues = existingValues.map((v: any, i: number) => 
                  i === valueIndex ? { ...v, ...updatedValue } : v
                );
              } else {
                newValues = [...existingValues, updatedValue];
              }
              
              filterHook.updateItemLocal(itemId, { values: newValues });
              // Also update board.items to keep in sync
              if (board) {
                setBoard(prev => prev ? {
                  ...prev,
                  items: prev.items.map(i => 
                    i.id === itemId ? { ...i, values: newValues } : i
                  ),
                } : null);
              }
              toast.success('Value updated');
            } catch (error) {
              console.error('Failed to update value:', error);
              toast.error('Failed to update value');
            }
          }}
          onCreateSubitem={async (parentItemId: string, name: string) => {
            if (!board) return;
            const parentItem = filterHook.allItems.find((i: Item) => i.id === parentItemId);
            if (!parentItem) return;
            
            try {
              const response = await boardsApi.createSubitem({
                boardId: board.id,
                groupId: parentItem.groupId,
                parentId: parentItemId,
                name,
              });
              
              if (response.data) {
                const newSubitem = response.data;
                // Update local state - add subitem to parent item
                filterHook.updateItemLocal(parentItemId, {
                  subitems: [...(parentItem.subitems || []), newSubitem],
                });
                if (board) {
                  setBoard(prev => prev ? {
                    ...prev,
                    items: prev.items.map(i => 
                      i.id === parentItemId 
                        ? { ...i, subitems: [...(i.subitems || []), newSubitem] }
                        : i
                    ),
                  } : null);
                }
                toast.success('Subitem created');
              }
            } catch (error) {
              console.error('Failed to create subitem:', error);
              toast.error('Failed to create subitem');
            }
          }}
          onUpdateSubitemName={async (subitemId: string, name: string) => {
            try {
              await boardsApi.updateSubitem(subitemId, { name });
              // Update local state - find parent item and update subitem
              const parentItem = filterHook.allItems.find((i: Item) => 
                i.subitems?.some((s: any) => s.id === subitemId)
              );
              if (parentItem) {
                const updatedSubitems = parentItem.subitems?.map((s: any) =>
                  s.id === subitemId ? { ...s, name } : s
                );
                filterHook.updateItemLocal(parentItem.id, { subitems: updatedSubitems });
                if (board) {
                  setBoard(prev => prev ? {
                    ...prev,
                    items: prev.items.map(i => 
                      i.id === parentItem.id 
                        ? { ...i, subitems: updatedSubitems }
                        : i
                    ),
                  } : null);
                }
              }
              toast.success('Subitem updated');
            } catch (error) {
              console.error('Failed to update subitem:', error);
              toast.error('Failed to update subitem');
            }
          }}
          onUpdateSubitemValue={async (subitemId: string, columnId: string, value: string) => {
            try {
              // Build value object based on the raw string input
              const valueObj = { text: value };
              await boardsApi.updateSubitemValue(subitemId, columnId, valueObj);
              
              // Update local state - find parent item and update subitem value
              const parentItem = filterHook.allItems.find((i: Item) => 
                i.subitems?.some((s: any) => s.id === subitemId)
              );
              if (parentItem) {
                const updatedSubitems = parentItem.subitems?.map((s: any) => {
                  if (s.id !== subitemId) return s;
                  const existingValues = s.values || [];
                  const valueIndex = existingValues.findIndex((v: any) => v.columnId === columnId);
                  const newValue = { columnId, value: valueObj, textValue: value };
                  let newValues;
                  if (valueIndex >= 0) {
                    newValues = existingValues.map((v: any, i: number) => 
                      i === valueIndex ? { ...v, ...newValue } : v
                    );
                  } else {
                    newValues = [...existingValues, newValue];
                  }
                  return { ...s, values: newValues };
                });
                filterHook.updateItemLocal(parentItem.id, { subitems: updatedSubitems });
                if (board) {
                  setBoard(prev => prev ? {
                    ...prev,
                    items: prev.items.map(i => 
                      i.id === parentItem.id 
                        ? { ...i, subitems: updatedSubitems }
                        : i
                    ),
                  } : null);
                }
              }
              toast.success('Subitem value updated');
            } catch (error) {
              console.error('Failed to update subitem value:', error);
              toast.error('Failed to update subitem value');
            }
          }}
          onDeleteSubitems={async (subitemIds: string[]) => {
            // Delete subitems via API (they are items with parentId)
            await Promise.all(subitemIds.map(id => boardsApi.deleteItem(id)));
            
            // Update local state - remove subitems from their parent items
            if (board) {
              const updatedItems = board.items.map(item => {
                if (!item.subitems) return item;
                const remainingSubitems = item.subitems.filter(
                  (s: any) => !subitemIds.includes(s.id)
                );
                if (remainingSubitems.length === item.subitems.length) return item;
                return { ...item, subitems: remainingSubitems };
              });
              setBoard({ ...board, items: updatedItems });
              
              // Also update filterHook's allItems
              updatedItems.forEach(item => {
                filterHook.updateItemLocal(item.id, { subitems: item.subitems });
              });
            }
          }}
          onAddGroup={() => setShowAddGroup(true)}
          onDeleteGroup={async (groupId) => {
            try {
              await boardsApi.deleteGroup(groupId);
              toast.success('Group deleted');
              loadBoard();
            } catch (error: any) {
              const message = error?.response?.data?.message || error?.message || 'Failed to delete group';
              toast.error(message);
            }
          }}
          isAdmin={isAdmin(board?.userRole)}
          onMoveItem={(item) => setItemToMove(item)}
          readOnly={!canEdit(board?.userRole)}
          onLoadMore={handleLoadMore}
          hasMore={filterHook.pagination?.hasNext}
          isLoadingMore={filterHook.isLoadingMore}
          totalItems={filterHook.pagination?.totalItems}
        />
      )}

      {currentView === 'timeline' && loadedViews.has('timeline') && (
        <TimelineView
          groups={groups as ItemGroup[]}
          items={filteredItems}
          onItemClick={(item) => setSelectedItem(item)}
        />
      )}

      {currentView === 'calendar' && loadedViews.has('calendar') && (
        <CalendarView
          groups={groups as ItemGroup[]}
          items={filteredItems}
          onItemClick={(item) => setSelectedItem(item)}
          onCreateItem={(_date, groupId) => {
            if (groupId) {
              setNewTaskName({ groupId, name: '' });
            }
          }}
        />
      )}

      {currentView === 'workload' && loadedViews.has('workload') && (
        <WorkloadView
          groups={groups as ItemGroup[]}
          items={filteredItems}
          columns={tableColumns as Column[]}
          onItemClick={(item) => setSelectedItem(item)}
        />
      )}

      {/* Item Detail Modal */}
      {selectedItem && (
        <ItemDetailModal
          item={selectedItem}
          groups={groups as ItemGroup[]}
          currentUserId={user?.id}
          userRole={board?.userRole}
          onClose={() => setSelectedItem(null)}
          onUpdateItem={async (id, data) => {
            await boardsApi.updateItem(id, data);
            // Update both local states
            filterHook.updateItemLocal(id, data);
            if (board) {
              setBoard({
                ...board,
                items: board.items.map(i => 
                  i.id === id ? { ...i, ...data } : i
                ),
              });
            }
            // Update selectedItem to reflect changes
            setSelectedItem(prev => prev ? { ...prev, ...data } : null);
            toast.success('Task updated!');
          }}
          onDeleteItem={async (id) => {
            await boardsApi.deleteItem(id);
            // Update both local states
            filterHook.deleteItemLocal(id);
            if (board) {
              setBoard({
                ...board,
                items: board.items.filter(i => i.id !== id),
              });
            }
            setSelectedItem(null);
            toast.success('Task deleted!');
          }}
          onCommentCountChange={(itemId, count) => {
            // Update comment count in board items
            if (board) {
              setBoard({
                ...board,
                items: board.items.map(i => 
                  i.id === itemId ? { ...i, _count: { ...i._count, comments: count } } : i
                ),
              });
            }
            filterHook.updateItemLocal(itemId, { _count: { comments: count } });
          }}
        />
      )}

      {/* Add Column Modal */}
      {showAddColumnModal && (
        <AddColumnModal
          onClose={() => setShowAddColumnModal(false)}
          onAdd={async (title, type) => {
            const result = await createColumn({ title, type: type as ColumnType, isSubitemColumn: false });
            if (result) {
              toast.success('Column added');
              setShowAddColumnModal(false);
            } else {
              toast.error(columnsError || 'Failed to add column');
            }
          }}
        />
      )}

      {/* Add Subitem Column Modal */}
      {showAddSubitemColumnModal && (
        <AddColumnModal
          onClose={() => setShowAddSubitemColumnModal(false)}
          onAdd={async (title, type) => {
            const result = await createColumn({ title, type: type as ColumnType, isSubitemColumn: true });
            if (result) {
              toast.success('Subitem column added');
              setShowAddSubitemColumnModal(false);
            } else {
              toast.error(columnsError || 'Failed to add subitem column');
            }
          }}
        />
      )}

      {/* Column Settings Modal */}
      {columnSettingsTarget && (
        <ColumnSettingsModal
          column={columnSettingsTarget as any}
          isOpen={!!columnSettingsTarget}
          onClose={() => setColumnSettingsTarget(null)}
          onSave={async (updates) => {
            try {
              const prevSettings = (columnSettingsTarget as any)?.settings;
              await updateColumn(columnSettingsTarget.id, updates);

              const normalizeStatusLabels = (settings: any) => {
                const raw = settings?.labels;
                const list = Array.isArray(raw)
                  ? raw
                  : raw && typeof raw === 'object'
                    ? Object.values(raw)
                    : [];
                return (list as any[])
                  .filter(Boolean)
                  .map((l, idx) => ({
                    id: String(l?.id ?? `status_${idx}`),
                    label: String(l?.label ?? l?.name ?? 'Option'),
                    color: l?.color ? String(l.color) : undefined,
                  }));
              };

              const normalizeDropdownOptions = (settings: any) => {
                const raw = settings?.options;
                const list = Array.isArray(raw)
                  ? raw
                  : raw && typeof raw === 'object'
                    ? Object.values(raw)
                    : [];
                return (list as any[])
                  .filter(Boolean)
                  .map((l, idx) => ({
                    id: String(l?.id ?? `option_${idx}`),
                    label: String(l?.label ?? l?.name ?? 'Option'),
                    color: l?.color ? String(l.color) : undefined,
                  }));
              };

              if ((columnSettingsTarget as any)?.type === 'STATUS' && updates?.settings) {
                const prev = normalizeStatusLabels(prevSettings);
                const next = normalizeStatusLabels((updates as any).settings);
                const prevById = new Map(prev.map((l) => [l.id, l] as const));
                const nextById = new Map(next.map((l) => [l.id, l] as const));

                const changed = Array.from(nextById.entries())
                  .map(([id, nextLabel]) => {
                    const prevLabel = prevById.get(id);
                    if (!prevLabel) return null;
                    const labelChanged = prevLabel.label !== nextLabel.label;
                    const colorChanged = (prevLabel.color ?? '') !== (nextLabel.color ?? '');
                    if (!labelChanged && !colorChanged) return null;
                    return {
                      id,
                      label: nextLabel.label,
                      color: nextLabel.color,
                      prevLabel: prevLabel.label,
                      prevColor: prevLabel.color,
                    };
                  })
                  .filter(Boolean) as Array<{ id: string; label: string; color?: string; prevLabel?: string; prevColor?: string }>;

                if (changed.length > 0) {
                  // Update loaded items immediately
                  const updatedItems = filterHook.allItems.map((item: any) => {
                    const values = Array.isArray(item?.values) ? item.values : [];
                    const newValues = values.map((v: any) => {
                      if (v?.columnId !== columnSettingsTarget.id) return v;
                      const raw = v?.value;
                      let matchFromObj:
                        | { id: string; label: string; color?: string; prevLabel?: string; prevColor?: string }
                        | undefined;

                      if (raw && typeof raw === 'object') {
                        const statusId = typeof (raw as any).statusId === 'string' ? (raw as any).statusId : null;
                        const label = typeof (raw as any).label === 'string' ? (raw as any).label : null;
                        const text = typeof (raw as any).text === 'string' ? (raw as any).text : null;

                        if (statusId) {
                          matchFromObj = changed.find((c) => c.id === statusId);
                        }
                        if (!matchFromObj && label) {
                          matchFromObj = changed.find((c) => c.prevLabel === label);
                        }
                        if (!matchFromObj && text) {
                          matchFromObj = changed.find((c) => c.prevLabel === text);
                        }
                      }

                      if (!matchFromObj) return v;

                      const newValueObj = {
                        ...(typeof raw === 'object' && raw ? raw : {}),
                        statusId: matchFromObj.id,
                        label: matchFromObj.label,
                        ...(matchFromObj.color ? { color: matchFromObj.color } : {}),
                      };

                      return {
                        ...v,
                        value: newValueObj,
                        textValue: matchFromObj.label,
                      };
                    });
                    return { ...item, values: newValues };
                  });

                  // Replace allItems by updating each item via updateItemLocal (keeps hook encapsulation)
                  for (const it of updatedItems) {
                    filterHook.updateItemLocal(it.id, { values: it.values });
                  }
                }
              }

              // Handle DROPDOWN column option changes
              if ((columnSettingsTarget as any)?.type === 'DROPDOWN' && updates?.settings) {
                const prev = normalizeDropdownOptions(prevSettings);
                const next = normalizeDropdownOptions((updates as any).settings);
                const prevById = new Map(prev.map((l) => [l.id, l] as const));
                const nextById = new Map(next.map((l) => [l.id, l] as const));

                const changed = Array.from(nextById.entries())
                  .map(([id, nextLabel]) => {
                    const prevLabel = prevById.get(id);
                    if (!prevLabel) return null;
                    const labelChanged = prevLabel.label !== nextLabel.label;
                    const colorChanged = (prevLabel.color ?? '') !== (nextLabel.color ?? '');
                    if (!labelChanged && !colorChanged) return null;
                    return {
                      id,
                      label: nextLabel.label,
                      color: nextLabel.color,
                      prevLabel: prevLabel.label,
                      prevColor: prevLabel.color,
                    };
                  })
                  .filter(Boolean) as Array<{ id: string; label: string; color?: string; prevLabel?: string; prevColor?: string }>;

                if (changed.length > 0) {
                  // Update loaded items immediately
                  const updatedItems = filterHook.allItems.map((item: any) => {
                    const values = Array.isArray(item?.values) ? item.values : [];
                    const newValues = values.map((v: any) => {
                      if (v?.columnId !== columnSettingsTarget.id) return v;
                      const raw = v?.value;
                      let matchFromObj:
                        | { id: string; label: string; color?: string; prevLabel?: string; prevColor?: string }
                        | undefined;

                      if (raw && typeof raw === 'object') {
                        const statusId = typeof (raw as any).statusId === 'string' ? (raw as any).statusId : null;
                        const label = typeof (raw as any).label === 'string' ? (raw as any).label : null;
                        const text = typeof (raw as any).text === 'string' ? (raw as any).text : null;

                        if (statusId) {
                          matchFromObj = changed.find((c) => c.id === statusId);
                        }
                        if (!matchFromObj && label) {
                          matchFromObj = changed.find((c) => c.prevLabel === label);
                        }
                        if (!matchFromObj && text) {
                          matchFromObj = changed.find((c) => c.prevLabel === text);
                        }
                      }

                      if (!matchFromObj) return v;

                      const newValueObj = {
                        ...(typeof raw === 'object' && raw ? raw : {}),
                        statusId: matchFromObj.id,
                        label: matchFromObj.label,
                        ...(matchFromObj.color ? { color: matchFromObj.color } : {}),
                      };

                      return {
                        ...v,
                        value: newValueObj,
                        textValue: matchFromObj.label,
                      };
                    });
                    return { ...item, values: newValues };
                  });

                  // Replace allItems by updating each item via updateItemLocal (keeps hook encapsulation)
                  for (const it of updatedItems) {
                    filterHook.updateItemLocal(it.id, { values: it.values });
                  }
                }
              }

              toast.success('Column updated');
              setColumnSettingsTarget(null);
            } catch (error: unknown) {
              const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to update column';
              toast.error(message);
              throw error;
            }
          }}
          onCheckTypeChange={checkTypeChange}
          getAllowedTypeChanges={getAllowedTypeChanges}
        />
      )}

      {/* Copy Board Modal */}
      {board && (
        <CopyBoardModal
          isOpen={showCopyBoardModal}
          onClose={() => setShowCopyBoardModal(false)}
          boardId={board.id}
          boardName={board.name}
          currentWorkspaceId={board.workspaceId}
          onSuccess={(newBoardId) => {
            console.log('Board copied successfully:', newBoardId);
          }}
        />
      )}

      {/* Move Item Modal */}
      {itemToMove && board && (
        <MoveItemModal
          isOpen={!!itemToMove}
          onClose={() => setItemToMove(null)}
          item={itemToMove}
          groups={groups as ItemGroup[]}
          currentGroupId={itemToMove.groupId}
          onSuccess={() => {
            loadBoard();
          }}
        />
      )}
    </div>
  );
}

// Simple Add Column Modal
function AddColumnModal({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (title: string, type: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [type, setType] = useState('TEXT');

  const columnTypes = [
    { value: 'TEXT', label: 'Text' },
    { value: 'NUMBER', label: 'Number' },
    { value: 'STATUS', label: 'Status' },
    { value: 'DATE', label: 'Date' },
    { value: 'PEOPLE', label: 'People' },
    { value: 'CHECKBOX', label: 'Checkbox' },
    { value: 'EMAIL', label: 'Email' },
    { value: 'PHONE', label: 'Phone' },
    { value: 'URL', label: 'URL' },
    { value: 'RATING', label: 'Rating' },
    { value: 'TIMELINE', label: 'Timeline' },
    { value: 'DEPENDENCY', label: 'Dependency' },
  ];

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold mb-4">Add New Column</h2>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Column Name</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter column name..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Column Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              {columnTypes.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button onClick={onClose} className="px-4 py-2 text-gray-600 hover:text-gray-800">
            Cancel
          </button>
          <button
            onClick={async () => {
              if (title.trim()) {
                await onAdd(title.trim(), type);
              }
            }}
            disabled={!title.trim()}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            Add Column
          </button>
        </div>
      </div>
    </div>
  );
}
