import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Edit2, Loader2, Save, X, CheckCircle, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { serviceTasksApi, ServiceTask, ServiceTaskType, Priority } from '../services/serviceTasks';

const TASK_TYPES: ServiceTaskType[] = ['PORTFOLIO_REVIEW', 'GOAL_TRACKING', 'GAP_ANALYSIS', 'CASH_FLOW_REVIEW', 'GENERAL'];
const PRIORITIES: Priority[] = ['LOW', 'MEDIUM', 'HIGH'];

const typeLabels: Record<string, string> = {
  PORTFOLIO_REVIEW: 'Portfolio Review', GOAL_TRACKING: 'Goal Tracking',
  GAP_ANALYSIS: 'Gap Analysis', CASH_FLOW_REVIEW: 'Cash Flow Review', GENERAL: 'General',
};

const statusBadgeColors: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800', IN_PROGRESS: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-emerald-100 text-emerald-800', OVERDUE: 'bg-red-100 text-red-800',
};
const priorityBadgeColors: Record<string, string> = {
  LOW: 'bg-gray-100 text-gray-700', MEDIUM: 'bg-amber-100 text-amber-800', HIGH: 'bg-red-100 text-red-800',
};

export function ServiceTaskDetailPage() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const [task, setTask] = useState<ServiceTask | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [form, setForm] = useState<any>({});

  useEffect(() => {
    if (!taskId) return;
    (async () => {
      try {
        const res = await serviceTasksApi.get(taskId);
        const d = res.data!;
        setTask(d);
        setForm({
          title: d.title,
          type: d.type,
          priority: d.priority,
          status: d.status,
          dueDate: d.dueDate?.split('T')[0] || '',
          description: d.description || '',
        });
      } catch {
        toast.error('Failed to load task');
      } finally {
        setLoading(false);
      }
    })();
  }, [taskId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await serviceTasksApi.update(taskId!, {
        title: form.title,
        type: form.type,
        priority: form.priority,
        dueDate: form.dueDate,
        description: form.description || undefined,
      });
      setTask(res.data!);
      setEditing(false);
      toast.success('Task updated');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to update');
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async () => {
    setCompleting(true);
    try {
      const res = await serviceTasksApi.complete(taskId!);
      setTask(res.data!.completed);
      if (res.data!.nextTask) {
        toast.success('Completed! Next recurring task created.');
      } else {
        toast.success('Task completed');
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to complete');
    } finally {
      setCompleting(false);
    }
  };

  const isOverdue = task && new Date(task.dueDate) < new Date() && task.status !== 'COMPLETED';

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-blue-600" /></div>;
  if (!task) return <div className="text-center py-20"><p className="text-gray-500">Task not found</p></div>;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/crm/service-tasks')} className="p-2 hover:bg-gray-100 rounded-lg"><ArrowLeft className="h-5 w-5" /></button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">{task.title}</h1>
          <p className="text-sm text-gray-500">{typeLabels[task.type]} &middot; {task.contact ? `${task.contact.firstName} ${task.contact.lastName}` : ''}</p>
        </div>
        <span className={`px-3 py-1 text-sm font-medium rounded-full ${statusBadgeColors[isOverdue ? 'OVERDUE' : task.status]}`}>
          {isOverdue ? 'OVERDUE' : task.status}
        </span>
      </div>

      {/* Action buttons */}
      <div className="flex gap-2">
        {task.status !== 'COMPLETED' && (
          <button onClick={handleComplete} disabled={completing} className="btn-primary flex items-center gap-2">
            {completing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />} Mark Complete
          </button>
        )}
        {!editing ? (
          <button onClick={() => setEditing(true)} className="btn-secondary flex items-center gap-2"><Edit2 className="h-4 w-4" /> Edit</button>
        ) : (
          <>
            <button onClick={() => setEditing(false)} className="btn-secondary flex items-center gap-2"><X className="h-4 w-4" /> Cancel</button>
            <button onClick={handleSave} disabled={saving} className="btn-primary flex items-center gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
            </button>
          </>
        )}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        {editing ? (
          <div className="space-y-4">
            <div><label className="label">Title</label><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-cols-3 gap-4">
              <div><label className="label">Type</label><select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{TASK_TYPES.map((t) => <option key={t} value={t}>{typeLabels[t]}</option>)}</select></div>
              <div><label className="label">Priority</label><select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>{PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}</select></div>
              <div><label className="label">Due Date</label><input className="input" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></div>
            </div>
            <div><label className="label">Description</label><textarea className="input min-h-[80px] resize-none" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          </div>
        ) : (
          <div className="space-y-6">
            <dl className="grid grid-cols-2 gap-4">
              <div><dt className="text-xs text-gray-500 uppercase">Type</dt><dd className="text-sm font-medium">{typeLabels[task.type]}</dd></div>
              <div><dt className="text-xs text-gray-500 uppercase">Priority</dt><dd><span className={`px-2 py-0.5 text-xs font-medium rounded-full ${priorityBadgeColors[task.priority]}`}>{task.priority}</span></dd></div>
              <div><dt className="text-xs text-gray-500 uppercase">Due Date</dt><dd className={`text-sm font-medium ${isOverdue ? 'text-red-600' : ''}`}>{new Date(task.dueDate).toLocaleDateString()}</dd></div>
              <div><dt className="text-xs text-gray-500 uppercase">Status</dt><dd><span className={`px-2 py-0.5 text-xs font-medium rounded-full ${statusBadgeColors[task.status]}`}>{task.status}</span></dd></div>
              {task.completionDate && (
                <div><dt className="text-xs text-gray-500 uppercase">Completed</dt><dd className="text-sm">{new Date(task.completionDate).toLocaleDateString()}</dd></div>
              )}
              <div>
                <dt className="text-xs text-gray-500 uppercase">Client</dt>
                <dd>{task.contact ? (
                  <Link to={`/crm/contacts/${task.contactId}`} className="text-sm text-blue-600 hover:underline">{task.contact.firstName} {task.contact.lastName}</Link>
                ) : '—'}</dd>
              </div>
              <div><dt className="text-xs text-gray-500 uppercase">Assigned To</dt><dd className="text-sm">{task.assignedTo ? `${task.assignedTo.firstName} ${task.assignedTo.lastName}` : '—'}</dd></div>
            </dl>

            {/* Recurrence info */}
            {task.isRecurring && (
              <div className="flex items-center gap-2 p-3 bg-blue-50 rounded-lg">
                <RefreshCw className="h-4 w-4 text-blue-600" />
                <span className="text-sm text-blue-800">Recurring {task.recurrenceFrequency?.toLowerCase()}</span>
              </div>
            )}

            {task.description && (
              <div>
                <h3 className="text-sm font-medium text-gray-500 uppercase mb-2">Description</h3>
                <p className="text-sm text-gray-700 whitespace-pre-wrap">{task.description}</p>
              </div>
            )}

            <div className="pt-2 border-t">
              <dl className="grid grid-cols-2 gap-4 text-xs text-gray-500">
                <div>Created: {new Date(task.createdAt).toLocaleDateString()}</div>
                <div>By: {task.createdBy ? `${task.createdBy.firstName} ${task.createdBy.lastName}` : '—'}</div>
              </dl>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
