import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Search, X, UserPlus, Loader2 } from 'lucide-react';
import { api } from '../../services/api';

interface Person {
  id: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  avatarUrl?: string | null;
  email?: string;
}

interface PeopleCellProps {
  value: unknown;
  itemId: string;
  columnId: string;
  onUpdate?: (itemId: string, columnId: string, value: unknown) => void;
  readOnly?: boolean;
}

export function PeopleCell({ value, itemId, columnId, onUpdate, readOnly = false }: PeopleCellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<Person[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  // Parse the people from value
  const people: Person[] = (() => {
    if (!value) return [];
    const val = value as { people?: Person[]; names?: string[]; text?: string };
    
    // If hydrated with people array
    if (val.people && Array.isArray(val.people)) {
      return val.people;
    }
    
    // Fallback to names array
    if (val.names && Array.isArray(val.names)) {
      return val.names.map((name, idx) => ({
        id: `name-${idx}`,
        name: name,
        firstName: name.split(' ')[0] || name,
        lastName: name.split(' ').slice(1).join(' ') || '',
      }));
    }
    
    // Handle text format (single person as string)
    if (val.text && typeof val.text === 'string') {
      const name = val.text;
      return [{
        id: `text-0`,
        name: name,
        firstName: name.split('-')[0] || name.split(' ')[0] || name,
        lastName: name.split('-').slice(1).join('-') || name.split(' ').slice(1).join(' ') || '',
      }];
    }
    
    return [];
  })();

  // Capture anchor rect when opening
  useEffect(() => {
    if (isOpen && triggerRef.current) {
      setAnchorRect(triggerRef.current.getBoundingClientRect());
    }
  }, [isOpen]);

  // Position dropdown within viewport (flip above when near bottom)
  useEffect(() => {
    if (!isOpen || !anchorRect) return;
    const updatePosition = () => {
      const dropdownEl = dropdownRef.current;
      const dropdownRect = dropdownEl?.getBoundingClientRect();
      const dropdownHeight = dropdownRect?.height ?? 360;
      const dropdownWidth = dropdownRect?.width ?? 288;
      const viewportHeight = window.innerHeight;
      const viewportWidth = window.innerWidth;
      const gap = 6;

      const spaceBelow = viewportHeight - anchorRect.bottom;
      const spaceAbove = anchorRect.top;
      const preferAbove = anchorRect.top > viewportHeight * 0.6;

      let top = anchorRect.bottom + gap;
      if ((preferAbove && spaceAbove >= dropdownHeight + gap) || (spaceBelow < dropdownHeight + gap && spaceAbove >= dropdownHeight + gap)) {
        top = anchorRect.top - dropdownHeight - gap;
      } else if (spaceBelow < dropdownHeight + gap) {
        top = Math.max(gap, viewportHeight - dropdownHeight - gap);
      }

      let left = anchorRect.left;
      const maxLeft = viewportWidth - dropdownWidth - gap;
      if (left > maxLeft) left = Math.max(gap, maxLeft);
      if (left < gap) left = gap;

      setPosition({ top, left });
    };

    const frame = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(frame);
  }, [isOpen, anchorRect, people.length, searchResults.length]);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (triggerRef.current && !triggerRef.current.contains(event.target as Node)) {
        if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
          setIsOpen(false);
        }
      }
    }
    setTimeout(() => document.addEventListener('mousedown', handleClickOutside), 0);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Search users
  const searchUsers = useCallback(async (query: string) => {
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const response = await api.get(`/users/search?q=${encodeURIComponent(query)}`);
      setSearchResults(response.data?.data || []);
    } catch (error) {
      console.error('Search error:', error);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (search) searchUsers(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, searchUsers]);

  const handleAddPerson = (person: Person) => {
    if (!onUpdate) return;
    const currentPeople = [...people];
    // Check if already added
    if (currentPeople.some(p => p.id === person.id)) return;
    
    const newPeople = [...currentPeople, person];
    onUpdate(itemId, columnId, {
      people: newPeople,
      names: newPeople.map(p => p.name || `${p.firstName} ${p.lastName}`.trim()),
    });
    setSearch('');
    setSearchResults([]);
  };

  const handleRemovePerson = (personId: string) => {
    if (!onUpdate) return;
    const newPeople = people.filter(p => p.id !== personId);
    onUpdate(itemId, columnId, {
      people: newPeople,
      names: newPeople.map(p => p.name || `${p.firstName} ${p.lastName}`.trim()),
    });
  };

  const getDisplayName = (person: Person) => {
    return person.name || `${person.firstName || ''} ${person.lastName || ''}`.trim() || 'User';
  };

  // Empty state - show add button
  if (people.length === 0) {
    return (
      <div className="relative" ref={triggerRef}>
        <button
          onClick={(e) => { e.stopPropagation(); if (!readOnly) setIsOpen(!isOpen); }}
          className="w-7 h-7 rounded-full border-2 border-dashed border-gray-300 flex items-center justify-center hover:border-blue-400 hover:bg-blue-50 transition-colors"
          title="Add person"
        >
          <UserPlus className="w-3.5 h-3.5 text-gray-400" />
        </button>
        
        {isOpen && createPortal(
          <div
            ref={dropdownRef}
            className="fixed z-[9999] w-72 bg-white rounded-lg shadow-xl border border-gray-200"
            style={{ top: position.top, left: position.left }}
            onClick={(e) => e.stopPropagation()}
          >
            <PersonPicker 
              search={search}
              setSearch={setSearch}
              searchResults={searchResults}
              isSearching={isSearching}
              onSelect={handleAddPerson}
              onClose={() => setIsOpen(false)}
              embedded
            />
          </div>,
          document.body
        )}
      </div>
    );
  }

  // Show avatars
  return (
    <div className="relative" ref={triggerRef}>
      <div 
        className="flex -space-x-2 cursor-pointer"
        onClick={(e) => { e.stopPropagation(); if (!readOnly) setIsOpen(!isOpen); }}
      >
        {people.slice(0, 3).map((person) => (
          <PersonAvatar key={person.id} person={person} size="sm" />
        ))}
        {people.length > 3 && (
          <div className="w-7 h-7 rounded-full border-2 border-white bg-gray-200 flex items-center justify-center z-10">
            <span className="text-[10px] font-medium text-gray-600">+{people.length - 3}</span>
          </div>
        )}
        {!readOnly && (
          <button className="w-7 h-7 rounded-full border-2 border-white bg-gray-100 flex items-center justify-center hover:bg-blue-100 z-10">
            <UserPlus className="w-3 h-3 text-gray-500" />
          </button>
        )}
      </div>

      {isOpen && createPortal(
        <div
          ref={dropdownRef}
          className="fixed z-[9999] w-72 bg-white rounded-lg shadow-xl border border-gray-200"
          style={{ top: position.top, left: position.left }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Current people */}
          <div className="p-3 border-b border-gray-100">
            <div className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">Assigned</div>
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {people.map((person) => (
                <div key={person.id} className="flex items-center justify-between p-2 rounded-md hover:bg-gray-50">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <PersonAvatar person={person} size="sm" />
                    <span className="text-sm text-gray-700 truncate">{getDisplayName(person)}</span>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleRemovePerson(person.id); }}
                    className="p-1.5 hover:bg-red-100 rounded-full flex-shrink-0"
                  >
                    <X className="w-3.5 h-3.5 text-gray-400 hover:text-red-500" />
                  </button>
                </div>
              ))}
            </div>
          </div>
          
          {/* Search */}
          <PersonPicker 
            search={search}
            setSearch={setSearch}
            searchResults={searchResults.filter(r => !people.some(p => p.id === r.id))}
            isSearching={isSearching}
            onSelect={handleAddPerson}
            onClose={() => setIsOpen(false)}
            embedded
          />
        </div>,
        document.body
      )}
    </div>
  );
}

// Person Avatar Component
function PersonAvatar({ person, size = 'sm' }: { person: Person; size?: 'sm' | 'md' }) {
  const sizeClass = size === 'sm' ? 'w-7 h-7 text-[10px]' : 'w-8 h-8 text-xs';
  const displayName = person.name || `${person.firstName || ''} ${person.lastName || ''}`.trim() || 'User';
  const initials = displayName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

  if (person.avatarUrl) {
    return (
      <img
        src={person.avatarUrl}
        alt={displayName}
        title={displayName}
        className={`${sizeClass} rounded-full border-2 border-white object-cover`}
      />
    );
  }

  // Generate consistent color from name
  const colors = ['bg-blue-500', 'bg-green-500', 'bg-purple-500', 'bg-orange-500', 'bg-pink-500', 'bg-teal-500'];
  const colorIndex = displayName.charCodeAt(0) % colors.length;

  return (
    <div
      title={displayName}
      className={`${sizeClass} rounded-full border-2 border-white ${colors[colorIndex]} flex items-center justify-center`}
    >
      <span className="font-medium text-white">{initials}</span>
    </div>
  );
}

// Person Picker Dropdown
interface PersonPickerProps {
  search: string;
  setSearch: (s: string) => void;
  searchResults: Person[];
  isSearching: boolean;
  onSelect: (person: Person) => void;
  onClose: () => void;
  embedded?: boolean;
}

function PersonPicker({ search, setSearch, searchResults, isSearching, onSelect, embedded }: PersonPickerProps) {
  const containerClass = embedded 
    ? "p-2" 
    : "absolute top-full left-0 mt-1 w-64 bg-white rounded-lg shadow-lg border border-gray-200 z-50 p-2";

  return (
    <div className={containerClass} onClick={e => e.stopPropagation()}>
      <div className="relative">
        <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search people..."
          className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          autoFocus
        />
        {isSearching && (
          <Loader2 className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-blue-500" />
        )}
      </div>
      
      {searchResults.length > 0 && (
        <div className="mt-2 max-h-40 overflow-y-auto">
          {searchResults.map((person) => (
            <button
              key={person.id}
              onClick={() => onSelect(person)}
              className="w-full flex items-center gap-2 p-2 hover:bg-blue-50 rounded-md text-left"
            >
              <PersonAvatar person={person} size="sm" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-gray-900 truncate">
                  {person.name || `${person.firstName} ${person.lastName}`.trim()}
                </div>
                {person.email && (
                  <div className="text-xs text-gray-500 truncate">{person.email}</div>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
      
      {search.length >= 2 && !isSearching && searchResults.length === 0 && (
        <p className="mt-2 text-xs text-gray-500 text-center py-2">No users found</p>
      )}
    </div>
  );
}
