import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Trash2, Shield, Building2, 
  Loader2, Search, X, Check, Cloud, Filter, ChevronDown 
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';

interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  timezone: string;
  createdAt: string;
  workspaceCount: number;
  isAdmin: boolean;
  systemRole: 'ADMIN' | 'EDITOR' | 'VIEWER';
  workspaces: Array<{
    id: string;
    role: string;
    workspace: {
      id: string;
      name: string;
    };
  }>;
}

interface Workspace {
  id: string;
  name: string;
  description: string | null;
  _count: {
    members: number;
    boards: number;
  };
}

export function AdminUsersPage() {
  const navigate = useNavigate();
  const { user: currentUser } = useAuthStore();
  
  const [users, setUsers] = useState<User[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Filters
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'user'>('all');
  const [workspaceFilter, setWorkspaceFilter] = useState<string>('all');
  const [showFilters, setShowFilters] = useState(false);
  
  // Workspace assignment modal
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [assigning, setAssigning] = useState(false);
  
  // Note: User creation and password reset removed - users authenticate via Azure AD only

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [usersRes, workspacesRes] = await Promise.all([
        api.get('/admin/users'),
        api.get('/admin/workspaces'),
      ]);
      setUsers(usersRes.data?.data?.users || []);
      setWorkspaces(workspacesRes.data?.data?.workspaces || []);
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Access denied';
      toast.error(message);
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  // User creation removed - users authenticate via Azure AD only

  const handleDeleteUser = async (user: User) => {
    if (!confirm(`Delete ${user.firstName} ${user.lastName}? This action cannot be undone.`)) {
      return;
    }

    try {
      await api.delete(`/admin/users/${user.id}`);
      toast.success('User deleted');
      fetchData();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to delete user';
      toast.error(message);
    }
  };

  // Password reset removed - users authenticate via Azure AD only

  const handleGrantAllAccess = async (user: User) => {
    if (!confirm(`Grant ${user.firstName} ${user.lastName} access to ALL workspaces?`)) {
      return;
    }

    try {
      const response = await api.post(`/admin/users/${user.id}/grant-all-access`, { role: 'ADMIN' });
      toast.success(response.data?.data?.message || 'Access granted');
      fetchData();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to grant access';
      toast.error(message);
    }
  };

  const handleRoleChange = async (user: User, newRole: 'ADMIN' | 'EDITOR' | 'VIEWER') => {
    try {
      const isAdmin = newRole === 'ADMIN';
      await api.post(`/admin/users/${user.id}/toggle-admin`, { isAdmin, role: newRole });
      toast.success(`Role changed to ${newRole}`);
      fetchData();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to change role';
      toast.error(message);
    }
  };

  const handleChangeWorkspaceRole = async (userId: string, workspaceId: string, newRole: string) => {
    try {
      await api.post(`/admin/users/${userId}/workspaces/${workspaceId}`, { role: newRole });
      toast.success(`Role changed to ${newRole}`);
      fetchData();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to change role';
      toast.error(message);
    }
  };

  const handleAddToWorkspace = async (workspaceId: string, role: string) => {
    if (!selectedUser) return;

    setAssigning(true);
    try {
      await api.post(`/admin/users/${selectedUser.id}/workspaces/${workspaceId}`, { role });
      toast.success('Added to workspace');
      fetchData();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to add to workspace';
      toast.error(message);
    } finally {
      setAssigning(false);
    }
  };

  const handleRemoveFromWorkspace = async (userId: string, workspaceId: string) => {
    try {
      await api.delete(`/admin/users/${userId}/workspaces/${workspaceId}`);
      toast.success('Removed from workspace');
      fetchData();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to remove from workspace';
      toast.error(message);
    }
  };

  const filteredUsers = users.filter(user => {
    // Search filter
    const matchesSearch = 
      user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.firstName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.lastName.toLowerCase().includes(searchTerm.toLowerCase());
    
    // Role filter
    const matchesRole = 
      roleFilter === 'all' ||
      (roleFilter === 'admin' && user.isAdmin) ||
      (roleFilter === 'user' && !user.isAdmin);
    
    // Workspace filter
    const matchesWorkspace = 
      workspaceFilter === 'all' ||
      user.workspaces.some(w => w.workspace.id === workspaceFilter);
    
    return matchesSearch && matchesRole && matchesWorkspace;
  });

  const activeFiltersCount = 
    (roleFilter !== 'all' ? 1 : 0) + 
    (workspaceFilter !== 'all' ? 1 : 0);

  const clearFilters = () => {
    setRoleFilter('all');
    setWorkspaceFilter('all');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Shield className="w-7 h-7 text-purple-600" />
            Admin: User Management
          </h1>
          <p className="text-gray-500 mt-1">Manage all users and their workspace access</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => navigate('/admin/azure-users')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Cloud className="w-4 h-4" />
            Sync Azure AD Users
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="mb-6 space-y-4">
        <div className="flex items-center gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search users..."
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`inline-flex items-center gap-2 px-4 py-2 border rounded-lg transition-colors ${
              showFilters || activeFiltersCount > 0
                ? 'border-purple-300 bg-purple-50 text-purple-700'
                : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Filter className="w-4 h-4" />
            Filters
            {activeFiltersCount > 0 && (
              <span className="ml-1 px-1.5 py-0.5 text-xs bg-purple-600 text-white rounded-full">
                {activeFiltersCount}
              </span>
            )}
            <ChevronDown className={`w-4 h-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {/* Filter Panel */}
        {showFilters && (
          <div className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-medium text-gray-700">Filter Users</h3>
              {activeFiltersCount > 0 && (
                <button
                  onClick={clearFilters}
                  className="text-sm text-purple-600 hover:text-purple-800"
                >
                  Clear all filters
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Role Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Role</label>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as 'all' | 'admin' | 'user')}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                >
                  <option value="all">All Roles</option>
                  <option value="admin">System Admins</option>
                  <option value="user">Regular Users</option>
                </select>
              </div>

              {/* Workspace Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Workspace</label>
                <select
                  value={workspaceFilter}
                  onChange={(e) => setWorkspaceFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                >
                  <option value="all">All Workspaces</option>
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Active Filters Display */}
        {activeFiltersCount > 0 && !showFilters && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm text-gray-500">Active filters:</span>
            {roleFilter !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-purple-100 text-purple-700 text-sm rounded-full">
                Role: {roleFilter === 'admin' ? 'System Admins' : 'Regular Users'}
                <button onClick={() => setRoleFilter('all')} className="hover:text-purple-900">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {workspaceFilter !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-purple-100 text-purple-700 text-sm rounded-full">
                Workspace: {workspaces.find(w => w.id === workspaceFilter)?.name}
                <button onClick={() => setWorkspaceFilter('all')} className="hover:text-purple-900">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-lg p-4 shadow">
          <div className="text-2xl font-bold text-gray-900">{users.length}</div>
          <div className="text-sm text-gray-500">Total Users</div>
        </div>
        <div className="bg-white rounded-lg p-4 shadow">
          <div className="text-2xl font-bold text-gray-900">{workspaces.length}</div>
          <div className="text-sm text-gray-500">Workspaces</div>
        </div>
        <div className="bg-white rounded-lg p-4 shadow">
          <div className="text-2xl font-bold text-gray-900">{users.filter(u => u.isAdmin).length}</div>
          <div className="text-sm text-gray-500">System Admins</div>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-lg shadow overflow-x-auto">
        <table className="w-full min-w-[800px]">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500 w-48">User</th>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500">Email</th>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500 w-28">Workspaces</th>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500 w-24">Role</th>
              <th className="text-right px-4 py-3 text-sm font-medium text-gray-500 w-32">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {filteredUsers.map((user) => (
              <tr key={user.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {user.avatarUrl ? (
                      <img src={user.avatarUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                        <span className="text-blue-600 text-sm font-medium">
                          {user.firstName[0]}{user.lastName[0]}
                        </span>
                      </div>
                    )}
                    <span className="font-medium text-gray-900">
                      {user.firstName} {user.lastName}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3 text-gray-600">{user.email}</td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => {
                      setSelectedUser(user);
                      setShowAssignModal(true);
                    }}
                    className="text-blue-600 hover:underline text-sm"
                  >
                    {user.workspaceCount} workspace{user.workspaceCount !== 1 ? 's' : ''}
                  </button>
                </td>
                <td className="px-4 py-3">
                  <select
                    value={user.systemRole || (user.isAdmin ? 'ADMIN' : 'VIEWER')}
                    onChange={(e) => handleRoleChange(user, e.target.value as 'ADMIN' | 'EDITOR' | 'VIEWER')}
                    className={`text-xs px-2 py-1 rounded-full border-0 cursor-pointer focus:ring-2 focus:ring-blue-500 ${
                      user.systemRole === 'ADMIN' || user.isAdmin
                        ? 'bg-purple-100 text-purple-800' 
                        : user.systemRole === 'EDITOR'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    <option value="ADMIN">Admin</option>
                    <option value="EDITOR">Editor</option>
                    <option value="VIEWER">Viewer</option>
                  </select>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      onClick={() => handleGrantAllAccess(user)}
                      className="p-1.5 text-green-600 hover:bg-green-50 rounded transition-colors"
                      title="Grant all workspace access"
                    >
                      <Building2 className="w-4 h-4" />
                    </button>
                    {/* Password reset removed - Azure AD manages authentication */}
                    {user.email !== currentUser?.email && (
                      <button
                        onClick={() => handleDeleteUser(user)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors"
                        title="Delete user"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {filteredUsers.length === 0 && (
          <div className="text-center py-12 text-gray-500">
            No users found
          </div>
        )}
      </div>

      {/* Workspace Assignment Modal */}
      {showAssignModal && selectedUser && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full p-6 max-h-[80vh] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">
                Workspace Access: {selectedUser.firstName} {selectedUser.lastName}
              </h2>
              <button onClick={() => setShowAssignModal(false)} className="p-1 hover:bg-gray-100 rounded">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <h3 className="text-sm font-medium text-gray-700 mb-2">Current Access</h3>
              {selectedUser.workspaces.length === 0 ? (
                <p className="text-gray-500 text-sm mb-4">No workspace access</p>
              ) : (
                <div className="space-y-2 mb-4">
                  {selectedUser.workspaces.map((membership) => (
                    <div key={membership.id} className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg">
                      <div className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-green-600" />
                        <span className="font-medium">{membership.workspace.name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={membership.role}
                          onChange={(e) => handleChangeWorkspaceRole(selectedUser.id, membership.workspace.id, e.target.value)}
                          className="text-xs px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="ADMIN">Admin</option>
                          <option value="EDITOR">Editor</option>
                          <option value="VIEWER">Viewer</option>
                        </select>
                        <button
                          onClick={() => handleRemoveFromWorkspace(selectedUser.id, membership.workspace.id)}
                          className="text-red-600 hover:bg-red-50 p-1 rounded"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <h3 className="text-sm font-medium text-gray-700 mb-2">Available Workspaces</h3>
              <div className="space-y-2">
                {workspaces
                  .filter(w => !selectedUser.workspaces.some(m => m.workspace.id === w.id))
                  .map((workspace) => (
                    <div key={workspace.id} className="flex items-center justify-between p-3 bg-gray-50 border border-gray-200 rounded-lg">
                      <div>
                        <span className="font-medium">{workspace.name}</span>
                        <span className="text-xs text-gray-500 ml-2">
                          {workspace._count.members} members, {workspace._count.boards} boards
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          id={`role-${workspace.id}`}
                          defaultValue="EDITOR"
                          className="text-sm px-2 py-1 border border-gray-300 rounded"
                        >
                          <option value="ADMIN">Admin</option>
                          <option value="EDITOR">Editor</option>
                          <option value="VIEWER">Viewer</option>
                        </select>
                        <button
                          onClick={() => {
                            const select = document.getElementById(`role-${workspace.id}`) as HTMLSelectElement;
                            handleAddToWorkspace(workspace.id, select.value);
                          }}
                          disabled={assigning}
                          className="px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 disabled:opacity-50"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  ))}

                {workspaces.filter(w => !selectedUser.workspaces.some(m => m.workspace.id === w.id)).length === 0 && (
                  <p className="text-gray-500 text-sm">User has access to all workspaces</p>
                )}
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-200">
              <button
                onClick={() => setShowAssignModal(false)}
                className="w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
