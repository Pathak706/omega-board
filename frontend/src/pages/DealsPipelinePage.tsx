import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, ChevronLeft, ChevronRight, DollarSign, Building2, Percent, Calendar } from 'lucide-react';
import toast from 'react-hot-toast';
import { dealsApi, Deal, PipelineStage } from '../services/deals';
import { workspacesApi } from '../services/workspaces';

const STAGES_ORDER = [
  'SOURCING',
  'SCREENING',
  'DUE_DILIGENCE',
  'IC_REVIEW',
  'TERM_SHEET',
  'NEGOTIATION',
  'CLOSING',
  'CLOSED_WON',
  'CLOSED_LOST',
  'ON_HOLD',
] as const;

const STAGE_DISPLAY_NAMES: Record<string, string> = {
  SOURCING: 'Sourcing',
  SCREENING: 'Screening',
  DUE_DILIGENCE: 'Due Diligence',
  IC_REVIEW: 'IC Review',
  TERM_SHEET: 'Term Sheet',
  NEGOTIATION: 'Negotiation',
  CLOSING: 'Closing',
  CLOSED_WON: 'Closed Won',
  CLOSED_LOST: 'Closed Lost',
  ON_HOLD: 'On Hold',
};

const STAGE_COLORS: Record<string, { bg: string; header: string; badge: string }> = {
  SOURCING: { bg: 'bg-blue-50', header: 'bg-blue-500', badge: 'bg-blue-100 text-blue-700' },
  SCREENING: { bg: 'bg-indigo-50', header: 'bg-indigo-500', badge: 'bg-indigo-100 text-indigo-700' },
  DUE_DILIGENCE: { bg: 'bg-purple-50', header: 'bg-purple-500', badge: 'bg-purple-100 text-purple-700' },
  IC_REVIEW: { bg: 'bg-pink-50', header: 'bg-pink-500', badge: 'bg-pink-100 text-pink-700' },
  TERM_SHEET: { bg: 'bg-orange-50', header: 'bg-orange-500', badge: 'bg-orange-100 text-orange-700' },
  NEGOTIATION: { bg: 'bg-amber-50', header: 'bg-amber-500', badge: 'bg-amber-100 text-amber-700' },
  CLOSING: { bg: 'bg-yellow-50', header: 'bg-yellow-500', badge: 'bg-yellow-100 text-yellow-700' },
  CLOSED_WON: { bg: 'bg-emerald-50', header: 'bg-emerald-500', badge: 'bg-emerald-100 text-emerald-700' },
  CLOSED_LOST: { bg: 'bg-red-50', header: 'bg-red-500', badge: 'bg-red-100 text-red-700' },
  ON_HOLD: { bg: 'bg-gray-50', header: 'bg-gray-500', badge: 'bg-gray-100 text-gray-700' },
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);

export function DealsPipelinePage() {
  const navigate = useNavigate();
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [pipeline, setPipeline] = useState<PipelineStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [movingDealId, setMovingDealId] = useState<string | null>(null);

  useEffect(() => {
    const loadWorkspaces = async () => {
      try {
        const res = await workspacesApi.list();
        const wsData = res.data as any;
        const wsList = Array.isArray(wsData) ? wsData : wsData?.workspaces || [];
        if (wsList.length > 0) {
          setWorkspaceId(wsList[0].id);
        }
      } catch {
        toast.error('Failed to load workspaces');
        setLoading(false);
      }
    };
    loadWorkspaces();
  }, []);

  useEffect(() => {
    if (!workspaceId) return;
    fetchPipeline();
  }, [workspaceId]);

  const fetchPipeline = async () => {
    if (!workspaceId) return;
    try {
      setLoading(true);
      const res = await dealsApi.pipeline(workspaceId) as any;
      const data = res.data ?? res;
      setPipeline(Array.isArray(data) ? data : []);
    } catch {
      toast.error('Failed to load pipeline data');
    } finally {
      setLoading(false);
    }
  };

  const getStageIndex = (stage: string): number => {
    return STAGES_ORDER.indexOf(stage as (typeof STAGES_ORDER)[number]);
  };

  const handleMoveStage = async (deal: Deal, direction: 'prev' | 'next') => {
    const currentIndex = getStageIndex(deal.stage);
    if (currentIndex === -1) return;

    const newIndex = direction === 'next' ? currentIndex + 1 : currentIndex - 1;
    if (newIndex < 0 || newIndex >= STAGES_ORDER.length) return;

    const newStage = STAGES_ORDER[newIndex];
    setMovingDealId(deal.id);
    try {
      await dealsApi.updateStage(deal.id, newStage);
      toast.success(`Moved "${deal.name}" to ${STAGE_DISPLAY_NAMES[newStage]}`);
      await fetchPipeline();
    } catch {
      toast.error('Failed to update deal stage');
    } finally {
      setMovingDealId(null);
    }
  };

  // Build a map for quick lookup; ensure all stages are represented
  const stageMap = new Map<string, PipelineStage>();
  pipeline.forEach((s) => stageMap.set(s.stage, s));

  const orderedStages: PipelineStage[] = STAGES_ORDER.map((stage) =>
    stageMap.get(stage) ?? { stage, deals: [], totalValue: 0, count: 0 }
  );

  const totalDeals = orderedStages.reduce((sum, s) => sum + s.count, 0);
  const totalValue = orderedStages.reduce((sum, s) => sum + s.totalValue, 0);
  const avgDealSize = totalDeals > 0 ? totalValue / totalDeals : 0;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        <span className="ml-3 text-gray-500 text-lg">Loading pipeline...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-200 bg-white">
        <h1 className="text-2xl font-bold text-gray-900">Deals Pipeline</h1>
        <p className="text-sm text-gray-500 mt-1">Manage your deal flow across stages</p>
      </div>

      {/* Summary Bar */}
      <div className="px-6 py-3 bg-gray-50 border-b border-gray-200 flex items-center gap-6 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-blue-100 rounded">
            <DollarSign className="h-4 w-4 text-blue-600" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Total Deals</p>
            <p className="text-sm font-semibold text-gray-900">{totalDeals}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-emerald-100 rounded">
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Pipeline Value</p>
            <p className="text-sm font-semibold text-gray-900">{formatCurrency(totalValue)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-purple-100 rounded">
            <DollarSign className="h-4 w-4 text-purple-600" />
          </div>
          <div>
            <p className="text-xs text-gray-500">Avg Deal Size</p>
            <p className="text-sm font-semibold text-gray-900">{formatCurrency(avgDealSize)}</p>
          </div>
        </div>
      </div>

      {/* Kanban Board */}
      <div className="flex-1 overflow-x-auto p-4">
        <div className="flex gap-4 h-full min-h-0" style={{ minWidth: 'max-content' }}>
          {orderedStages.map((pipelineStage) => {
            const stageKey = pipelineStage.stage;
            const colors = STAGE_COLORS[stageKey] ?? STAGE_COLORS.ON_HOLD;
            const stageIndex = getStageIndex(stageKey);

            return (
              <div
                key={stageKey}
                className={`flex flex-col w-72 rounded-lg border border-gray-200 ${colors.bg} shrink-0`}
              >
                {/* Column Header */}
                <div className={`${colors.header} rounded-t-lg px-3 py-2.5 text-white`}>
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-sm truncate">
                      {STAGE_DISPLAY_NAMES[stageKey] ?? stageKey}
                    </h3>
                    <span className="bg-white/20 text-xs font-medium px-2 py-0.5 rounded-full">
                      {pipelineStage.count}
                    </span>
                  </div>
                  <p className="text-xs text-white/80 mt-0.5">{formatCurrency(pipelineStage.totalValue)}</p>
                </div>

                {/* Deal Cards */}
                <div className="flex-1 overflow-y-auto p-2 space-y-2">
                  {pipelineStage.deals.length === 0 && (
                    <p className="text-xs text-gray-400 text-center py-4">No deals</p>
                  )}
                  {pipelineStage.deals.map((deal) => (
                    <div
                      key={deal.id}
                      className="bg-white rounded-md shadow-sm border border-gray-200 p-3 cursor-pointer hover:shadow-md transition-shadow"
                      onClick={() => navigate(`/crm/deals/${deal.id}`)}
                    >
                      <h4 className="font-medium text-sm text-gray-900 truncate">{deal.name}</h4>

                      {deal.company && (
                        <div className="flex items-center gap-1 mt-1.5 text-xs text-gray-500">
                          <Building2 className="h-3 w-3 shrink-0" />
                          <span className="truncate">{deal.company.name}</span>
                        </div>
                      )}

                      {deal.value != null && (
                        <div className="flex items-center gap-1 mt-1 text-xs text-gray-600">
                          <DollarSign className="h-3 w-3 shrink-0" />
                          <span className="font-medium">{formatCurrency(deal.value)}</span>
                        </div>
                      )}

                      <div className="flex items-center gap-3 mt-1">
                        {deal.probability != null && (
                          <div className="flex items-center gap-1 text-xs text-gray-500">
                            <Percent className="h-3 w-3 shrink-0" />
                            <span>{deal.probability}%</span>
                          </div>
                        )}
                        {deal.expectedClose && (
                          <div className="flex items-center gap-1 text-xs text-gray-500">
                            <Calendar className="h-3 w-3 shrink-0" />
                            <span>{new Date(deal.expectedClose).toLocaleDateString()}</span>
                          </div>
                        )}
                      </div>

                      {/* Stage Move Buttons */}
                      <div
                        className="flex items-center justify-end gap-1 mt-2 pt-2 border-t border-gray-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          disabled={stageIndex <= 0 || movingDealId === deal.id}
                          onClick={() => handleMoveStage(deal, 'prev')}
                          className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          title={
                            stageIndex > 0
                              ? `Move to ${STAGE_DISPLAY_NAMES[STAGES_ORDER[stageIndex - 1]]}`
                              : undefined
                          }
                        >
                          {movingDealId === deal.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" />
                          ) : (
                            <ChevronLeft className="h-3.5 w-3.5 text-gray-500" />
                          )}
                        </button>
                        <button
                          disabled={stageIndex >= STAGES_ORDER.length - 1 || movingDealId === deal.id}
                          onClick={() => handleMoveStage(deal, 'next')}
                          className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                          title={
                            stageIndex < STAGES_ORDER.length - 1
                              ? `Move to ${STAGE_DISPLAY_NAMES[STAGES_ORDER[stageIndex + 1]]}`
                              : undefined
                          }
                        >
                          {movingDealId === deal.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-gray-500" />
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
