import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft, Edit3, Globe, MapPin, Calendar, Building2, DollarSign,
  Users, Loader2, X, ExternalLink, Tag,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { companiesApi, Company } from '../services/companies';

const COMPANY_TYPES = ['PORTFOLIO', 'PROSPECT', 'LP', 'FUND', 'SERVICE_PROVIDER', 'OTHER'] as const;
const COMPANY_STAGES = ['SEED', 'SERIES_A', 'SERIES_B', 'SERIES_C', 'GROWTH', 'PRE_IPO', 'PUBLIC', 'OTHER'] as const;

const typeBadgeColors: Record<string, string> = {
  PORTFOLIO: 'bg-emerald-100 text-emerald-800',
  PROSPECT: 'bg-green-100 text-green-700',
  LP: 'bg-teal-100 text-teal-800',
  FUND: 'bg-cyan-100 text-cyan-800',
  SERVICE_PROVIDER: 'bg-lime-100 text-lime-800',
  OTHER: 'bg-gray-100 text-gray-700',
};

const stageBadgeColors: Record<string, string> = {
  SEED: 'bg-yellow-100 text-yellow-800',
  SERIES_A: 'bg-orange-100 text-orange-800',
  SERIES_B: 'bg-blue-100 text-blue-800',
  SERIES_C: 'bg-indigo-100 text-indigo-800',
  GROWTH: 'bg-purple-100 text-purple-800',
  PRE_IPO: 'bg-pink-100 text-pink-800',
  PUBLIC: 'bg-emerald-100 text-emerald-800',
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
  industry: string;
  website: string;
  description: string;
  foundedYear: string;
  headquarters: string;
  employeeCount: string;
  totalFunding: string;
  lastRoundSize: string;
  valuation: string;
  ownershipPct: string;
  commitmentAmount: string;
  calledAmount: string;
  tags: string;
}

export function CompanyDetailPage() {
  const { companyId } = useParams<{ companyId: string }>();
  const navigate = useNavigate();

  const [company, setCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showEditModal, setShowEditModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<EditFormData>({
    name: '', type: 'OTHER', stage: '', industry: '', website: '',
    description: '', foundedYear: '', headquarters: '', employeeCount: '',
    totalFunding: '', lastRoundSize: '', valuation: '', ownershipPct: '',
    commitmentAmount: '', calledAmount: '', tags: '',
  });

  useEffect(() => {
    if (!companyId) return;
    fetchCompany();
  }, [companyId]);

  const fetchCompany = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await companiesApi.get(companyId!);
      setCompany(res.data ?? null);
    } catch {
      setError('Company not found or failed to load.');
    } finally {
      setLoading(false);
    }
  };

  const openEditModal = () => {
    if (!company) return;
    setForm({
      name: company.name,
      type: company.type,
      stage: company.stage ?? '',
      industry: company.industry ?? '',
      website: company.website ?? '',
      description: company.description ?? '',
      foundedYear: company.foundedYear != null ? String(company.foundedYear) : '',
      headquarters: company.headquarters ?? '',
      employeeCount: company.employeeCount != null ? String(company.employeeCount) : '',
      totalFunding: company.totalFunding != null ? String(company.totalFunding) : '',
      lastRoundSize: company.lastRoundSize != null ? String(company.lastRoundSize) : '',
      valuation: company.valuation != null ? String(company.valuation) : '',
      ownershipPct: company.ownershipPct != null ? String(company.ownershipPct) : '',
      commitmentAmount: company.commitmentAmount != null ? String(company.commitmentAmount) : '',
      calledAmount: company.calledAmount != null ? String(company.calledAmount) : '',
      tags: company.tags?.join(', ') ?? '',
    });
    setShowEditModal(true);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Company name is required');
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: form.name,
        type: form.type,
      };
      if (form.stage) payload.stage = form.stage;
      if (form.industry) payload.industry = form.industry;
      if (form.website) payload.website = form.website;
      if (form.description) payload.description = form.description;
      if (form.foundedYear) payload.foundedYear = Number(form.foundedYear);
      if (form.headquarters) payload.headquarters = form.headquarters;
      if (form.employeeCount) payload.employeeCount = Number(form.employeeCount);
      if (form.totalFunding) payload.totalFunding = Number(form.totalFunding);
      if (form.lastRoundSize) payload.lastRoundSize = Number(form.lastRoundSize);
      if (form.valuation) payload.valuation = Number(form.valuation);
      if (form.ownershipPct) payload.ownershipPct = Number(form.ownershipPct);
      if (form.commitmentAmount) payload.commitmentAmount = Number(form.commitmentAmount);
      if (form.calledAmount) payload.calledAmount = Number(form.calledAmount);
      if (form.tags.trim()) payload.tags = form.tags.split(',').map((t) => t.trim()).filter(Boolean);

      const res = await companiesApi.update(companyId!, payload as any);
      setCompany(res.data ?? null);
      toast.success('Company updated');
      setShowEditModal(false);
    } catch {
      toast.error('Failed to update company');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
        <span className="ml-3 text-gray-500">Loading company...</span>
      </div>
    );
  }

  if (error || !company) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center">
        <p className="text-gray-500 text-lg mb-4">{error ?? 'Company not found'}</p>
        <button
          onClick={() => navigate('/crm/companies')}
          className="inline-flex items-center gap-2 text-emerald-600 hover:text-emerald-700 font-medium"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Companies
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Back Button */}
        <button
          onClick={() => navigate('/crm/companies')}
          className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 text-sm mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Companies
        </button>

        {/* Header Card */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-3">
                <Building2 className="w-8 h-8 text-emerald-600" />
                <h1 className="text-2xl font-bold text-gray-900">{company.name}</h1>
              </div>
              <div className="flex items-center gap-2 mt-3">
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${typeBadgeColors[company.type] ?? typeBadgeColors.OTHER}`}>
                  {company.type.replace(/_/g, ' ')}
                </span>
                {company.stage && (
                  <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium ${stageBadgeColors[company.stage] ?? stageBadgeColors.OTHER}`}>
                    {company.stage.replace(/_/g, ' ')}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-4 mt-2 text-sm text-gray-500">
                {company.industry && (
                  <span>{company.industry}</span>
                )}
                {company.website && (
                  <a
                    href={company.website.startsWith('http') ? company.website : `https://${company.website}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-1"
                  >
                    <Globe className="w-3.5 h-3.5" /> Website <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
            <button
              onClick={openEditModal}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors text-sm font-medium"
            >
              <Edit3 className="w-4 h-4" /> Edit
            </button>
          </div>
        </div>

        {/* Overview */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Left Column - General */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Company Info</h2>
            <div className="space-y-4">
              {company.description && (
                <div>
                  <p className="text-xs text-gray-500 mb-1">Description</p>
                  <p className="text-sm text-gray-900 whitespace-pre-wrap">{company.description}</p>
                </div>
              )}

              <div className="flex items-center gap-3">
                <MapPin className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <div>
                  <p className="text-xs text-gray-500">Headquarters</p>
                  <p className="text-sm text-gray-900">{company.headquarters ?? 'Not specified'}</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <div>
                  <p className="text-xs text-gray-500">Founded Year</p>
                  <p className="text-sm text-gray-900">{company.foundedYear ?? 'Not specified'}</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Users className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <div>
                  <p className="text-xs text-gray-500">Employee Count</p>
                  <p className="text-sm text-gray-900">
                    {company.employeeCount != null ? company.employeeCount.toLocaleString() : 'Not specified'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Globe className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <div>
                  <p className="text-xs text-gray-500">Website</p>
                  {company.website ? (
                    <a
                      href={company.website.startsWith('http') ? company.website : `https://${company.website}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-1"
                    >
                      {company.website} <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <p className="text-sm text-gray-400">Not provided</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column - Financials */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Financials</h2>
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <DollarSign className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <div>
                  <p className="text-xs text-gray-500">Total Funding</p>
                  <p className="text-sm font-medium text-gray-900">
                    {company.totalFunding != null ? formatCurrency(company.totalFunding) : '-'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <DollarSign className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <div>
                  <p className="text-xs text-gray-500">Last Round Size</p>
                  <p className="text-sm font-medium text-gray-900">
                    {company.lastRoundSize != null ? formatCurrency(company.lastRoundSize) : '-'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <DollarSign className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <div>
                  <p className="text-xs text-gray-500">Valuation</p>
                  <p className="text-sm font-medium text-gray-900">
                    {company.valuation != null ? formatCurrency(company.valuation) : '-'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-gray-500 mb-1">Ownership %</p>
                  <p className="text-sm font-medium text-gray-900">
                    {company.ownershipPct != null ? `${company.ownershipPct}%` : '-'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-1">Commitment Amount</p>
                  <p className="text-sm font-medium text-gray-900">
                    {company.commitmentAmount != null ? formatCurrency(company.commitmentAmount) : '-'}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs text-gray-500 mb-1">Called Amount</p>
                <p className="text-sm font-medium text-gray-900">
                  {company.calledAmount != null ? formatCurrency(company.calledAmount) : '-'}
                </p>
              </div>

              {company.tags && company.tags.length > 0 && (
                <div className="flex items-start gap-3">
                  <Tag className="w-4 h-4 text-gray-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-gray-500 mb-1">Tags</p>
                    <div className="flex flex-wrap gap-1.5">
                      {company.tags.map((tag) => (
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
                    <p className="text-sm text-gray-900">{formatDate(company.createdAt)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Calendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-gray-500">Last Updated</p>
                    <p className="text-sm text-gray-900">{formatDate(company.updatedAt)}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Contacts Table */}
        {(company as any).contacts && (company as any).contacts.length > 0 && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-600" /> Contacts
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Title</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Email</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Type</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(company as any).contacts.map((contact: any) => (
                    <tr key={contact.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">
                        <Link
                          to={`/crm/contacts/${contact.id}`}
                          className="text-sm font-medium text-emerald-700 hover:text-emerald-900 hover:underline"
                        >
                          {contact.firstName} {contact.lastName}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">{contact.title ?? '-'}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">{contact.email ?? '-'}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${typeBadgeColors[contact.type] ?? 'bg-gray-100 text-gray-700'}`}>
                          {contact.type?.replace(/_/g, ' ') ?? '-'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">{contact.status ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Deals Table */}
        {(company as any).deals && (company as any).deals.length > 0 && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-600" /> Deals
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Deal</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Stage</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Type</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Value</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Probability</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(company as any).deals.map((deal: any) => (
                    <tr key={deal.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">
                        <Link
                          to={`/crm/deals/${deal.id}`}
                          className="text-sm font-medium text-emerald-700 hover:text-emerald-900 hover:underline"
                        >
                          {deal.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">{deal.stage?.replace(/_/g, ' ') ?? '-'}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">{deal.type?.replace(/_/g, ' ') ?? '-'}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {deal.value != null ? formatCurrency(deal.value) : '-'}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {deal.probability != null ? `${deal.probability}%` : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
              <h2 className="text-lg font-semibold text-gray-900">Edit Company</h2>
              <button onClick={() => setShowEditModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Company Name *</label>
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
                    {COMPANY_TYPES.map((t) => (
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
                    <option value="">Select stage...</option>
                    {COMPANY_STAGES.map((s) => (
                      <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Industry</label>
                  <input
                    type="text"
                    value={form.industry}
                    onChange={(e) => setForm({ ...form, industry: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Website</label>
                  <input
                    type="text"
                    value={form.website}
                    onChange={(e) => setForm({ ...form, website: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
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
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Founded Year</label>
                  <input
                    type="number"
                    value={form.foundedYear}
                    onChange={(e) => setForm({ ...form, foundedYear: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Headquarters</label>
                  <input
                    type="text"
                    value={form.headquarters}
                    onChange={(e) => setForm({ ...form, headquarters: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Employees</label>
                  <input
                    type="number"
                    value={form.employeeCount}
                    onChange={(e) => setForm({ ...form, employeeCount: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Total Funding ($)</label>
                  <input
                    type="number"
                    value={form.totalFunding}
                    onChange={(e) => setForm({ ...form, totalFunding: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Last Round Size ($)</label>
                  <input
                    type="number"
                    value={form.lastRoundSize}
                    onChange={(e) => setForm({ ...form, lastRoundSize: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Valuation ($)</label>
                  <input
                    type="number"
                    value={form.valuation}
                    onChange={(e) => setForm({ ...form, valuation: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Ownership %</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.ownershipPct}
                    onChange={(e) => setForm({ ...form, ownershipPct: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Commitment ($)</label>
                  <input
                    type="number"
                    value={form.commitmentAmount}
                    onChange={(e) => setForm({ ...form, commitmentAmount: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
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
