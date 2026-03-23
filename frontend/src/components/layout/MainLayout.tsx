import { useState, useEffect } from 'react';
import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Plus,
  Loader2,
  User,
  Shield,
  Users,
  Cloud,
  Building2,
  Lock,
  UserPlus,
  Contact,
  DollarSign,
  ScanLine,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../store/authStore';
import { authApi } from '../../services/auth';
import { workspacesApi, Workspace } from '../../services/workspaces';
import { boardsApi, Board } from '../../services/boards';
import NotificationBell from '../notifications/NotificationBell';
import { useGlobalNotifications } from '../../hooks/useGlobalNotifications';
import { useKeyboardShortcuts, Shortcut } from '../../hooks/useKeyboardShortcuts';
import { ShortcutsCheatsheet } from './ShortcutsCheatsheet';
import { cn } from '../../lib/utils';
import { BoardSearch } from './BoardSearch';

export function MainLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [isLoadingWorkspaces, setIsLoadingWorkspaces] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [formData, setFormData] = useState({ name: '', description: '' });
  const [expandedWorkspaces, setExpandedWorkspaces] = useState<Set<string>>(new Set());
  const [workspaceBoards, setWorkspaceBoards] = useState<Record<string, Board[]>>({});
  const [showShortcuts, setShowShortcuts] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  // Global WebSocket listener for real-time notifications
  useGlobalNotifications();

  // Keyboard shortcuts
  const shortcuts: Shortcut[] = [
    { key: 'b', meta: true, label: 'Go to Dashboard', category: 'Navigation', action: () => navigate('/dashboard') },
    { key: '.', meta: true, label: 'Toggle Sidebar', category: 'Navigation', action: () => setSidebarCollapsed((p) => !p) },
    { key: 'k', meta: true, label: 'Quick Search (boards)', category: 'Navigation', action: () => { /* TODO: open search */ } },
    { key: '/', shift: true, label: 'Show Shortcuts', category: 'System', action: () => setShowShortcuts(true) },
    { key: 'Escape', label: 'Close Dialog / Sidebar', category: 'System', action: () => { setShowShortcuts(false); setSidebarOpen(false); } },
    { key: 'n', meta: true, shift: true, label: 'New Board', category: 'Board', action: () => setShowCreateModal(true) },
  ];
  useKeyboardShortcuts(shortcuts);
  const { user, logout } = useAuthStore();
  const isAdmin = user?.isAdmin === true;

  // Load workspaces on mount
  useEffect(() => {
    loadWorkspaces();
  }, []);

  const loadWorkspaces = async () => {
    try {
      const response = await workspacesApi.list();
      if (response.data) {
        // Backend returns array directly or wrapped - handle both
        const ws = Array.isArray(response.data) ? response.data : (response.data as { workspaces?: Workspace[] }).workspaces || [];
        setWorkspaces(ws);
      }
    } catch (error) {
      toast.error('Failed to load workspaces');
    } finally {
      setIsLoadingWorkspaces(false);
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error('Workspace name is required');
      return;
    }

    setIsCreating(true);
    try {
      const response = await workspacesApi.create({
        name: formData.name.trim(),
        description: formData.description.trim() || undefined,
      });
      if (response.data) {
        toast.success('Workspace created!');
        setShowCreateModal(false);
        setFormData({ name: '', description: '' });
        setWorkspaces([...workspaces, response.data.workspace]);
        navigate(`/workspace/${response.data.workspace.id}`);
      }
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to create workspace';
      toast.error(message);
    } finally {
      setIsCreating(false);
    }
  };

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } finally {
      logout();
      localStorage.removeItem('auth-storage');
      localStorage.removeItem('refreshToken');
      navigate('/login');
    }
  };

  // Toggle workspace expansion and load boards
  const toggleWorkspace = async (workspaceId: string) => {
    const newExpanded = new Set(expandedWorkspaces);
    if (newExpanded.has(workspaceId)) {
      newExpanded.delete(workspaceId);
    } else {
      newExpanded.add(workspaceId);
      // Load boards if not already loaded
      if (!workspaceBoards[workspaceId]) {
        try {
          const response = await boardsApi.list(workspaceId);
          const boards = (response.data as Board[]) || [];
          // Sort alphabetically
          boards.sort((a, b) => a.name.localeCompare(b.name));
          setWorkspaceBoards(prev => ({ ...prev, [workspaceId]: boards }));
        } catch (error) {
          console.error('Failed to load boards:', error);
        }
      }
    }
    setExpandedWorkspaces(newExpanded);
  };

  const [crmMenuOpen, setCrmMenuOpen] = useState(true);
  const [crmBoards, setCrmBoards] = useState<Board[]>([]);
  const [crmLoading, setCrmLoading] = useState(false);

  // Load CRM boards for the first workspace
  useEffect(() => {
    if (workspaces.length > 0 && crmBoards.length === 0 && !crmLoading) {
      setCrmLoading(true);
      boardsApi.listCrmBoards(workspaces[0].id)
        .then((res) => {
          const boards = res.data?.boards ?? [];
          setCrmBoards(boards);
        })
        .catch(() => {})
        .finally(() => setCrmLoading(false));
    }
  }, [workspaces]);

  const CRM_ICONS: Record<string, typeof DollarSign> = {
    CRM_LEADS: ScanLine,
    CRM_CONTACTS: Contact,
    CRM_ACCOUNTS: Building2,
    CRM_DEALS: DollarSign,
  };

  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Profile', href: '/profile', icon: User },
  ];

  const adminNavigation = [
    { name: 'User Management', href: '/admin/users', icon: Users },
    { name: 'Azure AD Sync', href: '/admin/azure-users', icon: Cloud },
    { name: 'Workspaces', href: '/admin/workspaces', icon: Building2 },
    { name: 'Invite Users', href: '/admin/invites', icon: UserPlus },
    { name: 'Access Control', href: '/admin/access', icon: Lock },
    { name: 'Audit Log', href: '/admin/audit', icon: Shield },
  ];

  const sidebarWidthClass = sidebarCollapsed ? 'w-72 lg:w-24' : 'w-72';
  const navIconClass = sidebarCollapsed ? 'h-6 w-6' : 'h-5 w-5';
  const navItemClass = sidebarCollapsed
    ? 'justify-center px-2 py-2.5'
    : 'gap-3 px-3 py-2';

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col bg-white border-r border-gray-200 transition-all duration-200 lg:static lg:translate-x-0',
          sidebarWidthClass,
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div
          className={cn(
            'relative flex h-16 items-center border-b border-gray-200',
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          )}
        >
          <div className={cn('flex items-center', sidebarCollapsed ? 'gap-1' : 'gap-2')}>
            <Link to="/dashboard" className="flex items-center gap-2">
              <FolderKanban className={cn('text-blue-600', sidebarCollapsed ? 'h-9 w-9' : 'h-8 w-8')} />
              {!sidebarCollapsed && (
                <span className="text-xl font-bold text-gray-900">OmegaBoard</span>
              )}
            </Link>
          </div>
          <button
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            className={cn(
              'hidden lg:flex items-center justify-center rounded-full border border-gray-200 bg-white shadow-sm hover:bg-gray-50',
              'absolute top-1/2 right-0 -translate-y-1/2 translate-x-1/2',
              sidebarCollapsed ? 'h-9 w-9' : 'h-8 w-8'
            )}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-6 w-6" />
            ) : (
              <ChevronLeft className="h-6 w-6" />
            )}
          </button>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 rounded hover:bg-gray-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className={cn('flex-1 overflow-y-auto', sidebarCollapsed ? 'p-2' : 'p-4')}>
          {/* Global Board Search */}
          {!sidebarCollapsed && (
            <div className="mb-4">
              <BoardSearch />
            </div>
          )}

          <ul className={cn(sidebarCollapsed ? 'flex flex-col items-center gap-2' : 'space-y-1')}>
            {navigation.map((item) => (
              <li key={item.name}>
                <Link
                  to={item.href}
                  title={sidebarCollapsed ? item.name : undefined}
                  className={cn(
                    "flex items-center text-sm font-medium rounded-lg hover:bg-gray-100 transition-colors text-gray-700",
                    navItemClass,
                    location.pathname === item.href && "bg-blue-50 text-blue-700"
                  )}
                >
                  <item.icon className={navIconClass} />
                  {!sidebarCollapsed && item.name}
                </Link>
              </li>
            ))}
          </ul>

          {/* CRM Section — Monday.com-style board links */}
          {!sidebarCollapsed && (
            <div className="mt-6">
              <button
                onClick={() => setCrmMenuOpen(!crmMenuOpen)}
                className="flex items-center justify-between w-full px-3 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider hover:text-gray-600"
              >
                <span className="flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />
                  CRM
                </span>
                <ChevronRight className={cn("h-4 w-4 transition-transform", crmMenuOpen && "rotate-90")} />
              </button>
              {crmMenuOpen && (
                <ul className="mt-1 space-y-1">
                  {crmLoading ? (
                    <li className="px-3 py-2 pl-6 text-sm text-gray-400 flex items-center gap-2">
                      <Loader2 className="h-3 w-3 animate-spin" /> Loading...
                    </li>
                  ) : crmBoards.length === 0 && workspaces.length === 0 ? (
                    <li className="px-3 py-2 pl-6 text-xs text-gray-400">Create a workspace first</li>
                  ) : (
                    <>
                      {crmBoards.map((board) => {
                        const Icon = CRM_ICONS[board.boardType || ''] || FolderKanban;
                        const href = `/project/${board.id}`;
                        return (
                          <li key={board.id}>
                            <Link
                              to={href}
                              className={cn(
                                "flex items-center gap-3 px-3 py-2 pl-6 text-sm font-medium rounded-lg hover:bg-emerald-50 transition-colors text-emerald-700",
                                location.pathname === href && "bg-emerald-100 text-emerald-900"
                              )}
                            >
                              <Icon className="h-4 w-4" />
                              {board.name}
                              {(board._count?.items ?? 0) > 0 && (
                                <span className="ml-auto text-xs text-gray-400">{board._count?.items}</span>
                              )}
                            </Link>
                          </li>
                        );
                      })}
                      <li>
                        <Link
                          to="/crm/diary-scan"
                          className={cn(
                            "flex items-center gap-3 px-3 py-2 pl-6 text-sm font-medium rounded-lg hover:bg-emerald-50 transition-colors text-emerald-700",
                            location.pathname === '/crm/diary-scan' && "bg-emerald-100 text-emerald-900"
                          )}
                        >
                          <ScanLine className="h-4 w-4" />
                          Diary Scan
                        </Link>
                      </li>
                    </>
                  )}
                </ul>
              )}
            </div>
          )}

          {/* Admin Section - Only show for admin users */}
          {isAdmin && !sidebarCollapsed && (
            <div className="mt-6">
              <button
                onClick={() => setAdminMenuOpen(!adminMenuOpen)}
                className="flex items-center justify-between w-full px-3 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider hover:text-gray-600"
              >
                <span className="flex items-center gap-2">
                  <Shield className="h-4 w-4" />
                  Administration
                </span>
                <ChevronRight className={cn("h-4 w-4 transition-transform", adminMenuOpen && "rotate-90")} />
              </button>
              {adminMenuOpen && (
                <ul className="mt-1 space-y-1">
                  {adminNavigation.map((item) => (
                    <li key={item.name}>
                      <Link
                        to={item.href}
                        className={cn(
                          "flex items-center gap-3 px-3 py-2 pl-6 text-sm font-medium rounded-lg hover:bg-purple-50 transition-colors text-purple-700",
                          location.pathname === item.href && "bg-purple-100 text-purple-900"
                        )}
                      >
                        <item.icon className="h-4 w-4" />
                        {item.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {!sidebarCollapsed && (
          <div className="mt-6">
            <div className="flex items-center justify-between px-3 mb-2">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                Workspaces
              </span>
              <button 
                onClick={() => setShowCreateModal(true)}
                className="p-1 rounded hover:bg-gray-100"
                title="Create workspace"
              >
                <Plus className="h-4 w-4 text-gray-500" />
              </button>
            </div>
            {isLoadingWorkspaces ? (
              <div className="px-3 py-2 flex items-center gap-2 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading...
              </div>
            ) : workspaces.length === 0 ? (
              <p className="px-3 py-2 text-sm text-gray-500">
                No workspaces yet
              </p>
            ) : (
              <ul className="space-y-1">
                {workspaces.map((workspace) => (
                  <li key={workspace.id}>
                    <div className="flex items-center">
                      <button
                        onClick={() => toggleWorkspace(workspace.id)}
                        className="p-1 hover:bg-gray-100 rounded"
                      >
                        {expandedWorkspaces.has(workspace.id) ? (
                          <ChevronDown className="h-4 w-4 text-gray-400" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-gray-400" />
                        )}
                      </button>
                      <Link
                        to={`/workspace/${workspace.id}`}
                        className={cn(
                          "flex-1 flex items-center gap-2 px-2 py-1.5 text-sm font-medium rounded-lg transition-colors",
                          location.pathname === `/workspace/${workspace.id}`
                            ? "bg-blue-50 text-blue-700"
                            : "text-gray-700 hover:bg-gray-100"
                        )}
                      >
                        <div className="h-5 w-5 rounded bg-blue-600 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                          {workspace.name[0]?.toUpperCase()}
                        </div>
                        <span className="truncate">{workspace.name}</span>
                      </Link>
                    </div>
                    {/* Boards under workspace */}
                    {expandedWorkspaces.has(workspace.id) && (
                      <ul className="ml-6 mt-1 space-y-0.5 border-l border-gray-200 pl-2">
                        {workspaceBoards[workspace.id]?.map((board) => (
                          <li key={board.id}>
                            <Link
                              to={`/project/${board.id}`}
                              className={cn(
                                "flex items-center gap-2 px-2 py-1 text-sm rounded transition-colors",
                                location.pathname === `/project/${board.id}`
                                  ? "bg-blue-50 text-blue-700"
                                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                              )}
                            >
                              <div
                                className="h-4 w-4 rounded flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
                                style={{ backgroundColor: board.color || '#6366f1' }}
                              >
                                {board.name[0]?.toUpperCase()}
                              </div>
                              <span className="truncate text-xs">{board.name}</span>
                            </Link>
                          </li>
                        )) || (
                          <li className="px-2 py-1 text-xs text-gray-400">
                            <Loader2 className="h-3 w-3 animate-spin inline mr-1" />
                            Loading...
                          </li>
                        )}
                        {workspaceBoards[workspace.id]?.length === 0 && (
                          <li className="px-2 py-1 text-xs text-gray-400">
                            No boards yet
                          </li>
                        )}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          )}
        </nav>

        <div className={cn('border-t border-gray-200', sidebarCollapsed ? 'p-3' : 'p-4')}>
          <div className="relative">
            <button
              onClick={() => setUserMenuOpen(!userMenuOpen)}
              className={cn(
                'flex w-full items-center rounded-lg hover:bg-gray-100 transition-colors',
                sidebarCollapsed ? 'justify-center p-2' : 'gap-3 p-2'
              )}
              title={sidebarCollapsed ? 'Account' : undefined}
            >
              {user?.avatarUrl ? (
                <img 
                  src={user.avatarUrl} 
                  alt="" 
                  className={cn(
                    'rounded-full object-cover',
                    sidebarCollapsed ? 'h-10 w-10' : 'h-8 w-8'
                  )}
                />
              ) : (
                <div
                  className={cn(
                    'flex items-center justify-center rounded-full bg-blue-600 text-white font-medium',
                    sidebarCollapsed ? 'h-10 w-10 text-base' : 'h-8 w-8 text-sm'
                  )}
                >
                  {(user?.firstName?.[0] || user?.email?.[0] || 'U').toUpperCase()}
                </div>
              )}
              {!sidebarCollapsed && (
                <>
                  <div className="flex-1 text-left min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">
                      {user?.firstName && user?.lastName && user.firstName.toLowerCase() !== 'user'
                        ? `${user.firstName} ${user.lastName}`
                        : user?.email?.split('@')[0] || 'User'}
                    </p>
                    <p className="text-xs text-gray-500 truncate">{user?.email}</p>
                  </div>
                  <ChevronDown className="h-4 w-4 text-gray-400 flex-shrink-0" />
                </>
              )}
            </button>

            {userMenuOpen && (
              <div
                className={cn(
                  'absolute bottom-full mb-2 bg-white rounded-lg shadow-lg border border-gray-200 py-1',
                  sidebarCollapsed ? 'left-0 w-48' : 'left-0 right-0'
                )}
              >
                <button
                  onClick={() => { setUserMenuOpen(false); navigate('/profile'); }}
                  className="flex w-full items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  <Settings className="h-4 w-4" />
                  Settings
                </button>
                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-gray-100"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 lg:px-6">
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-gray-100"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <NotificationBell />
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <Outlet />
        </main>
      </div>

      {/* Keyboard Shortcuts Cheatsheet */}
      <ShortcutsCheatsheet shortcuts={shortcuts} isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Create Workspace Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Create Workspace</h2>
            <form onSubmit={handleCreateWorkspace} className="space-y-4">
              <div>
                <label className="label">Workspace Name</label>
                <input
                  type="text"
                  className="input"
                  placeholder="My Workspace"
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
                  placeholder="What's this workspace for?"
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
