import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft, Edit3, Calendar, Building2, DollarSign, Users,
  Clock, Tag, ExternalLink, Loader2, X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { dealsApi, Deal, StageHistoryEntry } from '../services/deals';

const DEAL_TYPES = ['DIRECT_INVESTMENT', 'CO_INVESTMENT', 'FUND_INVESTMENT', 'SECONDARY', 'SPV', 'OTHER'] as const;

const PIPELINE_STAGES = [
  'SOURCING', 'SCREENING', 'DUE_DILIGENCE', 'IC_REVIEW',
  'TERM_SHEET', 'NEGOTIATION', 'CLOSING', 'CLOSED_WON',
] as const;

const TERMINAL_STAGES = ['CLOSED_WON', 'CLOSED_LOST', 'ON_HOLD'] as const;

const stageBadgeColors: Record<string, string> = {
  SOURCING: 'bg-gray-100 text-gray-700',
  SCREENING: 'bg-blue-100 text-blue-800',
  DUE_DILIGENCE: 'bg-indigo-100 text-indigo-800',
  IC_REVIEW: 'bg-purple-100 text-purple-800',
  TERM_SHEET: 'bg-yellow-100 text-yellow-800',
  NEGOTIATION: 'bg-orange-100 text-orange-800',
  CLOSING: 'bg-teal-100 text-teal-800',
  CLOSED_WON: 'bg-emerald-100 text-emerald-800',
  CLOSED_LOST: 'bg-red-100 text-red-800',
  ON_HOLD: 'bg-amber-100 text-amber-800',
};

const typeBadgeColors: Record<string, string> = {
  DIRECT_INVESTMENT: 'bg-emerald-100 text-emerald-800',
  CO_INVESTMENT: 'bg-green-100 text-green-800',
  FUND_INVESTMENT: 'bg-teal-100 text-teal-800',
  SECONDARY: 'bg-cyan-100 text-cyan-800',
  SPV: 'bg-lime-100 text-lime-800',
  OTHER: 'bg-gray-100 text-gray-700',
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

interface EditFormData {
  name: string;
  type: string;
  stage: string;
  value: string;
  probability: string;
  expectedClose: string;
  description: string;
  instrument: string;
  leadInvestor: string;
  boardSeat: boolean;
  companyId: string;
  tags: string;
}

export function DealDetailPage() {
  const { dealId } = useParams<{ dealId: string }>();
  const navigate = useNavigate();

  const [deal, setDeal] = useState<Deal | null>(null);
  const [history, setHistory] = useState<StageHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showEditModal, setShowEditModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<EditFormData>({
    name: '', type: 'OTHER', stage: 'SOURCING', value: '', probability: '',
    expectedClose: '', description: '', instrument: '', leadInvestor: '',
    boardSeat: false, companyId: '', tags: '',
  });

  useEffect(() => {
    if (!dealId) return;
    fetchDeal();
  }, [dealId]);

  const fetchDeal = async () => {
    setLoading(true);
    setError(null);
    try {
      const [dealRes, historyRes] = await Promise.all([
        dealsApi.get(dealId!),
        dealsApi.history(dealId!),
      ]);
      const dealData = dealRes.data as any;
      if (dealData?.dealContacts) {
        dealData.contacts = dealData.dealContacts;
      }
      setDeal(dealData ?? null);
      const histData = historyRes.data as any;
      setHistory(Array.isArray(histData) ? histData : histData?.stageHistory ?? []);
    } catch {
      setError('Deal not found or failed to load.');
    } finally {
      setLoading(false);
    }
  };

  const openEditModal = () => {
    if (!deal) return;
    setForm({
      name: deal.name,
      type: deal.type,
      stage: deal.stage,
      value: deal.value != null ? String(deal.value) : '',
      probability: deal.probability != null ? String(deal.probability) : '',
      expectedClose: deal.expectedClose ? deal.expectedClose.split('T')[0] : '',
      description: deal.description ?? '',
      instrument: deal.instrument ?? '',
      leadInvestor: deal.leadInvestor ?? '',
      boardSeat: deal.boardSeat,
      companyId: deal.companyId ?? '',
      tags: deal.tags?.join(', ') ?? '',
    });
    setShowEditModal(true);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Deal name is required');
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: form.name,
        type: form.type,
        stage: form.stage,
        boardSeat: form.boardSeat,
      };
      if (form.value) payload.value = Number(form.value);
      if (form.probability) payload.probability = Number(form.probability);
      if (form.expectedClose) payload.expectedClose = form.expectedClose;
      if (form.description) payload.description = form.description;
      if (form.instrument) payload.instrument = form.instrument;
      if (form.leadInvestor) payload.leadInvestor = form.leadInvestor;
      if (form.companyId) payload.companyId = form.companyId;
      if (form.tags.trim()) payload.tags = form.tags.split(',').map((t) => t.trim()).filter(Boolean);

      const res = await dealsApi.update(dealId!, payload as any);
      setDeal(res.data ?? null);
      toast.success('Deal updated');
      setShowEditModal(false);
      // Refresh history in case stage changed
      const historyRes = await dealsApi.history(dealId!);
      setHistory(historyRes.data ?? []);
    } catch {
      toast.error('Failed to update deal');
    } finally {
      setSaving(false);
    }
  };

  const getStageIndex = (stage: string): number => {
    const idx = PIPELINE_STAGES.indexOf(stage as any);
    return idx >= 0 ? idx : -1;
  };

  const isTerminalStage = (stage: string): boolean =>
    (TERMINAL_STAGES as readonly string[]).includes(stage);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
        <span className="ml-3 text-gray-500">Loading deal...</span>
      </div>
    );
  }

  if (error || !deal) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center">
        <p className="text-gray-500 text-lg mb-4">{error ?? 'Deal not found'}</p>
        <button
          onClick={() => navigate('/crm/deals')}
          className="inline-flex items-center gap-2 text-emerald-600 hover:text-emerald-700 font-medium"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Deals
        </button>
      </div>
    );
  }

  const currentStageIndex = getStageIndex(deal.stage);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Back Button */}
        <button
          onClick={() => navigate('/crm/deals')}
          className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 text-sm mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Deals
        </button>

        {/* Header Card */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{deal.name}</h1>
              {deal.company && (
                <Link
                  to={`/crm/companies/${deal.company.id}`}
                  className="inline-flex items-center gap-1 text-emerald-600 hover:text-emerald-700 text-sm mt-1"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  {deal.company.name}
                  <ExternalLink className="w-3 h-3" />
                </Link>
              )}
              <div className="flex items-center gap-2 mt-3">
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${stageBadgeColors[deal.stage] ?? 'bg-gray-100 text-gray-700'}`}>
                  {deal.stage.replace(/_/g, ' ')}
                </span>
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${typeBadgeColors[deal.type] ?? typeBadgeColors.OTHER}`}>
                  {deal.type.replace(/_/g, ' ')}
                </span>
              </div>
            </div>
            <button
              onClick={openEditModal}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors text-sm font-medium"
            >
              <Edit3 className="w-4 h-4" /> Edit
            </button>
          </div>

          {/* Stage Progress Bar */}
          <div className="mt-6">
            <div className="flex items-center gap-1">
              {PIPELINE_STAGES.map((stage, idx) => {
                let bgColor = 'bg-gray-200';
                if (isTerminalStage(deal.stage)) {
                  if (deal.stage === 'CLOSED_WON') bgColor = 'bg-emerald-500';
                  else if (deal.stage === 'CLOSED_LOST') bgColor = 'bg-red-400';
                  else bgColor = 'bg-amber-400';
                } else if (idx <= currentStageIndex) {
                  bgColor = 'bg-emerald-500';
                }
                return (
                  <div key={stage} className="flex-1 flex flex-col items-center">
                    <div className={`h-2 w-full rounded-full ${bgColor} transition-colors`} />
                    <span className={`text-[10px] mt-1 ${idx <= currentStageIndex || isTerminalStage(deal.stage) ? 'text-gray-700 font-medium' : 'text-gray-400'}`}>
                      {stage.replace(/_/g, ' ')}
                    </span>
                  </div>
                );
              })}
            </div>
            {isTerminalStage(deal.stage) && deal.stage !== 'CLOSED_WON' && (
              <div className="mt-2 text-center">
                <span className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${stageBadgeColors[deal.stage]}`}>
                  {deal.stage.replace(/_/g, ' ')}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Overview */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Left Column */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Deal Info</h2>
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <DollarSign className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <div>
                  <p className="text-xs text-gray-500">Value</p>
                  <p className="text-sm font-medium text-gray-900">
                    {deal.value != null ? formatCurrency(deal.value) : '-'}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs text-gray-500 mb-1">Probability</p>
                {deal.probability != null ? (
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all"
                        style={{ width: `${Math.min(100, Math.max(0, deal.probability))}%` }}
                      />
                    </div>
                    <span className="text-sm font-medium text-gray-700 w-10 text-right">{deal.probability}%</span>
                  </div>
                ) : (
                  <p className="text-sm text-gray-400">Not set</p>
                )}
              </div>

              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <div>
                  <p className="text-xs text-gray-500">Expected Close Date</p>
                  <p className="text-sm text-gray-900">
                    {deal.expectedClose ? formatDate(deal.expectedClose) : 'Not set'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <div>
                  <p className="text-xs text-gray-500">Actual Close Date</p>
                  <p className="text-sm text-gray-900">
                    {deal.actualClose ? formatDate(deal.actualClose) : 'Not closed'}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs text-gray-500 mb-1">Instrument</p>
                <p className="text-sm text-gray-900">{deal.instrument ?? 'Not specified'}</p>
              </div>

              <div>
                <p className="text-xs text-gray-500 mb-1">Lead Investor</p>
                <p className="text-sm text-gray-900">{deal.leadInvestor ?? 'Not specified'}</p>
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Details</h2>
            <div className="space-y-4">
              <div>
                <p className="text-xs text-gray-500 mb-1">Board Seat</p>
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${deal.boardSeat ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-700'}`}>
                  {deal.boardSeat ? 'Yes' : 'No'}
                </span>
              </div>

              {deal.description && (
                <div>
                  <p className="text-xs text-gray-500 mb-1">Description</p>
                  <p className="text-sm text-gray-900 whitespace-pre-wrap">{deal.description}</p>
                </div>
              )}

              {deal.lostReason && (
                <div>
                  <p className="text-xs text-gray-500 mb-1">Lost Reason</p>
                  <p className="text-sm text-red-600">{deal.lostReason}</p>
                </div>
              )}

              {deal.tags && deal.tags.length > 0 && (
                <div className="flex items-start gap-3">
                  <Tag className="w-4 h-4 text-gray-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-gray-500 mb-1">Tags</p>
                    <div className="flex flex-wrap gap-1.5">
                      {deal.tags.map((tag) => (
                        <span key={tag} className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded text-xs font-medium">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-gray-100 space-y-2">
                <div className="flex items-center gap-3">
                  <Calendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-gray-500">Created</p>
                    <p className="text-sm text-gray-900">{formatDate(deal.createdAt)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Calendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-gray-500">Last Updated</p>
                    <p className="text-sm text-gray-900">{formatDate(deal.updatedAt)}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Contacts Table */}
        {deal.contacts && deal.contacts.length > 0 && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-600" /> Contacts
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Email</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {deal.contacts.map((entry) => (
                    <tr key={entry.contact.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">
                        <Link
                          to={`/crm/contacts/${entry.contact.id}`}
                          className="text-sm font-medium text-emerald-700 hover:text-emerald-900 hover:underline"
                        >
                          {entry.contact.firstName} {entry.contact.lastName}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">{entry.contact.email ?? '-'}</td>
                      <td className="px-4 py-3">
                        {entry.role ? (
                          <span className="inline-block px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded text-xs font-medium">
                            {entry.role}
                          </span>
                        ) : (
                          <span className="text-sm text-gray-400">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Stage History Timeline */}
        {history.length > 0 && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Clock className="w-5 h-5 text-emerald-600" /> Stage History
            </h2>
            <div className="relative">
              <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200" />
              <div className="space-y-6">
                {history.map((entry, idx) => (
                  <div key={entry.id} className="relative flex items-start gap-4 pl-10">
                    <div className={`absolute left-2.5 w-3 h-3 rounded-full border-2 ${idx === 0 ? 'bg-emerald-500 border-emerald-500' : 'bg-white border-gray-300'}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {entry.fromStage && (
                          <>
                            <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${stageBadgeColors[entry.fromStage] ?? 'bg-gray-100 text-gray-700'}`}>
                              {entry.fromStage.replace(/_/g, ' ')}
                            </span>
                            <span className="text-gray-400 text-xs">→</span>
                          </>
                        )}
                        <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${stageBadgeColors[entry.toStage] ?? 'bg-gray-100 text-gray-700'}`}>
                          {entry.toStage.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                        <span>
                          by {entry.changedBy.firstName} {entry.changedBy.lastName}
                        </span>
                        <span>{formatDate(entry.createdAt)}</span>
                      </div>
                      {entry.notes && (
                        <p className="text-sm text-gray-600 mt-1">{entry.notes}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Edit Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/50" onClick={() => setShowEditModal(false)} />
          <div className="relative bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Edit Deal</h2>
              <button onClick={() => setShowEditModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Deal Name *</label>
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
                    {[...PIPELINE_STAGES, 'CLOSED_LOST', 'ON_HOLD'].map((s) => (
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
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Probability (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.probability}
                    onChange={(e) => setForm({ ...form, probability: e.target.value })}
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
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Instrument</label>
                  <input
                    type="text"
                    value={form.instrument}
                    onChange={(e) => setForm({ ...form, instrument: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Lead Investor</label>
                  <input
                    type="text"
                    value={form.leadInvestor}
                    onChange={(e) => setForm({ ...form, leadInvestor: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="boardSeat"
                  checked={form.boardSeat}
                  onChange={(e) => setForm({ ...form, boardSeat: e.target.checked })}
                  className="h-4 w-4 text-emerald-600 focus:ring-emerald-500 border-gray-300 rounded"
                />
                <label htmlFor="boardSeat" className="text-sm font-medium text-gray-700">Board Seat</label>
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
                <label className="block text-sm font-medium text-gray-700 mb-1">Tags (comma separated)</label>
                <input
                  type="text"
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                  placeholder="tag1, tag2, tag3"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
