// ============================================================================
// BOARD STORE - Zustand store for optimized state management
// ============================================================================
// 
// This store minimizes re-renders by:
// 1. Normalizing data (items indexed by ID)
// 2. Using selectors for granular subscriptions
// 3. Providing stable update functions
// ============================================================================

import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import { Item, Column, ItemValue } from '../services/boards';

// ============================================================================
// TYPES
// ============================================================================

interface Group {
  id: string;
  name: string;
  color: string;
  position: number;
}

interface BoardState {
  // Normalized data
  boardId: string | null;
  groups: Record<string, Group>;
  groupIds: string[];
  items: Record<string, Item>;
  itemIdsByGroup: Record<string, string[]>;
  columns: Record<string, Column>;
  columnIds: string[];
  
  // UI state
  isLoading: boolean;
  selectedItemId: string | null;
  
  // Actions
  setBoardData: (
    boardId: string,
    groups: Group[],
    items: Item[],
    columns: Column[]
  ) => void;
  
  // Item operations (optimized to update only affected data)
  updateItem: (itemId: string, updates: Partial<Item>) => void;
  updateItemValue: (itemId: string, columnId: string, value: unknown) => void;
  addItem: (item: Item) => void;
  removeItem: (itemId: string) => void;
  moveItem: (itemId: string, fromGroupId: string, toGroupId: string, position: number) => void;
  
  // Group operations
  updateGroup: (groupId: string, updates: Partial<Group>) => void;
  addGroup: (group: Group) => void;
  removeGroup: (groupId: string) => void;
  
  // Column operations
  updateColumn: (columnId: string, updates: Partial<Column>) => void;
  addColumn: (column: Column) => void;
  removeColumn: (columnId: string) => void;
  
  // UI actions
  setSelectedItem: (itemId: string | null) => void;
  setLoading: (isLoading: boolean) => void;
  
  // Reset
  reset: () => void;
}

// ============================================================================
// INITIAL STATE
// ============================================================================

const initialState = {
  boardId: null,
  groups: {},
  groupIds: [],
  items: {},
  itemIdsByGroup: {},
  columns: {},
  columnIds: [],
  isLoading: false,
  selectedItemId: null,
};

// ============================================================================
// STORE
// ============================================================================

export const useBoardStore = create<BoardState>()(
  subscribeWithSelector(
    immer((set) => ({
      ...initialState,

      // Set initial board data (normalizes the data)
      setBoardData: (boardId, groups, items, columns) => {
        set((state) => {
          state.boardId = boardId;
          state.isLoading = false;
          
          // Normalize groups
          state.groups = {};
          state.groupIds = [];
          groups.forEach((group) => {
            state.groups[group.id] = group;
            state.groupIds.push(group.id);
          });
          
          // Normalize items and group them
          state.items = {};
          state.itemIdsByGroup = {};
          state.groupIds.forEach((gid: string) => {
            state.itemIdsByGroup[gid] = [];
          });
          
          items.forEach((item) => {
            state.items[item.id] = item;
            if (state.itemIdsByGroup[item.groupId]) {
              state.itemIdsByGroup[item.groupId].push(item.id);
            }
          });
          
          // Normalize columns
          state.columns = {};
          state.columnIds = [];
          columns.forEach((column) => {
            state.columns[column.id] = column;
            state.columnIds.push(column.id);
          });
        });
      },

      // Update a single item (only that item re-renders)
      updateItem: (itemId, updates) => {
        set((state) => {
          if (state.items[itemId]) {
            Object.assign(state.items[itemId], updates);
          }
        });
      },

      // Update a specific cell value
      updateItemValue: (itemId, columnId, value) => {
        set((state) => {
          const item = state.items[itemId];
          if (!item) return;
          
          if (!item.values) {
            item.values = [];
          }
          
          const existingIndex = item.values.findIndex((v: ItemValue) => v.columnId === columnId);
          if (existingIndex >= 0) {
            item.values[existingIndex].value = value;
          } else {
            item.values.push({
              id: `temp-${Date.now()}`,
              columnId,
              itemId,
              value,
            } as ItemValue);
          }
        });
      },

      // Add a new item
      addItem: (item) => {
        set((state) => {
          state.items[item.id] = item;
          if (!state.itemIdsByGroup[item.groupId]) {
            state.itemIdsByGroup[item.groupId] = [];
          }
          state.itemIdsByGroup[item.groupId].push(item.id);
        });
      },

      // Remove an item
      removeItem: (itemId) => {
        set((state) => {
          const item = state.items[itemId];
          if (!item) return;
          
          // Remove from group
          const groupItems = state.itemIdsByGroup[item.groupId];
          if (groupItems) {
            const index = groupItems.indexOf(itemId);
            if (index >= 0) {
              groupItems.splice(index, 1);
            }
          }
          
          // Remove item
          delete state.items[itemId];
        });
      },

      // Move item between groups
      moveItem: (itemId, fromGroupId, toGroupId, position) => {
        set((state) => {
          const item = state.items[itemId];
          if (!item) return;
          
          // Remove from old group
          const fromItems = state.itemIdsByGroup[fromGroupId];
          if (fromItems) {
            const index = fromItems.indexOf(itemId);
            if (index >= 0) {
              fromItems.splice(index, 1);
            }
          }
          
          // Add to new group at position
          if (!state.itemIdsByGroup[toGroupId]) {
            state.itemIdsByGroup[toGroupId] = [];
          }
          state.itemIdsByGroup[toGroupId].splice(position, 0, itemId);
          
          // Update item's groupId
          item.groupId = toGroupId;
        });
      },

      // Group operations
      updateGroup: (groupId, updates) => {
        set((state) => {
          if (state.groups[groupId]) {
            Object.assign(state.groups[groupId], updates);
          }
        });
      },

      addGroup: (group) => {
        set((state) => {
          state.groups[group.id] = group;
          state.groupIds.push(group.id);
          state.itemIdsByGroup[group.id] = [];
        });
      },

      removeGroup: (groupId) => {
        set((state) => {
          delete state.groups[groupId];
          state.groupIds = state.groupIds.filter((id: string) => id !== groupId);
          delete state.itemIdsByGroup[groupId];
        });
      },

      // Column operations
      updateColumn: (columnId, updates) => {
        set((state) => {
          if (state.columns[columnId]) {
            Object.assign(state.columns[columnId], updates);
          }
        });
      },

      addColumn: (column) => {
        set((state) => {
          state.columns[column.id] = column;
          state.columnIds.push(column.id);
        });
      },

      removeColumn: (columnId) => {
        set((state) => {
          delete state.columns[columnId];
          state.columnIds = state.columnIds.filter((id: string) => id !== columnId);
        });
      },

      // UI actions
      setSelectedItem: (itemId) => {
        set((state) => {
          state.selectedItemId = itemId;
        });
      },

      setLoading: (isLoading) => {
        set((state) => {
          state.isLoading = isLoading;
        });
      },

      // Reset store
      reset: () => {
        set(initialState);
      },
    }))
  )
);

// ============================================================================
// SELECTORS - For granular subscriptions
// ============================================================================

// Select a single item (only re-renders when that item changes)
export const useItem = (itemId: string) => 
  useBoardStore((state) => state.items[itemId]);

// Select items for a group
export const useGroupItems = (groupId: string) =>
  useBoardStore((state) => {
    const itemIds = state.itemIdsByGroup[groupId] || [];
    return itemIds.map((id) => state.items[id]).filter(Boolean);
  });

// Select a single group
export const useGroup = (groupId: string) =>
  useBoardStore((state) => state.groups[groupId]);

// Select all groups in order
export const useGroups = () =>
  useBoardStore((state) => 
    state.groupIds.map((id: string) => state.groups[id]).filter(Boolean)
  );

// Select a single column
export const useColumn = (columnId: string) =>
  useBoardStore((state) => state.columns[columnId]);

// Select all columns in order
export const useColumns = () =>
  useBoardStore((state) =>
    state.columnIds.map((id: string) => state.columns[id]).filter(Boolean)
  );

// Select item value for a specific cell
export const useCellValue = (itemId: string, columnId: string) =>
  useBoardStore((state) => {
    const item = state.items[itemId];
    return item?.values?.find((v) => v.columnId === columnId)?.value;
  });

// Select loading state
export const useIsLoading = () => useBoardStore((state) => state.isLoading);

// Select selected item
export const useSelectedItem = () =>
  useBoardStore((state) => 
    state.selectedItemId ? state.items[state.selectedItemId] : null
  );

export default useBoardStore;
