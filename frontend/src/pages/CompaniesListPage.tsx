import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Search, ChevronLeft, ChevronRight, X, Trash2, Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { companiesApi, Company, CompanyFilters } from '../services/companies';
import { workspacesApi } from '../services/workspaces';

const COMPANY_TYPES = ['PORTFOLIO_COMPANY', 'LP', 'CO_INVESTOR', 'FUND_ENTITY', 'SERVICE_PROVIDER', 'OTHER'] as const;
const COMPANY_STAGES = [
  'PRE_SEED', 'SEED', 'SERIES_A', 'SERIES_B', 'SERIES_C', 'SERIES_D',
  'GROWTH', 'PRE_IPO', 'PUBLIC', 'ACQUIRED', 'DEFUNCT',
] as const;

const typeBadgeColors: Record<string, string> = {
  PORTFOLIO_COMPANY: 'bg-emerald-100 text-emerald-800',
  LP: 'bg-green-100 text-green-800',
  CO_INVESTOR: 'bg-teal-100 text-teal-800',
  FUND_ENTITY: 'bg-cyan-100 text-cyan-800',
  SERVICE_PROVIDER: 'bg-lime-100 text-lime-800',
  OTHER: 'bg-gray-100 text-gray-700',
};

const stageBadgeColors: Record<string, string> = {
  PRE_SEED: 'bg-gray-100 text-gray-700',
  SEED: 'bg-green-100 text-green-800',
  SERIES_A: 'bg-emerald-100 text-emerald-800',
  SERIES_B: 'bg-teal-100 text-teal-800',
  SERIES_C: 'bg-cyan-100 text-cyan-800',
  SERIES_D: 'bg-blue-100 text-blue-800',
  GROWTH: 'bg-indigo-100 text-indigo-800',
  PRE_IPO: 'bg-violet-100 text-violet-800',
  PUBLIC: 'bg-purple-100 text-purple-800',
  ACQUIRED: 'bg-amber-100 text-amber-800',
  DEFUNCT: 'bg-red-100 text-red-700',
};

interface CreateFormData {
  name: string;
  type: string;
  stage: string;
  industry: string;
  website: string;
  description: string;
  headquarters: string;
  foundedYear: string;
  employeeCount: string;
}

const emptyForm: CreateFormData = {
  name: '',
  type: 'OTHER',
  stage: '',
  industry: '',
  website: '',
  description: '',
  headquarters: '',
  foundedYear: '',
  employeeCount: '',
};

export function CompaniesListPage() {
  const navigate = useNavigate();

  const [workspaceId, setWorkspaceId] = useState<string>('');
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [stageFilter, setStageFilter] = useState('');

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

  // Fetch companies when workspace, filters, or page change
  useEffect(() => {
    if (!workspaceId) return;
    fetchCompanies();
  }, [workspaceId, search, typeFilter, stageFilter, meta.page]);

  const fetchCompanies = async () => {
    setLoading(true);
    try {
      const filters: CompanyFilters = {
        page: meta.page,
        limit: meta.limit,
        ...(search && { search }),
        ...(typeFilter && { type: typeFilter }),
        ...(stageFilter && { stage: stageFilter }),
      };
      const res = await companiesApi.list(workspaceId, filters);
      setCompanies(res.data ?? []);
      if (res.meta) {
        setMeta(res.meta);
      }
    } catch {
      toast.error('Failed to load companies');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this company?')) return;
    try {
      await companiesApi.delete(id);
      toast.success('Company deleted');
      fetchCompanies();
    } catch {
      toast.error('Failed to delete company');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Company name is required');
      return;
    }
    setCreating(true);
    try {
      const payload: Record<string, unknown> = {
        name: form.name,
        type: form.type,
      };
      if (form.stage) payload.stage = form.stage;
      if (form.industry) payload.industry = form.industry;
      if (form.website) payload.website = form.website;
      if (form.description) payload.description = form.description;
      if (form.headquarters) payload.headquarters = form.headquarters;
      if (form.foundedYear) payload.foundedYear = parseInt(form.foundedYear, 10);
      if (form.employeeCount) payload.employeeCount = parseInt(form.employeeCount, 10);

      await companiesApi.create(workspaceId, payload as any);
      toast.success('Company created');
      setShowModal(false);
      setForm({ ...emptyForm });
      fetchCompanies();
    } catch {
      toast.error('Failed to create company');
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
            <h1 className="text-2xl font-bold text-gray-900">Companies</h1>
            <p className="text-sm text-gray-500 mt-1">
              {meta.total} compan{meta.total !== 1 ? 'ies' : 'y'} total
            </p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            New Company
          </button>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search companies..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            >
              <option value="">All Types</option>
              {COMPANY_TYPES.map((t) => (
                <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
              ))}
            </select>
            <select
              value={stageFilter}
              onChange={(e) => { setStageFilter(e.target.value); setPage(1); }}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            >
              <option value="">All Stages</option>
              {COMPANY_STAGES.map((s) => (
                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              <span className="ml-2 text-gray-500 text-sm">Loading companies...</span>
            </div>
          ) : companies.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-gray-500 text-sm">No companies found</p>
              <button
                onClick={() => setShowModal(true)}
                className="mt-3 text-emerald-600 hover:text-emerald-700 text-sm font-medium"
              >
                Create your first company
              </button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Type</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Stage</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Industry</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Contacts</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Deals</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {companies.map((company) => (
                      <tr key={company.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3">
                          <button
                            onClick={() => navigate(`/crm/companies/${company.id}`)}
                            className="text-sm font-medium text-emerald-700 hover:text-emerald-900 hover:underline"
                          >
                            {company.name}
                          </button>
                          {company.website && (
                            <p className="text-xs text-gray-400 mt-0.5 truncate max-w-[200px]">{company.website}</p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${typeBadgeColors[company.type] ?? typeBadgeColors.OTHER}`}>
                            {company.type.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {company.stage ? (
                            <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${stageBadgeColors[company.stage] ?? 'bg-gray-100 text-gray-700'}`}>
                              {company.stage.replace(/_/g, ' ')}
                            </span>
                          ) : (
                            <span className="text-sm text-gray-400">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">
                          {company.industry ?? '-'}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">
                          {company._count?.contacts ?? 0}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600">
                          {company._count?.deals ?? 0}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => handleDelete(company.id)}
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
              <h2 className="text-lg font-semibold text-gray-900">New Company</h2>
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
                  type="url"
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="https://"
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
                <label className="block text-sm font-medium text-gray-700 mb-1">Headquarters</label>
                <input
                  type="text"
                  value={form.headquarters}
                  onChange={(e) => setForm({ ...form, headquarters: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Founded Year</label>
                  <input
                    type="number"
                    value={form.foundedYear}
                    onChange={(e) => setForm({ ...form, foundedYear: e.target.value })}
                    placeholder="2020"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Employee Count</label>
                  <input
                    type="number"
                    value={form.employeeCount}
                    onChange={(e) => setForm({ ...form, employeeCount: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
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
                  Create Company
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
