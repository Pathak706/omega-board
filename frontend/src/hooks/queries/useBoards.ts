// ============================================================================
// REACT QUERY HOOKS - Boards, Items, Columns
// ============================================================================

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys, CACHE_TIMES, STALE_TIMES } from '../../lib/queryClient';
import { boardsApi, BoardDetails, Item } from '../../services/boards';

// ============================================================================
// TYPES
// ============================================================================

interface ViewParams {
  filters?: Record<string, unknown>;
  sorts?: Array<{ columnId: string; direction: 'asc' | 'desc' }>;
}

// ============================================================================
// useBoard - Fetch single board with all details
// ============================================================================

export function useBoard(boardId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.boards.detail(boardId || ''),
    queryFn: async () => {
      if (!boardId) throw new Error('Board ID required');
      const response = await boardsApi.get(boardId);
      return response.data as BoardDetails;
    },
    enabled: !!boardId,
    staleTime: STALE_TIMES.BOARD_DETAILS,
    gcTime: CACHE_TIMES.BOARD_DETAILS,
    // Keep previous data while fetching new data
    placeholderData: (previousData) => previousData,
  });
}

// ============================================================================
// useBoardItems - Fetch items from board details
// ============================================================================

export function useBoardItems(
  boardId: string | undefined,
  _viewParams?: ViewParams
) {
  return useQuery({
    queryKey: queryKeys.boards.items(boardId || ''),
    queryFn: async () => {
      if (!boardId) throw new Error('Board ID required');
      const response = await boardsApi.get(boardId);
      const board = response.data as BoardDetails;
      return board.items || [];
    },
    enabled: !!boardId,
    staleTime: STALE_TIMES.ITEMS,
    gcTime: CACHE_TIMES.ITEMS,
    placeholderData: (previousData) => previousData,
  });
}

// ============================================================================
// useBoardColumns - Fetch columns from board details
// ============================================================================

export function useBoardColumns(boardId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.boards.columns(boardId || ''),
    queryFn: async () => {
      if (!boardId) throw new Error('Board ID required');
      const response = await boardsApi.get(boardId);
      const board = response.data as BoardDetails;
      return board.columns || [];
    },
    enabled: !!boardId,
    staleTime: STALE_TIMES.COLUMNS,
    gcTime: CACHE_TIMES.COLUMNS,
  });
}

// ============================================================================
// useBoardGroups - Fetch groups from board details
// ============================================================================

export function useBoardGroups(boardId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.boards.groups(boardId || ''),
    queryFn: async () => {
      if (!boardId) throw new Error('Board ID required');
      const response = await boardsApi.get(boardId);
      const board = response.data as BoardDetails;
      return board.groups || [];
    },
    enabled: !!boardId,
    staleTime: STALE_TIMES.COLUMNS,
    gcTime: CACHE_TIMES.COLUMNS,
  });
}

// ============================================================================
// MUTATIONS
// ============================================================================

export function useCreateItem(boardId: string) {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (data: {
      name: string;
      groupId: string;
      values?: Array<{ columnId: string; value: Record<string, unknown> }>;
    }) => {
      const response = await boardsApi.createItem({ boardId, ...data });
      return response.data as Item;
    },
    onSuccess: (newItem) => {
      // Optimistically update the cache
      queryClient.setQueryData<BoardDetails>(
        queryKeys.boards.detail(boardId),
        (old) => {
          if (!old) return old;
          return {
            ...old,
            items: [...(old.items || []), newItem],
          };
        }
      );
      
      // Invalidate items queries to refetch
      queryClient.invalidateQueries({ 
        queryKey: queryKeys.boards.items(boardId) 
      });
    },
  });
}

export function useUpdateItem() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ 
      itemId, 
      data 
    }: { 
      itemId: string; 
      data: Partial<Item>;
      boardId: string;
    }) => {
      const response = await boardsApi.updateItem(itemId, data);
      return response.data as Item;
    },
    onMutate: async ({ itemId, data, boardId }) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ 
        queryKey: queryKeys.boards.detail(boardId) 
      });
      
      // Snapshot previous value
      const previousBoard = queryClient.getQueryData<BoardDetails>(
        queryKeys.boards.detail(boardId)
      );
      
      // Optimistically update
      queryClient.setQueryData<BoardDetails>(
        queryKeys.boards.detail(boardId),
        (old) => {
          if (!old) return old;
          return {
            ...old,
            items: old.items?.map((item) =>
              item.id === itemId ? { ...item, ...data } : item
            ),
          };
        }
      );
      
      return { previousBoard, boardId };
    },
    onError: (_err, _variables, context) => {
      // Rollback on error
      if (context?.previousBoard) {
        queryClient.setQueryData(
          queryKeys.boards.detail(context.boardId),
          context.previousBoard
        );
      }
    },
    onSettled: (_data, _error, variables) => {
      // Always refetch after mutation
      queryClient.invalidateQueries({ 
        queryKey: queryKeys.boards.items(variables.boardId) 
      });
    },
  });
}

export function useDeleteItem() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ 
      itemId, 
      boardId 
    }: { 
      itemId: string; 
      boardId: string 
    }) => {
      // Note: deleteItem endpoint needs to be added to boardsApi
      await boardsApi.updateItem(itemId, { name: '[deleted]' });
      return { itemId, boardId };
    },
    onMutate: async ({ itemId, boardId }) => {
      await queryClient.cancelQueries({ 
        queryKey: queryKeys.boards.detail(boardId) 
      });
      
      const previousBoard = queryClient.getQueryData<BoardDetails>(
        queryKeys.boards.detail(boardId)
      );
      
      // Optimistically remove item
      queryClient.setQueryData<BoardDetails>(
        queryKeys.boards.detail(boardId),
        (old) => {
          if (!old) return old;
          return {
            ...old,
            items: old.items?.filter((item) => item.id !== itemId),
          };
        }
      );
      
      return { previousBoard, boardId };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousBoard) {
        queryClient.setQueryData(
          queryKeys.boards.detail(context.boardId),
          context.previousBoard
        );
      }
    },
    onSettled: (_data, _error, variables) => {
      queryClient.invalidateQueries({ 
        queryKey: queryKeys.boards.items(variables.boardId) 
      });
    },
  });
}

// ============================================================================
// useUpdateItemValue - Update a single cell value
// ============================================================================

export function useUpdateItemValue() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({
      itemId,
      columnId,
      value,
      boardId: _boardId,
    }: {
      itemId: string;
      columnId: string;
      value: unknown;
      boardId: string;
    }) => {
      // Note: This would call the item values API endpoint
      // For now, we'll use a placeholder that should be replaced
      // with the actual API call when available
      console.log('Update item value:', { itemId, columnId, value });
      return { itemId, columnId, value };
    },
    onMutate: async ({ itemId, columnId, value, boardId }) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.boards.detail(boardId),
      });
      
      const previousBoard = queryClient.getQueryData<BoardDetails>(
        queryKeys.boards.detail(boardId)
      );
      
      // Optimistically update the cell value
      queryClient.setQueryData<BoardDetails>(
        queryKeys.boards.detail(boardId),
        (old) => {
          if (!old) return old;
          return {
            ...old,
            items: old.items?.map((item) => {
              if (item.id !== itemId) return item;
              
              const existingValueIndex = item.values?.findIndex(
                (v) => v.columnId === columnId
              );
              
              const newValues = [...(item.values || [])];
              if (existingValueIndex !== undefined && existingValueIndex >= 0) {
                newValues[existingValueIndex] = {
                  ...newValues[existingValueIndex],
                  value,
                };
              } else {
                newValues.push({
                  id: `temp-${Date.now()}`,
                  columnId,
                  itemId,
                  value,
                } as any);
              }
              
              return { ...item, values: newValues };
            }),
          };
        }
      );
      
      return { previousBoard, boardId };
    },
    onError: (_err, _variables, context) => {
      if (context?.previousBoard) {
        queryClient.setQueryData(
          queryKeys.boards.detail(context.boardId),
          context.previousBoard
        );
      }
    },
  });
}

export default {
  useBoard,
  useBoardItems,
  useBoardColumns,
  useBoardGroups,
  useCreateItem,
  useUpdateItem,
  useDeleteItem,
  useUpdateItemValue,
};
