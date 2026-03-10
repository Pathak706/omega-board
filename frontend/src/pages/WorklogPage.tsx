import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen, Phone, Video, Mail, StickyNote, ClipboardList, MapPin,
  Plus, Check, X, Loader2, Calendar, Clock, Users, TrendingUp,
  ChevronRight, CheckCircle2, Circle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { activitiesApi, Activity, ActivityType, ActivityChannel, CreateActivityInput, referralsApi, ReferralContact } from '../services/activities';
import { dealsApi } from '../services/deals';
import { contactsApi } from '../services/contacts';
import { workspacesApi } from '../services/workspaces';

const ACTIVITY_TYPES: { value: ActivityType; label: string; icon: typeof Phone }[] = [
  { value: 'CALL', label: 'Call', icon: Phone },
  { value: 'MEETING', label: 'Meeting', icon: Video },
  { value: 'EMAIL', label: 'Email', icon: Mail },
  { value: 'NOTE', label: 'Note', icon: StickyNote },
  { value: 'TASK', label: 'Task', icon: ClipboardList },
  { value: 'SITE_VISIT', label: 'Site Visit', icon: MapPin },
];

const typeColors: Record<string, string> = {
  CALL: 'bg-blue-100 text-blue-800',
  MEETING: 'bg-purple-100 text-purple-800',
  EMAIL: 'bg-green-100 text-green-800',
  NOTE: 'bg-yellow-100 text-yellow-800',
  TASK: 'bg-orange-100 text-orange-800',
  SITE_VISIT: 'bg-teal-100 text-teal-800',
};

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTime(d: string) {
  return new Date(d).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

type Tab = 'operational' | 'sales' | 'schedule' | 'referral';

const CHANNELS: { value: ActivityChannel; label: string }[] = [
  { value: 'ONLINE', label: 'Online' },
  { value: 'OFFLINE', label: 'Offline' },
  { value: 'F2F', label: 'Face to Face' },
];

const emptyForm: CreateActivityInput = {
  type: 'CALL',
  subject: '',
  description: '',
  duration: undefined,
  outcome: '',
  contactId: '',
  dealId: '',
  dueDate: '',
  channel: 'ONLINE',
};

export function WorklogPage() {
  const navigate = useNavigate();
  const [workspaceId, setWorkspaceId] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('operational');
  const [loading, setLoading] = useState(true);

  // Data
  const [todayActivities, setTodayActivities] = useState<Activity[]>([]);
  const [schedule, setSchedule] = useState<Activity[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [dealMetrics, setDealMetrics] = useState<any>(null);
  const [recentDeals, setRecentDeals] = useState<any[]>([]);
  const [referrals, setReferrals] = useState<ReferralContact[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);

  // Create modal
  const [showModal, setShowModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<CreateActivityInput>({ ...emptyForm });

  // Init: load workspace
  useEffect(() => {
    (async () => {
      try {
        const res = await workspacesApi.list();
        const workspaces = res.data?.workspaces ?? [];
        if (workspaces.length > 0) {
          setWorkspaceId(workspaces[0].id);
        }
      } catch {
        toast.error('Failed to load workspaces');
      }
    })();
  }, []);

  // Fetch data when workspace or tab changes
  useEffect(() => {
    if (!workspaceId) return;
    loadTabData();
  }, [workspaceId, activeTab]);

  const loadTabData = async () => {
    setLoading(true);
    try {
      switch (activeTab) {
        case 'operational': {
          const today = new Date().toISOString().split('T')[0];
          const [dailyRes, metricsRes, contactsRes] = await Promise.all([
            activitiesApi.dailyLog(workspaceId, today),
            activitiesApi.metrics(workspaceId),
            contactsApi.list(workspaceId, { limit: 100 }),
          ]);
          setTodayActivities((dailyRes as any).data ?? []);
          setMetrics((metricsRes as any).data ?? null);
          setContacts((contactsRes as any).data ?? (contactsRes as any).contacts ?? []);
          break;
        }
        case 'sales': {
          const [dealMetricsRes, dealsRes] = await Promise.all([
            dealsApi.metrics(workspaceId),
            dealsApi.list(workspaceId, { limit: 5 }),
          ]);
          setDealMetrics((dealMetricsRes as any).data ?? null);
          const dealData = (dealsRes as any).data ?? (dealsRes as any).deals ?? [];
          setRecentDeals(Array.isArray(dealData) ? dealData : []);
          break;
        }
        case 'schedule': {
          const schedRes = await activitiesApi.schedule(workspaceId);
          setSchedule((schedRes as any).data ?? []);
          break;
        }
        case 'referral': {
          const refRes = await referralsApi.list(workspaceId);
          setReferrals((refRes as any).data ?? []);
          break;
        }
      }
    } catch (err) {
      console.error('Failed to load data:', err);
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.subject) { toast.error('Subject is required'); return; }
    setCreating(true);
    try {
      const payload = {
        ...form,
        contactId: form.contactId || undefined,
        dealId: form.dealId || undefined,
        dueDate: form.dueDate || undefined,
        duration: form.duration || undefined,
      };
      await activitiesApi.create(workspaceId, payload);
      toast.success('Activity logged');
      setShowModal(false);
      setForm({ ...emptyForm });
      loadTabData();
    } catch {
      toast.error('Failed to create activity');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleComplete = async (id: string) => {
    try {
      await activitiesApi.toggleComplete(id);
      loadTabData();
    } catch {
      toast.error('Failed to update activity');
    }
  };

  const tabs: { key: Tab; label: string; icon: typeof BookOpen }[] = [
    { key: 'operational', label: 'Operational Work', icon: ClipboardList },
    { key: 'sales', label: 'Sales', icon: TrendingUp },
    { key: 'schedule', label: 'Schedule', icon: Calendar },
    { key: 'referral', label: 'Referral', icon: Users },
  ];

  return (
    <div className="max-w-7xl mx-auto p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <BookOpen className="w-7 h-7 text-indigo-600" />
            Worklog
          </h1>
          <p className="text-gray-500 mt-1">Daily diary — log calls, meetings, and tasks</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Log Activity
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 p-1 rounded-lg mb-6">
        {tabs.map(t => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-sm font-medium transition-colors ${
                activeTab === t.key
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
        </div>
      ) : (
        <>
          {activeTab === 'operational' && <OperationalTab activities={todayActivities} metrics={metrics} onToggle={handleToggleComplete} />}
          {activeTab === 'sales' && <SalesTab metrics={dealMetrics} recentDeals={recentDeals} navigate={navigate} />}
          {activeTab === 'schedule' && <ScheduleTab schedule={schedule} onToggle={handleToggleComplete} />}
          {activeTab === 'referral' && <ReferralTab referrals={referrals} />}
        </>
      )}

      {/* Create Activity Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">Log Activity</h2>
              <button onClick={() => setShowModal(false)} className="p-1 hover:bg-gray-100 rounded">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              {/* Type */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Type</label>
                <div className="grid grid-cols-3 gap-2">
                  {ACTIVITY_TYPES.map(t => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setForm({ ...form, type: t.value })}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-colors ${
                          form.type === t.value
                            ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                            : 'border-gray-200 text-gray-600 hover:border-gray-300'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Subject */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Subject *</label>
                <input
                  type="text"
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Duration */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Duration (min)</label>
                  <input
                    type="number"
                    value={form.duration ?? ''}
                    onChange={(e) => setForm({ ...form, duration: e.target.value ? Number(e.target.value) : undefined })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {/* Due Date */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label>
                  <input
                    type="datetime-local"
                    value={form.dueDate ?? ''}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Contact picker */}
              {contacts.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Contact</label>
                  <select
                    value={form.contactId ?? ''}
                    onChange={(e) => setForm({ ...form, contactId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">None</option>
                    {contacts.map((c: any) => (
                      <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Channel */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Channel</label>
                <select
                  value={form.channel ?? 'ONLINE'}
                  onChange={(e) => setForm({ ...form, channel: e.target.value as ActivityChannel })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                >
                  {CHANNELS.map((ch) => (
                    <option key={ch.value} value={ch.value}>{ch.label}</option>
                  ))}
                </select>
              </div>

              {/* Outcome */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Outcome</label>
                <input
                  type="text"
                  value={form.outcome ?? ''}
                  onChange={(e) => setForm({ ...form, outcome: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  placeholder="e.g. Follow-up scheduled"
                />
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                  Log Activity
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Tab Components
// ============================================================================

function OperationalTab({ activities, metrics, onToggle }: { activities: Activity[]; metrics: any; onToggle: (id: string) => void }) {
  // Group by type
  const grouped = activities.reduce((acc, a) => {
    acc[a.type] = acc[a.type] || [];
    acc[a.type].push(a);
    return acc;
  }, {} as Record<string, Activity[]>);

  return (
    <div className="space-y-6">
      {/* Metrics cards */}
      {metrics && (
        <div className="grid grid-cols-4 gap-4">
          <div className="bg-white rounded-lg p-4 shadow">
            <div className="text-2xl font-bold text-gray-900">{metrics.todayCount ?? 0}</div>
            <div className="text-sm text-gray-500">Today's Activities</div>
          </div>
          <div className="bg-white rounded-lg p-4 shadow">
            <div className="text-2xl font-bold text-green-600">{metrics.completed ?? 0}</div>
            <div className="text-sm text-gray-500">Completed</div>
          </div>
          <div className="bg-white rounded-lg p-4 shadow">
            <div className="text-2xl font-bold text-orange-600">{metrics.pending ?? 0}</div>
            <div className="text-sm text-gray-500">Pending</div>
          </div>
          <div className="bg-white rounded-lg p-4 shadow">
            <div className="text-sm text-gray-500 mb-2">By Type</div>
            <div className="flex flex-wrap gap-1">
              {(metrics.byType ?? []).map((t: any) => (
                <span key={t.type} className={`px-2 py-0.5 text-xs rounded ${typeColors[t.type] || 'bg-gray-100 text-gray-700'}`}>
                  {t.type}: {t.count}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Today's activities grouped */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-4 py-3 border-b border-gray-200">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2">
            <Calendar className="w-4 h-4" />
            Today's Worklog — {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          </h3>
        </div>

        {activities.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            No activities logged today. Click "Log Activity" to get started.
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {Object.entries(grouped).map(([type, items]) => {
              const typeDef = ACTIVITY_TYPES.find(t => t.value === type);
              const Icon = typeDef?.icon ?? ClipboardList;
              return (
                <div key={type} className="px-4 py-3">
                  <h4 className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
                    <Icon className="w-4 h-4" />
                    {typeDef?.label ?? type}
                    <span className="text-gray-400">({items.length})</span>
                  </h4>
                  <div className="space-y-2 ml-6">
                    {items.map(a => (
                      <div key={a.id} className="flex items-center gap-3 group">
                        <button onClick={() => onToggle(a.id)} className="shrink-0">
                          {a.isCompleted ? (
                            <CheckCircle2 className="w-5 h-5 text-green-500" />
                          ) : (
                            <Circle className="w-5 h-5 text-gray-300 group-hover:text-indigo-400" />
                          )}
                        </button>
                        <div className="flex-1 min-w-0">
                          <span className={`text-sm ${a.isCompleted ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                            {a.subject}
                          </span>
                          {a.contact && (
                            <span className="text-xs text-gray-500 ml-2">
                              — {a.contact.firstName} {a.contact.lastName}
                            </span>
                          )}
                        </div>
                        {a.duration && (
                          <span className="text-xs text-gray-400">{a.duration} min</span>
                        )}
                        <span className="text-xs text-gray-400">{formatTime(a.date)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function SalesTab({ metrics, recentDeals, navigate }: { metrics: any; recentDeals: any[]; navigate: (path: string) => void }) {
  return (
    <div className="space-y-6">
      {/* Pipeline summary */}
      {metrics && (
        <div className="grid grid-cols-4 gap-4">
          <div className="bg-white rounded-lg p-4 shadow">
            <div className="text-2xl font-bold text-gray-900">{metrics.totalDeals ?? 0}</div>
            <div className="text-sm text-gray-500">Total Deals</div>
          </div>
          <div className="bg-white rounded-lg p-4 shadow">
            <div className="text-2xl font-bold text-green-600">
              ${((metrics.totalValue ?? 0) / 1000000).toFixed(1)}M
            </div>
            <div className="text-sm text-gray-500">Pipeline Value</div>
          </div>
          <div className="bg-white rounded-lg p-4 shadow">
            <div className="text-2xl font-bold text-indigo-600">
              ${((metrics.avgDealSize ?? 0) / 1000).toFixed(0)}K
            </div>
            <div className="text-sm text-gray-500">Avg Deal Size</div>
          </div>
          <div className="bg-white rounded-lg p-4 shadow">
            <div className="text-2xl font-bold text-purple-600">{metrics.avgProbability ?? 0}%</div>
            <div className="text-sm text-gray-500">Avg Probability</div>
          </div>
        </div>
      )}

      {/* Stage breakdown */}
      {metrics?.byStage && (
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="font-semibold text-gray-900 mb-3">Pipeline by Stage</h3>
          <div className="space-y-2">
            {metrics.byStage.map((s: any) => (
              <div key={s.stage} className="flex items-center gap-3">
                <span className="text-sm text-gray-600 w-32 truncate">{s.stage.replace(/_/g, ' ')}</span>
                <div className="flex-1 bg-gray-100 rounded-full h-2">
                  <div
                    className="bg-indigo-500 rounded-full h-2"
                    style={{ width: `${Math.min((s.count / (metrics.totalDeals || 1)) * 100, 100)}%` }}
                  />
                </div>
                <span className="text-sm font-medium text-gray-900 w-8 text-right">{s.count}</span>
                <span className="text-xs text-gray-500 w-20 text-right">
                  ${(s.totalValue / 1000).toFixed(0)}K
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent deals */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
          <h3 className="font-semibold text-gray-900">Recent Deals</h3>
          <button
            onClick={() => navigate('/crm/deals/pipeline')}
            className="text-sm text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
          >
            View Pipeline <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        {recentDeals.length === 0 ? (
          <div className="text-center py-8 text-gray-500">No deals yet</div>
        ) : (
          <div className="divide-y divide-gray-100">
            {recentDeals.map((d: any) => (
              <div key={d.id} className="px-4 py-3 flex items-center justify-between hover:bg-gray-50 cursor-pointer" onClick={() => navigate(`/crm/deals/${d.id}`)}>
                <div>
                  <div className="font-medium text-gray-900">{d.name}</div>
                  <div className="text-sm text-gray-500">{d.company?.name ?? 'No company'}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-medium text-gray-900">
                    {d.value ? `$${Number(d.value).toLocaleString()}` : '-'}
                  </div>
                  <span className="px-2 py-0.5 text-xs rounded bg-indigo-100 text-indigo-700">{d.stage}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ScheduleTab({ schedule, onToggle }: { schedule: Activity[]; onToggle: (id: string) => void }) {
  // Group by date
  const grouped = schedule.reduce((acc, a) => {
    const day = a.dueDate ? new Date(a.dueDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : 'Unscheduled';
    acc[day] = acc[day] || [];
    acc[day].push(a);
    return acc;
  }, {} as Record<string, Activity[]>);

  return (
    <div className="space-y-4">
      {schedule.length === 0 ? (
        <div className="bg-white rounded-lg shadow text-center py-12 text-gray-500">
          No upcoming calls or meetings scheduled.
        </div>
      ) : (
        Object.entries(grouped).map(([day, items]) => (
          <div key={day} className="bg-white rounded-lg shadow">
            <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
              <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                {day}
              </h3>
            </div>
            <div className="divide-y divide-gray-100">
              {items.map(a => {
                const Icon = a.type === 'CALL' ? Phone : Video;
                return (
                  <div key={a.id} className="px-4 py-3 flex items-center gap-4">
                    <button onClick={() => onToggle(a.id)} className="shrink-0">
                      {a.isCompleted ? (
                        <CheckCircle2 className="w-5 h-5 text-green-500" />
                      ) : (
                        <Circle className="w-5 h-5 text-gray-300 hover:text-indigo-400" />
                      )}
                    </button>
                    <div className={`p-2 rounded-lg ${a.type === 'CALL' ? 'bg-blue-50' : 'bg-purple-50'}`}>
                      <Icon className={`w-4 h-4 ${a.type === 'CALL' ? 'text-blue-600' : 'text-purple-600'}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className={`font-medium text-sm ${a.isCompleted ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                        {a.subject}
                      </div>
                      {a.contact && (
                        <div className="text-xs text-gray-500">
                          with {a.contact.firstName} {a.contact.lastName}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      {a.dueDate && (
                        <div className="text-sm text-gray-600 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {formatTime(a.dueDate)}
                        </div>
                      )}
                      {a.duration && (
                        <div className="text-xs text-gray-400">{a.duration} min</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

function ReferralTab({ referrals }: { referrals: ReferralContact[] }) {
  return (
    <div className="bg-white rounded-lg shadow overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-200">
        <h3 className="font-semibold text-gray-900 flex items-center gap-2">
          <Users className="w-4 h-4" />
          Referral Contacts
          <span className="text-sm font-normal text-gray-500">({referrals.length})</span>
        </h3>
      </div>

      {referrals.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          No referral contacts yet. Add contacts with source "Referral" to see them here.
        </div>
      ) : (
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500">Name</th>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500">Phone</th>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500">Email</th>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500">Referred By</th>
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500">Date Added</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {referrals.map(r => (
              <tr key={r.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <div className="font-medium text-gray-900">{r.firstName} {r.lastName}</div>
                  {r.company && <div className="text-xs text-gray-500">{r.company.name}</div>}
                </td>
                <td className="px-4 py-3 text-gray-600 text-sm">{r.phone ?? '-'}</td>
                <td className="px-4 py-3 text-gray-600 text-sm">{r.email ?? '-'}</td>
                <td className="px-4 py-3 text-sm">
                  {r.referredBy ? (
                    <span className="text-indigo-600">{r.referredBy.firstName} {r.referredBy.lastName}</span>
                  ) : (
                    <span className="text-gray-400">-</span>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-500 text-sm">{formatDate(r.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
