// ============================================================================
// USE FILTERS HOOK - Filter/Sort State Management
// ============================================================================

import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import {
  FilterCondition,
  FilterGroup,
  FilterDefinition,
  SortDescriptor,
  BoardView,
  PaginationInfo,
  ColumnType,
} from '../types/filters';
import { api } from '../services/api';

// Generate unique ID
const generateId = () => Math.random().toString(36).substring(2, 11);

interface UseFiltersOptions {
  boardId: string;
  initialFilters?: FilterDefinition;
  initialSorts?: SortDescriptor[];
  pageSize?: number;
}

interface UseFiltersReturn {
  // Filter state
  filters: FilterDefinition;
  sorts: SortDescriptor[];
  search: string;
  
  // Pagination
  pagination: PaginationInfo | null;
  page: number;
  
  // Infinite scroll
  allItems: any[];
  isLoadingMore: boolean;
  
  // Views
  views: BoardView[];
  activeView: BoardView | null;
  
  // Loading states
  isLoading: boolean;
  isLoadingViews: boolean;
  
  // Filter actions
  addFilterGroup: (logic?: 'AND' | 'OR') => void;
  removeFilterGroup: (groupId: string) => void;
  setGroupLogic: (groupId: string, logic: 'AND' | 'OR') => void;
  addCondition: (groupId: string, columnId: string, columnType: ColumnType) => void;
  addQuickFilter: (columnId: string, columnType: ColumnType, columnSettings?: Record<string, unknown>) => string;
  updateCondition: (groupId: string, conditionId: string, updates: Partial<FilterCondition>) => void;
  removeCondition: (groupId: string, conditionId: string) => void;
  clearFilters: () => void;
  
  // Sort actions
  addSort: (columnId: string, direction?: SortDirection) => void;
  updateSort: (index: number, updates: Partial<SortDescriptor>) => void;
  removeSort: (index: number) => void;
  clearSorts: () => void;
  toggleSort: (columnId: string) => void;
  
  // Search
  setSearch: (search: string) => void;
  
  // Pagination
  setPage: (page: number) => void;
  
  // View actions
  loadViews: () => Promise<void>;
  saveView: (name: string, isShared?: boolean) => Promise<BoardView | null>;
  updateView: (viewId: string, updates: Partial<BoardView>) => Promise<BoardView | null>;
  deleteView: (viewId: string) => Promise<boolean>;
  applyView: (view: BoardView) => void;
  setDefaultView: (viewId: string) => Promise<boolean>;
  
  // Query
  fetchItems: () => Promise<any>;
  fetchMoreItems: () => Promise<any[]>;
  resetItems: () => void;
  
  // Item management (local state)
  updateItemLocal: (itemId: string, updates: Partial<any>) => void;
  deleteItemLocal: (itemId: string) => void;
  addItemLocal: (item: any) => void;
  
  // Computed
  hasActiveFilters: boolean;
  hasActiveSorts: boolean;
  filterCount: number;
}

type SortDirection = 'asc' | 'desc';

// Helper to read filters from URL
const getFiltersFromUrl = (boardId: string): { filters: FilterDefinition; sorts: SortDescriptor[]; search: string } => {
  try {
    const params = new URLSearchParams(window.location.search);
    const filterParam = params.get(`f_${boardId}`);
    const sortParam = params.get(`s_${boardId}`);
    const searchParam = params.get(`q_${boardId}`);
    
    return {
      filters: filterParam ? JSON.parse(decodeURIComponent(filterParam)) : { groups: [] },
      sorts: sortParam ? JSON.parse(decodeURIComponent(sortParam)) : [],
      search: searchParam ? decodeURIComponent(searchParam) : '',
    };
  } catch {
    return { filters: { groups: [] }, sorts: [], search: '' };
  }
};

// Helper to save filters to URL (without triggering navigation)
const saveFiltersToUrl = (boardId: string, filters: FilterDefinition, sorts: SortDescriptor[], search: string) => {
  const params = new URLSearchParams(window.location.search);
  
  if (filters.groups.length > 0 && filters.groups.some(g => g.conditions.length > 0)) {
    params.set(`f_${boardId}`, encodeURIComponent(JSON.stringify(filters)));
  } else {
    params.delete(`f_${boardId}`);
  }
  
  if (sorts.length > 0) {
    params.set(`s_${boardId}`, encodeURIComponent(JSON.stringify(sorts)));
  } else {
    params.delete(`s_${boardId}`);
  }
  
  if (search) {
    params.set(`q_${boardId}`, encodeURIComponent(search));
  } else {
    params.delete(`q_${boardId}`);
  }
  
  const newUrl = params.toString() 
    ? `${window.location.pathname}?${params.toString()}`
    : window.location.pathname;
  
  window.history.replaceState({}, '', newUrl);
};

export function useFilters({
  boardId,
  initialFilters,
  initialSorts,
  pageSize = 50,
}: UseFiltersOptions): UseFiltersReturn {
  // Read initial state from URL or use provided initial values
  const urlState = useMemo(() => getFiltersFromUrl(boardId), [boardId]);
  
  // Filter state - prefer URL state over initial props
  const [filters, setFilters] = useState<FilterDefinition>(
    urlState.filters.groups.length > 0 ? urlState.filters : (initialFilters || { groups: [] })
  );
  const [sorts, setSorts] = useState<SortDescriptor[]>(
    urlState.sorts.length > 0 ? urlState.sorts : (initialSorts || [])
  );
  const [search, setSearch] = useState(urlState.search || '');
  
  // Sync filters to URL when they change
  useEffect(() => {
    saveFiltersToUrl(boardId, filters, sorts, search);
  }, [boardId, filters, sorts, search]);
  
  // Pagination
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationInfo | null>(null);
  
  // Views
  const [views, setViews] = useState<BoardView[]>([]);
  const [activeView, setActiveView] = useState<BoardView | null>(null);
  
  // Loading
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingViews, setIsLoadingViews] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  
  // Infinite scroll - accumulated items
  const [allItems, setAllItems] = useState<any[]>([]);
  
  // Track previous boardId to detect board switches
  const prevBoardIdRef = useRef<string | null>(null);
  const isInitializedRef = useRef(false);

  // Reset all state when boardId changes - runs BEFORE sync effect
  useEffect(() => {
    const prevBoardId = prevBoardIdRef.current;
    
    // If this is a board switch (not initial load), reset everything
    if (prevBoardId !== null && prevBoardId !== boardId) {
      // Clear URL params from BOTH old and new board to prevent stale data
      const params = new URLSearchParams(window.location.search);
      params.delete(`f_${prevBoardId}`);
      params.delete(`s_${prevBoardId}`);
      params.delete(`q_${prevBoardId}`);
      params.delete(`f_${boardId}`);
      params.delete(`s_${boardId}`);
      params.delete(`q_${boardId}`);
      const newUrl = params.toString() 
        ? `${window.location.pathname}?${params.toString()}`
        : window.location.pathname;
      window.history.replaceState({}, '', newUrl);
      
      // Reset to empty state for new board
      setFilters({ groups: [] });
      setSorts([]);
      setSearch('');
    } else if (!isInitializedRef.current) {
      // Initial load - use URL state or defaults
      isInitializedRef.current = true;
      const nextFilters = urlState.filters.groups.length > 0 ? urlState.filters : (initialFilters || { groups: [] });
      const nextSorts = urlState.sorts.length > 0 ? urlState.sorts : (initialSorts || []);
      setFilters(nextFilters);
      setSorts(nextSorts);
      setSearch(urlState.search || '');
    }
    
    // Always update the ref AFTER processing
    prevBoardIdRef.current = boardId;
    
    setActiveView(null);
    setViews([]);
    setAllItems([]);
    setPagination(null);
    setPage(1);
  }, [boardId]);

  // ============================================================================
  // ITEM MANAGEMENT (Local State Updates)
  // ============================================================================

  const updateItemLocal = useCallback((itemId: string, updates: Partial<any>) => {
    setAllItems(prev => prev.map(item => 
      item.id === itemId ? { ...item, ...updates } : item
    ));
  }, []);

  const deleteItemLocal = useCallback((itemId: string) => {
    setAllItems(prev => prev.filter(item => item.id !== itemId));
  }, []);

  const addItemLocal = useCallback((item: any) => {
    setAllItems(prev => [...prev, item]);
  }, []);

  // ============================================================================
  // FILTER ACTIONS
  // ============================================================================

  const addFilterGroup = useCallback((logic: 'AND' | 'OR' = 'AND') => {
    const newGroup: FilterGroup = {
      id: generateId(),
      logic,
      conditions: [],
    };
    setFilters(prev => ({
      groups: [...prev.groups, newGroup],
    }));
    setActiveView(null);
  }, []);

  const removeFilterGroup = useCallback((groupId: string) => {
    setFilters(prev => ({
      groups: prev.groups.filter(g => g.id !== groupId),
    }));
    setActiveView(null);
  }, []);

  const setGroupLogic = useCallback((groupId: string, logic: 'AND' | 'OR') => {
    setFilters(prev => ({
      groups: prev.groups.map(g =>
        g.id === groupId ? { ...g, logic } : g
      ),
    }));
    setActiveView(null);
  }, []);

  const addCondition = useCallback((
    groupId: string,
    columnId: string,
    columnType: ColumnType
  ) => {
    const defaultOperator =
      columnType === 'PEOPLE' || columnType === 'TAGS' ? 'includes' : 'equals';
    const newCondition: FilterCondition = {
      id: generateId(),
      columnId,
      columnType,
      operator: defaultOperator as any,
      value: null,
    };
    
    setFilters(prev => {
      // If groupId doesn't exist, create a new group with the condition
      const groupExists = prev.groups.some(g => g.id === groupId);
      if (!groupExists) {
        // Create new group with the condition
        const newGroup: FilterGroup = {
          id: groupId || generateId(),
          logic: 'AND',
          conditions: [newCondition],
        };
        return { groups: [...prev.groups, newGroup] };
      }
      // Add condition to existing group
      return {
        groups: prev.groups.map(g =>
          g.id === groupId
            ? { ...g, conditions: [...g.conditions, newCondition] }
            : g
        ),
      };
    });
    setActiveView(null);
  }, []);

  // Add a quick filter - creates group if needed and adds condition in one operation
  // Returns the new condition ID so caller can open it for editing
  const addQuickFilter = useCallback((columnId: string, columnType: ColumnType, columnSettings?: Record<string, unknown>): string => {
    const conditionId = generateId();
    const defaultOperator =
      columnType === 'PEOPLE' || columnType === 'TAGS' ? 'includes' : 'equals';
    const newCondition: FilterCondition = {
      id: conditionId,
      columnId,
      columnType,
      operator: defaultOperator as any,
      value: null,
      // Store settings at creation time for STATUS/DROPDOWN columns
      columnSettings: columnSettings,
    };
    
    setFilters(prev => {
      if (prev.groups.length === 0) {
        // Create new group with the condition
        const newGroup: FilterGroup = {
          id: generateId(),
          logic: 'AND',
          conditions: [newCondition],
        };
        return { groups: [newGroup] };
      }
      // Add to first group
      return {
        groups: prev.groups.map((g, i) =>
          i === 0 ? { ...g, conditions: [...g.conditions, newCondition] } : g
        ),
      };
    });
    setActiveView(null);
    return conditionId;
  }, []);

  const updateCondition = useCallback((
    groupId: string,
    conditionId: string,
    updates: Partial<FilterCondition>
  ) => {
    setFilters(prev => ({
      groups: prev.groups.map(g =>
        g.id === groupId
          ? {
              ...g,
              conditions: g.conditions.map(c =>
                c.id === conditionId ? { ...c, ...updates } : c
              ),
            }
          : g
      ),
    }));
    setActiveView(null);
  }, []);

  const removeCondition = useCallback((groupId: string, conditionId: string) => {
    setFilters(prev => ({
      groups: prev.groups.map(g =>
        g.id === groupId
          ? { ...g, conditions: g.conditions.filter(c => c.id !== conditionId) }
          : g
      ),
    }));
    setActiveView(null);
  }, []);

  const clearFilters = useCallback(() => {
    setFilters({ groups: [] });
    setActiveView(null);
  }, []);

  // ============================================================================
  // SORT ACTIONS
  // ============================================================================

  const addSort = useCallback((columnId: string, direction: SortDirection = 'asc') => {
    setSorts(prev => {
      // Remove existing sort for this column if any
      const filtered = prev.filter(s => s.columnId !== columnId);
      return [...filtered, { columnId, direction }];
    });
    setActiveView(null);
  }, []);

  const updateSort = useCallback((index: number, updates: Partial<SortDescriptor>) => {
    setSorts(prev => prev.map((s, i) => (i === index ? { ...s, ...updates } : s)));
    setActiveView(null);
  }, []);

  const removeSort = useCallback((index: number) => {
    setSorts(prev => prev.filter((_, i) => i !== index));
    setActiveView(null);
  }, []);

  const clearSorts = useCallback(() => {
    setSorts([]);
    setActiveView(null);
  }, []);

  const toggleSort = useCallback((columnId: string) => {
    setSorts(prev => {
      const existing = prev.find(s => s.columnId === columnId);
      if (!existing) {
        return [...prev, { columnId, direction: 'asc' as SortDirection }];
      }
      if (existing.direction === 'asc') {
        return prev.map(s =>
          s.columnId === columnId ? { ...s, direction: 'desc' as SortDirection } : s
        );
      }
      // Remove sort if already desc
      return prev.filter(s => s.columnId !== columnId);
    });
    setActiveView(null);
  }, []);

  // ============================================================================
  // VIEW ACTIONS
  // ============================================================================

  const loadViews = useCallback(async () => {
    setIsLoadingViews(true);
    try {
      const response = await api.get(`/views/board/${boardId}`);
      setViews(response.data.data || []);
      
      // Apply default view if exists and no filters active
      const defaultView = (response.data.data || []).find((v: BoardView) => v.isDefault);
      if (defaultView && filters.groups.length === 0 && sorts.length === 0) {
        applyView(defaultView);
      }
    } catch (error) {
      console.error('Failed to load views:', error);
    } finally {
      setIsLoadingViews(false);
    }
  }, [boardId]);

  const saveView = useCallback(async (
    name: string,
    isShared: boolean = false
  ): Promise<BoardView | null> => {
    try {
      const response = await api.post(`/views/board/${boardId}`, {
        name,
        filters,
        sorts,
        isShared,
      });
      const newView = response.data.data;
      setViews(prev => [...prev, newView]);
      setActiveView(newView);
      return newView;
    } catch (error) {
      console.error('Failed to save view:', error);
      return null;
    }
  }, [boardId, filters, sorts]);

  const updateView = useCallback(async (
    viewId: string,
    updates: Partial<BoardView>
  ): Promise<BoardView | null> => {
    try {
      const response = await api.patch(`/views/${viewId}`, updates);
      const updatedView = response.data.data;
      setViews(prev => prev.map(v => (v.id === viewId ? updatedView : v)));
      if (activeView?.id === viewId) {
        setActiveView(updatedView);
      }
      return updatedView;
    } catch (error) {
      console.error('Failed to update view:', error);
      return null;
    }
  }, [activeView]);

  const deleteView = useCallback(async (viewId: string): Promise<boolean> => {
    try {
      await api.delete(`/views/${viewId}`);
      setViews(prev => prev.filter(v => v.id !== viewId));
      if (activeView?.id === viewId) {
        setActiveView(null);
      }
      return true;
    } catch (error) {
      console.error('Failed to delete view:', error);
      return false;
    }
  }, [activeView]);

  const applyView = useCallback((view: BoardView) => {
    setFilters(view.filters || { groups: [] });
    setSorts(view.sorts || []);
    setActiveView(view);
    setPage(1);
  }, []);

  const setDefaultView = useCallback(async (viewId: string): Promise<boolean> => {
    try {
      await api.put(`/views/board/${boardId}/${viewId}/default`);
      setViews(prev =>
        prev.map(v => ({
          ...v,
          isDefault: v.id === viewId,
        }))
      );
      return true;
    } catch (error) {
      console.error('Failed to set default view:', error);
      return false;
    }
  }, [boardId]);

  // ============================================================================
  // QUERY
  // ============================================================================

  const fetchItems = useCallback(async () => {
    setIsLoading(true);
    setPage(1); // Reset to page 1
    try {
      // Filter out conditions with null/empty values (except isEmpty/isNotEmpty operators)
      const validFilters: FilterDefinition = {
        groups: filters.groups.map(group => ({
          ...group,
          conditions: group.conditions.filter(c => {
            // These operators don't need a value
            if (['isEmpty', 'isNotEmpty', 'today', 'yesterday', 'thisWeek', 'lastWeek', 'thisMonth', 'lastMonth', 'pastDue'].includes(c.operator)) {
              return true;
            }
            // Check if value is valid
            if (c.value === null || c.value === undefined) return false;
            if (Array.isArray(c.value) && c.value.length === 0) return false;
            if (typeof c.value === 'string' && c.value.trim() === '') return false;
            return true;
          }),
        })).filter(group => group.conditions.length > 0),
      };
      
      const payload = {
        filters: validFilters.groups.length > 0 ? validFilters : undefined,
        sorts: sorts.length > 0 ? sorts : undefined,
        page: 1,
        pageSize,
        search: search || undefined,
      };
      const peopleConditions = (validFilters.groups || [])
        .flatMap((g) => g.conditions || [])
        .filter((c) => c?.columnType === 'PEOPLE');
      if (peopleConditions.length > 0) {
        console.log('[useFilters] FetchItems PEOPLE filters:', JSON.stringify(peopleConditions));
      }
      console.log('[useFilters] FetchItems payload:', JSON.stringify(payload));

      const response = await api.post(`/views/board/${boardId}/items`, {
        ...payload,
      });
      
      // Response structure: { success, data: { data: items[], pagination: {...} } }
      const result = response.data?.data || response.data;
      setPagination(result?.pagination || null);
      const items = result?.data || [];
      setAllItems(items); // Reset accumulated items
      return items;
    } catch (error) {
      console.error('Failed to fetch items:', error);
      return [];
    } finally {
      setIsLoading(false);
    }
  }, [boardId, filters, sorts, pageSize, search]);

  // Fetch more items for infinite scroll
  const fetchMoreItems = useCallback(async () => {
    if (!pagination?.hasNext || isLoadingMore) return [];
    
    setIsLoadingMore(true);
    const nextPage = page + 1;
    try {
      const payload = {
        filters: filters.groups.length > 0 ? filters : undefined,
        sorts: sorts.length > 0 ? sorts : undefined,
        page: nextPage,
        pageSize,
        search: search || undefined,
      };
      const peopleConditions = (filters.groups || [])
        .flatMap((g) => g.conditions || [])
        .filter((c) => c?.columnType === 'PEOPLE');
      if (peopleConditions.length > 0) {
        console.log('[useFilters] FetchMore PEOPLE filters:', JSON.stringify(peopleConditions));
      }
      console.log('[useFilters] FetchMore payload:', JSON.stringify(payload));

      const response = await api.post(`/views/board/${boardId}/items`, {
        ...payload,
      });
      
      const result = response.data?.data || response.data;
      setPagination(result?.pagination || null);
      setPage(nextPage);
      
      const newItems = result?.data || [];
      setAllItems(prev => [...prev, ...newItems]); // Append items
      return newItems;
    } catch (error) {
      console.error('Failed to fetch more items:', error);
      return [];
    } finally {
      setIsLoadingMore(false);
    }
  }, [boardId, filters, sorts, page, pageSize, search, pagination?.hasNext, isLoadingMore]);

  // Reset items (called when filters/search change)
  const resetItems = useCallback(() => {
    setAllItems([]);
    setPage(1);
    setPagination(null);
  }, []);

  // ============================================================================
  // COMPUTED
  // ============================================================================

  const hasActiveFilters = useMemo(() => {
    return filters.groups.some(g => g.conditions.length > 0);
  }, [filters]);

  const hasActiveSorts = useMemo(() => sorts.length > 0, [sorts]);

  const filterCount = useMemo(() => {
    return filters.groups.reduce((acc, g) => acc + g.conditions.length, 0);
  }, [filters]);

  return {
    // State
    filters,
    sorts,
    search,
    pagination,
    page,
    views,
    activeView,
    isLoading,
    isLoadingViews,
    
    // Infinite scroll
    allItems,
    isLoadingMore,
    
    // Filter actions
    addFilterGroup,
    removeFilterGroup,
    setGroupLogic,
    addCondition,
    addQuickFilter,
    updateCondition,
    removeCondition,
    clearFilters,
    
    // Sort actions
    addSort,
    updateSort,
    removeSort,
    clearSorts,
    toggleSort,
    
    // Search
    setSearch,
    
    // Pagination
    setPage,
    
    // View actions
    loadViews,
    saveView,
    updateView,
    deleteView,
    applyView,
    setDefaultView,
    
    // Query
    fetchItems,
    fetchMoreItems,
    resetItems,
    
    // Item management
    updateItemLocal,
    deleteItemLocal,
    addItemLocal,
    
    // Computed
    hasActiveFilters,
    hasActiveSorts,
    filterCount,
  };
}
