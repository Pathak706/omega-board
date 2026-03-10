// ============================================================================
// FILTER BAR COMPONENT - Monday.com Style
// ============================================================================

import { useState, useRef, useEffect } from 'react';
import {
  Filter,
  X,
  Plus,
  ChevronDown,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
} from 'lucide-react';
import {
  FilterCondition,
  FilterDefinition,
  SortDescriptor,
  ColumnType,
  OPERATORS_BY_TYPE,
  OPERATORS_WITHOUT_VALUE,
  FilterOperator,
} from '../../types/filters';
import { Column, Item } from '../../services/boards';

interface FilterBarProps {
  columns: Column[];
  items?: Item[];
  peopleOptions?: string[];
  filters: FilterDefinition;
  sorts: SortDescriptor[];
  search: string;
  filterCount: number;
  hasActiveFilters: boolean;
  isFetching?: boolean;
  loadingProgress?: number;
  onAddFilterGroup: (logic?: 'AND' | 'OR') => void;
  onRemoveFilterGroup: (groupId: string) => void;
  onSetGroupLogic: (groupId: string, logic: 'AND' | 'OR') => void;
  onAddCondition: (groupId: string, columnId: string, columnType: ColumnType) => void;
  onAddQuickFilter: (columnId: string, columnType: ColumnType, columnSettings?: Record<string, unknown>) => string;
  onUpdateCondition: (groupId: string, conditionId: string, updates: Partial<FilterCondition>) => void;
  onRemoveCondition: (groupId: string, conditionId: string) => void;
  onClearFilters: () => void;
  onToggleSort: (columnId: string) => void;
  onClearSorts: () => void;
  onSetSearch: (search: string) => void;
}

export function FilterBar({
  columns,
  items = [],
  peopleOptions = [],
  filters,
  sorts,
  search,
  filterCount,
  hasActiveFilters,
  isFetching = false,
  loadingProgress = 0,
  onSetGroupLogic,
  onAddQuickFilter,
  onUpdateCondition,
  onRemoveCondition,
  onClearFilters,
  onToggleSort,
  onClearSorts,
  onSetSearch,
}: FilterBarProps) {
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);
  const [showSortDropdown, setShowSortDropdown] = useState(false);
  const [editingCondition, setEditingCondition] = useState<string | null>(null);
  const [cachedPeopleOptions, setCachedPeopleOptions] = useState<string[]>([]);
  const [showProgress, setShowProgress] = useState(false);
  const [displayProgress, setDisplayProgress] = useState(0);
  
  const filterRef = useRef<HTMLDivElement>(null);
  const sortRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (peopleOptions.length > 0) {
      setCachedPeopleOptions(peopleOptions);
      return;
    }

    if (items.length === 0) return;

    const peopleColumnIds = columns
      .filter((column) => (column.type || '').toUpperCase() === 'PEOPLE')
      .map((column) => column.id);

    if (peopleColumnIds.length === 0) return;

    const normalizeName = (raw: string): string => {
      const trimmed = raw.trim();
      if (!trimmed) return '';
      if (trimmed.startsWith('user ')) {
        const parts = trimmed.split(' ');
        return parts.slice(2).join(' ').trim();
      }
      return trimmed;
    };
    const addName = (set: Set<string>, name: string) => {
      const cleaned = normalizeName(name);
      if (cleaned) set.add(cleaned);
    };
    const addNamesFromText = (set: Set<string>, text: string) => {
      text.split(',').forEach((part) => addName(set, part));
    };

    const nextNames = new Set<string>();
    items.forEach((item) => {
      item.values?.forEach((itemValue) => {
        if (!peopleColumnIds.includes(itemValue.columnId)) return;

        if (itemValue.value) {
          const rawValue = itemValue.value;
          let val: { people?: Array<{ name?: string; firstName?: string; lastName?: string }>; names?: string[]; text?: string } | undefined;
          if (typeof rawValue === 'string') {
            try {
              val = JSON.parse(rawValue) as typeof val;
            } catch {
              val = { text: rawValue };
            }
          } else {
            val = rawValue as typeof val;
          }

          if (val?.people && Array.isArray(val.people)) {
            val.people.forEach((person) => {
              const name = person.name || `${person.firstName || ''} ${person.lastName || ''}`.trim();
              if (name) addName(nextNames, name);
            });
          } else if (val?.names && Array.isArray(val.names)) {
            val.names.forEach((name) => addName(nextNames, name));
          } else if (val?.text) {
            addNamesFromText(nextNames, val.text);
          }
        }

        if (itemValue.textValue) {
          addNamesFromText(nextNames, itemValue.textValue);
        }
      });
    });

    if (nextNames.size === 0) return;

    setCachedPeopleOptions((prev) => {
      const merged = new Set(prev);
      nextNames.forEach((name) => merged.add(name));
      const next = Array.from(merged).sort();
      if (next.length === prev.length && next.every((name, index) => name === prev[index])) {
        return prev;
      }
      return next;
    });
  }, [peopleOptions, items, columns]);

  const resolvedPeopleOptions = peopleOptions.length > 0 ? peopleOptions : cachedPeopleOptions;

  useEffect(() => {
    if (isFetching) {
      setShowProgress(true);
      const next = Math.max(10, Math.min(95, loadingProgress));
      setDisplayProgress((prev) => (prev >= 100 ? next : Math.max(prev, next)));
      return;
    }

    if (!showProgress) return;
    setDisplayProgress(100);
    const timer = setTimeout(() => {
      setShowProgress(false);
      setDisplayProgress(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [isFetching, loadingProgress, showProgress]);

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setShowFilterDropdown(false);
      }
      if (sortRef.current && !sortRef.current.contains(event.target as Node)) {
        setShowSortDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Get the first (or only) filter group
  const activeGroup = filters.groups[0];

  // Direct add - create group and condition in one atomic operation
  const handleQuickAddFilter = (column: Column) => {
    // Pass column settings to avoid lookup timing issues on large boards
    const settings = column.settings as Record<string, unknown> | undefined;
    const newConditionId = onAddQuickFilter(column.id, column.type as ColumnType, settings);
    setShowFilterDropdown(false);
    // Open the new filter for editing after a short delay to let state update
    setTimeout(() => {
      setEditingCondition(newConditionId);
    }, 50);
  };

  const getColumnById = (id: string) => columns.find(c => c.id === id);

  const getSortDirection = (columnId: string) => {
    const sort = sorts.find(s => s.columnId === columnId);
    return sort?.direction;
  };

  // Get all conditions from all groups
  const allConditions: { groupId: string; condition: FilterCondition }[] = [];
  filters.groups.forEach(group => {
    group.conditions.forEach(condition => {
      allConditions.push({ groupId: group.id, condition });
    });
  });

  return (
    <div className="bg-white border-b border-gray-200">
      {(showProgress || isFetching) && (
        <div className="h-2 w-full bg-blue-100 overflow-hidden">
          <div
            className="h-full bg-blue-500 transition-[width] duration-200 ease-out"
            style={{ width: `${displayProgress}%` }}
          />
        </div>
      )}
      <div className="px-4 py-2 flex items-center gap-3 flex-wrap">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSetSearch(e.target.value)}
            placeholder="Search..."
            className="w-48 pl-9 pr-3 py-1.5 text-sm border border-gray-200 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-gray-50 focus:bg-white transition-colors"
          />
          {search && (
            <button
              onClick={() => onSetSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-gray-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="h-5 w-px bg-gray-200" />

        {/* Filter Button & Dropdown */}
        <div className="relative" ref={filterRef}>
          <button
            onClick={() => setShowFilterDropdown(!showFilterDropdown)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md transition-all ${
              hasActiveFilters
                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                : 'text-gray-600 hover:bg-gray-100 border border-transparent'
            }`}
          >
            <Filter className="w-4 h-4" />
            <span>Filter</span>
            {filterCount > 0 && (
              <span className="ml-1 px-1.5 py-0.5 text-xs bg-blue-600 text-white rounded-full min-w-[18px] text-center">
                {filterCount}
              </span>
            )}
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showFilterDropdown ? 'rotate-180' : ''}`} />
          </button>

          {/* Filter Dropdown - Column Selector */}
          {showFilterDropdown && (
            <div className="absolute top-full left-0 mt-1 w-72 bg-white rounded-lg shadow-xl border border-gray-200 z-50 overflow-hidden">
              <div className="p-3 border-b border-gray-100 bg-gray-50">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Filter by column</p>
              </div>
              <div className="max-h-80 overflow-y-auto">
                {columns.map(column => (
                  <button
                    key={column.id}
                    onClick={() => handleQuickAddFilter(column)}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left hover:bg-blue-50 transition-colors group"
                  >
                    <span className="w-2 h-2 rounded-full bg-gray-300 group-hover:bg-blue-500 transition-colors" />
                    <span className="flex-1 text-gray-700 group-hover:text-gray-900">{column.title}</span>
                    <span className="text-xs text-gray-400 group-hover:text-gray-500 capitalize">{column.type.toLowerCase()}</span>
                  </button>
                ))}
              </div>
              {columns.length === 0 && (
                <div className="p-4 text-center text-gray-500 text-sm">
                  No columns available
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sort Button & Dropdown */}
        <div className="relative" ref={sortRef}>
          <button
            onClick={() => setShowSortDropdown(!showSortDropdown)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md transition-all ${
              sorts.length > 0
                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                : 'text-gray-600 hover:bg-gray-100 border border-transparent'
            }`}
          >
            <ArrowUpDown className="w-4 h-4" />
            <span>Sort</span>
            {sorts.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 text-xs bg-purple-600 text-white rounded-full min-w-[18px] text-center">
                {sorts.length}
              </span>
            )}
          </button>

          {/* Sort Dropdown */}
          {showSortDropdown && (
            <div className="absolute top-full left-0 mt-1 w-64 bg-white rounded-lg shadow-xl border border-gray-200 z-50 overflow-hidden">
              <div className="p-3 border-b border-gray-100 bg-gray-50">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Sort by column</p>
              </div>
              <div className="max-h-64 overflow-y-auto">
                {columns.map(column => {
                  const direction = getSortDirection(column.id);
                  return (
                    <button
                      key={column.id}
                      onClick={() => onToggleSort(column.id)}
                      className={`w-full flex items-center justify-between px-4 py-2.5 text-sm text-left transition-colors ${
                        direction ? 'bg-purple-50' : 'hover:bg-gray-50'
                      }`}
                    >
                      <span className={direction ? 'text-purple-700 font-medium' : 'text-gray-700'}>{column.title}</span>
                      {direction === 'asc' && <ArrowUp className="w-4 h-4 text-purple-600" />}
                      {direction === 'desc' && <ArrowDown className="w-4 h-4 text-purple-600" />}
                      {!direction && <ArrowUpDown className="w-4 h-4 text-gray-300" />}
                    </button>
                  );
                })}
              </div>
              {sorts.length > 0 && (
                <div className="p-2 border-t border-gray-100">
                  <button
                    onClick={() => {
                      onClearSorts();
                      setShowSortDropdown(false);
                    }}
                    className="w-full py-1.5 text-sm text-red-600 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                  >
                    Clear all sorts
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Clear All */}
        {(hasActiveFilters || sorts.length > 0 || search) && (
          <>
            <div className="h-5 w-px bg-gray-200" />
            <button
              onClick={() => {
                onClearFilters();
                onClearSorts();
                onSetSearch('');
              }}
              className="text-sm text-gray-500 hover:text-red-600 transition-colors"
            >
              Clear all
            </button>
          </>
        )}
      </div>

      {/* Active Filter Pills */}
      {allConditions.length > 0 && (
        <div className="flex items-center gap-2 mt-3 flex-wrap">
          <span className="text-xs text-gray-500 uppercase font-medium">Filters:</span>
          {allConditions.map(({ groupId, condition }, index) => (
            <FilterPill
              key={condition.id}
              condition={condition}
              groupId={groupId}
              column={getColumnById(condition.columnId)}
              items={items}
              peopleOptions={resolvedPeopleOptions}
              isEditing={editingCondition === condition.id}
              onEdit={() => setEditingCondition(condition.id)}
              onClose={() => setEditingCondition(null)}
              onUpdate={(updates) => onUpdateCondition(groupId, condition.id, updates)}
              onRemove={() => onRemoveCondition(groupId, condition.id)}
              showLogic={index > 0}
              logic={activeGroup?.logic || 'AND'}
              onToggleLogic={() => activeGroup && onSetGroupLogic(activeGroup.id, activeGroup.logic === 'AND' ? 'OR' : 'AND')}
            />
          ))}
          <button
            onClick={() => setShowFilterDropdown(true)}
            className="flex items-center gap-1 px-2 py-1 text-xs text-blue-600 hover:bg-blue-50 rounded transition-colors"
          >
            <Plus className="w-3 h-3" />
            Add
          </button>
        </div>
      )}

      {/* Active Sort Pills */}
      {sorts.length > 0 && (
        <div className="flex items-center gap-2 mt-2 flex-wrap">
          <span className="text-xs text-gray-500 uppercase font-medium">Sorting:</span>
          {sorts.map((sort) => {
            const column = getColumnById(sort.columnId);
            return (
              <span
                key={sort.columnId}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-purple-100 text-purple-800 rounded-full"
              >
                {column?.title || 'Unknown'}
                {sort.direction === 'asc' ? (
                  <ArrowUp className="w-3 h-3" />
                ) : (
                  <ArrowDown className="w-3 h-3" />
                )}
                <button
                  onClick={() => onToggleSort(sort.columnId)}
                  className="ml-0.5 p-0.5 hover:bg-purple-200 rounded-full transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Filter Pill Component - Inline editable filter condition
interface FilterPillProps {
  condition: FilterCondition;
  groupId: string;
  column: Column | undefined;
  items: Item[];
  peopleOptions: string[];
  isEditing: boolean;
  onEdit: () => void;
  onClose: () => void;
  onUpdate: (updates: Partial<FilterCondition>) => void;
  onRemove: () => void;
  showLogic: boolean;
  logic: 'AND' | 'OR';
  onToggleLogic: () => void;
}

function FilterPill({
  condition,
  column,
  items,
  peopleOptions,
  isEditing,
  onEdit,
  onClose,
  onUpdate,
  onRemove,
  showLogic,
  logic,
  onToggleLogic,
}: FilterPillProps) {
  const pillRef = useRef<HTMLDivElement>(null);
  const columnType = condition.columnType as ColumnType;
  const operators = OPERATORS_BY_TYPE[columnType] || OPERATORS_BY_TYPE.TEXT;
  const needsValue = !OPERATORS_WITHOUT_VALUE.includes(condition.operator);
  const isPeopleColumn =
    columnType === 'PEOPLE' || column?.type?.toUpperCase() === 'PEOPLE';
  const shouldDeferValue = isPeopleColumn && needsValue;
  const [draftValue, setDraftValue] = useState<FilterCondition['value']>(condition.value);
  
  const operatorLabel = operators.find(op => op.value === condition.operator)?.label || condition.operator;
  const displayValue = condition.operator === 'between'
    ? [condition.value, condition.value2]
        .filter((val) => val !== null && val !== undefined && String(val) !== '')
        .map(String)
        .join(' to ')
    : Array.isArray(condition.value)
      ? condition.value
          .filter((val) => val !== null && val !== undefined && String(val) !== '')
          .map(String)
          .join(', ')
      : condition.value !== null && condition.value !== undefined 
        ? String(condition.value) 
        : '';

  useEffect(() => {
    if (!shouldDeferValue || !isEditing) return;
    setDraftValue(condition.value);
  }, [shouldDeferValue, isEditing, condition.value]);

  const handleUpdate = (updates: Partial<FilterCondition>) => {
    if (shouldDeferValue && Object.prototype.hasOwnProperty.call(updates, 'value')) {
      setDraftValue(updates.value);
      const { value: _value, ...rest } = updates;
      if (Object.keys(rest).length > 0) {
        onUpdate(rest);
      }
      return;
    }
    onUpdate(updates);
  };

  const handleClose = () => {
    if (shouldDeferValue) {
      const nextValue = Array.isArray(draftValue) && draftValue.length === 0
        ? null
        : draftValue ?? null;
      onUpdate({ value: nextValue });
    }
    onClose();
  };

  // Close on outside click
  useEffect(() => {
    if (!isEditing) return;
    function handleClickOutside(event: MouseEvent) {
      if (pillRef.current && !pillRef.current.contains(event.target as Node)) {
        handleClose();
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isEditing, handleClose]);

  const effectiveCondition =
    shouldDeferValue && isEditing ? { ...condition, value: draftValue } : condition;

  return (
    <div className="flex items-center gap-1">
      {showLogic && (
        <button
          onClick={onToggleLogic}
          className="px-1.5 py-0.5 text-[10px] font-semibold text-gray-500 bg-gray-100 hover:bg-gray-200 rounded transition-colors"
        >
          {logic}
        </button>
      )}
      
      <div ref={pillRef} className="relative">
        {!isEditing ? (
          <div
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-blue-100 text-blue-800 rounded-full hover:bg-blue-200 transition-colors group cursor-pointer"
          >
            <span className="font-medium">{column?.title || 'Unknown'}</span>
            <span className="text-blue-600">{operatorLabel}</span>
            {needsValue && displayValue && (
              <span className="font-semibold">"{displayValue}"</span>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onRemove();
              }}
              className="ml-0.5 p-0.5 hover:bg-blue-300 rounded-full transition-colors"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-3 py-2 bg-white border border-blue-300 rounded-lg shadow-lg">
            <span className="text-sm font-medium text-gray-700">{column?.title}</span>
            
            {/* Operator Select */}
            <select
              value={condition.operator}
              onChange={(e) => {
                const nextOperator = e.target.value as FilterOperator;
                onUpdate({
                  operator: nextOperator,
                  ...(nextOperator === 'between' ? { value2: condition.value2 ?? null } : { value2: null }),
                });
              }}
              className="px-2 py-1 text-sm border border-gray-200 rounded focus:ring-2 focus:ring-blue-500 bg-gray-50"
            >
              {operators.map(op => (
                <option key={op.value} value={op.value}>{op.label}</option>
              ))}
            </select>
            
            {/* Value Input */}
            {needsValue && (
              <FilterValueInput
                condition={effectiveCondition}
                column={column}
                items={items}
                peopleOptions={peopleOptions}
                onUpdate={handleUpdate}
              />
            )}
            
            <button
              onClick={handleClose}
              className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Value Input for Filter
interface FilterValueInputProps {
  condition: FilterCondition;
  column: Column | undefined;
  items: Item[];
  peopleOptions?: string[];
  onUpdate: (updates: Partial<FilterCondition>) => void;
}

function FilterValueInput({ condition, column, items, peopleOptions = [], onUpdate }: FilterValueInputProps) {
  const columnType = condition.columnType?.toUpperCase();
  const actualColumnType = column?.type?.toUpperCase();
  const isStatusOrDropdown = columnType === 'STATUS' || columnType === 'DROPDOWN' || 
                              actualColumnType === 'STATUS' || actualColumnType === 'DROPDOWN';
  const parseNumberInput = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  };

  // Parse settings - handle both object and string formats
  const parseSettings = (settings: unknown): Record<string, unknown> | null => {
    if (!settings) return null;
    if (typeof settings === 'string') {
      try {
        return JSON.parse(settings);
      } catch {
        return null;
      }
    }
    if (typeof settings === 'object') {
      return settings as Record<string, unknown>;
    }
    return null;
  };

  // Convert object with numeric keys to array (Monday.com import format)
  const objectToArray = (obj: unknown): unknown[] => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return [];
    const keys = Object.keys(obj).filter(k => /^\d+$/.test(k)).sort((a, b) => Number(a) - Number(b));
    return keys.map(k => (obj as Record<string, unknown>)[k]);
  };

  // Extract labels from settings - handle various data structures
  const getLabels = (settings: Record<string, unknown> | null): { id: string; label: string; color?: string }[] => {
    if (!settings) return [];
    
    // Direct array properties
    if (Array.isArray(settings.labels)) return settings.labels;
    if (Array.isArray(settings.options)) return settings.options;
    if (Array.isArray(settings.statuses)) return settings.statuses;
    
    // Handle Monday.com import format: labels as object with numeric keys {"0": {...}, "1": {...}}
    if (settings.labels && typeof settings.labels === 'object' && !Array.isArray(settings.labels)) {
      const converted = objectToArray(settings.labels);
      if (converted.length > 0) return converted as { id: string; label: string; color?: string }[];
    }
    if (settings.options && typeof settings.options === 'object' && !Array.isArray(settings.options)) {
      const converted = objectToArray(settings.options);
      if (converted.length > 0) return converted as { id: string; label: string; color?: string }[];
    }
    
    return [];
  };

  // Status/Dropdown - show options from column settings with multi-select support
  if (isStatusOrDropdown) {
    // Try column settings first, then fall back to stored condition settings
    const rawSettings = column?.settings || condition.columnSettings;
    const settings = parseSettings(rawSettings);
    const labels = getLabels(settings);
    
    if (labels.length > 0) {
      // Multi-select for dropdown/status columns
      const selectedValues = Array.isArray(condition.value)
        ? condition.value.map((val) => String(val))
        : condition.value
          ? [String(condition.value)]
          : [];
      const selectedSet = new Set(selectedValues);

      return (
        <div className="min-w-[200px] max-h-48 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-sm">
          <div className="p-1">
            {labels.map(label => {
              const checked = selectedSet.has(label.label);
              return (
                <label 
                  key={label.id || label.label} 
                  className={`flex items-center gap-2.5 px-3 py-2 text-sm cursor-pointer rounded-md transition-colors ${
                    checked 
                      ? 'bg-blue-50 text-blue-700' 
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const next = new Set(selectedSet);
                      if (checked) {
                        next.delete(label.label);
                      } else {
                        next.add(label.label);
                      }
                      const nextValues = labels
                        .map(l => l.label)
                        .filter((l) => next.has(l));
                      // Use 'in' operator for multi-select, 'is' for single
                      const newOperator = nextValues.length > 1 ? 'in' : 'is';
                      onUpdate({ 
                        value: nextValues.length > 0 ? nextValues : null,
                        operator: newOperator as any
                      });
                    }}
                    className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="truncate font-medium">{label.label}</span>
                </label>
              );
            })}
          </div>
          {selectedSet.size > 0 && (
            <div className="border-t border-gray-100 px-3 py-2 bg-gray-50 rounded-b-lg">
              <span className="text-xs text-gray-500">{selectedSet.size} selected</span>
            </div>
          )}
        </div>
      );
    }
  }

  // Checkbox
  if (columnType === 'CHECKBOX') {
    return (
      <select
        value={condition.value === true ? 'true' : 'false'}
        onChange={(e) => onUpdate({ value: e.target.value === 'true' })}
        className="px-2 py-1 text-sm border border-gray-200 rounded focus:ring-2 focus:ring-blue-500 bg-gray-50"
      >
        <option value="true">Checked</option>
        <option value="false">Unchecked</option>
      </select>
    );
  }

  // Date
  if (columnType === 'DATE' || columnType === 'TIMELINE') {
    if (condition.operator === 'between') {
      return (
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={String(condition.value || '')}
            onChange={(e) => onUpdate({ value: e.target.value })}
            className="px-2 py-1 text-sm border border-gray-200 rounded focus:ring-2 focus:ring-blue-500 bg-gray-50"
          />
          <span className="text-xs text-gray-500">to</span>
          <input
            type="date"
            value={String(condition.value2 || '')}
            onChange={(e) => onUpdate({ value2: e.target.value })}
            className="px-2 py-1 text-sm border border-gray-200 rounded focus:ring-2 focus:ring-blue-500 bg-gray-50"
          />
        </div>
      );
    }
    return (
      <input
        type="date"
        value={String(condition.value || '')}
        onChange={(e) => onUpdate({ value: e.target.value })}
        className="px-2 py-1 text-sm border border-gray-200 rounded focus:ring-2 focus:ring-blue-500 bg-gray-50"
      />
    );
  }

  // Number
  if (columnType === 'NUMBER' || columnType === 'RATING') {
    if (condition.operator === 'between') {
      return (
        <div className="flex items-center gap-2">
          <input
            type="number"
            value={condition.value === null || condition.value === undefined ? '' : String(condition.value)}
            onChange={(e) => onUpdate({ value: parseNumberInput(e.target.value) })}
            className="px-2 py-1 text-sm border border-gray-200 rounded focus:ring-2 focus:ring-blue-500 bg-gray-50 w-20"
            placeholder="0"
          />
          <span className="text-xs text-gray-500">to</span>
          <input
            type="number"
            value={condition.value2 === null || condition.value2 === undefined ? '' : String(condition.value2)}
            onChange={(e) => onUpdate({ value2: parseNumberInput(e.target.value) })}
            className="px-2 py-1 text-sm border border-gray-200 rounded focus:ring-2 focus:ring-blue-500 bg-gray-50 w-20"
            placeholder="0"
          />
        </div>
      );
    }
    return (
      <input
        type="number"
        value={condition.value === null || condition.value === undefined ? '' : String(condition.value)}
        onChange={(e) => onUpdate({ value: parseNumberInput(e.target.value) })}
        className="px-2 py-1 text-sm border border-gray-200 rounded focus:ring-2 focus:ring-blue-500 bg-gray-50 w-20"
        placeholder="0"
      />
    );
  }

  // PEOPLE column - extract unique names from items or workspace members
  if (columnType === 'PEOPLE' || actualColumnType === 'PEOPLE') {
    const uniqueNames = new Set<string>();
    const normalizeName = (raw: string): string => {
      const trimmed = raw.trim();
      if (!trimmed) return '';
      if (trimmed.startsWith('user ')) {
        const parts = trimmed.split(' ');
        return parts.slice(2).join(' ').trim();
      }
      return trimmed;
    };
    const addName = (name: string) => {
      const cleaned = normalizeName(name);
      if (cleaned) uniqueNames.add(cleaned);
    };
    const addNamesFromText = (text: string) => {
      text.split(',').forEach((part) => addName(part));
    };

    peopleOptions.forEach((name) => addName(name));

    if (peopleOptions.length === 0) {
      items.forEach(item => {
        const itemValue = item.values?.find(v => v.columnId === condition.columnId);
        if (itemValue?.value) {
          const rawValue = itemValue.value;
          let val: { people?: Array<{ name?: string; firstName?: string; lastName?: string }>; names?: string[]; text?: string } | undefined;
          if (typeof rawValue === 'string') {
            try {
              val = JSON.parse(rawValue) as typeof val;
            } catch {
              val = { text: rawValue };
            }
          } else {
            val = rawValue as typeof val;
          }

          if (val?.people && Array.isArray(val.people)) {
            val.people.forEach(p => {
              const name = p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim();
              if (name) addName(name);
            });
          } else if (val?.names && Array.isArray(val.names)) {
            val.names.forEach(n => { if (n) addName(n); });
          } else if (val?.text) {
            addNamesFromText(val.text);
          }
        }
        if (itemValue?.textValue) {
          addNamesFromText(itemValue.textValue);
        }
      });
    }
    
    const sortedNames = Array.from(uniqueNames).sort();
    
    if (sortedNames.length > 0) {
      const selectedValues = Array.isArray(condition.value)
        ? condition.value.map((val) => String(val))
        : condition.value
          ? [String(condition.value)]
          : [];
      const selectedSet = new Set(selectedValues);

      return (
        <div className="min-w-[180px] max-h-40 overflow-y-auto border border-gray-200 rounded bg-gray-50 px-2 py-1">
          {sortedNames.map((name) => {
            const checked = selectedSet.has(name);
            return (
              <label key={name} className="flex items-center gap-2 py-0.5 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    const next = new Set(selectedSet);
                    if (checked) {
                      next.delete(name);
                    } else {
                      next.add(name);
                    }
                    const nextValues = sortedNames.filter((n) => next.has(n));
                    onUpdate({ value: nextValues });
                  }}
                  className="h-3.5 w-3.5"
                />
                <span className="truncate">{name}</span>
              </label>
            );
          })}
        </div>
      );
    }
  }

  // TEXT column - extract unique values from items
  if (columnType === 'TEXT' || actualColumnType === 'TEXT' || !columnType) {
    const uniqueValues = new Set<string>();
    items.forEach(item => {
      const itemValue = item.values?.find(v => v.columnId === condition.columnId);
      if (itemValue?.textValue) {
        uniqueValues.add(itemValue.textValue);
      } else if (itemValue?.value) {
        const val = itemValue.value as { text?: string };
        if (val.text) uniqueValues.add(val.text);
      }
    });
    
    const sortedValues = Array.from(uniqueValues).filter(v => v.trim()).sort();
    
    if (sortedValues.length > 0) {
      return (
        <select
          value={String(condition.value || '')}
          onChange={(e) => onUpdate({ value: e.target.value })}
          className="px-2 py-1 text-sm border border-gray-200 rounded focus:ring-2 focus:ring-blue-500 bg-gray-50 min-w-[150px] max-w-[200px]"
          autoFocus
        >
          <option value="">Select value...</option>
          {sortedValues.map(val => (
            <option key={val} value={val}>{val}</option>
          ))}
        </select>
      );
    }
  }

  // Default text input (fallback)
  return (
    <input
      type="text"
      value={String(condition.value || '')}
      onChange={(e) => onUpdate({ value: e.target.value })}
      className="px-2 py-1 text-sm border border-gray-200 rounded focus:ring-2 focus:ring-blue-500 bg-gray-50 w-32"
      placeholder="Enter value..."
      autoFocus
    />
  );
}

export default FilterBar;
