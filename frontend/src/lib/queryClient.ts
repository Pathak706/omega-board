// ============================================================================
// REACT QUERY CLIENT CONFIGURATION
// ============================================================================
//
// Optimized caching strategy for a Monday-like board application:
// - Boards: Longer cache (don't change often)
// - Items: Shorter cache (change frequently)
// - Comments: Medium cache with background refetch
// ============================================================================

import { QueryClient } from '@tanstack/react-query';

// ============================================================================
// CACHE TIME CONSTANTS
// ============================================================================

export const CACHE_TIMES = {
  // How long data stays in cache after component unmounts
  BOARDS: 1000 * 60 * 30,        // 30 minutes
  BOARD_DETAILS: 1000 * 60 * 10, // 10 minutes
  ITEMS: 1000 * 60 * 5,          // 5 minutes
  COLUMNS: 1000 * 60 * 15,       // 15 minutes
  COMMENTS: 1000 * 60 * 5,       // 5 minutes
  VIEWS: 1000 * 60 * 10,         // 10 minutes
  SEARCH: 1000 * 60 * 2,         // 2 minutes
  USER: 1000 * 60 * 60,          // 1 hour
};

export const STALE_TIMES = {
  // How long before data is considered stale (triggers background refetch)
  BOARDS: 1000 * 60 * 5,         // 5 minutes
  BOARD_DETAILS: 1000 * 30,      // 30 seconds
  ITEMS: 1000 * 10,              // 10 seconds (items change frequently)
  COLUMNS: 1000 * 60 * 5,        // 5 minutes
  COMMENTS: 1000 * 30,           // 30 seconds
  VIEWS: 1000 * 60 * 2,          // 2 minutes
  SEARCH: 0,                     // Always fresh
  USER: 1000 * 60 * 10,          // 10 minutes
};

// ============================================================================
// QUERY KEY FACTORY
// ============================================================================
// 
// Hierarchical key structure for efficient cache invalidation:
// - Invalidate ['boards'] → clears all board-related queries
// - Invalidate ['boards', boardId] → clears specific board and its children
// ============================================================================

export const queryKeys = {
  // Workspaces
  workspaces: {
    all: ['workspaces'] as const,
    detail: (id: string) => ['workspaces', id] as const,
    boards: (id: string) => ['workspaces', id, 'boards'] as const,
  },

  // Boards
  boards: {
    all: ['boards'] as const,
    lists: () => [...queryKeys.boards.all, 'list'] as const,
    detail: (boardId: string) => ['boards', boardId] as const,
    
    // Board sub-resources
    items: (boardId: string, params?: Record<string, unknown>) => 
      params 
        ? ['boards', boardId, 'items', params] as const
        : ['boards', boardId, 'items'] as const,
    
    columns: (boardId: string) => ['boards', boardId, 'columns'] as const,
    groups: (boardId: string) => ['boards', boardId, 'groups'] as const,
    views: (boardId: string) => ['boards', boardId, 'views'] as const,
  },

  // Items
  items: {
    all: ['items'] as const,
    detail: (itemId: string) => ['items', itemId] as const,
    comments: (itemId: string, params?: { cursor?: string }) =>
      params
        ? ['items', itemId, 'comments', params] as const
        : ['items', itemId, 'comments'] as const,
    subitems: (itemId: string) => ['items', itemId, 'subitems'] as const,
  },

  // Comments
  comments: {
    all: ['comments'] as const,
    detail: (commentId: string) => ['comments', commentId] as const,
    replies: (commentId: string) => ['comments', commentId, 'replies'] as const,
  },

  // Search
  search: {
    all: ['search'] as const,
    query: (query: string, workspaceId?: string) => 
      ['search', { query, workspaceId }] as const,
  },

  // User
  user: {
    current: ['user', 'current'] as const,
    profile: (userId: string) => ['user', userId] as const,
  },
};

// ============================================================================
// QUERY CLIENT INSTANCE
// ============================================================================

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Default stale time - data becomes stale after 30 seconds
      staleTime: 1000 * 30,
      
      // Default cache time - keep in cache for 5 minutes after unmount
      gcTime: 1000 * 60 * 5,
      
      // Retry failed requests 3 times with exponential backoff
      retry: 3,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
      
      // Refetch on window focus (good for collaborative apps)
      refetchOnWindowFocus: true,
      
      // Don't refetch on mount if data is fresh
      refetchOnMount: true,
      
      // Refetch on reconnect
      refetchOnReconnect: true,
    },
    mutations: {
      // Retry mutations once on failure
      retry: 1,
    },
  },
});

// ============================================================================
// CACHE INVALIDATION HELPERS
// ============================================================================

export const invalidateBoard = (boardId: string) => {
  queryClient.invalidateQueries({ queryKey: queryKeys.boards.detail(boardId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.boards.items(boardId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.boards.columns(boardId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.boards.groups(boardId) });
};

export const invalidateItem = (itemId: string) => {
  queryClient.invalidateQueries({ queryKey: queryKeys.items.detail(itemId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.items.comments(itemId) });
};

export const invalidateComments = (itemId: string) => {
  queryClient.invalidateQueries({ queryKey: queryKeys.items.comments(itemId) });
};

export const invalidateSearch = () => {
  queryClient.invalidateQueries({ queryKey: queryKeys.search.all });
};

export default queryClient;
