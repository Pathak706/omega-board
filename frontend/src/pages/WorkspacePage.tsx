import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Plus, Settings, Users, FolderKanban, Loader2, Upload, Edit2, BarChart3, Lock, Globe } from 'lucide-react';
import toast from 'react-hot-toast';
import { workspacesApi, Workspace } from '../services/workspaces';
import { boardsApi, Board } from '../services/boards';
import { dashboardsApi, Dashboard } from '../services/dashboards';

export function WorkspacePage() {
  const { workspaceId } = useParams();
  const navigate = useNavigate();
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [formData, setFormData] = useState({ name: '', description: '' });
  const [editingBoard, setEditingBoard] = useState<Board | null>(null);
  const [editFormData, setEditFormData] = useState({ name: '', description: '' });
  const [isUpdating, setIsUpdating] = useState(false);
  const [editingWorkspace, setEditingWorkspace] = useState(false);
  const [workspaceFormData, setWorkspaceFormData] = useState({ name: '', description: '' });
  const [isUpdatingWorkspace, setIsUpdatingWorkspace] = useState(false);
  // Dashboard state
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [showCreateDashboard, setShowCreateDashboard] = useState(false);
  const [dashboardFormData, setDashboardFormData] = useState({ name: '', privacy: 'MAIN' as 'MAIN' | 'PRIVATE' });
  const [isCreatingDashboard, setIsCreatingDashboard] = useState(false);

  useEffect(() => {
    if (workspaceId) {
      loadData();
    }
  }, [workspaceId]);

  const loadData = async () => {
    if (!workspaceId) return;
    setIsLoading(true);
    try {
      const [wsResponse, boardsResponse, dashboardsResponse] = await Promise.all([
        workspacesApi.get(workspaceId),
        boardsApi.list(workspaceId),
        dashboardsApi.list(workspaceId),
      ]);
      if (wsResponse.data) {
        setWorkspace(wsResponse.data.workspace);
      }
      if (boardsResponse.data) {
        setBoards(boardsResponse.data as Board[]);
      }
      if (dashboardsResponse.data) {
        setDashboards(dashboardsResponse.data.dashboards);
      }
    } catch (error) {
      console.error('Failed to load workspace:', error);
      toast.error('Failed to load workspace');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateDashboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dashboardFormData.name.trim() || !workspaceId) {
      toast.error('Dashboard name is required');
      return;
    }

    setIsCreatingDashboard(true);
    try {
      const response = await dashboardsApi.create(workspaceId, {
        name: dashboardFormData.name.trim(),
        privacy: dashboardFormData.privacy,
      });
      if (response.data) {
        toast.success('Dashboard created!');
        setShowCreateDashboard(false);
        setDashboardFormData({ name: '', privacy: 'MAIN' });
        navigate(`/analytics/${response.data.dashboard.id}`);
      }
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to create dashboard';
      toast.error(message);
    } finally {
      setIsCreatingDashboard(false);
    }
  };

  const handleCreateBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !workspaceId) {
      toast.error('Project name is required');
      return;
    }

    setIsCreating(true);
    try {
      const response = await boardsApi.create({
        name: formData.name.trim(),
        description: formData.description.trim() || undefined,
        workspaceId,
      });
      if (response.data) {
        const board = response.data as Board;
        toast.success('Project created!');
        setShowCreateModal(false);
        setFormData({ name: '', description: '' });
        navigate(`/project/${board.id}`);
      }
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to create project';
      toast.error(message);
    } finally {
      setIsCreating(false);
    }
  };

  const handleEditBoard = (e: React.MouseEvent, board: Board) => {
    e.preventDefault();
    e.stopPropagation();
    setEditingBoard(board);
    setEditFormData({ name: board.name, description: board.description || '' });
  };

  const handleEditWorkspace = () => {
    if (workspace) {
      setWorkspaceFormData({ name: workspace.name, description: workspace.description || '' });
      setEditingWorkspace(true);
    }
  };

  const handleUpdateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !workspaceFormData.name.trim()) {
      toast.error('Workspace name is required');
      return;
    }

    setIsUpdatingWorkspace(true);
    try {
      const response = await workspacesApi.update(workspaceId, {
        name: workspaceFormData.name.trim(),
        description: workspaceFormData.description.trim() || undefined,
      });
      if (response.data) {
        setWorkspace(response.data.workspace);
        toast.success('Workspace updated!');
        setEditingWorkspace(false);
      }
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to update workspace';
      toast.error(message);
    } finally {
      setIsUpdatingWorkspace(false);
    }
  };

  const handleUpdateBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBoard || !editFormData.name.trim()) {
      toast.error('Project name is required');
      return;
    }

    setIsUpdating(true);
    try {
      await boardsApi.update(editingBoard.id, {
        name: editFormData.name.trim(),
        description: editFormData.description.trim() || undefined,
      });
      toast.success('Project updated!');
      setEditingBoard(null);
      loadData();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to update project';
      toast.error(message);
    } finally {
      setIsUpdating(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">{workspace?.name || 'Workspace'}</h1>
            <button
              onClick={handleEditWorkspace}
              className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded transition-colors"
              title="Edit workspace name"
            >
              <Edit2 className="w-4 h-4" />
            </button>
          </div>
          <p className="text-gray-500 mt-1">{workspace?.description || 'Manage your projects and team'}</p>
        </div>
        <div className="flex items-center gap-3">
          <button className="btn-ghost" onClick={() => navigate(`/workspace/${workspaceId}/settings?tab=members`)}>
            <Users className="h-4 w-4" />
            Members
          </button>
          <button className="btn-ghost" onClick={() => navigate(`/workspace/${workspaceId}/settings`)}>
            <Settings className="h-4 w-4" />
            Settings
          </button>
          <button 
            className="btn-secondary"
            onClick={() => navigate(`/workspace/${workspaceId}/import`)}
          >
            <Upload className="h-4 w-4" />
            Import Board
          </button>
          <button className="btn-primary" onClick={() => setShowCreateModal(true)}>
            <Plus className="h-4 w-4" />
            New Project
          </button>
        </div>
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {boards.length === 0 ? (
          /* Empty State */
          <div className="col-span-full">
            <div className="card p-12 text-center">
              <div className="flex justify-center mb-4">
                <div className="p-4 bg-gray-100 rounded-full">
                  <FolderKanban className="h-8 w-8 text-gray-400" />
                </div>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                No projects yet
              </h3>
              <p className="text-gray-500 mb-6 max-w-sm mx-auto">
                Create your first project to start organizing tasks and collaborating with your team.
              </p>
              <button className="btn-primary" onClick={() => setShowCreateModal(true)}>
                <Plus className="h-4 w-4" />
                Create Project
              </button>
            </div>
          </div>
        ) : (
          /* Board Cards */
          boards.map((board) => (
            <div key={board.id} className="card p-6 hover:shadow-md transition-shadow relative group">
              <Link to={`/project/${board.id}`} className="block">
                <div className="flex items-start gap-4">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold"
                    style={{ backgroundColor: board.color || '#6366f1' }}
                  >
                    {board.name[0]?.toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-gray-900 truncate">{board.name}</h3>
                    <p className="text-sm text-gray-500 mt-1 line-clamp-2">
                      {board.description || 'No description'}
                    </p>
                  </div>
                </div>
              </Link>
              <button
                onClick={(e) => handleEditBoard(e, board)}
                className="absolute top-3 right-3 p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                title="Edit project"
              >
                <Edit2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Dashboards Section */}
      <div className="mt-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-blue-600" />
            Dashboards
          </h2>
          <button 
            onClick={() => setShowCreateDashboard(true)}
            className="btn-secondary text-sm"
          >
            <Plus className="h-4 w-4" />
            New Dashboard
          </button>
        </div>
        
        {dashboards.length === 0 ? (
          <div className="card p-8 text-center">
            <BarChart3 className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 mb-4">No dashboards yet. Create one to visualize your data.</p>
            <button 
              onClick={() => setShowCreateDashboard(true)}
              className="btn-primary text-sm"
            >
              <Plus className="h-4 w-4" />
              Create Dashboard
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {dashboards.map((dash) => (
              <Link
                key={dash.id}
                to={`/analytics/${dash.id}`}
                className="card p-4 hover:shadow-md transition-shadow flex items-center gap-3"
              >
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
                  <BarChart3 className="h-5 w-5 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-gray-900 truncate">{dash.name}</span>
                    {dash.privacy === 'PRIVATE' ? (
                      <Lock className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />
                    ) : (
                      <Globe className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />
                    )}
                  </div>
                  <span className="text-sm text-gray-500">{dash._count?.widgets || 0} widgets</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Create Dashboard Modal */}
      {showCreateDashboard && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Create Dashboard</h2>
            <form onSubmit={handleCreateDashboard} className="space-y-4">
              <div>
                <label className="label">Dashboard Name</label>
                <input
                  type="text"
                  className="input"
                  placeholder="New Dashboard"
                  value={dashboardFormData.name}
                  onChange={(e) => setDashboardFormData({ ...dashboardFormData, name: e.target.value })}
                  disabled={isCreatingDashboard}
                  autoFocus
                />
              </div>
              <div>
                <label className="label">Privacy</label>
                <div className="flex gap-4 mt-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="privacy"
                      checked={dashboardFormData.privacy === 'MAIN'}
                      onChange={() => setDashboardFormData({ ...dashboardFormData, privacy: 'MAIN' })}
                      disabled={isCreatingDashboard}
                    />
                    <Globe className="h-4 w-4 text-gray-500" />
                    <span>Main</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="privacy"
                      checked={dashboardFormData.privacy === 'PRIVATE'}
                      onChange={() => setDashboardFormData({ ...dashboardFormData, privacy: 'PRIVATE' })}
                      disabled={isCreatingDashboard}
                    />
                    <Lock className="h-4 w-4 text-gray-500" />
                    <span>Private</span>
                  </label>
                </div>
                <p className="text-sm text-gray-500 mt-1">
                  {dashboardFormData.privacy === 'MAIN' 
                    ? 'Visible to everyone in your account.' 
                    : 'Only visible to you.'}
                </p>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateDashboard(false);
                    setDashboardFormData({ name: '', privacy: 'MAIN' });
                  }}
                  className="btn-secondary flex-1"
                  disabled={isCreatingDashboard}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary flex-1" disabled={isCreatingDashboard}>
                  {isCreatingDashboard ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    'Create Dashboard'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Project Modal */}
      {editingBoard && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Edit Project</h2>
            <form onSubmit={handleUpdateBoard} className="space-y-4">
              <div>
                <label className="label">Project Name</label>
                <input
                  type="text"
                  className="input"
                  placeholder="My Project"
                  value={editFormData.name}
                  onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                  disabled={isUpdating}
                  autoFocus
                />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea
                  className="input min-h-[80px] resize-none"
                  placeholder="What's this project for?"
                  value={editFormData.description}
                  onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                  disabled={isUpdating}
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingBoard(null)}
                  className="btn-secondary flex-1"
                  disabled={isUpdating}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary flex-1" disabled={isUpdating}>
                  {isUpdating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Changes'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Workspace Modal */}
      {editingWorkspace && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Edit Workspace</h2>
            <form onSubmit={handleUpdateWorkspace} className="space-y-4">
              <div>
                <label className="label">Workspace Name</label>
                <input
                  type="text"
                  className="input"
                  placeholder="My Workspace"
                  value={workspaceFormData.name}
                  onChange={(e) => setWorkspaceFormData({ ...workspaceFormData, name: e.target.value })}
                  disabled={isUpdatingWorkspace}
                  autoFocus
                />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea
                  className="input min-h-[80px] resize-none"
                  placeholder="What's this workspace for?"
                  value={workspaceFormData.description}
                  onChange={(e) => setWorkspaceFormData({ ...workspaceFormData, description: e.target.value })}
                  disabled={isUpdatingWorkspace}
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingWorkspace(false)}
                  className="btn-secondary flex-1"
                  disabled={isUpdatingWorkspace}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary flex-1" disabled={isUpdatingWorkspace}>
                  {isUpdatingWorkspace ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Changes'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Project Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Create Project</h2>
            <form onSubmit={handleCreateBoard} className="space-y-4">
              <div>
                <label className="label">Project Name</label>
                <input
                  type="text"
                  className="input"
                  placeholder="My Project"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  disabled={isCreating}
                  autoFocus
                />
              </div>
              <div>
                <label className="label">Description (optional)</label>
                <textarea
                  className="input min-h-[80px] resize-none"
                  placeholder="What's this project for?"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  disabled={isCreating}
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setFormData({ name: '', description: '' });
                  }}
                  className="btn-secondary flex-1"
                  disabled={isCreating}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary flex-1" disabled={isCreating}>
                  {isCreating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    'Create'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
