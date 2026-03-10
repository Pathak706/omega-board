import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UserPlus, Mail, Copy, Trash2,
  Loader2, Search, X, Check, Clock, Eye, EyeOff, RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../services/api';

interface Invite {
  id: string;
  email: string;
  role: string;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'LOGGED_IN';
  expiresAt: string;
  createdAt: string;
  workspace?: {
    id: string;
    name: string;
  };
  invitedBy: {
    firstName: string;
    lastName: string;
  };
}

interface Workspace {
  id: string;
  name: string;
}

interface CreatedMember {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
  };
  temporaryPassword: string;
  workspacesAdded: Array<{
    workspace: { id: string; name: string };
    role: string;
  }>;
}

export function AdminInvitesPage() {
  const navigate = useNavigate();
  const [invites, setInvites] = useState<Invite[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Create team member modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [newMember, setNewMember] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    role: 'EDITOR',
    workspaceIds: [] as string[],
  });

  // Created member credentials display
  const [createdMember, setCreatedMember] = useState<CreatedMember | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [invitesRes, workspacesRes] = await Promise.all([
        api.get('/admin/invites'),
        api.get('/admin/workspaces'),
      ]);
      setInvites(invitesRes.data?.data?.invites || []);
      setWorkspaces(workspacesRes.data?.data?.workspaces || []);
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Access denied';
      toast.error(message);
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const generatePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
    let password = '';
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewMember({ ...newMember, password });
    setShowPassword(true);
  };

  const handleCreateTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!newMember.firstName || !newMember.lastName || !newMember.email || !newMember.password) {
      toast.error('Please fill in all required fields');
      return;
    }

    if (newMember.password.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }

    setCreating(true);
    try {
      const response = await api.post('/admin/team-members', newMember);
      const data = response.data?.data;
      setCreatedMember({
        user: data.user,
        temporaryPassword: data.temporaryPassword,
        workspacesAdded: data.workspacesAdded,
      });
      toast.success('Team member created successfully!');
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to create team member';
      toast.error(message);
    } finally {
      setCreating(false);
    }
  };

  const closeCreateModal = () => {
    setShowCreateModal(false);
    setCreatedMember(null);
    setNewMember({
      firstName: '',
      lastName: '',
      email: '',
      password: '',
      role: 'EDITOR',
      workspaceIds: [],
    });
    setShowPassword(false);
  };

  const copyCredentials = async () => {
    if (!createdMember) return;
    const text = `Email: ${createdMember.user.email}\nPassword: ${createdMember.temporaryPassword}`;
    await navigator.clipboard.writeText(text);
    toast.success('Credentials copied to clipboard');
  };

  const handleDeleteInvite = async (invite: Invite) => {
    if (!confirm(`Delete invite for ${invite.email}?`)) return;
    try {
      await api.delete(`/admin/invites/${invite.id}`);
      toast.success('Invite deleted');
      fetchData();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to delete invite';
      toast.error(message);
    }
  };

  const handleResendInvite = async (invite: Invite) => {
    try {
      await api.post(`/admin/invites/${invite.id}/resend`);
      toast.success('Invite resent');
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to resend invite';
      toast.error(message);
    }
  };

  const copyInviteLink = async (invite: Invite) => {
    const link = `${window.location.origin}/invite/${invite.id}`;
    await navigator.clipboard.writeText(link);
    toast.success('Invite link copied');
  };

  const filteredInvites = invites.filter(inv =>
    inv.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <span className="inline-flex items-center gap-1 px-2 py-1 bg-yellow-100 text-yellow-800 text-xs rounded-full"><Clock className="w-3 h-3" /> Pending</span>;
      case 'ACCEPTED':
        return <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full"><Check className="w-3 h-3" /> Accepted</span>;
      case 'LOGGED_IN':
        return <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded-full"><Check className="w-3 h-3" /> Logged In</span>;
      case 'EXPIRED':
        return <span className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-full">Expired</span>;
      default:
        return <span className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-full">{status}</span>;
    }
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
            <UserPlus className="w-7 h-7 text-purple-600" />
            Team Members & Invitations
          </h1>
          <p className="text-gray-500 mt-1">Create team members or manage existing invitations</p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
        >
          <UserPlus className="w-4 h-4" />
          Create Team Member
        </button>
      </div>

      {/* Search */}
      <div className="mb-6">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by email..."
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-lg p-4 shadow">
          <div className="text-2xl font-bold text-gray-900">{invites.length}</div>
          <div className="text-sm text-gray-500">Total Invites</div>
        </div>
        <div className="bg-white rounded-lg p-4 shadow">
          <div className="text-2xl font-bold text-yellow-600">
            {invites.filter(i => i.status === 'PENDING').length}
          </div>
          <div className="text-sm text-gray-500">Pending</div>
        </div>
        <div className="bg-white rounded-lg p-4 shadow">
          <div className="text-2xl font-bold text-green-600">
            {invites.filter(i => i.status === 'ACCEPTED').length}
          </div>
          <div className="text-sm text-gray-500">Accepted</div>
        </div>
      </div>

      {/* Invites Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500">Email</th>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500">Workspace</th>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500">Role</th>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500">Status</th>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500">Invited By</th>
              <th className="text-right px-4 py-3 text-sm font-medium text-gray-500">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {filteredInvites.map((invite) => (
              <tr key={invite.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-gray-400" />
                    <span className="font-medium text-gray-900">{invite.email}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {invite.workspace?.name || 'All workspaces'}
                </td>
                <td className="px-4 py-3">
                  <span className="px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded">
                    {invite.role}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {getStatusBadge(invite.status)}
                </td>
                <td className="px-4 py-3 text-gray-600 text-sm">
                  {invite.invitedBy.firstName} {invite.invitedBy.lastName}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-2">
                    {invite.status === 'PENDING' && (
                      <>
                        <button
                          onClick={() => copyInviteLink(invite)}
                          className="p-1.5 text-gray-600 hover:bg-gray-100 rounded transition-colors"
                          title="Copy invite link"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleResendInvite(invite)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          title="Resend invite"
                        >
                          <Mail className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => handleDeleteInvite(invite)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors"
                      title="Delete invite"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {filteredInvites.length === 0 && (
          <div className="text-center py-12 text-gray-500">
            No invites found
          </div>
        )}
      </div>

      {/* Create Team Member Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            {!createdMember ? (
              <>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                    <UserPlus className="w-5 h-5 text-green-600" />
                    Create Team Member
                  </h2>
                  <button onClick={closeCreateModal} className="p-1 hover:bg-gray-100 rounded">
                    <X className="w-5 h-5 text-gray-500" />
                  </button>
                </div>

                <form onSubmit={handleCreateTeamMember} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">First Name *</label>
                      <input
                        type="text"
                        value={newMember.firstName}
                        onChange={(e) => setNewMember({ ...newMember, firstName: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Last Name *</label>
                      <input
                        type="text"
                        value={newMember.lastName}
                        onChange={(e) => setNewMember({ ...newMember, lastName: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
                    <input
                      type="email"
                      value={newMember.email}
                      onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Password *</label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={newMember.password}
                          onChange={(e) => setNewMember({ ...newMember, password: e.target.value })}
                          className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                          placeholder="Min 8 characters"
                          required
                          minLength={8}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={generatePassword}
                        className="px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm whitespace-nowrap flex items-center gap-1"
                        title="Auto-generate password"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Generate
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                    <select
                      value={newMember.role}
                      onChange={(e) => setNewMember({ ...newMember, role: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                    >
                      <option value="VIEWER">Viewer</option>
                      <option value="EDITOR">Editor</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  </div>

                  {/* Multi-select Workspaces */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Assign to Workspaces</label>
                    <div className="border border-gray-300 rounded-lg max-h-40 overflow-y-auto">
                      {workspaces.map(w => (
                        <label key={w.id} className="flex items-center gap-3 px-3 py-2 hover:bg-gray-50 border-b border-gray-100 last:border-b-0">
                          <input
                            type="checkbox"
                            checked={newMember.workspaceIds.includes(w.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setNewMember({ ...newMember, workspaceIds: [...newMember.workspaceIds, w.id] });
                              } else {
                                setNewMember({ ...newMember, workspaceIds: newMember.workspaceIds.filter(id => id !== w.id) });
                              }
                            }}
                            className="w-4 h-4 text-green-600 rounded"
                          />
                          <span className="text-gray-700">{w.name}</span>
                        </label>
                      ))}
                      {workspaces.length === 0 && (
                        <p className="text-sm text-gray-500 px-3 py-2">No workspaces available</p>
                      )}
                    </div>
                    {newMember.workspaceIds.length > 0 && (
                      <p className="text-sm text-gray-500 mt-1">{newMember.workspaceIds.length} workspace(s) selected</p>
                    )}
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={closeCreateModal}
                      className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creating}
                      className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                    >
                      {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                      Create Member
                    </button>
                  </div>
                </form>
              </>
            ) : (
              /* Success — show credentials */
              <>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                    <Check className="w-5 h-5 text-green-600" />
                    Member Created
                  </h2>
                  <button onClick={closeCreateModal} className="p-1 hover:bg-gray-100 rounded">
                    <X className="w-5 h-5 text-gray-500" />
                  </button>
                </div>

                <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
                  <p className="text-sm text-green-800 font-medium mb-1">
                    {createdMember.user.firstName} {createdMember.user.lastName} has been created successfully.
                  </p>
                  <p className="text-sm text-green-700">
                    Share the credentials below with the team member.
                  </p>
                </div>

                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 space-y-2 mb-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-500">Email</span>
                    <span className="font-mono text-sm font-medium text-gray-900">{createdMember.user.email}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-500">Password</span>
                    <span className="font-mono text-sm font-medium text-gray-900">{createdMember.temporaryPassword}</span>
                  </div>
                  {createdMember.workspacesAdded.length > 0 && (
                    <div className="pt-2 border-t border-gray-200">
                      <span className="text-sm text-gray-500">Workspaces:</span>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {createdMember.workspacesAdded.map((m, i) => (
                          <span key={i} className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded">
                            {m.workspace.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={copyCredentials}
                    className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 inline-flex items-center justify-center gap-2"
                  >
                    <Copy className="w-4 h-4" />
                    Copy Credentials
                  </button>
                  <button
                    onClick={closeCreateModal}
                    className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
                  >
                    Done
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
