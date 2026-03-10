// ============================================================================
// SAVED VIEWS DROPDOWN COMPONENT
// ============================================================================

import { useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  Plus,
  Check,
  Star,
  Trash2,
  Share2,
  MoreHorizontal,
  Edit2,
} from 'lucide-react';
import { BoardView } from '../../types/filters';

interface SavedViewsDropdownProps {
  views: BoardView[];
  activeView: BoardView | null;
  isLoading: boolean;
  onApplyView: (view: BoardView) => void;
  onSaveView: (name: string, isShared?: boolean) => Promise<BoardView | null>;
  onUpdateView: (viewId: string, updates: Partial<BoardView>) => Promise<BoardView | null>;
  onDeleteView: (viewId: string) => Promise<boolean>;
  onSetDefaultView: (viewId: string) => Promise<boolean>;
  hasUnsavedChanges: boolean;
}

export function SavedViewsDropdown({
  views,
  activeView,
  isLoading: _isLoading,
  onApplyView,
  onSaveView,
  onUpdateView,
  onDeleteView,
  onSetDefaultView,
  hasUnsavedChanges,
}: SavedViewsDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [editingView, setEditingView] = useState<BoardView | null>(null);
  const [menuOpenFor, setMenuOpenFor] = useState<string | null>(null);

  const myViews = views.filter(v => !v.isShared);
  const sharedViews = views.filter(v => v.isShared);

  return (
    <div className="relative">
      {/* Trigger button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1.5 text-sm bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
      >
        <Bookmark className="w-4 h-4 text-gray-500" />
        <span className="max-w-[150px] truncate">
          {activeView ? activeView.name : 'All items'}
        </span>
        {hasUnsavedChanges && activeView && (
          <span className="w-2 h-2 bg-orange-500 rounded-full" title="Unsaved changes" />
        )}
        <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute top-full left-0 mt-1 w-72 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
          {/* Header */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100">
            <span className="text-sm font-medium text-gray-700">Saved Views</span>
            <button
              onClick={() => {
                setShowSaveModal(true);
                setIsOpen(false);
              }}
              className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700"
            >
              <Plus className="w-3 h-3" />
              Save current
            </button>
          </div>

          {/* All items option */}
          <button
            onClick={() => {
              onApplyView({ 
                id: '', 
                boardId: '', 
                ownerId: '', 
                name: 'All items', 
                description: null,
                filters: { groups: [] }, 
                sorts: [], 
                hiddenColumnIds: [],
                isDefault: false, 
                isShared: false,
                createdAt: '',
                updatedAt: '',
              });
              setIsOpen(false);
            }}
            className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-gray-50 ${
              !activeView ? 'bg-blue-50 text-blue-700' : 'text-gray-700'
            }`}
          >
            <span className="flex-1">All items</span>
            {!activeView && <Check className="w-4 h-4" />}
          </button>

          {/* My Views */}
          {myViews.length > 0 && (
            <>
              <div className="px-3 py-1.5 text-xs font-medium text-gray-500 uppercase bg-gray-50">
                My Views
              </div>
              {myViews.map(view => (
                <ViewItem
                  key={view.id}
                  view={view}
                  isActive={activeView?.id === view.id}
                  menuOpenFor={menuOpenFor}
                  setMenuOpenFor={setMenuOpenFor}
                  onApply={() => {
                    onApplyView(view);
                    setIsOpen(false);
                  }}
                  onEdit={() => {
                    setEditingView(view);
                    setMenuOpenFor(null);
                  }}
                  onSetDefault={() => {
                    onSetDefaultView(view.id);
                    setMenuOpenFor(null);
                  }}
                  onDelete={() => {
                    onDeleteView(view.id);
                    setMenuOpenFor(null);
                  }}
                />
              ))}
            </>
          )}

          {/* Shared Views */}
          {sharedViews.length > 0 && (
            <>
              <div className="px-3 py-1.5 text-xs font-medium text-gray-500 uppercase bg-gray-50">
                Shared Views
              </div>
              {sharedViews.map(view => (
                <ViewItem
                  key={view.id}
                  view={view}
                  isActive={activeView?.id === view.id}
                  menuOpenFor={menuOpenFor}
                  setMenuOpenFor={setMenuOpenFor}
                  onApply={() => {
                    onApplyView(view);
                    setIsOpen(false);
                  }}
                  onEdit={() => {
                    setEditingView(view);
                    setMenuOpenFor(null);
                  }}
                  onSetDefault={() => {
                    onSetDefaultView(view.id);
                    setMenuOpenFor(null);
                  }}
                  onDelete={() => {
                    onDeleteView(view.id);
                    setMenuOpenFor(null);
                  }}
                  isShared
                />
              ))}
            </>
          )}

          {/* Empty state */}
          {views.length === 0 && (
            <div className="px-3 py-4 text-center text-sm text-gray-500">
              No saved views yet
            </div>
          )}
        </div>
      )}

      {/* Save View Modal */}
      {showSaveModal && (
        <SaveViewModal
          onClose={() => setShowSaveModal(false)}
          onSave={async (name, isShared) => {
            await onSaveView(name, isShared);
            setShowSaveModal(false);
          }}
        />
      )}

      {/* Edit View Modal */}
      {editingView && (
        <EditViewModal
          view={editingView}
          onClose={() => setEditingView(null)}
          onSave={async (updates) => {
            await onUpdateView(editingView.id, updates);
            setEditingView(null);
          }}
        />
      )}
    </div>
  );
}

// View Item Component
interface ViewItemProps {
  view: BoardView;
  isActive: boolean;
  menuOpenFor: string | null;
  setMenuOpenFor: (id: string | null) => void;
  onApply: () => void;
  onEdit: () => void;
  onSetDefault: () => void;
  onDelete: () => void;
  isShared?: boolean;
}

function ViewItem({
  view,
  isActive,
  menuOpenFor,
  setMenuOpenFor,
  onApply,
  onEdit,
  onSetDefault,
  onDelete,
  isShared,
}: ViewItemProps) {
  return (
    <div
      className={`flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50 ${
        isActive ? 'bg-blue-50' : ''
      }`}
    >
      <button
        onClick={onApply}
        className={`flex-1 text-left truncate ${isActive ? 'text-blue-700 font-medium' : 'text-gray-700'}`}
      >
        {view.name}
      </button>

      {view.isDefault && (
        <Star className="w-3.5 h-3.5 text-yellow-500 fill-yellow-500" />
      )}

      {isShared && (
        <Share2 className="w-3.5 h-3.5 text-gray-400" />
      )}

      {isActive && <Check className="w-4 h-4 text-blue-600" />}

      {/* Menu */}
      <div className="relative">
        <button
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpenFor(menuOpenFor === view.id ? null : view.id);
          }}
          className="p-1 text-gray-400 hover:text-gray-600 rounded"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>

        {menuOpenFor === view.id && (
          <div className="absolute right-0 top-full mt-1 w-40 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              <Edit2 className="w-4 h-4" />
              Edit
            </button>
            {!view.isDefault && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onSetDefault();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                <Star className="w-4 h-4" />
                Set as default
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Save View Modal
interface SaveViewModalProps {
  onClose: () => void;
  onSave: (name: string, isShared: boolean) => Promise<void>;
}

function SaveViewModal({ onClose, onSave }: SaveViewModalProps) {
  const [name, setName] = useState('');
  const [isShared, setIsShared] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) return;
    setIsSaving(true);
    await onSave(name.trim(), isShared);
    setIsSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold mb-4">Save View</h2>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">View Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., My Tasks This Week"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              autoFocus
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isShared}
              onChange={(e) => setIsShared(e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
            />
            <span className="text-sm text-gray-700">Share with team</span>
          </label>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button onClick={onClose} className="px-4 py-2 text-gray-600 hover:text-gray-800">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!name.trim() || isSaving}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : 'Save View'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Edit View Modal
interface EditViewModalProps {
  view: BoardView;
  onClose: () => void;
  onSave: (updates: Partial<BoardView>) => Promise<void>;
}

function EditViewModal({ view, onClose, onSave }: EditViewModalProps) {
  const [name, setName] = useState(view.name);
  const [isShared, setIsShared] = useState(view.isShared);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) return;
    setIsSaving(true);
    await onSave({ name: name.trim(), isShared });
    setIsSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold mb-4">Edit View</h2>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">View Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              autoFocus
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isShared}
              onChange={(e) => setIsShared(e.target.checked)}
              className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
            />
            <span className="text-sm text-gray-700">Share with team</span>
          </label>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button onClick={onClose} className="px-4 py-2 text-gray-600 hover:text-gray-800">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!name.trim() || isSaving}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default SavedViewsDropdown;
