import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Search, ChevronLeft, ChevronRight, X, Trash2, Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { dealsApi, Deal, DealFilters } from '../services/deals';
import { workspacesApi } from '../services/workspaces';

const DEAL_STAGES = [
  'SOURCING', 'SCREENING', 'DUE_DILIGENCE', 'IC_REVIEW', 'TERM_SHEET',
  'NEGOTIATION', 'CLOSED_WON', 'CLOSED_LOST', 'ON_HOLD',
] as const;

const DEAL_TYPES = ['INVESTMENT', 'FUNDRAISING', 'CO_INVESTMENT', 'SECONDARY', 'EXIT'] as const;

const stageBadgeColors: Record<string, string> = {
  SOURCING: 'bg-slate-100 text-slate-700',
  SCREENING: 'bg-blue-100 text-blue-800',
  DUE_DILIGENCE: 'bg-indigo-100 text-indigo-800',
  IC_REVIEW: 'bg-violet-100 text-violet-800',
  TERM_SHEET: 'bg-purple-100 text-purple-800',
  NEGOTIATION: 'bg-amber-100 text-amber-800',
  CLOSED_WON: 'bg-emerald-100 text-emerald-800',
  CLOSED_LOST: 'bg-red-100 text-red-700',
  ON_HOLD: 'bg-gray-100 text-gray-600',
};

const typeBadgeColors: Record<string, string> = {
  INVESTMENT: 'bg-green-100 text-green-800',
  FUNDRAISING: 'bg-teal-100 text-teal-800',
  CO_INVESTMENT: 'bg-cyan-100 text-cyan-800',
  SECONDARY: 'bg-sky-100 text-sky-800',
  EXIT: 'bg-orange-100 text-orange-800',
};

function formatCurrency(value: number | null): string {
  if (value == null) return '-';
  return '$' + value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '-';
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '-';
  }
}

interface CreateFormData {
  name: string;
  type: string;
  stage: string;
  value: string;
  probability: string;
  expectedClose: string;
  description: string;
  companyId: string;
}

const emptyForm: CreateFormData = {
  name: '',
  type: 'INVESTMENT',
  stage: 'SOURCING',
  value: '',
  probability: '',
  expectedClose: '',
  description: '',
  companyId: '',
};

export function DealsListPage() {
  const navigate = useNavigate();

  const [workspaceId, setWorkspaceId] = useState<string>('');
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });

  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<CreateFormData>({ ...emptyForm });

  // Load workspaces on mount, auto-select first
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

  // Fetch deals when workspace, filters, or page change
  useEffect(() => {
    if (!workspaceId) return;
    fetchDeals();
  }, [workspaceId, search, stageFilter, typeFilter, meta.page]);

  const fetchDeals = async () => {
    setLoading(true);
    try {
      const filters: DealFilters = {
        page: meta.page,
        limit: meta.limit,
        ...(search && { search }),
        ...(stageFilter && { stage: stageFilter }),
        ...(typeFilter && { type: typeFilter }),
      };
      const res = await dealsApi.list(workspaceId, filters);
      setDeals(res.data ?? []);
      if (res.meta) {
        setMeta(res.meta);
      }
    } catch {
      toast.error('Failed to load deals');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this deal?')) return;
    try {
      await dealsApi.delete(id);
      toast.success('Deal deleted');
      fetchDeals();
    } catch {
      toast.error('Failed to delete deal');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Deal name is required');
      return;
    }
    setCreating(true);
    try {
      const payload: Record<string, unknown> = {
        name: form.name,
        type: form.type,
        stage: form.stage,
      };
      if (form.value) payload.value = parseFloat(form.value);
      if (form.probability) payload.probability = parseFloat(form.probability);
      if (form.expectedClose) payload.expectedClose = form.expectedClose;
      if (form.description) payload.description = form.description;
      if (form.companyId) payload.companyId = form.companyId;

      await dealsApi.create(workspaceId, payload as any);
      toast.success('Deal created');
      setShowModal(false);
      setForm({ ...emptyForm });
      fetchDeals();
    } catch {
      toast.error('Failed to create deal');
    } finally {
      setCreating(false);
    }
  };

  const setPage = (p: number) => {
    setMeta((prev) => ({ ...prev, page: p }));
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Deals</h1>
            <p className="text-sm text-gray-500 mt-1">
              {meta.total} deal{meta.total !== 1 ? 's' : ''} total
            </p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            New Deal
          </button>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search deals..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>
            <select
              value={stageFilter}
              onChange={(e) => { setStageFilter(e.target.value); setPage(1); }}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            >
              <option value="">All Stages</option>
              {DEAL_STAGES.map((s) => (
                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            >
              <option value="">All Types</option>
              {DEAL_TYPES.map((t) => (
                <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              <span className="ml-2 text-gray-500 text-sm">Loading deals...</span>
            </div>
          ) : deals.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-gray-500 text-sm">No deals found</p>
              <button
                onClick={() => setShowModal(true)}
                className="mt-3 text-emerald-600 hover:text-emerald-700 text-sm font-medium"
              >
                Create your first deal
              </button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Company</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Stage</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Type</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Value</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Probability</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Expected Close</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {deals.map((deal) => (
                      <tr key={deal.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3">
                          <button
                            onClick={() => navigate(`/crm/deals/${deal.id}`)}
                            className="text-sm font-medium text-emerald-700 hover:text-emerald-900 hover:underline"
                          >
                            {deal.name}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">
                          {deal.company?.name ?? '-'}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${stageBadgeColors[deal.stage] ?? 'bg-gray-100 text-gray-700'}`}>
                            {deal.stage.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${typeBadgeColors[deal.type] ?? 'bg-gray-100 text-gray-700'}`}>
                            {deal.type.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700 text-right font-medium">
                          {formatCurrency(deal.value)}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600 text-right">
                          {deal.probability != null ? `${deal.probability}%` : '-'}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">
                          {formatDate(deal.expectedClose)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => handleDelete(deal.id)}
                            className="text-gray-400 hover:text-red-600 transition-colors p-1"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {meta.totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
                  <p className="text-sm text-gray-500">
                    Page {meta.page} of {meta.totalPages}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setPage(meta.page - 1)}
                      disabled={meta.page <= 1}
                      className="inline-flex items-center px-3 py-1.5 text-sm border border-gray-300 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4 mr-1" /> Prev
                    </button>
                    <button
                      onClick={() => setPage(meta.page + 1)}
                      disabled={meta.page >= meta.totalPages}
                      className="inline-flex items-center px-3 py-1.5 text-sm border border-gray-300 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors"
                    >
                      Next <ChevronRight className="w-4 h-4 ml-1" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/50" onClick={() => setShowModal(false)} />
          <div className="relative bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">New Deal</h2>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {DEAL_TYPES.map((t) => (
                      <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Stage</label>
                  <select
                    value={form.stage}
                    onChange={(e) => setForm({ ...form, stage: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {DEAL_STAGES.map((s) => (
                      <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Value ($)</label>
                  <input
                    type="number"
                    value={form.value}
                    onChange={(e) => setForm({ ...form, value: e.target.value })}
                    placeholder="0"
                    min="0"
                    step="any"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Probability (%)</label>
                  <input
                    type="number"
                    value={form.probability}
                    onChange={(e) => setForm({ ...form, probability: e.target.value })}
                    placeholder="0"
                    min="0"
                    max="100"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Expected Close Date</label>
                <input
                  type="date"
                  value={form.expectedClose}
                  onChange={(e) => setForm({ ...form, expectedClose: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={3}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Company ID (optional)</label>
                <input
                  type="text"
                  value={form.companyId}
                  onChange={(e) => setForm({ ...form, companyId: e.target.value })}
                  placeholder="Paste company ID"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                >
                  {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                  Create Deal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
