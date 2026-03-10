import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Search, ChevronLeft, ChevronRight, X, Trash2, Loader2, Package,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { productsApi, Product, ProductFilters, ProductCategory, ProductSubCategory } from '../services/products';
import { workspacesApi } from '../services/workspaces';

const CATEGORIES: ProductCategory[] = ['MUTUAL_FUND', 'INSURANCE', 'LOAN'];
const SUB_CATEGORIES: ProductSubCategory[] = ['LUMP_SUM', 'STP', 'SWP', 'TERM', 'HEALTH', 'PROJECT'];

const categoryLabels: Record<string, string> = {
  MUTUAL_FUND: 'Mutual Fund',
  INSURANCE: 'Insurance',
  LOAN: 'Loan',
};

const subCategoryLabels: Record<string, string> = {
  LUMP_SUM: 'Lump Sum',
  STP: 'STP',
  SWP: 'SWP',
  TERM: 'Term',
  HEALTH: 'Health',
  PROJECT: 'Project',
};

const categoryBadgeColors: Record<string, string> = {
  MUTUAL_FUND: 'bg-blue-100 text-blue-800',
  INSURANCE: 'bg-purple-100 text-purple-800',
  LOAN: 'bg-amber-100 text-amber-800',
};

interface CreateFormData {
  name: string;
  category: ProductCategory;
  subCategory: string;
  description: string;
  provider: string;
  commissionRate: string;
}

const emptyForm: CreateFormData = {
  name: '',
  category: 'MUTUAL_FUND',
  subCategory: '',
  description: '',
  provider: '',
  commissionRate: '',
};

export function ProductsListPage() {
  const navigate = useNavigate();
  const [workspaceId, setWorkspaceId] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<CreateFormData>({ ...emptyForm });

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
    loadProducts();
  }, [workspaceId, search, categoryFilter, meta.page]);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const filters: ProductFilters = { page: meta.page, limit: meta.limit };
      if (search) filters.search = search;
      if (categoryFilter) filters.category = categoryFilter;
      const res = await productsApi.list(workspaceId, filters);
      setProducts(res.data ?? []);
      if (res.meta) {
        setMeta(res.meta);
      }
    } catch {
      toast.error('Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('Product name is required'); return; }
    setCreating(true);
    try {
      await productsApi.create(workspaceId, {
        name: form.name.trim(),
        category: form.category,
        subCategory: form.subCategory ? (form.subCategory as ProductSubCategory) : undefined,
        description: form.description || undefined,
        provider: form.provider || undefined,
        commissionRate: form.commissionRate ? parseFloat(form.commissionRate) : undefined,
      });
      toast.success('Product created');
      setShowModal(false);
      setForm({ ...emptyForm });
      loadProducts();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to create product');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this product?')) return;
    try {
      await productsApi.delete(id);
      toast.success('Product deleted');
      loadProducts();
    } catch {
      toast.error('Failed to delete product');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Products</h1>
          <p className="text-sm text-gray-500 mt-1">Manage your product catalog</p>
        </div>
        <button onClick={() => setShowModal(true)} className="btn-primary flex items-center gap-2">
          <Plus className="h-4 w-4" /> Add Product
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search products..."
            className="input pl-10"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setMeta((m) => ({ ...m, page: 1 })); }}
          />
        </div>
        <select
          className="input w-auto"
          value={categoryFilter}
          onChange={(e) => { setCategoryFilter(e.target.value); setMeta((m) => ({ ...m, page: 1 })); }}
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabels[c]}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
          </div>
        ) : products.length === 0 ? (
          <div className="text-center py-16">
            <Package className="h-12 w-12 mx-auto text-gray-300 mb-3" />
            <p className="text-gray-500">No products yet</p>
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Sub-Category</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Provider</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Commission</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Investments</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {products.map((p) => (
                <tr
                  key={p.id}
                  className="hover:bg-gray-50 cursor-pointer"
                  onClick={() => navigate(`/crm/products/${p.id}`)}
                >
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{p.name}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${categoryBadgeColors[p.category] || 'bg-gray-100 text-gray-700'}`}>
                      {categoryLabels[p.category] || p.category}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{p.subCategory ? subCategoryLabels[p.subCategory] || p.subCategory : '—'}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{p.provider || '—'}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{p.commissionRate != null ? `${p.commissionRate}%` : '—'}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{p._count?.investments ?? 0}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${p.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'}`}>
                      {p.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDelete(p.id); }}
                      className="p-1 text-gray-400 hover:text-red-600"
                    >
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
            <button
              onClick={() => setMeta((m) => ({ ...m, page: m.page - 1 }))}
              disabled={meta.page <= 1}
              className="btn-secondary p-2"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => setMeta((m) => ({ ...m, page: m.page + 1 }))}
              disabled={meta.page >= meta.totalPages}
              className="btn-secondary p-2"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Create Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">Add Product</h2>
              <button onClick={() => setShowModal(false)} className="p-1 hover:bg-gray-100 rounded">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="label">Name *</label>
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Category *</label>
                  <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ProductCategory })}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{categoryLabels[c]}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Sub-Category</label>
                  <select className="input" value={form.subCategory} onChange={(e) => setForm({ ...form, subCategory: e.target.value })}>
                    <option value="">None</option>
                    {SUB_CATEGORIES.map((s) => <option key={s} value={s}>{subCategoryLabels[s]}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Provider</label>
                <input className="input" placeholder="e.g. HDFC, ICICI, SBI" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} />
              </div>
              <div>
                <label className="label">Commission Rate (%)</label>
                <input className="input" type="number" step="0.01" min="0" max="100" value={form.commissionRate} onChange={(e) => setForm({ ...form, commissionRate: e.target.value })} />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea className="input min-h-[80px] resize-none" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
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
