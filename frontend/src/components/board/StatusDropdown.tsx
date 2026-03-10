import { useRef, useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Check, Pencil } from 'lucide-react';

// Monday.com style status colors
const STATUS_OPTIONS = [
  { label: 'GREEN', color: '#00c875', textColor: '#fff' },
  { label: 'RED', color: '#e2445c', textColor: '#fff' },
  { label: 'YELLOW', color: '#fdab3d', textColor: '#000' },
  { label: 'BLUE', color: '#0086c0', textColor: '#fff' },
  { label: 'Not yet', color: '#c4c4c4', textColor: '#000' },
  { label: 'Done', color: '#00c875', textColor: '#fff' },
  { label: 'Working on it', color: '#fdab3d', textColor: '#000' },
  { label: 'Stuck', color: '#e2445c', textColor: '#fff' },
  { label: 'Waiting', color: '#9cd326', textColor: '#000' },
];

// Probability options
const PROBABILITY_OPTIONS = [
  { label: '<25%', color: '#fdab3d', textColor: '#000' },
  { label: '25-50%', color: '#ffcb00', textColor: '#000' },
  { label: '50-75%', color: '#cab641', textColor: '#000' },
  { label: '75-100%', color: '#00c875', textColor: '#fff' },
  { label: '100%', color: '#00c875', textColor: '#fff' },
];

interface StatusDropdownProps {
  value: string;
  anchorRect: { top: number; left: number; bottom: number; right: number };
  options?: Array<{ label: string; color: string; textColor?: string }>;
  columnSettings?: { labels?: unknown };
  onSelect: (value: string) => void;
  onClose: () => void;
  onEditLabels?: () => void;
}

export function StatusDropdown({ 
  value, 
  anchorRect,
  options,
  columnSettings,
  onSelect, 
  onClose,
  onEditLabels,
}: StatusDropdownProps) {
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [isReady, setIsReady] = useState(false);
  const [position, setPosition] = useState({ top: anchorRect.bottom + 4, left: anchorRect.left });
  
  // Build options from column settings if available
  // Labels might be stored as an array or as an object with numeric keys
  let labelsArray: Array<{ id?: number | string; name?: string; label?: string; color?: string }> = [];
  if (columnSettings?.labels) {
    if (Array.isArray(columnSettings.labels)) {
      labelsArray = columnSettings.labels as typeof labelsArray;
    } else if (typeof columnSettings.labels === 'object') {
      labelsArray = Object.values(columnSettings.labels as Record<string, unknown>) as typeof labelsArray;
    }
  }

  const settingsOptions = labelsArray
    .map((label) => {
      const resolvedLabel = (label?.name || label?.label || '').toString();
      const resolvedColor = (label?.color || '#c4c4c4').toString();
      return {
        label: resolvedLabel,
        color: resolvedColor,
        textColor: getContrastColor(resolvedColor),
      };
    })
    .filter((opt) => typeof opt.label === 'string' && opt.label.trim().length > 0);

  const displayOptions = settingsOptions.length > 0 ? settingsOptions : (options || STATUS_OPTIONS);

  // Mark as ready after first render to prevent flicker
  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), 10);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!dropdownRef.current) return;
    const updatePosition = () => {
      if (!dropdownRef.current) return;
      const rect = dropdownRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const viewportWidth = window.innerWidth;
      const gap = 6;

      const spaceBelow = viewportHeight - anchorRect.bottom;
      const spaceAbove = anchorRect.top;

      let nextTop = anchorRect.bottom + gap;
      if (spaceBelow < rect.height + gap && spaceAbove >= rect.height + gap) {
        nextTop = Math.max(gap, anchorRect.top - rect.height - gap);
      } else if (spaceBelow < rect.height + gap) {
        nextTop = Math.max(gap, viewportHeight - rect.height - gap);
      }

      let nextLeft = anchorRect.left;
      const maxLeft = viewportWidth - rect.width - gap;
      if (nextLeft > maxLeft) nextLeft = Math.max(gap, maxLeft);
      if (nextLeft < gap) nextLeft = gap;

      setPosition({ top: nextTop, left: nextLeft });
    };

    const frame = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(frame);
  }, [anchorRect, displayOptions.length]);

  // Close on click outside - use setTimeout to avoid immediate close
  const handleClickOutside = useCallback((e: MouseEvent) => {
    if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
      onClose();
    }
  }, [onClose]);

  useEffect(() => {
    // Delay adding listener to prevent immediate close from the same click
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 100);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [handleClickOutside]);

  // Close on escape
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  // Close on scroll (only for parent container scroll, not dropdown scroll)
  useEffect(() => {
    const handleScroll = (e: Event) => {
      // Don't close if scrolling inside the dropdown itself
      if (dropdownRef.current?.contains(e.target as Node)) {
        return;
      }
      onClose();
    };
    window.addEventListener('scroll', handleScroll, true);
    return () => window.removeEventListener('scroll', handleScroll, true);
  }, [onClose]);

  const dropdownContent = (
    <div
      ref={dropdownRef}
      className="fixed z-[9999] bg-white rounded-lg shadow-2xl border border-gray-200 py-2 min-w-[180px] max-h-[300px] overflow-y-auto"
      style={{ 
        top: position.top,
        left: position.left,
        opacity: isReady ? 1 : 0,
        transition: 'opacity 0.1s ease-in-out',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {displayOptions.map((option, index) => {
        const optionLabel = option.label;
        const isSelected = (value || '').toLowerCase() === optionLabel.toLowerCase();
        return (
          <button
            key={index}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(optionLabel);
              onClose();
            }}
            className="w-full px-3 py-2 flex items-center gap-2 hover:bg-gray-50 transition-colors"
          >
            <span
              className="flex-1 px-3 py-1.5 rounded text-sm font-medium text-center"
              style={{
                backgroundColor: option.color,
                color: option.textColor || getContrastColor(option.color),
              }}
            >
              {optionLabel}
            </span>
            {isSelected && (
              <Check className="h-4 w-4 text-blue-500 flex-shrink-0" />
            )}
          </button>
        );
      })}
      
      {/* Edit Labels option */}
      {onEditLabels && (
        <div className="border-t border-gray-100 mt-2 pt-2 px-3 pb-1">
          <button 
            className="w-full text-sm text-gray-600 hover:text-gray-800 hover:bg-gray-50 flex items-center justify-center gap-2 py-2 rounded transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              onEditLabels();
              onClose();
            }}
          >
            <Pencil className="w-4 h-4" /> Edit Labels
          </button>
        </div>
      )}
    </div>
  );

  // Use portal to render outside of virtualized list
  return createPortal(dropdownContent, document.body);
}

// Helper to determine text color based on background
function getContrastColor(hexColor: string): string {
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.substr(0, 2), 16);
  const g = parseInt(hex.substr(2, 2), 16);
  const b = parseInt(hex.substr(4, 2), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? '#000000' : '#ffffff';
}

export { STATUS_OPTIONS, PROBABILITY_OPTIONS };
