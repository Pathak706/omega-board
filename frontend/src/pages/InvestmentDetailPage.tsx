import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Edit2, Loader2, Save, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { investmentsApi, Investment, InvestmentStatus } from '../services/investments';

const STATUSES: InvestmentStatus[] = ['PENDING', 'ACTIVE', 'MATURED', 'CANCELLED'];
const statusBadgeColors: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  ACTIVE: 'bg-emerald-100 text-emerald-800',
  MATURED: 'bg-blue-100 text-blue-800',
  CANCELLED: 'bg-red-100 text-red-800',
};
const formatCurrency = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

export function InvestmentDetailPage() {
  const { investmentId } = useParams();
  const navigate = useNavigate();
  const [investment, setInvestment] = useState<Investment | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<any>({});

  useEffect(() => {
    if (!investmentId) return;
    (async () => {
      try {
        const res = await investmentsApi.get(investmentId);
        const d = res.data!;
        setInvestment(d);
        setForm({
          amount: d.amount?.toString() || '',
          status: d.status,
          purchaseDate: d.purchaseDate?.split('T')[0] || '',
          maturityDate: d.maturityDate?.split('T')[0] || '',
          renewalDate: d.renewalDate?.split('T')[0] || '',
          reference: d.reference || '',
          notes: d.notes || '',
        });
      } catch {
        toast.error('Failed to load investment');
      } finally {
        setLoading(false);
      }
    })();
  }, [investmentId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await investmentsApi.update(investmentId!, {
        amount: parseFloat(form.amount),
        status: form.status,
        purchaseDate: form.purchaseDate,
        maturityDate: form.maturityDate || undefined,
        renewalDate: form.renewalDate || undefined,
        reference: form.reference || undefined,
        notes: form.notes || undefined,
      });
      setInvestment(res.data!);
      setEditing(false);
      toast.success('Investment updated');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to update');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-blue-600" /></div>;
  }
  if (!investment) {
    return <div className="text-center py-20"><p className="text-gray-500">Investment not found</p></div>;
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/crm/investments')} className="p-2 hover:bg-gray-100 rounded-lg"><ArrowLeft className="h-5 w-5" /></button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">{formatCurrency(investment.amount)}</h1>
          <p className="text-sm text-gray-500">{investment.product?.name} &middot; {investment.contact ? `${investment.contact.firstName} ${investment.contact.lastName}` : ''}</p>
        </div>
        <span className={`px-3 py-1 text-sm font-medium rounded-full ${statusBadgeColors[investment.status]}`}>{investment.status}</span>
        {!editing ? (
          <button onClick={() => setEditing(true)} className="btn-secondary flex items-center gap-2"><Edit2 className="h-4 w-4" /> Edit</button>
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
            <div className="grid grid-cols-2 gap-4">
              <div><label className="label">Amount (INR)</label><input className="input" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
              <div><label className="label">Status</label><select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div><label className="label">Purchase Date</label><input className="input" type="date" value={form.purchaseDate} onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })} /></div>
              <div><label className="label">Maturity Date</label><input className="input" type="date" value={form.maturityDate} onChange={(e) => setForm({ ...form, maturityDate: e.target.value })} /></div>
              <div><label className="label">Renewal Date</label><input className="input" type="date" value={form.renewalDate} onChange={(e) => setForm({ ...form, renewalDate: e.target.value })} /></div>
            </div>
            <div><label className="label">Reference</label><input className="input" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></div>
            <div><label className="label">Notes</label><textarea className="input min-h-[80px] resize-none" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-medium text-gray-500 uppercase mb-3">Investment Details</h3>
              <dl className="grid grid-cols-2 gap-4">
                <div><dt className="text-xs text-gray-500 uppercase">Amount</dt><dd className="text-sm font-medium">{formatCurrency(investment.amount)}</dd></div>
                <div><dt className="text-xs text-gray-500 uppercase">Status</dt><dd><span className={`px-2 py-0.5 text-xs font-medium rounded-full ${statusBadgeColors[investment.status]}`}>{investment.status}</span></dd></div>
                <div><dt className="text-xs text-gray-500 uppercase">Purchase Date</dt><dd className="text-sm">{new Date(investment.purchaseDate).toLocaleDateString()}</dd></div>
                <div><dt className="text-xs text-gray-500 uppercase">Maturity Date</dt><dd className="text-sm">{investment.maturityDate ? new Date(investment.maturityDate).toLocaleDateString() : '—'}</dd></div>
                <div><dt className="text-xs text-gray-500 uppercase">Renewal Date</dt><dd className="text-sm">{investment.renewalDate ? new Date(investment.renewalDate).toLocaleDateString() : '—'}</dd></div>
                <div><dt className="text-xs text-gray-500 uppercase">Reference</dt><dd className="text-sm">{investment.reference || '—'}</dd></div>
              </dl>
            </div>

            <div>
              <h3 className="text-sm font-medium text-gray-500 uppercase mb-3">Linked Records</h3>
              <dl className="grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-xs text-gray-500 uppercase">Client</dt>
                  <dd>{investment.contact ? (
                    <Link to={`/crm/contacts/${investment.contactId}`} className="text-sm text-blue-600 hover:underline">
                      {investment.contact.firstName} {investment.contact.lastName}
                    </Link>
                  ) : '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500 uppercase">Product</dt>
                  <dd>{investment.product ? (
                    <Link to={`/crm/products/${investment.productId}`} className="text-sm text-blue-600 hover:underline">
                      {investment.product.name}
                    </Link>
                  ) : '—'}</dd>
                </div>
              </dl>
            </div>

            {investment.notes && (
              <div>
                <h3 className="text-sm font-medium text-gray-500 uppercase mb-2">Notes</h3>
                <p className="text-sm text-gray-700 whitespace-pre-wrap">{investment.notes}</p>
              </div>
            )}

            <div className="pt-2 border-t">
              <dl className="grid grid-cols-2 gap-4 text-xs text-gray-500">
                <div>Created: {new Date(investment.createdAt).toLocaleDateString()}</div>
                <div>By: {investment.createdBy ? `${investment.createdBy.firstName} ${investment.createdBy.lastName}` : '—'}</div>
              </dl>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
