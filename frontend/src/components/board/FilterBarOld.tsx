// ============================================================================
// FILTER BAR COMPONENT
// ============================================================================

import { useState, useRef, useEffect } from 'react';
import {
  Filter,
  X,
  Plus,
  ChevronDown,
  Trash2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
} from 'lucide-react';
import {
  FilterCondition,
  FilterGroup,
  FilterDefinition,
  SortDescriptor,
  ColumnType,
  OPERATORS_BY_TYPE,
  OPERATORS_WITHOUT_VALUE,
  FilterOperator,
} from '../../types/filters';
import { Column } from '../../services/boards';

interface FilterBarProps {
  columns: Column[];
  filters: FilterDefinition;
  sorts: SortDescriptor[];
  search: string;
  filterCount: number;
  hasActiveFilters: boolean;
  onAddFilterGroup: (logic?: 'AND' | 'OR') => void;
  onRemoveFilterGroup: (groupId: string) => void;
  onSetGroupLogic: (groupId: string, logic: 'AND' | 'OR') => void;
  onAddCondition: (groupId: string, columnId: string, columnType: ColumnType) => void;
  onUpdateCondition: (groupId: string, conditionId: string, updates: Partial<FilterCondition>) => void;
  onRemoveCondition: (groupId: string, conditionId: string) => void;
  onClearFilters: () => void;
  onToggleSort: (columnId: string) => void;
  onClearSorts: () => void;
  onSetSearch: (search: string) => void;
}

export function FilterBar({
  columns,
  filters,
  sorts,
  search,
  filterCount,
  hasActiveFilters,
  onAddFilterGroup,
  onRemoveFilterGroup,
  onSetGroupLogic,
  onAddCondition,
  onUpdateCondition,
  onRemoveCondition,
  onClearFilters,
  onToggleSort,
  onClearSorts,
  onSetSearch,
}: FilterBarProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showColumnPicker, setShowColumnPicker] = useState<string | null>(null);
  const [showSortPicker, setShowSortPicker] = useState(false);

  const sortPickerRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      // Close sort picker
      if (sortPickerRef.current && !sortPickerRef.current.contains(event.target as Node)) {
        setShowSortPicker(false);
      }
      // Close column pickers
      if (showColumnPicker && !(event.target as Element).closest('[data-column-picker]')) {
        setShowColumnPicker(null);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showColumnPicker]);

  const getColumnById = (id: string) => columns.find(c => c.id === id);
  
  // Safety check - ensure filters has groups array
  const safeFilters = filters?.groups ? filters : { groups: [] };

  const getSortIcon = (columnId: string) => {
    const sort = sorts.find(s => s.columnId === columnId);
    if (!sort) return <ArrowUpDown className="w-4 h-4 text-gray-400" />;
    return sort.direction === 'asc' 
      ? <ArrowUp className="w-4 h-4 text-blue-600" />
      : <ArrowDown className="w-4 h-4 text-blue-600" />;
  };

  return (
    <div className="bg-white border-b border-gray-200">
      {/* Main toolbar */}
      <div className="flex items-center gap-3 px-4 py-2">
        {/* Search */}
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSetSearch(e.target.value)}
            placeholder="Search items..."
            className="w-full pl-9 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        {/* Filter button */}
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className={`flex items-center gap-2 px-3 py-1.5 text-sm rounded-lg border transition-colors ${
            hasActiveFilters
              ? 'bg-blue-50 border-blue-200 text-blue-700'
              : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
          }`}
        >
          <Filter className="w-4 h-4" />
          <span>Filter</span>
          {filterCount > 0 && (
            <span className="px-1.5 py-0.5 text-xs bg-blue-600 text-white rounded-full">
              {filterCount}
            </span>
          )}
          <ChevronDown className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
        </button>

        {/* Sort button */}
        <div className="relative" ref={sortPickerRef}>
          <button
            onClick={() => setShowSortPicker(!showSortPicker)}
            className={`flex items-center gap-2 px-3 py-1.5 text-sm rounded-lg border transition-colors ${
              sorts.length > 0
                ? 'bg-blue-50 border-blue-200 text-blue-700'
                : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <ArrowUpDown className="w-4 h-4" />
            <span>Sort</span>
            {sorts.length > 0 && (
              <span className="px-1.5 py-0.5 text-xs bg-blue-600 text-white rounded-full">
                {sorts.length}
              </span>
            )}
          </button>

          {/* Sort dropdown */}
          {showSortPicker && (
            <div className="absolute top-full left-0 mt-1 w-64 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
              <div className="p-2 border-b border-gray-100">
                <span className="text-xs font-medium text-gray-500 uppercase">Sort by column</span>
              </div>
              <div className="max-h-64 overflow-y-auto">
                {columns.map(column => (
                  <button
                    key={column.id}
                    onClick={() => {
                      onToggleSort(column.id);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 text-sm text-left hover:bg-gray-50"
                  >
                    <span>{column.title}</span>
                    {getSortIcon(column.id)}
                  </button>
                ))}
              </div>
              {sorts.length > 0 && (
                <div className="p-2 border-t border-gray-100">
                  <button
                    onClick={() => {
                      onClearSorts();
                      setShowSortPicker(false);
                    }}
                    className="w-full text-sm text-red-600 hover:text-red-700"
                  >
                    Clear all sorts
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Active sort pills */}
        {sorts.length > 0 && (
          <div className="flex items-center gap-1">
            {sorts.map((sort) => {
              const column = getColumnById(sort.columnId);
              return (
                <span
                  key={sort.columnId}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-blue-100 text-blue-800 rounded-full"
                >
                  {column?.title || 'Unknown'}
                  {sort.direction === 'asc' ? '↑' : '↓'}
                </span>
              );
            })}
          </div>
        )}

        {/* Clear all */}
        {(hasActiveFilters || sorts.length > 0) && (
          <button
            onClick={() => {
              onClearFilters();
              onClearSorts();
            }}
            className="text-sm text-gray-500 hover:text-gray-700"
          >
            Clear all
          </button>
        )}
      </div>

      {/* Expanded filter panel */}
      {isExpanded && (
        <div className="px-4 py-3 bg-gray-50 border-t border-gray-200">
          {/* Filter groups */}
          {safeFilters.groups.map((group, groupIndex) => (
            <FilterGroupComponent
              key={group.id}
              group={group}
              groupIndex={groupIndex}
              columns={columns}
              showColumnPicker={showColumnPicker}
              setShowColumnPicker={setShowColumnPicker}
              onSetGroupLogic={onSetGroupLogic}
              onAddCondition={onAddCondition}
              onUpdateCondition={onUpdateCondition}
              onRemoveCondition={onRemoveCondition}
              onRemoveFilterGroup={onRemoveFilterGroup}
            />
          ))}

          {/* Add filter group */}
          <button
            onClick={() => onAddFilterGroup()}
            className="flex items-center gap-2 px-3 py-2 text-sm text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>{safeFilters.groups.length === 0 ? 'Add filter' : 'Add filter group'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

// Filter Group Component
interface FilterGroupComponentProps {
  group: FilterGroup;
  groupIndex: number;
  columns: Column[];
  showColumnPicker: string | null;
  setShowColumnPicker: (id: string | null) => void;
  onSetGroupLogic: (groupId: string, logic: 'AND' | 'OR') => void;
  onAddCondition: (groupId: string, columnId: string, columnType: ColumnType) => void;
  onUpdateCondition: (groupId: string, conditionId: string, updates: Partial<FilterCondition>) => void;
  onRemoveCondition: (groupId: string, conditionId: string) => void;
  onRemoveFilterGroup: (groupId: string) => void;
}

function FilterGroupComponent({
  group,
  groupIndex,
  columns,
  showColumnPicker,
  setShowColumnPicker,
  onSetGroupLogic,
  onAddCondition,
  onUpdateCondition,
  onRemoveCondition,
  onRemoveFilterGroup,
}: FilterGroupComponentProps) {
  return (
    <div className="mb-3 p-3 bg-white rounded-lg border border-gray-200">
      {/* Group header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          {groupIndex > 0 && (
            <span className="text-xs text-gray-500 uppercase font-medium">AND</span>
          )}
          <span className="text-sm font-medium text-gray-700">
            {group.conditions.length === 0 ? 'New filter group' : `${group.conditions.length} condition${group.conditions.length !== 1 ? 's' : ''}`}
          </span>
        </div>
        <button
          onClick={() => onRemoveFilterGroup(group.id)}
          className="p-1 text-gray-400 hover:text-red-600 rounded"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Conditions */}
      {group.conditions.map((condition, condIndex) => (
        <ConditionRow
          key={condition.id}
          condition={condition}
          condIndex={condIndex}
          groupId={group.id}
          groupLogic={group.logic}
          columns={columns}
          onSetGroupLogic={onSetGroupLogic}
          onUpdateCondition={onUpdateCondition}
          onRemoveCondition={onRemoveCondition}
        />
      ))}

      {/* Add condition */}
      <div className="relative">
        <button
          onClick={() => setShowColumnPicker(showColumnPicker === group.id ? null : group.id)}
          className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700"
        >
          <Plus className="w-4 h-4" />
          <span>Add condition</span>
        </button>

        {showColumnPicker === group.id && (
          <div className="absolute top-full left-0 mt-1 w-56 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
            <div className="p-2 border-b border-gray-100">
              <span className="text-xs font-medium text-gray-500 uppercase">Select column</span>
            </div>
            <div className="max-h-64 overflow-y-auto">
              {columns.map(column => (
                <button
                  key={column.id}
                  onClick={() => {
                    onAddCondition(group.id, column.id, column.type as ColumnType);
                    setShowColumnPicker(null);
                  }}
                  className="w-full px-3 py-2 text-sm text-left hover:bg-gray-50"
                >
                  {column.title}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Condition Row Component
interface ConditionRowProps {
  condition: FilterCondition;
  condIndex: number;
  groupId: string;
  groupLogic: 'AND' | 'OR';
  columns: Column[];
  onSetGroupLogic: (groupId: string, logic: 'AND' | 'OR') => void;
  onUpdateCondition: (groupId: string, conditionId: string, updates: Partial<FilterCondition>) => void;
  onRemoveCondition: (groupId: string, conditionId: string) => void;
}

function ConditionRow({
  condition,
  condIndex,
  groupId,
  groupLogic,
  columns,
  onSetGroupLogic,
  onUpdateCondition,
  onRemoveCondition,
}: ConditionRowProps) {
  const column = columns.find(c => c.id === condition.columnId);
  // Safely get operators, fallback to TEXT if column type is unknown
  const columnType = condition.columnType as ColumnType;
  const operators = (columnType && OPERATORS_BY_TYPE[columnType]) ? OPERATORS_BY_TYPE[columnType] : OPERATORS_BY_TYPE.TEXT;
  const needsValue = !OPERATORS_WITHOUT_VALUE.includes(condition.operator);
  const needsSecondValue = condition.operator === 'between';

  return (
    <div className="flex items-center gap-2 mb-2">
      {/* Logic toggle (AND/OR) */}
      {condIndex > 0 && (
        <button
          onClick={() => onSetGroupLogic(groupId, groupLogic === 'AND' ? 'OR' : 'AND')}
          className="px-2 py-1 text-xs font-medium bg-gray-100 hover:bg-gray-200 rounded"
        >
          {groupLogic}
        </button>
      )}
      {condIndex === 0 && <div className="w-10" />}

      {/* Column name */}
      <span className="text-sm text-gray-700 min-w-[100px]">{column?.title || 'Unknown'}</span>

      {/* Operator select */}
      <select
        value={condition.operator}
        onChange={(e) =>
          onUpdateCondition(groupId, condition.id, {
            operator: e.target.value as FilterOperator,
          })
        }
        className="px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
      >
        {operators.map(op => (
          <option key={op.value} value={op.value}>
            {op.label}
          </option>
        ))}
      </select>

      {/* Value input */}
      {needsValue && (
        <ValueInput
          condition={condition}
          column={column}
          groupId={groupId}
          onUpdateCondition={onUpdateCondition}
        />
      )}

      {/* Second value for "between" */}
      {needsSecondValue && (
        <>
          <span className="text-sm text-gray-500">and</span>
          <input
            type={condition.columnType === 'DATE' ? 'date' : 'text'}
            value={String(condition.value2 || '')}
            onChange={(e) =>
              onUpdateCondition(groupId, condition.id, {
                value2: condition.columnType === 'NUMBER' ? Number(e.target.value) : e.target.value,
              })
            }
            className="px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 w-32"
          />
        </>
      )}

      {/* Remove button */}
      <button
        onClick={() => onRemoveCondition(groupId, condition.id)}
        className="p-1 text-gray-400 hover:text-red-600 rounded"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

// Value Input Component
interface ValueInputProps {
  condition: FilterCondition;
  column: Column | undefined;
  groupId: string;
  onUpdateCondition: (groupId: string, conditionId: string, updates: Partial<FilterCondition>) => void;
}

function ValueInput({ condition, column, groupId, onUpdateCondition }: ValueInputProps) {
  const { columnType } = condition;

  // Status/Dropdown - show options from column settings
  if ((columnType === 'STATUS' || columnType === 'DROPDOWN') && column?.settings) {
    const settings = column.settings as Record<string, unknown>;
    // Handle different settings structures - labels could be an array or nested
    let labels: { id: string; label: string; color?: string }[] = [];
    if (Array.isArray(settings.labels)) {
      labels = settings.labels;
    } else if (Array.isArray(settings.options)) {
      labels = settings.options;
    } else if (settings.statuses && Array.isArray(settings.statuses)) {
      labels = settings.statuses as { id: string; label: string; color?: string }[];
    }
    
    // If we have labels, show dropdown
    if (labels.length > 0) {
      return (
        <select
          value={String(condition.value || '')}
          onChange={(e) =>
            onUpdateCondition(groupId, condition.id, { value: e.target.value })
          }
          className="px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 min-w-[120px]"
        >
          <option value="">Select...</option>
          {labels.map((label) => (
            <option key={label.id || label.label} value={label.label}>
              {label.label}
            </option>
          ))}
        </select>
      );
    }
    
    // Fallback to text input if no labels found
    return (
      <input
        type="text"
        value={String(condition.value || '')}
        onChange={(e) =>
          onUpdateCondition(groupId, condition.id, { value: e.target.value })
        }
        className="px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 w-40"
        placeholder="Enter value..."
      />
    );
  }

  // Checkbox
  if (columnType === 'CHECKBOX') {
    return (
      <select
        value={condition.value === true ? 'true' : 'false'}
        onChange={(e) =>
          onUpdateCondition(groupId, condition.id, { value: e.target.value === 'true' })
        }
        className="px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
      >
        <option value="true">Checked</option>
        <option value="false">Unchecked</option>
      </select>
    );
  }

  // Date
  if (columnType === 'DATE' || columnType === 'TIMELINE') {
    return (
      <input
        type="date"
        value={String(condition.value || '')}
        onChange={(e) =>
          onUpdateCondition(groupId, condition.id, { value: e.target.value })
        }
        className="px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
      />
    );
  }

  // Number/Rating
  if (columnType === 'NUMBER' || columnType === 'RATING') {
    return (
      <input
        type="number"
        value={String(condition.value || '')}
        onChange={(e) =>
          onUpdateCondition(groupId, condition.id, { value: Number(e.target.value) })
        }
        className="px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 w-24"
        placeholder="0"
      />
    );
  }

  // Default text input
  return (
    <input
      type="text"
      value={String(condition.value || '')}
      onChange={(e) =>
        onUpdateCondition(groupId, condition.id, { value: e.target.value })
      }
      className="px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 w-40"
      placeholder="Enter value..."
    />
  );
}

export default FilterBar;
