import { useState, useEffect } from 'react';
import { X, Copy, Loader2, FolderOpen, Check } from 'lucide-react';
import { boardsApi } from '../../services/boards';
import { workspacesApi, Workspace } from '../../services/workspaces';
import toast from 'react-hot-toast';

interface CopyBoardModalProps {
  isOpen: boolean;
  onClose: () => void;
  boardId: string;
  boardName: string;
  currentWorkspaceId: string;
  onSuccess?: (newBoardId: string) => void;
}

export function CopyBoardModal({
  isOpen,
  onClose,
  boardId,
  boardName,
  currentWorkspaceId,
  onSuccess,
}: CopyBoardModalProps) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [isLoadingWorkspaces, setIsLoadingWorkspaces] = useState(true);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>('');
  const [newBoardName, setNewBoardName] = useState(`${boardName} (Copy)`);
  const [isCopying, setIsCopying] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadWorkspaces();
      setNewBoardName(`${boardName} (Copy)`);
      setSelectedWorkspaceId('');
    }
  }, [isOpen, boardName]);

  const loadWorkspaces = async () => {
    setIsLoadingWorkspaces(true);
    try {
      const response = await workspacesApi.list();
      if (response.status === 'success' && response.data?.workspaces) {
        // Filter out current workspace and show others
        const otherWorkspaces = response.data.workspaces.filter((w: Workspace) => w.id !== currentWorkspaceId);
        setWorkspaces(otherWorkspaces);
        if (otherWorkspaces.length > 0) {
          setSelectedWorkspaceId(otherWorkspaces[0].id);
        }
      }
    } catch (error) {
      console.error('Failed to load workspaces:', error);
      toast.error('Failed to load workspaces');
    } finally {
      setIsLoadingWorkspaces(false);
    }
  };

  const handleCopy = async () => {
    if (!selectedWorkspaceId || !newBoardName.trim()) {
      toast.error('Please select a workspace and enter a board name');
      return;
    }

    setIsCopying(true);
    try {
      const response = await boardsApi.copyToWorkspace(boardId, selectedWorkspaceId, newBoardName.trim());
      if (response.status === 'success' && response.data?.board) {
        toast.success(`Board copied successfully!`);
        onSuccess?.(response.data.board.id);
        onClose();
      } else {
        toast.error('Failed to copy board');
      }
    } catch (error: any) {
      console.error('Failed to copy board:', error);
      toast.error(error.response?.data?.message || 'Failed to copy board');
    } finally {
      setIsCopying(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-blue-600 to-indigo-600">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center">
              <Copy className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">Copy Board</h2>
              <p className="text-sm text-blue-100">Copy to another workspace</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/20 transition-colors"
          >
            <X className="h-5 w-5 text-white" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {/* Source Board Info */}
          <div className="bg-gray-50 rounded-lg p-4">
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">
              Copying from
            </p>
            <p className="font-medium text-gray-900">{boardName}</p>
          </div>

          {/* New Board Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              New Board Name
            </label>
            <input
              type="text"
              value={newBoardName}
              onChange={(e) => setNewBoardName(e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              placeholder="Enter board name"
            />
          </div>

          {/* Workspace Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Destination Workspace
            </label>
            {isLoadingWorkspaces ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
              </div>
            ) : workspaces.length === 0 ? (
              <div className="text-center py-8 bg-gray-50 rounded-lg">
                <FolderOpen className="h-10 w-10 text-gray-400 mx-auto mb-2" />
                <p className="text-gray-500 text-sm">No other workspaces available</p>
                <p className="text-gray-400 text-xs mt-1">Create a new workspace first</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {workspaces.map((workspace) => (
                  <button
                    key={workspace.id}
                    onClick={() => setSelectedWorkspaceId(workspace.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg border-2 transition-all ${
                      selectedWorkspaceId === workspace.id
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-semibold text-sm"
                      style={{ backgroundColor: '#6366f1' }}
                    >
                      {workspace.name[0].toUpperCase()}
                    </div>
                    <span className="flex-1 text-left font-medium text-gray-900">
                      {workspace.name}
                    </span>
                    {selectedWorkspaceId === workspace.id && (
                      <Check className="h-5 w-5 text-blue-600" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="bg-blue-50 rounded-lg p-3 text-sm text-blue-800">
            <p>This will copy all groups, tasks, columns, and values to the selected workspace.</p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-200 bg-gray-50">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleCopy}
            disabled={isCopying || !selectedWorkspaceId || !newBoardName.trim()}
            className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isCopying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Copying...
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy Board
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
