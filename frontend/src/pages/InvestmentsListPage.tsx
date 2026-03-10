import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, ChevronLeft, ChevronRight, X, Trash2, Loader2, TrendingUp,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { investmentsApi, Investment, InvestmentFilters, InvestmentSummary, InvestmentStatus } from '../services/investments';
import { contactsApi, Contact } from '../services/contacts';
import { productsApi, Product } from '../services/products';
import { workspacesApi } from '../services/workspaces';

const STATUSES: InvestmentStatus[] = ['PENDING', 'ACTIVE', 'MATURED', 'CANCELLED'];

const statusBadgeColors: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  ACTIVE: 'bg-emerald-100 text-emerald-800',
  MATURED: 'bg-blue-100 text-blue-800',
  CANCELLED: 'bg-red-100 text-red-800',
};

const formatCurrency = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

interface CreateFormData {
  contactId: string;
  productId: string;
  amount: string;
  purchaseDate: string;
  status: InvestmentStatus;
  renewalDate: string;
  maturityDate: string;
  notes: string;
  reference: string;
}

const emptyForm: CreateFormData = {
  contactId: '',
  productId: '',
  amount: '',
  purchaseDate: new Date().toISOString().split('T')[0],
  status: 'PENDING',
  renewalDate: '',
  maturityDate: '',
  notes: '',
  reference: '',
};

export function InvestmentsListPage() {
  const navigate = useNavigate();
  const [workspaceId, setWorkspaceId] = useState('');
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [summary, setSummary] = useState<InvestmentSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [statusFilter, setStatusFilter] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<CreateFormData>({ ...emptyForm });

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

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
    loadInvestments();
    loadSummary();
  }, [workspaceId, statusFilter, meta.page]);

  const loadInvestments = async () => {
    setLoading(true);
    try {
      const filters: InvestmentFilters = { page: meta.page, limit: meta.limit };
      if (statusFilter) filters.status = statusFilter;
      const res = await investmentsApi.list(workspaceId, filters);
      setInvestments(res.data ?? []);
      if (res.meta) setMeta(res.meta);
    } catch {
      toast.error('Failed to load investments');
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async () => {
    try {
      const res = await investmentsApi.summary(workspaceId);
      setSummary(res.data ?? null);
    } catch { /* ignore */ }
  };

  const openCreateModal = async () => {
    setShowModal(true);
    try {
      const [cRes, pRes] = await Promise.all([
        contactsApi.list(workspaceId, { limit: 100 }),
        productsApi.list(workspaceId, { limit: 100 }),
      ]);
      setContacts(cRes.data ?? []);
      setProducts(pRes.data ?? []);
    } catch { /* ignore */ }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.contactId || !form.productId || !form.amount) {
      toast.error('Contact, product, and amount are required');
      return;
    }
    setCreating(true);
    try {
      await investmentsApi.create(workspaceId, {
        contactId: form.contactId,
        productId: form.productId,
        amount: parseFloat(form.amount),
        purchaseDate: form.purchaseDate,
        status: form.status,
        renewalDate: form.renewalDate || undefined,
        maturityDate: form.maturityDate || undefined,
        notes: form.notes || undefined,
        reference: form.reference || undefined,
      });
      toast.success('Investment created');
      setShowModal(false);
      setForm({ ...emptyForm });
      loadInvestments();
      loadSummary();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to create investment');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this investment?')) return;
    try {
      await investmentsApi.delete(id);
      toast.success('Investment deleted');
      loadInvestments();
      loadSummary();
    } catch {
      toast.error('Failed to delete');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Investments</h1>
          <p className="text-sm text-gray-500 mt-1">Track client investments and AUM</p>
        </div>
        <button onClick={openCreateModal} className="btn-primary flex items-center gap-2">
          <Plus className="h-4 w-4" /> New Investment
        </button>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-xs text-gray-500 uppercase">Total AUM</p>
            <p className="text-xl font-bold text-gray-900 mt-1">{formatCurrency(summary.totalAUM)}</p>
          </div>
          {summary.byStatus.map((s) => (
            <div key={s.status} className="bg-white rounded-xl border border-gray-200 p-4">
              <p className="text-xs text-gray-500 uppercase">{s.status}</p>
              <p className="text-xl font-bold text-gray-900 mt-1">{s.count}</p>
              <p className="text-xs text-gray-500">{formatCurrency(s.amount)}</p>
            </div>
          ))}
        </div>
      )}

      {/* Filter */}
      <div className="flex gap-3">
        <select
          className="input w-auto"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setMeta((m) => ({ ...m, page: 1 })); }}
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-blue-600" /></div>
        ) : investments.length === 0 ? (
          <div className="text-center py-16">
            <TrendingUp className="h-12 w-12 mx-auto text-gray-300 mb-3" />
            <p className="text-gray-500">No investments yet</p>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Product</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Amount</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reference</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {investments.map((inv) => (
                <tr key={inv.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => navigate(`/crm/investments/${inv.id}`)}>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">
                    {inv.contact ? `${inv.contact.firstName} ${inv.contact.lastName}` : '—'}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{inv.product?.name || '—'}</td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{formatCurrency(inv.amount)}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{new Date(inv.purchaseDate).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${statusBadgeColors[inv.status]}`}>{inv.status}</span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{inv.reference || '—'}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={(e) => { e.stopPropagation(); handleDelete(inv.id); }} className="p-1 text-gray-400 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-500">
            Showing {(meta.page - 1) * meta.limit + 1}–{Math.min(meta.page * meta.limit, meta.total)} of {meta.total}
          </p>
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
              <h2 className="text-xl font-bold text-gray-900">New Investment</h2>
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
                <label className="label">Product *</label>
                <select className="input" value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}>
                  <option value="">Select product...</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.category})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Amount (INR) *</label>
                  <input className="input" type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
                </div>
                <div>
                  <label className="label">Status</label>
                  <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as InvestmentStatus })}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Purchase Date *</label>
                  <input className="input" type="date" value={form.purchaseDate} onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })} />
                </div>
                <div>
                  <label className="label">Maturity Date</label>
                  <input className="input" type="date" value={form.maturityDate} onChange={(e) => setForm({ ...form, maturityDate: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="label">Reference</label>
                <input className="input" placeholder="Policy/folio number" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
              </div>
              <div>
                <label className="label">Notes</label>
                <textarea className="input min-h-[60px] resize-none" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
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
