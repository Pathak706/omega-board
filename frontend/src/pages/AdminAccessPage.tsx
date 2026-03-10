import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Lock, Shield, 
  Loader2, Search, Check, X, AlertTriangle
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../services/api';

interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isAdmin: boolean;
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
  _count: {
    members: number;
  };
}

export function AdminAccessPage() {
  const navigate = useNavigate();
  const [users, setUsers] = useState<User[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedWorkspace, setSelectedWorkspace] = useState<string>('all');
  const [bulkAssigning, setBulkAssigning] = useState(false);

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

  const handleToggleAccess = async (userId: string, workspaceId: string, hasAccess: boolean) => {
    try {
      if (hasAccess) {
        await api.delete(`/admin/users/${userId}/workspaces/${workspaceId}`);
        toast.success('Access removed');
      } else {
        await api.post(`/admin/users/${userId}/workspaces/${workspaceId}`, { role: 'EDITOR' });
        toast.success('Access granted');
      }
      fetchData();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to update access';
      toast.error(message);
    }
  };

  const handleBulkGrantAccess = async (workspaceId: string) => {
    if (!confirm('Grant all users access to this workspace?')) return;
    
    setBulkAssigning(true);
    try {
      const usersWithoutAccess = users.filter(
        u => !u.workspaces.some(w => w.workspace.id === workspaceId)
      );
      
      await Promise.all(
        usersWithoutAccess.map(user =>
          api.post(`/admin/users/${user.id}/workspaces/${workspaceId}`, { role: 'EDITOR' })
        )
      );
      
      toast.success(`Granted access to ${usersWithoutAccess.length} users`);
      fetchData();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to grant bulk access';
      toast.error(message);
    } finally {
      setBulkAssigning(false);
    }
  };

  const handleGrantAllAccess = async (userId: string) => {
    if (!confirm('Grant this user access to ALL workspaces?')) return;
    
    try {
      await api.post(`/admin/users/${userId}/grant-all-access`, { role: 'EDITOR' });
      toast.success('Full access granted');
      fetchData();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to grant access';
      toast.error(message);
    }
  };

  const filteredUsers = users.filter(user => 
    user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.firstName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.lastName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getUserAccessForWorkspace = (user: User, workspaceId: string) => {
    return user.workspaces.find(w => w.workspace.id === workspaceId);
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
            <Lock className="w-7 h-7 text-purple-600" />
            Admin: Access Control Matrix
          </h1>
          <p className="text-gray-500 mt-1">Manage user access across all workspaces</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4 mb-6">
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
        <select
          value={selectedWorkspace}
          onChange={(e) => setSelectedWorkspace(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">All Workspaces</option>
          {workspaces.map(w => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-lg p-4 shadow">
          <div className="text-2xl font-bold text-gray-900">{users.length}</div>
          <div className="text-sm text-gray-500">Total Users</div>
        </div>
        <div className="bg-white rounded-lg p-4 shadow">
          <div className="text-2xl font-bold text-gray-900">{workspaces.length}</div>
          <div className="text-sm text-gray-500">Workspaces</div>
        </div>
        <div className="bg-white rounded-lg p-4 shadow">
          <div className="text-2xl font-bold text-purple-600">
            {users.filter(u => u.isAdmin).length}
          </div>
          <div className="text-sm text-gray-500">System Admins</div>
        </div>
        <div className="bg-white rounded-lg p-4 shadow">
          <div className="text-2xl font-bold text-amber-600">
            {users.filter(u => u.workspaces.length === 0).length}
          </div>
          <div className="text-sm text-gray-500">No Access</div>
        </div>
      </div>

      {/* Access Matrix */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 text-sm font-medium text-gray-500 sticky left-0 bg-gray-50 min-w-[200px]">
                  User
                </th>
                {(selectedWorkspace === 'all' ? workspaces : workspaces.filter(w => w.id === selectedWorkspace)).map(workspace => (
                  <th key={workspace.id} className="text-center px-3 py-3 text-sm font-medium text-gray-500 min-w-[120px]">
                    <div className="flex flex-col items-center gap-1">
                      <span className="truncate max-w-[100px]" title={workspace.name}>
                        {workspace.name}
                      </span>
                      <button
                        onClick={() => handleBulkGrantAccess(workspace.id)}
                        disabled={bulkAssigning}
                        className="text-xs text-blue-600 hover:underline"
                      >
                        Grant All
                      </button>
                    </div>
                  </th>
                ))}
                <th className="text-center px-4 py-3 text-sm font-medium text-gray-500 min-w-[100px]">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredUsers.map((user) => (
                <tr key={user.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 sticky left-0 bg-white">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                        <span className="text-blue-600 text-sm font-medium">
                          {user.firstName[0]}{user.lastName[0]}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-gray-900 truncate">
                            {user.firstName} {user.lastName}
                          </span>
                          {user.isAdmin && (
                            <Shield className="w-4 h-4 text-purple-600 flex-shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-gray-500 truncate">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  {(selectedWorkspace === 'all' ? workspaces : workspaces.filter(w => w.id === selectedWorkspace)).map(workspace => {
                    const access = getUserAccessForWorkspace(user, workspace.id);
                    return (
                      <td key={workspace.id} className="px-3 py-3 text-center">
                        <button
                          onClick={() => handleToggleAccess(user.id, workspace.id, !!access)}
                          className={`p-2 rounded-lg transition-colors ${
                            access 
                              ? 'bg-green-100 text-green-700 hover:bg-green-200' 
                              : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                          }`}
                          title={access ? `${access.role} - Click to remove` : 'Click to grant access'}
                        >
                          {access ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
                        </button>
                        {access && (
                          <div className="text-xs text-gray-500 mt-1">{access.role}</div>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() => handleGrantAllAccess(user.id)}
                      className="px-3 py-1 text-xs bg-purple-100 text-purple-700 rounded hover:bg-purple-200 transition-colors"
                    >
                      Grant All
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredUsers.length === 0 && (
          <div className="text-center py-12 text-gray-500">
            No users found
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="mt-4 flex items-center gap-6 text-sm text-gray-600">
        <div className="flex items-center gap-2">
          <div className="p-1 bg-green-100 rounded">
            <Check className="w-3 h-3 text-green-700" />
          </div>
          <span>Has Access</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="p-1 bg-gray-100 rounded">
            <X className="w-3 h-3 text-gray-400" />
          </div>
          <span>No Access</span>
        </div>
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-purple-600" />
          <span>System Admin</span>
        </div>
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-500" />
          <span>Users with no access: {users.filter(u => u.workspaces.length === 0).length}</span>
        </div>
      </div>
    </div>
  );
}
