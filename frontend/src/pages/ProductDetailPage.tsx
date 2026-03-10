import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Edit2, Loader2, Save, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { productsApi, Product, ProductCategory, ProductSubCategory } from '../services/products';

const categoryLabels: Record<string, string> = {
  MUTUAL_FUND: 'Mutual Fund', INSURANCE: 'Insurance', LOAN: 'Loan',
};
const subCategoryLabels: Record<string, string> = {
  LUMP_SUM: 'Lump Sum', STP: 'STP', SWP: 'SWP', TERM: 'Term', HEALTH: 'Health', PROJECT: 'Project',
};
const CATEGORIES: ProductCategory[] = ['MUTUAL_FUND', 'INSURANCE', 'LOAN'];
const SUB_CATEGORIES: ProductSubCategory[] = ['LUMP_SUM', 'STP', 'SWP', 'TERM', 'HEALTH', 'PROJECT'];

export function ProductDetailPage() {
  const { productId } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<any>({});

  useEffect(() => {
    if (!productId) return;
    (async () => {
      try {
        const res = await productsApi.get(productId);
        const d = res.data!;
        setProduct(d);
        setForm({
          name: d.name,
          category: d.category,
          subCategory: d.subCategory || '',
          description: d.description || '',
          provider: d.provider || '',
          commissionRate: d.commissionRate?.toString() || '',
          isActive: d.isActive,
        });
      } catch {
        toast.error('Failed to load product');
      } finally {
        setLoading(false);
      }
    })();
  }, [productId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await productsApi.update(productId!, {
        name: form.name,
        category: form.category,
        subCategory: form.subCategory || undefined,
        description: form.description || undefined,
        provider: form.provider || undefined,
        commissionRate: form.commissionRate ? parseFloat(form.commissionRate) : undefined,
        isActive: form.isActive,
      });
      setProduct(res.data!);
      setEditing(false);
      toast.success('Product updated');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to update');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-blue-600" /></div>;
  }

  if (!product) {
    return <div className="text-center py-20"><p className="text-gray-500">Product not found</p></div>;
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/crm/products')} className="p-2 hover:bg-gray-100 rounded-lg">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">{product.name}</h1>
          <p className="text-sm text-gray-500">{categoryLabels[product.category]} {product.subCategory ? `/ ${subCategoryLabels[product.subCategory]}` : ''}</p>
        </div>
        {!editing ? (
          <button onClick={() => setEditing(true)} className="btn-secondary flex items-center gap-2">
            <Edit2 className="h-4 w-4" /> Edit
          </button>
        ) : (
          <div className="flex gap-2">
            <button onClick={() => setEditing(false)} className="btn-secondary flex items-center gap-2"><X className="h-4 w-4" /> Cancel</button>
            <button onClick={handleSave} disabled={saving} className="btn-primary flex items-center gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
            </button>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        {editing ? (
          <div className="space-y-4">
            <div>
              <label className="label">Name</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Category</label>
                <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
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
              <input className="input" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} />
            </div>
            <div>
              <label className="label">Commission Rate (%)</label>
              <input className="input" type="number" step="0.01" value={form.commissionRate} onChange={(e) => setForm({ ...form, commissionRate: e.target.value })} />
            </div>
            <div>
              <label className="label">Description</label>
              <textarea className="input min-h-[80px] resize-none" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="flex items-center gap-2">
              <input type="checkbox" id="isActive" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="rounded" />
              <label htmlFor="isActive" className="text-sm">Active</label>
            </div>
          </div>
        ) : (
          <dl className="grid grid-cols-2 gap-4">
            <div><dt className="text-xs text-gray-500 uppercase">Category</dt><dd className="text-sm font-medium">{categoryLabels[product.category]}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Sub-Category</dt><dd className="text-sm font-medium">{product.subCategory ? subCategoryLabels[product.subCategory] : '—'}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Provider</dt><dd className="text-sm font-medium">{product.provider || '—'}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Commission Rate</dt><dd className="text-sm font-medium">{product.commissionRate != null ? `${product.commissionRate}%` : '—'}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Status</dt><dd className="text-sm font-medium">{product.isActive ? 'Active' : 'Inactive'}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Investments</dt><dd className="text-sm font-medium">{product._count?.investments ?? 0}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-gray-500 uppercase">Description</dt><dd className="text-sm">{product.description || '—'}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Created</dt><dd className="text-sm">{new Date(product.createdAt).toLocaleDateString()}</dd></div>
            <div><dt className="text-xs text-gray-500 uppercase">Created By</dt><dd className="text-sm">{product.createdBy ? `${product.createdBy.firstName} ${product.createdBy.lastName}` : '—'}</dd></div>
          </dl>
        )}
      </div>
    </div>
  );
}
