import { useState } from 'react';
import { X, MessageSquare, Tag, ListTree, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { Item, ItemGroup } from '../../services/boards';
import { ItemComments } from './ItemComments';

interface ItemDetailModalProps {
  item: Item;
  groups: ItemGroup[];
  currentUserId?: string;
  userRole?: 'OWNER' | 'ADMIN' | 'EDITOR' | 'MEMBER' | 'VIEWER';
  onClose: () => void;
  onUpdateItem: (id: string, data: { name?: string; groupId?: string }) => Promise<void>;
  onDeleteItem?: (id: string) => Promise<void>;
  onCommentCountChange?: (itemId: string, count: number) => void;
}

export function ItemDetailModal({
  item,
  groups,
  currentUserId,
  userRole,
  onClose,
  onUpdateItem,
  onDeleteItem,
  onCommentCountChange,
}: ItemDetailModalProps) {
  const [editingName, setEditingName] = useState(item.name);
  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(item.groupId);
  const [isSaving, setIsSaving] = useState(false);
  const [showGroupDropdown, setShowGroupDropdown] = useState(false);

  const handleSaveName = async () => {
    if (editingName !== item.name && editingName.trim()) {
      setIsSaving(true);
      try {
        await onUpdateItem(item.id, { name: editingName.trim() });
      } finally {
        setIsSaving(false);
      }
    }
  };

  const handleChangeGroup = async (groupId: string) => {
    if (groupId !== item.groupId) {
      setSelectedGroup(groupId);
      setShowGroupDropdown(false);
      setIsSaving(true);
      try {
        await onUpdateItem(item.id, { groupId });
      } finally {
        setIsSaving(false);
      }
    }
  };

  const currentGroup = groups.find(g => g.id === selectedGroup);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div 
        className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-gray-900">Task Details</h2>
            {isSaving && (
              <span className="text-xs text-gray-400">Saving...</span>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-gray-100"
          >
            <X className="h-5 w-5 text-gray-500" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Title */}
          <div className="mb-6">
            <label className="text-xs font-medium text-gray-500 uppercase tracking-wider block mb-2">
              Title
            </label>
            <input
              type="text"
              className="w-full text-xl font-semibold text-gray-900 border border-transparent hover:border-gray-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500 rounded-lg px-3 py-2 outline-none transition-colors"
              value={editingName}
              onChange={(e) => setEditingName(e.target.value)}
              onBlur={handleSaveName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
            />
          </div>

          {/* Status/Group */}
          <div className="mb-6">
            <label className="text-xs font-medium text-gray-500 uppercase tracking-wider flex items-center gap-1 mb-2">
              <Tag className="h-3 w-3" /> Status / Group
            </label>
            <div className="relative">
              <button
                onClick={() => setShowGroupDropdown(!showGroupDropdown)}
                className="flex items-center gap-2 px-3 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
              >
                <div
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: currentGroup?.color || '#6366f1' }}
                />
                <span className="text-gray-900">{currentGroup?.name || 'Select group'}</span>
              </button>
              
              {showGroupDropdown && (
                <div className="absolute top-full left-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-10 min-w-[200px]">
                  {groups.map((group) => (
                    <button
                      key={group.id}
                      onClick={() => handleChangeGroup(group.id)}
                      className="w-full flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-left"
                    >
                      <div
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: group.color || '#6366f1' }}
                      />
                      <span className="text-gray-900">{group.name}</span>
                      {group.id === selectedGroup && (
                        <span className="ml-auto text-blue-600">✓</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Subitems Section */}
          <div className="mb-6">
            <label className="text-xs font-medium text-gray-500 uppercase tracking-wider flex items-center gap-1 mb-2">
              <ListTree className="h-3 w-3" /> Subitems ({item.subitems?.length || 0})
            </label>
            <div className="border border-gray-200 rounded-lg">
              {item.subitems && item.subitems.length > 0 ? (
                <div className="divide-y divide-gray-100">
                  {item.subitems.map((subitem) => (
                    <div key={subitem.id} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50">
                      <ChevronRight className="h-4 w-4 text-gray-400 flex-shrink-0" />
                      <span className="text-sm text-gray-700">{subitem.name}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-gray-400 text-sm text-center">
                  No subitems
                </div>
              )}
            </div>
          </div>

          {/* Comments Section */}
          <div className="mb-6">
            <label className="text-xs font-medium text-gray-500 uppercase tracking-wider flex items-center gap-1 mb-2">
              <MessageSquare className="h-3 w-3" /> Updates
            </label>
            <div className="border border-gray-200 rounded-lg max-h-[400px] overflow-y-auto">
              <ItemComments
                itemId={item.id}
                currentUserId={currentUserId}
                userRole={userRole}
                onCommentCountChange={(count) => onCommentCountChange?.(item.id, count)}
              />
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between gap-3 p-4 border-t border-gray-200">
          {onDeleteItem && (
            <button 
              onClick={async () => {
                if (window.confirm('Are you sure you want to delete this task?')) {
                  setIsDeleting(true);
                  try {
                    await onDeleteItem(item.id);
                  } catch (error) {
                    toast.error('Failed to delete task');
                    setIsDeleting(false);
                  }
                }
              }}
              disabled={isDeleting}
              className="text-sm text-red-600 hover:text-red-700 px-3 py-1.5 rounded hover:bg-red-50 transition-colors disabled:opacity-50"
            >
              {isDeleting ? 'Deleting...' : 'Delete task'}
            </button>
          )}
          <button
            onClick={onClose}
            className="btn-secondary"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
