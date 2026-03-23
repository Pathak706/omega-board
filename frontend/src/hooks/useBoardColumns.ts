import { useState, useCallback, useEffect } from 'react';
import { api } from '../services/api';

// ============================================================================
// TYPES
// ============================================================================

export type ColumnType =
  | 'TEXT'
  | 'LONG_TEXT'
  | 'NUMBER'
  | 'STATUS'
  | 'DATE'
  | 'TIMELINE'
  | 'PEOPLE'
  | 'CHECKBOX'
  | 'URL'
  | 'EMAIL'
  | 'PHONE'
  | 'RATING'
  | 'DROPDOWN'
  | 'TAGS'
  | 'DEPENDENCY'
  | 'FILES'
  | 'TIME_TRACKING'
  | 'CREATION_LOG'
  | 'LAST_UPDATED'
  | 'AUTO_NUMBER'
  | 'PRIORITY'
  | 'CONNECT_BOARDS';

export interface StatusLabel {
  id: string;
  label: string;
  color: string;
}

export interface ColumnSettings {
  labels?: StatusLabel[];
  options?: { id: string; label: string; color?: string }[];
  maxRating?: number;
  format?: string;
  decimals?: number;
  includeTime?: boolean;
  allowMultiple?: boolean;
  allowCreate?: boolean;
}

export interface Column {
  id: string;
  boardId: string;
  title: string;
  type: ColumnType;
  position: number;
  width: number;
  isRequired: boolean;
  isSubitemColumn?: boolean;  // True if this column is for subitems only
  settings: ColumnSettings;
  isHidden?: boolean;
  userWidth?: number | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface CreateColumnInput {
  title: string;
  type: ColumnType;
  position?: number;
  width?: number;
  isRequired?: boolean;
  isSubitemColumn?: boolean;  // True if creating a subitem column
  settings?: ColumnSettings;
}

export interface UpdateColumnInput {
  title?: string;
  type?: ColumnType;
  width?: number;
  isRequired?: boolean;
  settings?: ColumnSettings;
  confirmLossy?: boolean;
}

export interface TypeChangeInfo {
  canChange: boolean;
  isLossy: boolean;
  warning: string | null;
}

function getApiErrorMessage(err: any, fallback: string): string {
  return (
    err?.response?.data?.error?.message ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

// ============================================================================
// HOOK
// ============================================================================

export function useBoardColumns(boardId: string | undefined) {
  const [columns, setColumns] = useState<Column[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch columns
  const fetchColumns = useCallback(async () => {
    if (!boardId) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      const response = await api.get(`/columns/board/${boardId}?withPreferences=true`);
      if (response.data.success === true) {
        setColumns(response.data.data);
      }
    } catch (err: any) {
      setError(getApiErrorMessage(err, 'Failed to fetch columns'));
    } finally {
      setIsLoading(false);
    }
  }, [boardId]);

  useEffect(() => {
    fetchColumns();
  }, [fetchColumns]);

  // Create column with optimistic update
  const createColumn = useCallback(async (data: CreateColumnInput): Promise<Column | null> => {
    if (!boardId) return null;

    // Optimistic: add temporary column
    const tempId = `temp-${Date.now()}`;
    const tempColumn: Column = {
      id: tempId,
      boardId,
      title: data.title,
      type: data.type,
      position: data.position ?? columns.length,
      width: data.width ?? 150,
      isRequired: data.isRequired ?? false,
      isSubitemColumn: data.isSubitemColumn ?? false,
      settings: data.settings ?? {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setColumns(prev => [...prev, tempColumn]);

    try {
      const response = await api.post(`/columns/board/${boardId}`, data);
      if (response.data.success === true) {
        const newColumn = response.data.data;
        // Replace temp with real column
        setColumns(prev => prev.map(c => c.id === tempId ? newColumn : c));
        return newColumn;
      }
      throw new Error('Failed to create column');
    } catch (err: any) {
      // Rollback
      setColumns(prev => prev.filter(c => c.id !== tempId));
      setError(getApiErrorMessage(err, 'Failed to create column'));
      return null;
    }
  }, [boardId, columns.length]);

  // Update column with optimistic update
  const updateColumn = useCallback(async (
    columnId: string,
    data: UpdateColumnInput
  ): Promise<Column | null> => {
    const originalColumn = columns.find(c => c.id === columnId);
    if (!originalColumn) return null;

    // Optimistic update
    setColumns(prev => prev.map(c => 
      c.id === columnId ? { ...c, ...data, updatedAt: new Date().toISOString() } : c
    ));

    try {
      const response = await api.patch(`/columns/${columnId}`, data);
      if (response.data.success === true) {
        const updatedColumn = response.data.data;
        setColumns(prev => prev.map(c => c.id === columnId ? updatedColumn : c));
        return updatedColumn;
      }
      throw new Error('Failed to update column');
    } catch (err: any) {
      // Rollback
      setColumns(prev => prev.map(c => c.id === columnId ? originalColumn : c));
      setError(getApiErrorMessage(err, 'Failed to update column'));
      throw err;
    }
  }, [columns]);

  // Rename column (convenience wrapper)
  const renameColumn = useCallback(async (columnId: string, title: string) => {
    return updateColumn(columnId, { title });
  }, [updateColumn]);

  // Reorder columns with optimistic update
  const reorderColumns = useCallback(async (columnIds: string[]): Promise<boolean> => {
    if (!boardId) return false;

    const originalColumns = [...columns];

    // Optimistic: reorder locally
    const reordered = columnIds.map((id, index) => {
      const col = columns.find(c => c.id === id);
      return col ? { ...col, position: index } : null;
    }).filter(Boolean) as Column[];

    setColumns(reordered);

    try {
      const response = await api.put(`/columns/board/${boardId}/reorder`, { columnIds });
      if (response.data.success === true) {
        setColumns(response.data.data);
        return true;
      }
      throw new Error('Failed to reorder columns');
    } catch (err: any) {
      // Rollback
      setColumns(originalColumns);
      setError(getApiErrorMessage(err, 'Failed to reorder columns'));
      return false;
    }
  }, [boardId, columns]);

  // Delete column (soft delete by default)
  const deleteColumn = useCallback(async (columnId: string, hard = false): Promise<boolean> => {
    const originalColumns = [...columns];

    // Optimistic: remove from list
    setColumns(prev => prev.filter(c => c.id !== columnId));

    try {
      await api.delete(`/columns/${columnId}${hard ? '?hard=true' : ''}`);
      return true;
    } catch (err: any) {
      // Rollback
      setColumns(originalColumns);
      setError(getApiErrorMessage(err, 'Failed to delete column'));
      return false;
    }
  }, [columns]);

  // Restore soft-deleted column
  const restoreColumn = useCallback(async (columnId: string): Promise<Column | null> => {
    try {
      const response = await api.post(`/columns/${columnId}/restore`);
      if (response.data.success === true) {
        const restoredColumn = response.data.data;
        setColumns(prev => [...prev, restoredColumn].sort((a, b) => a.position - b.position));
        return restoredColumn;
      }
      throw new Error('Failed to restore column');
    } catch (err: any) {
      setError(getApiErrorMessage(err, 'Failed to restore column'));
      return null;
    }
  }, []);

  // Set column visibility (hide/show)
  const setColumnVisibility = useCallback(async (
    columnId: string,
    isHidden: boolean
  ): Promise<boolean> => {
    // Optimistic update
    setColumns(prev => prev.map(c => 
      c.id === columnId ? { ...c, isHidden } : c
    ));

    try {
      await api.patch(`/columns/${columnId}/visibility`, { isHidden });
      return true;
    } catch (err: any) {
      // Rollback
      setColumns(prev => prev.map(c => 
        c.id === columnId ? { ...c, isHidden: !isHidden } : c
      ));
      setError(getApiErrorMessage(err, 'Failed to update visibility'));
      return false;
    }
  }, []);

  // Set column width
  const setColumnWidth = useCallback(async (
    columnId: string,
    width: number
  ): Promise<boolean> => {
    const originalColumn = columns.find(c => c.id === columnId);
    
    // Optimistic update
    setColumns(prev => prev.map(c => 
      c.id === columnId ? { ...c, userWidth: width } : c
    ));

    try {
      await api.patch(`/columns/${columnId}/width`, { width });
      return true;
    } catch (err: any) {
      // Rollback
      setColumns(prev => prev.map(c => 
        c.id === columnId ? { ...c, userWidth: originalColumn?.userWidth } : c
      ));
      setError(getApiErrorMessage(err, 'Failed to update width'));
      return false;
    }
  }, [columns]);

  // Check type change compatibility
  const checkTypeChange = useCallback(async (
    fromType: ColumnType,
    toType: ColumnType
  ): Promise<TypeChangeInfo | null> => {
    try {
      const response = await api.get(`/columns/type-info?fromType=${fromType}&toType=${toType}`);
      if (response.data.success === true) {
        return response.data.data;
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  // Get allowed type changes for a column type
  const getAllowedTypeChanges = useCallback(async (
    columnType: ColumnType
  ): Promise<ColumnType[]> => {
    try {
      const response = await api.get(`/columns/allowed-changes/${columnType}`);
      if (response.data.success === true) {
        return response.data.data.allowedTypes;
      }
      return [];
    } catch {
      return [];
    }
  }, []);

  // Get visible columns (filtered by user preferences)
  const visibleColumns = columns.filter(c => !c.isHidden);

  // Get column by ID
  const getColumn = useCallback((columnId: string) => {
    return columns.find(c => c.id === columnId);
  }, [columns]);

  return {
    columns,
    visibleColumns,
    isLoading,
    error,
    // Actions
    fetchColumns,
    createColumn,
    updateColumn,
    renameColumn,
    reorderColumns,
    deleteColumn,
    restoreColumn,
    setColumnVisibility,
    setColumnWidth,
    // Type helpers
    checkTypeChange,
    getAllowedTypeChanges,
    getColumn,
    // Clear error
    clearError: () => setError(null),
  };
}
