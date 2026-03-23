import { useState, useEffect } from 'react';
import { Plus, FolderKanban, Users, Calendar, ArrowRight, Loader2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';
import { workspacesApi } from '../services/workspaces';
import { OnboardingWizard } from '../components/onboarding/OnboardingWizard';

export function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Check if user needs onboarding (no workspaces yet)
  useEffect(() => {
    const hasSeenOnboarding = localStorage.getItem('omega-onboarding-complete');
    if (hasSeenOnboarding) return;

    workspacesApi.list().then((res) => {
      const workspaces = res.data?.workspaces || [];
      if (workspaces.length === 0) {
        setShowOnboarding(true);
      }
    }).catch(() => { /* ignore */ });
  }, []);
  const [formData, setFormData] = useState({ name: '', description: '' });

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
        navigate(`/workspace/${response.data.workspace.id}`);
      }
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to create workspace';
      toast.error(message);
    } finally {
      setIsCreating(false);
    }
  };

  const stats = [
    { name: 'Total Projects', value: '0', icon: FolderKanban, color: 'bg-blue-500' },
    { name: 'Team Members', value: '1', icon: Users, color: 'bg-green-500' },
    { name: 'Due This Week', value: '0', icon: Calendar, color: 'bg-orange-500' },
  ];

  return (
    <>
    {showOnboarding && (
      <OnboardingWizard
        userName={user?.firstName || 'there'}
        onComplete={() => {
          setShowOnboarding(false);
          localStorage.setItem('omega-onboarding-complete', 'true');
        }}
      />
    )}
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome back, {user?.firstName}!
        </h1>
        <p className="text-gray-500 mt-1">
          Here's what's happening with your projects today.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {stats.map((stat) => (
          <div key={stat.name} className="card p-6">
            <div className="flex items-center gap-4">
              <div className={`${stat.color} p-3 rounded-lg`}>
                <stat.icon className="h-6 w-6 text-white" />
              </div>
              <div>
                <p className="text-sm text-gray-500">{stat.name}</p>
                <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Create Workspace Card */}
        <div className="card p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Get Started</h2>
          <p className="text-gray-500 mb-6">
            Create your first workspace to start organizing your projects and collaborating with your team.
          </p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            Create Workspace
          </button>
        </div>

        {/* Recent Activity */}
        <div className="card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Recent Activity</h2>
            <Link to="#" className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1">
              View all <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="flex items-center justify-center h-32 text-gray-400">
            <p>No recent activity</p>
          </div>
        </div>
      </div>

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
    </>
  );
}
