import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera, Upload, Loader2, AlertTriangle, CheckCircle, X,
  FileText, ChevronRight, RotateCcw, Sparkles, HelpCircle, SkipForward,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { diaryScanApi, ScanDecision } from '../services/diaryScan';
import { workspacesApi } from '../services/workspaces';
import {
  useScanRealtime,
  ScanAgentStatusPayload,
  ScanEntityCreatedPayload,
  ScanDecisionsNeededPayload,
  ScanCompletePayload,
} from '../hooks/useScanRealtime';

// ============================================================================
// TYPES
// ============================================================================

interface FeedItem {
  id: string;
  type: 'status' | 'entity' | 'decision' | 'complete' | 'error';
  icon: 'spinner' | 'check' | 'warn' | 'sparkle' | 'error';
  text: string;
  detail?: string;
  timestamp: number;
}

type PageMode = 'upload' | 'processing' | 'decisions' | 'done';

const formatCurrency = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

// ============================================================================
// FEED ITEM COMPONENT
// ============================================================================

function FeedItemRow({ item }: { item: FeedItem }) {
  const iconMap = {
    spinner: <Loader2 className="h-4 w-4 animate-spin text-blue-500" />,
    check: <CheckCircle className="h-4 w-4 text-green-500" />,
    warn: <AlertTriangle className="h-4 w-4 text-amber-500" />,
    sparkle: <Sparkles className="h-4 w-4 text-purple-500" />,
    error: <X className="h-4 w-4 text-red-500" />,
  };

  return (
    <div className="flex items-start gap-3 py-2 animate-fadeIn">
      <div className="mt-0.5 shrink-0">{iconMap[item.icon]}</div>
      <div className="min-w-0">
        <p className="text-sm text-gray-800">{item.text}</p>
        {item.detail && <p className="text-xs text-gray-500 mt-0.5">{item.detail}</p>}
      </div>
    </div>
  );
}

// ============================================================================
// DECISION CARD COMPONENT
// ============================================================================

function DecisionCard({
  decision,
  scanId,
  onResolved,
}: {
  decision: ScanDecision;
  scanId: string;
  onResolved: (decisionId: string) => void;
}) {
  const [resolving, setResolving] = useState(false);
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [customValue, setCustomValue] = useState('');

  const options = decision.options as any;
  const extracted = decision.extractedData as any;

  const handleResolve = async (resolution: any) => {
    setResolving(true);
    try {
      await diaryScanApi.resolveDecision(scanId, decision.id, {
        workspaceId: resolution.workspaceId || '',
        ...resolution,
      });
      onResolved(decision.id);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to resolve');
    } finally {
      setResolving(false);
    }
  };

  const handleSkip = async () => {
    setResolving(true);
    try {
      await diaryScanApi.skipDecision(scanId, decision.id);
      onResolved(decision.id);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to skip');
    } finally {
      setResolving(false);
    }
  };

  // Contact ambiguity — multiple candidates
  if (decision.entityType === 'contact' && options?.candidates?.length > 0) {
    return (
      <div className="bg-white border border-amber-200 rounded-xl p-4 space-y-3">
        <div className="flex items-start gap-2">
          <HelpCircle className="h-5 w-5 text-amber-500 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-medium text-gray-900">{decision.reason}</p>
            <p className="text-xs text-gray-500 mt-0.5">
              Found "{extracted?.firstName} {extracted?.lastName}" in your notes
            </p>
          </div>
        </div>
        <div className="space-y-2">
          {options.candidates.map((c: any) => (
            <label key={c.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 cursor-pointer">
              <input
                type="radio"
                name={`decision-${decision.id}`}
                value={c.id}
                checked={selectedOption === c.id}
                onChange={() => setSelectedOption(c.id)}
                className="text-blue-600"
              />
              <span className="text-sm text-gray-800">
                {c.firstName} {c.lastName} {c.email ? `(${c.email})` : ''}
              </span>
              <span className="text-xs text-gray-400 ml-auto">{Math.round(c.score * 100)}%</span>
            </label>
          ))}
          <label className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 cursor-pointer">
            <input
              type="radio"
              name={`decision-${decision.id}`}
              value="__create_new__"
              checked={selectedOption === '__create_new__'}
              onChange={() => setSelectedOption('__create_new__')}
              className="text-blue-600"
            />
            <span className="text-sm text-gray-800">Create new contact</span>
          </label>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => handleResolve({
              action: selectedOption === '__create_new__' ? 'create' : 'useExisting',
              existingContactId: selectedOption === '__create_new__' ? undefined : selectedOption,
            })}
            disabled={!selectedOption || resolving}
            className="btn-primary text-sm px-4 py-1.5 flex items-center gap-1"
          >
            {resolving ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle className="h-3 w-3" />}
            Confirm
          </button>
          <button onClick={handleSkip} disabled={resolving} className="btn-secondary text-sm px-4 py-1.5 flex items-center gap-1">
            <SkipForward className="h-3 w-3" /> Skip
          </button>
        </div>
      </div>
    );
  }

  // Low-confidence contact — confirm creation
  if (decision.entityType === 'contact') {
    return (
      <div className="bg-white border border-amber-200 rounded-xl p-4 space-y-3">
        <div className="flex items-start gap-2">
          <HelpCircle className="h-5 w-5 text-amber-500 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-medium text-gray-900">{decision.reason}</p>
            <p className="text-xs text-gray-500 mt-0.5">
              Extracted: {extracted?.firstName} {extracted?.lastName}
              {extracted?.phone ? ` | ${extracted.phone}` : ''}
              {extracted?.email ? ` | ${extracted.email}` : ''}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => handleResolve({ action: 'create' })}
            disabled={resolving}
            className="btn-primary text-sm px-4 py-1.5 flex items-center gap-1"
          >
            {resolving ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle className="h-3 w-3" />}
            Create Contact
          </button>
          <button onClick={handleSkip} disabled={resolving} className="btn-secondary text-sm px-4 py-1.5 flex items-center gap-1">
            <SkipForward className="h-3 w-3" /> Skip
          </button>
        </div>
      </div>
    );
  }

  // Investment — missing product or uncertain amount
  if (decision.entityType === 'investment') {
    return (
      <div className="bg-white border border-amber-200 rounded-xl p-4 space-y-3">
        <div className="flex items-start gap-2">
          <HelpCircle className="h-5 w-5 text-amber-500 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-medium text-gray-900">{decision.reason}</p>
            <p className="text-xs text-gray-500 mt-0.5">
              {extracted?.productName ? `Product: ${extracted.productName} | ` : ''}
              Amount: {extracted?.amountRaw || extracted?.amount || 'Unknown'}
            </p>
          </div>
        </div>
        {options?.productCandidates?.length > 0 && (
          <div>
            <label className="label text-xs">Select product</label>
            <select
              className="input text-sm"
              value={selectedOption}
              onChange={(e) => setSelectedOption(e.target.value)}
            >
              <option value="">Choose a product...</option>
              {options.productCandidates.map((p: any) => (
                <option key={p.id} value={p.id}>{p.name} ({p.category})</option>
              ))}
            </select>
          </div>
        )}
        {decision.reason.toLowerCase().includes('amount') && (
          <div>
            <label className="label text-xs">Verify amount (INR)</label>
            <input
              className="input text-sm"
              type="number"
              placeholder={String(extracted?.amount || '')}
              value={customValue}
              onChange={(e) => setCustomValue(e.target.value)}
            />
          </div>
        )}
        <div className="flex gap-2">
          <button
            onClick={() => handleResolve({
              action: 'create',
              productId: selectedOption || undefined,
              amount: customValue ? Number(customValue) : undefined,
            })}
            disabled={resolving}
            className="btn-primary text-sm px-4 py-1.5 flex items-center gap-1"
          >
            {resolving ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle className="h-3 w-3" />}
            Confirm
          </button>
          <button onClick={handleSkip} disabled={resolving} className="btn-secondary text-sm px-4 py-1.5 flex items-center gap-1">
            <SkipForward className="h-3 w-3" /> Skip
          </button>
        </div>
      </div>
    );
  }

  // Generic decision card (serviceTask, deal, etc.)
  return (
    <div className="bg-white border border-amber-200 rounded-xl p-4 space-y-3">
      <div className="flex items-start gap-2">
        <HelpCircle className="h-5 w-5 text-amber-500 mt-0.5 shrink-0" />
        <div>
          <p className="text-sm font-medium text-gray-900">{decision.reason}</p>
          <p className="text-xs text-gray-500 mt-0.5">
            Type: {decision.entityType} | Data: {JSON.stringify(extracted).slice(0, 100)}...
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          onClick={() => handleResolve({ action: 'create' })}
          disabled={resolving}
          className="btn-primary text-sm px-4 py-1.5 flex items-center gap-1"
        >
          {resolving ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle className="h-3 w-3" />}
          Create Anyway
        </button>
        <button onClick={handleSkip} disabled={resolving} className="btn-secondary text-sm px-4 py-1.5 flex items-center gap-1">
          <SkipForward className="h-3 w-3" /> Skip
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// MAIN PAGE COMPONENT
// ============================================================================

export function DiaryScanPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const feedEndRef = useRef<HTMLDivElement>(null);

  const [workspaceId, setWorkspaceId] = useState('');
  const [mode, setMode] = useState<PageMode>('upload');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [scanId, setScanId] = useState<string | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [decisions, setDecisions] = useState<ScanDecision[]>([]);
  const [completeSummary, setCompleteSummary] = useState<ScanCompletePayload['summary'] | null>(null);
  const [autoCreatedSummary, setAutoCreatedSummary] = useState<ScanDecisionsNeededPayload['autoCreatedSummary'] | null>(null);

  // Load workspace
  useEffect(() => {
    (async () => {
      try {
        const res = await workspacesApi.list();
        const workspaces = res.data?.workspaces ?? [];
        if (workspaces.length > 0) setWorkspaceId(workspaces[0].id);
      } catch { /* ignore */ }
    })();
  }, []);

  // Auto-scroll feed
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [feed]);

  // Add to feed helper
  const addFeed = useCallback((item: Omit<FeedItem, 'id' | 'timestamp'>) => {
    setFeed((prev) => [...prev, { ...item, id: crypto.randomUUID(), timestamp: Date.now() }]);
  }, []);

  // Replace last spinner item with check
  const completeLastSpinner = useCallback(() => {
    setFeed((prev) => {
      const copy = [...prev];
      for (let i = copy.length - 1; i >= 0; i--) {
        if (copy[i].icon === 'spinner') {
          copy[i] = { ...copy[i], icon: 'check' };
          break;
        }
      }
      return copy;
    });
  }, []);

  // Stage messages mapping
  const stageMessages: Record<string, string> = {
    extracting: 'Reading your handwritten notes...',
    matching: 'Matching contacts & products in your CRM...',
    creating_contacts: 'Creating contacts...',
    creating_activity: 'Creating activity record...',
    creating_investments: 'Processing investments...',
    creating_tasks: 'Setting up service tasks...',
    creating_deals: 'Creating deals...',
  };

  // Socket.io realtime handlers
  const onAgentStatus = useCallback((data: ScanAgentStatusPayload) => {
    completeLastSpinner();

    if (data.stage === 'complete' || data.stage === 'error') return;

    addFeed({
      type: 'status',
      icon: 'spinner',
      text: stageMessages[data.stage] || data.message,
      detail: data.message !== stageMessages[data.stage] ? data.message : undefined,
    });
  }, [addFeed, completeLastSpinner]);

  const onEntityCreated = useCallback((data: ScanEntityCreatedPayload) => {
    const typeLabels: Record<string, string> = {
      contact: 'Contact',
      activity: 'Activity',
      investment: 'Investment',
      serviceTask: 'Task',
      deal: 'Deal',
    };
    addFeed({
      type: 'entity',
      icon: 'sparkle',
      text: `Created ${typeLabels[data.entityType] || data.entityType}: ${data.entity.label}`,
      detail: data.entity.detail,
    });
  }, [addFeed]);

  const onDecisionsNeeded = useCallback((data: ScanDecisionsNeededPayload) => {
    completeLastSpinner();
    setAutoCreatedSummary(data.autoCreatedSummary);

    // Load decisions
    const scanDecisions: ScanDecision[] = data.decisions.map((d) => ({
      id: d.id,
      entityType: d.entityType,
      entityIndex: 0,
      reason: d.reason,
      options: d.options,
      extractedData: d.extractedData,
      resolution: null,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    }));
    setDecisions(scanDecisions);

    addFeed({
      type: 'decision',
      icon: 'warn',
      text: `Need your help with ${data.decisions.length} item${data.decisions.length > 1 ? 's' : ''}`,
    });

    setMode('decisions');
  }, [addFeed, completeLastSpinner]);

  const onComplete = useCallback((data: ScanCompletePayload) => {
    completeLastSpinner();
    setCompleteSummary(data.summary);

    const parts: string[] = [];
    const b = data.summary.breakdown;
    if (b.contacts) parts.push(`${b.contacts} contact${b.contacts > 1 ? 's' : ''}`);
    if (b.activities) parts.push(`${b.activities} activity`);
    if (b.investments) parts.push(`${b.investments} investment${b.investments > 1 ? 's' : ''}`);
    if (b.serviceTasks) parts.push(`${b.serviceTasks} task${b.serviceTasks > 1 ? 's' : ''}`);
    if (b.deals) parts.push(`${b.deals} deal${b.deals > 1 ? 's' : ''}`);

    addFeed({
      type: 'complete',
      icon: 'check',
      text: `All done! Created ${parts.join(', ')}`,
    });

    setMode('done');
  }, [addFeed, completeLastSpinner]);

  useScanRealtime({
    scanId,
    enabled: mode === 'processing' || mode === 'decisions',
    onAgentStatus,
    onEntityCreated,
    onDecisionsNeeded,
    onComplete,
  });

  // Recover state on mount if we have a scanId in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sid = params.get('scanId');
    if (!sid) return;

    setScanId(sid);
    (async () => {
      try {
        const res = await diaryScanApi.get(sid);
        const scan = res.data;
        if (!scan) return;

        if (scan.status === 'PROCESSING' || scan.status === 'EXTRACTING') {
          setMode('processing');
          addFeed({ type: 'status', icon: 'spinner', text: 'Reconnecting to pipeline...' });
        } else if (scan.status === 'PENDING') {
          const decRes = await diaryScanApi.getDecisions(sid);
          setDecisions(decRes.data || []);
          setMode('decisions');
          addFeed({ type: 'status', icon: 'check', text: 'Pipeline complete — decisions pending' });
        } else if (scan.status === 'CONFIRMED') {
          setMode('done');
          addFeed({ type: 'complete', icon: 'check', text: 'Scan complete!' });
        }
      } catch { /* ignore */ }
    })();
  }, [addFeed]);

  // ============================================================================
  // FILE HANDLING
  // ============================================================================

  const addFiles = (files: FileList | File[]) => {
    const newFiles: File[] = [];
    const newPreviews: string[] = [];
    for (const file of Array.from(files)) {
      if (file.size > 15 * 1024 * 1024) { toast.error(`${file.name} exceeds 15MB limit`); continue; }
      if (selectedFiles.length + newFiles.length >= 10) { toast.error('Maximum 10 files per scan'); break; }
      newFiles.push(file);
      newPreviews.push(file.type.startsWith('image/') ? URL.createObjectURL(file) : '');
    }
    setSelectedFiles((prev) => [...prev, ...newFiles]);
    setPreviewUrls((prev) => [...prev, ...newPreviews]);
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
    setPreviewUrls((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files.length > 0) addFiles(e.dataTransfer.files);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) addFiles(e.target.files);
    e.target.value = '';
  };

  // ============================================================================
  // SCAN — Upload + Trigger Pipeline
  // ============================================================================

  const handleScan = async () => {
    if (selectedFiles.length === 0 || !workspaceId) return;

    setMode('processing');
    setFeed([]);
    setDecisions([]);
    setCompleteSummary(null);

    addFeed({ type: 'status', icon: 'spinner', text: 'Uploading files...' });

    try {
      const uploadRes = await diaryScanApi.upload(workspaceId, selectedFiles);
      const scan = uploadRes.data!;
      setScanId(scan.id);

      completeLastSpinner();
      addFeed({ type: 'status', icon: 'check', text: `Uploaded ${selectedFiles.length} file${selectedFiles.length > 1 ? 's' : ''}` });
      addFeed({ type: 'status', icon: 'spinner', text: 'Starting AI agents...' });

      // Fire-and-forget — triggers the async pipeline
      await diaryScanApi.process(scan.id, workspaceId);

      completeLastSpinner();
      addFeed({ type: 'status', icon: 'check', text: 'Agent pipeline started' });
      addFeed({ type: 'status', icon: 'spinner', text: 'Reading your handwritten notes...' });

      // Update URL so refresh can recover state
      window.history.replaceState(null, '', `?scanId=${scan.id}`);
    } catch (error: any) {
      completeLastSpinner();
      addFeed({ type: 'error', icon: 'error', text: error?.response?.data?.message || error?.message || 'Scan failed' });
      toast.error('Scan failed');
    }
  };

  // ============================================================================
  // DECISION RESOLUTION
  // ============================================================================

  const handleDecisionResolved = (decisionId: string) => {
    setDecisions((prev) => prev.filter((d) => d.id !== decisionId));
    addFeed({ type: 'status', icon: 'check', text: 'Decision resolved' });
  };

  // Check if all decisions are resolved
  useEffect(() => {
    if (mode === 'decisions' && decisions.length === 0 && autoCreatedSummary) {
      // All decisions resolved — the backend will emit scan:complete via socket
      addFeed({ type: 'status', icon: 'spinner', text: 'Finalizing...' });
    }
  }, [decisions, mode, autoCreatedSummary, addFeed]);

  // ============================================================================
  // RESET
  // ============================================================================

  const handleReset = () => {
    setMode('upload');
    setScanId(null);
    setSelectedFiles([]);
    setPreviewUrls([]);
    setFeed([]);
    setDecisions([]);
    setCompleteSummary(null);
    setAutoCreatedSummary(null);
    window.history.replaceState(null, '', window.location.pathname);
  };

  // ============================================================================
  // RENDER: UPLOAD
  // ============================================================================

  const getFileIcon = (file: File) => {
    if (file.type === 'application/pdf') return '📄';
    if (file.name.endsWith('.doc') || file.name.endsWith('.docx')) return '📝';
    return null;
  };

  const renderUpload = () => (
    <div className="space-y-6">
      <div
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        onClick={() => fileInputRef.current?.click()}
        className="border-2 border-dashed border-gray-300 rounded-xl p-8 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50/30 transition-colors"
      >
        {selectedFiles.length > 0 ? (
          <div className="space-y-3">
            <p className="text-sm font-medium text-gray-700">{selectedFiles.length} file(s) selected</p>
            <p className="text-xs text-gray-400">Click or drop to add more (max 10)</p>
          </div>
        ) : (
          <div className="space-y-3">
            <Upload className="h-12 w-12 mx-auto text-gray-400" />
            <p className="text-lg font-medium text-gray-700">Drop files here or click to browse</p>
            <p className="text-sm text-gray-500">Images (JPG, PNG, WebP, HEIC), PDFs, DOC/DOCX — up to 15MB each, 10 files max</p>
          </div>
        )}
      </div>

      {selectedFiles.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {selectedFiles.map((file, i) => (
            <div key={i} className="relative group border rounded-lg p-2 bg-gray-50">
              {previewUrls[i] ? (
                <img src={previewUrls[i]} alt={file.name} className="h-24 w-full object-cover rounded" />
              ) : (
                <div className="h-24 flex items-center justify-center text-3xl">{getFileIcon(file)}</div>
              )}
              <p className="text-xs text-gray-600 mt-1 truncate">{file.name}</p>
              <p className="text-[10px] text-gray-400">{(file.size / 1024 / 1024).toFixed(1)} MB</p>
              <button
                onClick={(e) => { e.stopPropagation(); removeFile(i); }}
                className="absolute top-1 right-1 p-0.5 bg-red-100 text-red-600 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <input ref={fileInputRef} type="file" accept="image/*,.pdf,.doc,.docx" multiple onChange={handleFileInput} className="hidden" />

      <div className="flex gap-3">
        <button
          onClick={() => {
            if (fileInputRef.current) {
              fileInputRef.current.removeAttribute('multiple');
              fileInputRef.current.setAttribute('capture', 'environment');
              fileInputRef.current.setAttribute('accept', 'image/*');
              fileInputRef.current.click();
              setTimeout(() => {
                if (fileInputRef.current) {
                  fileInputRef.current.setAttribute('multiple', '');
                  fileInputRef.current.removeAttribute('capture');
                  fileInputRef.current.setAttribute('accept', 'image/*,.pdf,.doc,.docx');
                }
              }, 100);
            }
          }}
          className="btn-secondary flex items-center gap-2"
        >
          <Camera className="h-4 w-4" /> Take Photo
        </button>
        <button
          onClick={handleScan}
          disabled={selectedFiles.length === 0 || !workspaceId}
          className="btn-primary flex items-center gap-2 flex-1 justify-center"
        >
          <Sparkles className="h-4 w-4" /> Scan {selectedFiles.length > 1 ? `${selectedFiles.length} Files` : 'Notes'}
        </button>
      </div>
    </div>
  );

  // ============================================================================
  // RENDER: AGENT FEED
  // ============================================================================

  const renderFeed = () => (
    <div className="space-y-4">
      {/* File thumbnails */}
      {previewUrls.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {previewUrls.slice(0, 4).map((url, i) => url ? (
            <img key={i} src={url} alt={`File ${i + 1}`} className="h-16 rounded-lg shadow opacity-75" />
          ) : (
            <div key={i} className="h-16 w-14 bg-gray-100 rounded-lg flex items-center justify-center text-lg opacity-75">
              {selectedFiles[i]?.name.endsWith('.pdf') ? '📄' : '📝'}
            </div>
          ))}
          {selectedFiles.length > 4 && (
            <div className="h-16 w-14 bg-gray-100 rounded-lg flex items-center justify-center text-xs text-gray-500">
              +{selectedFiles.length - 4}
            </div>
          )}
        </div>
      )}

      {/* Feed items */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 min-h-[200px] max-h-[400px] overflow-y-auto">
        <div className="space-y-1">
          {feed.map((item) => (
            <FeedItemRow key={item.id} item={item} />
          ))}
          <div ref={feedEndRef} />
        </div>
      </div>
    </div>
  );

  // ============================================================================
  // RENDER: DECISIONS
  // ============================================================================

  const renderDecisions = () => (
    <div className="space-y-4">
      {renderFeed()}

      {autoCreatedSummary && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-4">
          <p className="text-sm font-medium text-green-800">Auto-created by AI agents:</p>
          <div className="flex flex-wrap gap-3 mt-2 text-xs text-green-700">
            {autoCreatedSummary.contacts > 0 && <span>{autoCreatedSummary.contacts} contact{autoCreatedSummary.contacts > 1 ? 's' : ''}</span>}
            {autoCreatedSummary.activities > 0 && <span>{autoCreatedSummary.activities} activity</span>}
            {autoCreatedSummary.investments > 0 && <span>{autoCreatedSummary.investments} investment{autoCreatedSummary.investments > 1 ? 's' : ''}</span>}
            {autoCreatedSummary.serviceTasks > 0 && <span>{autoCreatedSummary.serviceTasks} task{autoCreatedSummary.serviceTasks > 1 ? 's' : ''}</span>}
            {autoCreatedSummary.deals > 0 && <span>{autoCreatedSummary.deals} deal{autoCreatedSummary.deals > 1 ? 's' : ''}</span>}
          </div>
        </div>
      )}

      {decisions.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-700">
            Decisions needed ({decisions.length})
          </h3>
          {decisions.map((d) => (
            <DecisionCard
              key={d.id}
              decision={d}
              scanId={scanId!}
              onResolved={handleDecisionResolved}
            />
          ))}
        </div>
      )}
    </div>
  );

  // ============================================================================
  // RENDER: DONE
  // ============================================================================

  const renderDone = () => (
    <div className="space-y-6">
      {renderFeed()}

      <div className="bg-gradient-to-br from-green-50 to-emerald-50 border border-green-200 rounded-xl p-6 text-center">
        <Sparkles className="h-10 w-10 text-green-500 mx-auto mb-3" />
        <h3 className="text-lg font-semibold text-green-900 mb-2">All Done!</h3>
        {completeSummary && (
          <div className="flex flex-wrap justify-center gap-3 text-sm text-green-700">
            {completeSummary.breakdown.contacts > 0 && <span>{completeSummary.breakdown.contacts} contact{completeSummary.breakdown.contacts > 1 ? 's' : ''}</span>}
            {completeSummary.breakdown.activities > 0 && <span>{completeSummary.breakdown.activities} activity</span>}
            {completeSummary.breakdown.investments > 0 && <span>{completeSummary.breakdown.investments} investment{completeSummary.breakdown.investments > 1 ? 's' : ''}</span>}
            {completeSummary.breakdown.serviceTasks > 0 && <span>{completeSummary.breakdown.serviceTasks} task{completeSummary.breakdown.serviceTasks > 1 ? 's' : ''}</span>}
            {completeSummary.breakdown.deals > 0 && <span>{completeSummary.breakdown.deals} deal{completeSummary.breakdown.deals > 1 ? 's' : ''}</span>}
          </div>
        )}
        <div className="flex gap-3 justify-center mt-4">
          <button onClick={() => navigate('/crm/worklog')} className="btn-primary flex items-center gap-2">
            <ChevronRight className="h-4 w-4" /> View Activity
          </button>
          <button onClick={handleReset} className="btn-secondary flex items-center gap-2">
            <RotateCcw className="h-4 w-4" /> Scan Another
          </button>
        </div>
      </div>
    </div>
  );

  // ============================================================================
  // MAIN RENDER
  // ============================================================================

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Diary Scan</h1>
        <p className="text-sm text-gray-500 mt-1">
          {mode === 'upload'
            ? 'Upload photos of handwritten notes, PDFs, or documents — AI agents will handle the rest.'
            : mode === 'processing'
            ? 'AI agents are working on your scan...'
            : mode === 'decisions'
            ? 'Almost done — just need your input on a few items.'
            : 'Scan complete!'}
        </p>
      </div>

      {mode === 'upload' && renderUpload()}
      {mode === 'processing' && renderFeed()}
      {mode === 'decisions' && renderDecisions()}
      {mode === 'done' && renderDone()}
    </div>
  );
}
