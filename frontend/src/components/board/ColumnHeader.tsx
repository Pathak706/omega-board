import { useState, useRef, useEffect } from 'react';
import { GripVertical, Plus } from 'lucide-react';
import { Column, ColumnType } from '../../hooks/useBoardColumns';
import { ColumnMenu, COLUMN_TYPE_INFO } from './ColumnMenu';

interface ColumnHeaderProps {
  column: Column;
  index: number;
  totalColumns: number;
  isEditing: boolean;
  onStartEdit: () => void;
  onFinishEdit: (newTitle: string) => void;
  onCancelEdit: () => void;
  onChangeType: () => void;
  onOpenSettings: () => void;
  onHide: () => void;
  onDelete: () => void;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onDragStart?: (e: React.DragEvent, columnId: string) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent, targetColumnId: string) => void;
  isDragging?: boolean;
  isDragOver?: boolean;
}

export function ColumnHeader({
  column,
  index,
  totalColumns,
  isEditing,
  onStartEdit,
  onFinishEdit,
  onCancelEdit,
  onChangeType,
  onOpenSettings,
  onHide,
  onDelete,
  onMoveLeft,
  onMoveRight,
  onDragStart,
  onDragOver,
  onDrop,
  isDragging,
  isDragOver,
}: ColumnHeaderProps) {
  const [editValue, setEditValue] = useState(column.title);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  useEffect(() => {
    setEditValue(column.title);
  }, [column.title]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      onFinishEdit(editValue.trim() || column.title);
    } else if (e.key === 'Escape') {
      setEditValue(column.title);
      onCancelEdit();
    }
  };

  const handleBlur = () => {
    onFinishEdit(editValue.trim() || column.title);
  };

  const typeInfo = COLUMN_TYPE_INFO[column.type] || { label: column.type, icon: '?' };
  const effectiveWidth = column.userWidth ?? column.width;

  return (
    <div
      className={`
        flex-shrink-0 px-2 py-2 border-r border-gray-200 bg-gray-50 
        flex items-center gap-1 group cursor-pointer select-none
        ${isDragging ? 'opacity-50' : ''}
        ${isDragOver ? 'bg-blue-50 border-l-2 border-l-blue-400' : ''}
      `}
      style={{ width: effectiveWidth }}
      draggable={!isEditing}
      onDragStart={(e) => onDragStart?.(e, column.id)}
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver?.(e);
      }}
      onDrop={(e) => onDrop?.(e, column.id)}
    >
      {/* Drag Handle */}
      <div className="opacity-0 group-hover:opacity-100 cursor-grab active:cursor-grabbing">
        <GripVertical className="h-3 w-3 text-gray-400" />
      </div>

      {/* Column Title */}
      <div className="flex-1 min-w-0">
        {isEditing ? (
          <input
            ref={inputRef}
            type="text"
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
            className="w-full px-1 py-0.5 text-xs font-semibold border border-blue-400 rounded outline-none"
          />
        ) : (
          <div
            className="flex items-center gap-1"
            onDoubleClick={onStartEdit}
            title={`${column.title} (${typeInfo.label})`}
          >
            <span className="text-xs text-gray-400">{typeInfo.icon}</span>
            <span className="text-xs font-semibold text-gray-600 uppercase tracking-wider truncate">
              {column.title}
            </span>
          </div>
        )}
      </div>

      {/* Column Menu */}
      <ColumnMenu
        column={column}
        onRename={onStartEdit}
        onChangeType={onChangeType}
        onOpenSettings={onOpenSettings}
        onHide={onHide}
        onDelete={onDelete}
        onMoveLeft={onMoveLeft}
        onMoveRight={onMoveRight}
        canMoveLeft={index > 0}
        canMoveRight={index < totalColumns - 1}
      />
    </div>
  );
}

// Add Column Button
interface AddColumnButtonProps {
  onClick: () => void;
}

export function AddColumnButton({ onClick }: AddColumnButtonProps) {
  return (
    <button
      onClick={onClick}
      className="flex-shrink-0 w-10 h-full flex items-center justify-center bg-gray-50 border-r border-gray-200 hover:bg-gray-100 transition-colors"
      title="Add column"
    >
      <Plus className="h-4 w-4 text-gray-400" />
    </button>
  );
}

// Column Type Selector
interface ColumnTypeSelectorProps {
  selectedType: ColumnType;
  onSelect: (type: ColumnType) => void;
  allowedTypes?: ColumnType[];
}

export function ColumnTypeSelector({
  selectedType,
  onSelect,
  allowedTypes,
}: ColumnTypeSelectorProps) {
  const types = allowedTypes || (Object.keys(COLUMN_TYPE_INFO) as ColumnType[]);

  return (
    <div className="grid grid-cols-3 gap-2">
      {types.map((type) => {
        const info = COLUMN_TYPE_INFO[type];
        const isSelected = type === selectedType;

        return (
          <button
            key={type}
            onClick={() => onSelect(type)}
            className={`
              flex items-center gap-2 px-3 py-2 rounded-lg border transition-colors
              ${isSelected
                ? 'border-blue-500 bg-blue-50 text-blue-700'
                : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
              }
            `}
          >
            <span className="text-lg">{info.icon}</span>
            <span className="text-sm">{info.label}</span>
          </button>
        );
      })}
    </div>
  );
}
