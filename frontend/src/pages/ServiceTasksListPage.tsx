import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, ChevronLeft, ChevronRight, X, Trash2, Loader2, ClipboardCheck, AlertTriangle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { serviceTasksApi, ServiceTask, ServiceTaskFilters, ServiceTaskType, Priority, RecurrenceFrequency } from '../services/serviceTasks';
import { contactsApi, Contact } from '../services/contacts';
import { workspacesApi } from '../services/workspaces';

const TASK_TYPES: ServiceTaskType[] = ['PORTFOLIO_REVIEW', 'GOAL_TRACKING', 'GAP_ANALYSIS', 'CASH_FLOW_REVIEW', 'GENERAL'];
const PRIORITIES: Priority[] = ['LOW', 'MEDIUM', 'HIGH'];
const FREQUENCIES: RecurrenceFrequency[] = ['WEEKLY', 'MONTHLY', 'QUARTERLY', 'ANNUALLY'];

const typeLabels: Record<string, string> = {
  PORTFOLIO_REVIEW: 'Portfolio Review',
  GOAL_TRACKING: 'Goal Tracking',
  GAP_ANALYSIS: 'Gap Analysis',
  CASH_FLOW_REVIEW: 'Cash Flow Review',
  GENERAL: 'General',
};

const statusBadgeColors: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  IN_PROGRESS: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-emerald-100 text-emerald-800',
  OVERDUE: 'bg-red-100 text-red-800',
};

const priorityBadgeColors: Record<string, string> = {
  LOW: 'bg-gray-100 text-gray-700',
  MEDIUM: 'bg-amber-100 text-amber-800',
  HIGH: 'bg-red-100 text-red-800',
};

interface CreateFormData {
  contactId: string;
  type: ServiceTaskType;
  priority: Priority;
  title: string;
  description: string;
  dueDate: string;
  isRecurring: boolean;
  recurrenceFrequency: string;
}

const emptyForm: CreateFormData = {
  contactId: '',
  type: 'GENERAL',
  priority: 'MEDIUM',
  title: '',
  description: '',
  dueDate: '',
  isRecurring: false,
  recurrenceFrequency: '',
};

export function ServiceTasksListPage() {
  const navigate = useNavigate();
  const [workspaceId, setWorkspaceId] = useState('');
  const [tasks, setTasks] = useState<ServiceTask[]>([]);
  const [overdueTasks, setOverdueTasks] = useState<ServiceTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });

  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [showOverdue, setShowOverdue] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<CreateFormData>({ ...emptyForm });
  const [contacts, setContacts] = useState<Contact[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const res = await workspacesApi.list();
        const workspaces = res.data?.workspaces ?? [];
        if (workspaces.length > 0) setWorkspaceId(workspaces[0].id);
      } catch { /* ignore */ }
    })();
  }, []);

  useEffect(() => {
    if (!workspaceId) return;
    loadTasks();
    loadOverdue();
  }, [workspaceId, statusFilter, typeFilter, meta.page]);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const filters: ServiceTaskFilters = { page: meta.page, limit: meta.limit };
      if (statusFilter) filters.status = statusFilter;
      if (typeFilter) filters.type = typeFilter;
      const res = await serviceTasksApi.list(workspaceId, filters);
      setTasks(res.data ?? []);
      if (res.meta) setMeta(res.meta);
    } catch {
      toast.error('Failed to load service tasks');
    } finally {
      setLoading(false);
    }
  };

  const loadOverdue = async () => {
    try {
      const res = await serviceTasksApi.listOverdue(workspaceId);
      setOverdueTasks(res.data ?? []);
    } catch { /* ignore */ }
  };

  const openCreateModal = async () => {
    setShowModal(true);
    try {
      const res = await contactsApi.list(workspaceId, { limit: 100 });
      setContacts(res.data ?? []);
    } catch { /* ignore */ }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.contactId || !form.title || !form.dueDate) {
      toast.error('Contact, title, and due date are required');
      return;
    }
    setCreating(true);
    try {
      await serviceTasksApi.create(workspaceId, {
        contactId: form.contactId,
        type: form.type,
        priority: form.priority,
        title: form.title,
        description: form.description || undefined,
        dueDate: form.dueDate,
        isRecurring: form.isRecurring,
        recurrenceFrequency: form.isRecurring && form.recurrenceFrequency ? (form.recurrenceFrequency as RecurrenceFrequency) : undefined,
      });
      toast.success('Service task created');
      setShowModal(false);
      setForm({ ...emptyForm });
      loadTasks();
      loadOverdue();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to create');
    } finally {
      setCreating(false);
    }
  };

  const handleComplete = async (id: string) => {
    try {
      const res = await serviceTasksApi.complete(id);
      toast.success(res.data?.nextTask ? 'Completed! Next recurring task created.' : 'Task completed');
      loadTasks();
      loadOverdue();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to complete');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this task?')) return;
    try {
      await serviceTasksApi.delete(id);
      toast.success('Task deleted');
      loadTasks();
      loadOverdue();
    } catch {
      toast.error('Failed to delete');
    }
  };

  const isOverdue = (task: ServiceTask) => new Date(task.dueDate) < new Date() && task.status !== 'COMPLETED';

  const displayedTasks = showOverdue ? overdueTasks : tasks;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Service Tasks</h1>
          <p className="text-sm text-gray-500 mt-1">Client servicing workflows and reviews</p>
        </div>
        <button onClick={openCreateModal} className="btn-primary flex items-center gap-2">
          <Plus className="h-4 w-4" /> New Task
        </button>
      </div>

      {/* Overdue alert */}
      {overdueTasks.length > 0 && (
        <button
          onClick={() => setShowOverdue(!showOverdue)}
          className={`w-full flex items-center gap-3 p-3 rounded-lg border transition-colors ${showOverdue ? 'bg-red-50 border-red-200' : 'bg-red-50 border-red-100 hover:border-red-200'}`}
        >
          <AlertTriangle className="h-5 w-5 text-red-500" />
          <span className="text-sm font-medium text-red-800">{overdueTasks.length} overdue task{overdueTasks.length > 1 ? 's' : ''}</span>
          <span className="text-xs text-red-600 ml-auto">{showOverdue ? 'Show all' : 'View overdue'}</span>
        </button>
      )}

      {/* Filters */}
      {!showOverdue && (
        <div className="flex gap-3 flex-wrap">
          <select className="input w-auto" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setMeta((m) => ({ ...m, page: 1 })); }}>
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
          </select>
          <select className="input w-auto" value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setMeta((m) => ({ ...m, page: 1 })); }}>
            <option value="">All Types</option>
            {TASK_TYPES.map((t) => <option key={t} value={t}>{typeLabels[t]}</option>)}
          </select>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-blue-600" /></div>
        ) : displayedTasks.length === 0 ? (
          <div className="text-center py-16">
            <ClipboardCheck className="h-12 w-12 mx-auto text-gray-300 mb-3" />
            <p className="text-gray-500">{showOverdue ? 'No overdue tasks' : 'No service tasks yet'}</p>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Title</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Priority</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Due Date</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {displayedTasks.map((task) => (
                <tr key={task.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => navigate(`/crm/service-tasks/${task.id}`)}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-gray-900">{task.title}</span>
                      {task.isRecurring && <span className="text-xs bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded">Recurring</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{task.contact ? `${task.contact.firstName} ${task.contact.lastName}` : '—'}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{typeLabels[task.type] || task.type}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${priorityBadgeColors[task.priority]}`}>{task.priority}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-sm ${isOverdue(task) ? 'text-red-600 font-medium' : 'text-gray-600'}`}>
                      {new Date(task.dueDate).toLocaleDateString()}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${statusBadgeColors[isOverdue(task) ? 'OVERDUE' : task.status]}`}>
                      {isOverdue(task) ? 'OVERDUE' : task.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {task.status !== 'COMPLETED' && (
                        <button
                          onClick={(e) => { e.stopPropagation(); handleComplete(task.id); }}
                          className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"
                          title="Mark complete"
                        >
                          <ClipboardCheck className="h-4 w-4" />
                        </button>
                      )}
                      <button onClick={(e) => { e.stopPropagation(); handleDelete(task.id); }} className="p-1 text-gray-400 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {!showOverdue && meta.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-500">Showing {(meta.page - 1) * meta.limit + 1}–{Math.min(meta.page * meta.limit, meta.total)} of {meta.total}</p>
          <div className="flex gap-2">
            <button onClick={() => setMeta((m) => ({ ...m, page: m.page - 1 }))} disabled={meta.page <= 1} className="btn-secondary p-2"><ChevronLeft className="h-4 w-4" /></button>
            <button onClick={() => setMeta((m) => ({ ...m, page: m.page + 1 }))} disabled={meta.page >= meta.totalPages} className="btn-secondary p-2"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      )}

      {/* Create Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">New Service Task</h2>
              <button onClick={() => setShowModal(false)} className="p-1 hover:bg-gray-100 rounded"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="label">Client *</label>
                <select className="input" value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value })}>
                  <option value="">Select client...</option>
                  {contacts.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Title *</label>
                <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Q1 Portfolio Review" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Type</label>
                  <select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ServiceTaskType })}>
                    {TASK_TYPES.map((t) => <option key={t} value={t}>{typeLabels[t]}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Priority</label>
                  <select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}>
                    {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Due Date *</label>
                <input className="input" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea className="input min-h-[60px] resize-none" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="flex items-center gap-3">
                <input type="checkbox" id="isRecurring" checked={form.isRecurring} onChange={(e) => setForm({ ...form, isRecurring: e.target.checked })} className="rounded" />
                <label htmlFor="isRecurring" className="text-sm">Recurring task</label>
                {form.isRecurring && (
                  <select className="input w-auto ml-auto" value={form.recurrenceFrequency} onChange={(e) => setForm({ ...form, recurrenceFrequency: e.target.value })}>
                    <option value="">Select frequency</option>
                    {FREQUENCIES.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                )}
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="btn-secondary flex-1" disabled={creating}>Cancel</button>
                <button type="submit" className="btn-primary flex-1" disabled={creating}>
                  {creating ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating...</> : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
