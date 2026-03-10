import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, X } from 'lucide-react';
import { isValid } from 'date-fns';

interface DateCellProps {
  value: string | null | undefined;
  itemId: string;
  columnId: string;
  onUpdate?: (itemId: string, columnId: string, value: unknown) => void;
  readOnly?: boolean;
}

const parseDateInput = (input: string): Date | null => {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const dmyMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    const date = new Date(year, month - 1, day);
    return isValid(date) ? date : null;
  }

  const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const date = new Date(year, month - 1, day);
    return isValid(date) ? date : null;
  }

  const isoPrefixMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T\s].*$/);
  if (isoPrefixMatch) {
    const year = Number(isoPrefixMatch[1]);
    const month = Number(isoPrefixMatch[2]);
    const day = Number(isoPrefixMatch[3]);
    const date = new Date(year, month - 1, day);
    return isValid(date) ? date : null;
  }

  const parsed = new Date(trimmed);
  return isValid(parsed) ? parsed : null;
};

const dateDisplayFormatter = new Intl.DateTimeFormat(undefined, {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const formatDateForStorage = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDateForDisplay = (date: Date): string => dateDisplayFormatter.format(date);
const DATE_PICKER_WIDTH = 280;
const DATE_PICKER_HEIGHT = 320;
const DATE_PICKER_GAP = 6;

export function DateCell({ value, itemId, columnId, onUpdate, readOnly = false }: DateCellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  // Parse the initial value
  useEffect(() => {
    if (value) {
      const parsed = parseDateInput(value);
      setSelectedDate(parsed);
    } else {
      setSelectedDate(null);
    }
  }, [value]);

  // Position the picker
  useEffect(() => {
    if (isOpen && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const viewportWidth = window.innerWidth;
      const scrollY = window.scrollY || 0;
      const scrollX = window.scrollX || 0;
      const viewportTop = scrollY;
      const viewportBottom = scrollY + viewportHeight;
      const viewportRight = scrollX + viewportWidth;
      const anchorTop = rect.top + scrollY;
      const anchorBottom = rect.bottom + scrollY;

      const spaceBelow = viewportBottom - anchorBottom;
      const spaceAbove = anchorTop - viewportTop;

      let top = anchorBottom + DATE_PICKER_GAP;
      if (spaceBelow < DATE_PICKER_HEIGHT + DATE_PICKER_GAP && spaceAbove >= DATE_PICKER_HEIGHT + DATE_PICKER_GAP) {
        top = anchorTop - DATE_PICKER_HEIGHT - DATE_PICKER_GAP;
      } else if (spaceBelow < DATE_PICKER_HEIGHT + DATE_PICKER_GAP) {
        top = Math.max(viewportTop + DATE_PICKER_GAP, viewportBottom - DATE_PICKER_HEIGHT - DATE_PICKER_GAP);
      }

      let left = rect.left + scrollX;
      const maxLeft = viewportRight - DATE_PICKER_WIDTH - DATE_PICKER_GAP;
      if (left > maxLeft) left = Math.max(scrollX + DATE_PICKER_GAP, maxLeft);
      if (left < scrollX + DATE_PICKER_GAP) left = scrollX + DATE_PICKER_GAP;

      setPosition({
        top,
        left,
      });
    }
  }, [isOpen]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
        const picker = document.getElementById('date-picker-portal');
        if (picker && !picker.contains(e.target as Node)) {
          setIsOpen(false);
        }
      }
    };
    setTimeout(() => document.addEventListener('mousedown', handleClick), 0);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [isOpen]);

  const handleDateSelect = (date: Date) => {
    setSelectedDate(date);
    if (onUpdate) {
      onUpdate(itemId, columnId, { date: formatDateForStorage(date) });
    }
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedDate(null);
    if (onUpdate) {
      onUpdate(itemId, columnId, { date: null });
    }
  };

  const displayValue = selectedDate ? formatDateForDisplay(selectedDate) : '-';

  return (
    <>
      <div
        ref={triggerRef}
        onClick={(e) => {
          e.stopPropagation();
          if (!readOnly) setIsOpen(!isOpen);
        }}
        className={`flex items-center gap-1 px-2 py-1 rounded cursor-pointer hover:bg-gray-100 min-h-[28px] ${
          readOnly ? 'cursor-default' : ''
        }`}
      >
        <Calendar className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
        <span className={`text-sm font-semibold truncate ${selectedDate ? 'text-gray-700' : 'text-gray-500'}`}>
          {displayValue}
        </span>
        {selectedDate && !readOnly && (
          <button
            onClick={handleClear}
            className="ml-auto p-0.5 hover:bg-gray-200 rounded"
          >
            <X className="w-3 h-3 text-gray-400" />
          </button>
        )}
      </div>

      {isOpen && createPortal(
        <DatePicker
          selectedDate={selectedDate}
          onSelect={handleDateSelect}
          onClose={() => setIsOpen(false)}
          position={position}
        />,
        document.body
      )}
    </>
  );
}

interface DatePickerProps {
  selectedDate: Date | null;
  onSelect: (date: Date) => void;
  onClose: () => void;
  position: { top: number; left: number };
}

function DatePicker({ selectedDate, onSelect, onClose, position }: DatePickerProps) {
  const [viewDate, setViewDate] = useState(selectedDate || new Date());
  
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfMonth = new Date(year, month, 1).getDay();
  
  const days = [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    days.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
    days.push(i);
  }

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const prevMonth = () => {
    setViewDate(new Date(year, month - 1, 1));
  };

  const nextMonth = () => {
    setViewDate(new Date(year, month + 1, 1));
  };

  const isSelected = (day: number) => {
    if (!selectedDate || !day) return false;
    return (
      selectedDate.getDate() === day &&
      selectedDate.getMonth() === month &&
      selectedDate.getFullYear() === year
    );
  };

  const isToday = (day: number) => {
    if (!day) return false;
    const today = new Date();
    return (
      today.getDate() === day &&
      today.getMonth() === month &&
      today.getFullYear() === year
    );
  };

  return (
    <div
      id="date-picker-portal"
      className="fixed z-[9999] bg-white rounded-lg shadow-lg border border-gray-200 p-3 w-[280px]"
      style={{ top: position.top, left: position.left }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={prevMonth}
          className="p-1 hover:bg-gray-100 rounded"
        >
          <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <span className="font-medium text-gray-800">
          {monthNames[month]} {year}
        </span>
        <button
          onClick={nextMonth}
          className="p-1 hover:bg-gray-100 rounded"
        >
          <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      {/* Day names */}
      <div className="grid grid-cols-7 gap-1 mb-1">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => (
          <div key={day} className="text-center text-xs font-medium text-gray-500 py-1">
            {day}
          </div>
        ))}
      </div>

      {/* Days grid */}
      <div className="grid grid-cols-7 gap-1">
        {days.map((day, index) => (
          <button
            key={index}
            onClick={() => day && onSelect(new Date(year, month, day))}
            disabled={!day}
            className={`
              h-8 w-8 text-sm rounded-full flex items-center justify-center
              ${!day ? 'invisible' : 'hover:bg-blue-100'}
              ${isSelected(day!) ? 'bg-blue-500 text-white hover:bg-blue-600' : ''}
              ${isToday(day!) && !isSelected(day!) ? 'border border-blue-500 text-blue-500' : ''}
              ${day && !isSelected(day!) && !isToday(day!) ? 'text-gray-700' : ''}
            `}
          >
            {day}
          </button>
        ))}
      </div>

      {/* Quick actions */}
      <div className="flex gap-2 mt-3 pt-3 border-t border-gray-100">
        <button
          onClick={() => onSelect(new Date())}
          className="flex-1 text-xs py-1.5 px-2 bg-gray-100 hover:bg-gray-200 rounded text-gray-700"
        >
          Today
        </button>
        <button
          onClick={onClose}
          className="flex-1 text-xs py-1.5 px-2 bg-gray-100 hover:bg-gray-200 rounded text-gray-700"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
