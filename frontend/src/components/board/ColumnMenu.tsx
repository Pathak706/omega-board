import { useState, useRef, useEffect } from 'react';
import {
  MoreHorizontal,
  Edit3,
  Trash2,
  EyeOff,
  ArrowLeftRight,
  Settings,
  Copy,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { Column, ColumnType } from '../../hooks/useBoardColumns';

interface ColumnMenuProps {
  column: Column;
  onRename: () => void;
  onChangeType: () => void;
  onOpenSettings: () => void;
  onHide: () => void;
  onDelete: () => void;
  onMoveLeft?: () => void;
  onMoveRight?: () => void;
  onDuplicate?: () => void;
  canMoveLeft?: boolean;
  canMoveRight?: boolean;
}

export function ColumnMenu({
  onRename,
  onChangeType,
  onOpenSettings,
  onHide,
  onDelete,
  onMoveLeft,
  onMoveRight,
  onDuplicate,
  canMoveLeft = true,
  canMoveRight = true,
}: ColumnMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleAction = (action: () => void) => {
    action();
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        className="p-1 rounded hover:bg-gray-200 opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <MoreHorizontal className="h-4 w-4 text-gray-500" />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-1 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50">
          <button
            onClick={() => handleAction(onRename)}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
          >
            <Edit3 className="h-4 w-4" />
            Rename column
          </button>

          <button
            onClick={() => handleAction(onChangeType)}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
          >
            <ArrowLeftRight className="h-4 w-4" />
            Change type
          </button>

          <button
            onClick={() => handleAction(onOpenSettings)}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
          >
            <Settings className="h-4 w-4" />
            Column settings
          </button>

          <div className="border-t border-gray-100 my-1" />

          {onMoveLeft && canMoveLeft && (
            <button
              onClick={() => handleAction(onMoveLeft)}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
            >
              <ArrowLeft className="h-4 w-4" />
              Move left
            </button>
          )}

          {onMoveRight && canMoveRight && (
            <button
              onClick={() => handleAction(onMoveRight)}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
            >
              <ArrowRight className="h-4 w-4" />
              Move right
            </button>
          )}

          {onDuplicate && (
            <button
              onClick={() => handleAction(onDuplicate)}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
            >
              <Copy className="h-4 w-4" />
              Duplicate column
            </button>
          )}

          <div className="border-t border-gray-100 my-1" />

          <button
            onClick={() => handleAction(onHide)}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
          >
            <EyeOff className="h-4 w-4" />
            Hide column
          </button>

          <button
            onClick={() => handleAction(onDelete)}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
            Delete column
          </button>
        </div>
      )}
    </div>
  );
}

// Column type icons and labels - exported for use in other components
export const COLUMN_TYPE_INFO: Record<ColumnType, { label: string; icon: string }> = {
  TEXT: { label: 'Text', icon: 'T' },
  LONG_TEXT: { label: 'Long Text', icon: '¶' },
  NUMBER: { label: 'Number', icon: '#' },
  STATUS: { label: 'Status', icon: '●' },
  DATE: { label: 'Date', icon: '📅' },
  TIMELINE: { label: 'Timeline', icon: '━' },
  PEOPLE: { label: 'People', icon: '👤' },
  CHECKBOX: { label: 'Checkbox', icon: '☑' },
  URL: { label: 'Link', icon: '🔗' },
  EMAIL: { label: 'Email', icon: '✉' },
  PHONE: { label: 'Phone', icon: '📞' },
  RATING: { label: 'Rating', icon: '⭐' },
  DROPDOWN: { label: 'Dropdown', icon: '▼' },
  TAGS: { label: 'Tags', icon: '🏷' },
  DEPENDENCY: { label: 'Dependency', icon: '🔀' },
  FILES: { label: 'Files', icon: '📎' },
  TIME_TRACKING: { label: 'Time Tracking', icon: '⏱' },
  PRIORITY: { label: 'Priority', icon: '🔥' },
  CREATION_LOG: { label: 'Creation Log', icon: '📋' },
  LAST_UPDATED: { label: 'Last Updated', icon: '🕐' },
  AUTO_NUMBER: { label: 'Auto Number', icon: '🔢' },
  CONNECT_BOARDS: { label: 'Connect Boards', icon: '🔗' },
};
