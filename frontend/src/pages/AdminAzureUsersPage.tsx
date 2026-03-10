import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  RefreshCw, Search, Link2, Users, 
  Loader2, CheckCircle2, AlertCircle, Cloud
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../services/api';

interface LocalUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  azureAdId?: string | null;
  createdAt: string;
}

interface AzureUser {
  azureAdId: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string;
}

export function AdminAzureUsersPage() {
  const navigate = useNavigate();
  
  const [unmappedUsers, setUnmappedUsers] = useState<LocalUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<{
    created: number;
    updated: number;
    skipped: number;
    total: number;
  } | null>(null);
  
  // Mapping state
  const [selectedUser, setSelectedUser] = useState<LocalUser | null>(null);
  const [azureSearchQuery, setAzureSearchQuery] = useState('');
  const [azureSearchResults, setAzureSearchResults] = useState<AzureUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [mapping, setMapping] = useState(false);

  useEffect(() => {
    fetchUnmappedUsers();
  }, []);

  const fetchUnmappedUsers = async () => {
    setLoading(true);
    try {
      const response = await api.get('/auth/azure/users/unmapped');
      setUnmappedUsers(response.data?.data || []);
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to fetch users';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleSyncUsers = async () => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const response = await api.post('/auth/azure/sync-users');
      const result = response.data?.data;
      setSyncResult({
        created: result?.created || 0,
        updated: result?.updated || 0,
        skipped: result?.skipped || 0,
        total: result?.total || 0,
      });
      toast.success(`Synced ${result?.total || 0} users from Azure AD`);
      fetchUnmappedUsers();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Sync failed';
      toast.error(message);
    } finally {
      setSyncing(false);
    }
  };

  const searchAzureUsers = useCallback(async (query: string) => {
    if (query.length < 2) {
      setAzureSearchResults([]);
      return;
    }

    setSearching(true);
    try {
      const response = await api.get(`/auth/azure/users/azure-search?q=${encodeURIComponent(query)}`);
      setAzureSearchResults(response.data?.data || []);
    } catch (error) {
      console.error('Azure search error:', error);
      setAzureSearchResults([]);
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (azureSearchQuery) {
        searchAzureUsers(azureSearchQuery);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [azureSearchQuery, searchAzureUsers]);

  const handleMapUser = async (azureUser: AzureUser) => {
    if (!selectedUser) return;

    setMapping(true);
    try {
      await api.post('/auth/azure/users/map', {
        userId: selectedUser.id,
        azureAdId: azureUser.azureAdId,
      });
      toast.success(`Mapped ${selectedUser.firstName} to Azure AD`);
      setSelectedUser(null);
      setAzureSearchQuery('');
      setAzureSearchResults([]);
      fetchUnmappedUsers();
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Mapping failed';
      toast.error(message);
    } finally {
      setMapping(false);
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
    <div className="max-w-6xl mx-auto p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Cloud className="w-7 h-7 text-blue-600" />
            Azure AD User Management
          </h1>
          <p className="text-gray-500 mt-1">Sync and map users from Azure Active Directory</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => navigate('/admin/users')}
            className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <Users className="w-4 h-4 inline mr-2" />
            All Users
          </button>
          <button
            onClick={handleSyncUsers}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            {syncing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            Sync from Azure AD
          </button>
        </div>
      </div>

      {/* Sync Result */}
      {syncResult && (
        <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg">
          <div className="flex items-center gap-2 text-green-800 font-medium mb-2">
            <CheckCircle2 className="w-5 h-5" />
            Sync Completed
          </div>
          <div className="grid grid-cols-4 gap-4 text-sm">
            <div>
              <span className="text-green-700 font-medium">{syncResult.total}</span>
              <span className="text-green-600 ml-1">Total from Azure</span>
            </div>
            <div>
              <span className="text-green-700 font-medium">{syncResult.created}</span>
              <span className="text-green-600 ml-1">Created</span>
            </div>
            <div>
              <span className="text-green-700 font-medium">{syncResult.updated}</span>
              <span className="text-green-600 ml-1">Updated</span>
            </div>
            <div>
              <span className="text-green-700 font-medium">{syncResult.skipped}</span>
              <span className="text-green-600 ml-1">Skipped</span>
            </div>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="bg-white rounded-lg p-4 shadow border-l-4 border-amber-500">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-amber-500" />
            <div className="text-2xl font-bold text-gray-900">{unmappedUsers.length}</div>
          </div>
          <div className="text-sm text-gray-500">Unmapped Users (need Azure AD link)</div>
        </div>
        <div className="bg-white rounded-lg p-4 shadow border-l-4 border-green-500">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-green-500" />
            <div className="text-2xl font-bold text-gray-900">{syncResult?.total || '—'}</div>
          </div>
          <div className="text-sm text-gray-500">Total Azure AD Users</div>
        </div>
      </div>

      {/* Unmapped Users */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
          <h2 className="font-semibold text-gray-900">Unmapped Users</h2>
          <p className="text-sm text-gray-500">These users from Monday.com import need to be linked to Azure AD</p>
        </div>

        {unmappedUsers.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <CheckCircle2 className="w-12 h-12 mx-auto mb-3 text-green-500" />
            <p className="font-medium">All users are mapped!</p>
            <p className="text-sm">Every local user is linked to an Azure AD account</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {unmappedUsers.map((user) => (
              <div key={user.id} className="p-4 hover:bg-gray-50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {user.avatarUrl ? (
                      <img src={user.avatarUrl} alt="" className="w-10 h-10 rounded-full object-cover" />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center">
                        <span className="text-amber-600 font-medium">
                          {user.firstName[0]}{user.lastName[0]}
                        </span>
                      </div>
                    )}
                    <div>
                      <div className="font-medium text-gray-900">
                        {user.firstName} {user.lastName}
                      </div>
                      <div className="text-sm text-gray-500">{user.email}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedUser?.id === user.id ? (
                      <button
                        onClick={() => {
                          setSelectedUser(null);
                          setAzureSearchQuery('');
                          setAzureSearchResults([]);
                        }}
                        className="px-3 py-1.5 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-100"
                      >
                        Cancel
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setSelectedUser(user);
                          setAzureSearchQuery(user.email.split('@')[0]);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                      >
                        <Link2 className="w-4 h-4" />
                        Map to Azure AD
                      </button>
                    )}
                  </div>
                </div>

                {/* Mapping UI */}
                {selectedUser?.id === user.id && (
                  <div className="mt-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
                    <div className="mb-3">
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Search Azure AD Users
                      </label>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                          type="text"
                          value={azureSearchQuery}
                          onChange={(e) => setAzureSearchQuery(e.target.value)}
                          placeholder="Search by name or email..."
                          className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          autoFocus
                        />
                        {searching && (
                          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-blue-600" />
                        )}
                      </div>
                    </div>

                    {azureSearchResults.length > 0 && (
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {azureSearchResults.map((azureUser) => (
                          <div
                            key={azureUser.azureAdId}
                            className="flex items-center justify-between p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-400"
                          >
                            <div>
                              <div className="font-medium text-gray-900">{azureUser.displayName}</div>
                              <div className="text-sm text-gray-500">{azureUser.email}</div>
                            </div>
                            <button
                              onClick={() => handleMapUser(azureUser)}
                              disabled={mapping}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
                            >
                              {mapping ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Link2 className="w-4 h-4" />
                              )}
                              Link
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {azureSearchQuery.length >= 2 && !searching && azureSearchResults.length === 0 && (
                      <p className="text-sm text-gray-500 text-center py-4">
                        No Azure AD users found matching "{azureSearchQuery}"
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Help */}
      <div className="mt-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
        <h3 className="font-medium text-gray-900 mb-2">How it works</h3>
        <ol className="text-sm text-gray-600 space-y-1 list-decimal list-inside">
          <li><strong>Sync from Azure AD</strong> - Imports all users from your Azure Active Directory</li>
          <li><strong>Auto-matching</strong> - Users are automatically matched by email address</li>
          <li><strong>Manual mapping</strong> - For unmatched users, search Azure AD and link manually</li>
          <li><strong>Person columns</strong> - Once mapped, Person columns will show Azure AD avatars</li>
        </ol>
      </div>
    </div>
  );
}
