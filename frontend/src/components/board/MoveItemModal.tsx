import { useState } from 'react';
import { X, Loader2, FolderInput } from 'lucide-react';
import { boardsApi, Item, ItemGroup } from '../../services/boards';
import toast from 'react-hot-toast';

interface MoveItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: Item;
  groups: ItemGroup[];
  currentGroupId: string;
  onSuccess: () => void;
}

export function MoveItemModal({
  isOpen,
  onClose,
  item,
  groups,
  currentGroupId,
  onSuccess,
}: MoveItemModalProps) {
  const [selectedGroupId, setSelectedGroupId] = useState<string>(currentGroupId);
  const [isMoving, setIsMoving] = useState(false);

  if (!isOpen) return null;

  const handleMove = async () => {
    if (selectedGroupId === currentGroupId) {
      toast.error('Item is already in this group');
      return;
    }

    setIsMoving(true);
    try {
      await boardsApi.moveItem(item.id, selectedGroupId, 0);
      toast.success('Item moved successfully');
      onSuccess();
      onClose();
    } catch (error) {
      toast.error('Failed to move item');
    } finally {
      setIsMoving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <FolderInput className="h-5 w-5 text-blue-600" />
            <h2 className="text-xl font-bold text-gray-900">Move Item</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="h-5 w-5 text-gray-500" />
          </button>
        </div>

        <div className="mb-4">
          <p className="text-sm text-gray-600 mb-2">
            Moving: <span className="font-medium text-gray-900">{item.name}</span>
          </p>
        </div>

        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Select destination group
          </label>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {groups.map((group) => (
              <button
                key={group.id}
                onClick={() => setSelectedGroupId(group.id)}
                className={`w-full flex items-center gap-3 p-3 rounded-lg border transition-colors ${
                  selectedGroupId === group.id
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                }`}
              >
                <div
                  className="w-4 h-4 rounded"
                  style={{ backgroundColor: group.color || '#6366f1' }}
                />
                <span className="font-medium text-gray-900">{group.name}</span>
                {group.id === currentGroupId && (
                  <span className="text-xs text-gray-500 ml-auto">(current)</span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="btn-secondary flex-1"
            disabled={isMoving}
          >
            Cancel
          </button>
          <button
            onClick={handleMove}
            className="btn-primary flex-1"
            disabled={isMoving || selectedGroupId === currentGroupId}
          >
            {isMoving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Moving...
              </>
            ) : (
              'Move Item'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
