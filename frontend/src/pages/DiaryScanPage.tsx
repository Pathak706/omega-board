import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera, Upload, Loader2, AlertTriangle, CheckCircle, X, Plus, Trash2,
  ChevronDown, ChevronUp, FileText, ArrowLeft, ArrowRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  diaryScanApi,
  ExtractionResult,
  ExtractedContact,
  ExtractedInvestment,
  ExtractedServiceTask,
  ExtractedDeal,
  MatchCandidate,
  ProductMatchCandidate,
} from '../services/diaryScan';
import { workspacesApi } from '../services/workspaces';

// ============================================================================
// CONSTANTS
// ============================================================================

const ACTIVITY_TYPES = ['CALL', 'EMAIL', 'MEETING', 'NOTE', 'TASK', 'SITE_VISIT'];
const CHANNELS = ['ONLINE', 'OFFLINE', 'F2F'];
const CONTACT_TYPES = ['CLIENT', 'PROSPECT_CLIENT', 'INVESTOR', 'FOUNDER', 'PARTNER', 'ADVISOR', 'OTHER'];
const TASK_TYPES = ['PORTFOLIO_REVIEW', 'GOAL_TRACKING', 'GAP_ANALYSIS', 'CASH_FLOW_REVIEW', 'GENERAL'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'];
const DEAL_TYPES = ['INVESTMENT', 'FUNDRAISING', 'CO_INVESTMENT', 'SECONDARY', 'EXIT'];
const DEAL_STAGES = ['SOURCING', 'SCREENING', 'DUE_DILIGENCE', 'IC_REVIEW', 'TERM_SHEET', 'NEGOTIATION', 'CLOSING'];

const typeLabels: Record<string, string> = {
  PORTFOLIO_REVIEW: 'Portfolio Review', GOAL_TRACKING: 'Goal Tracking',
  GAP_ANALYSIS: 'Gap Analysis', CASH_FLOW_REVIEW: 'Cash Flow Review', GENERAL: 'General',
};

const formatCurrency = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

type Step = 'upload' | 'processing' | 'review' | 'confirm';

// ============================================================================
// CONFIDENCE BADGE
// ============================================================================

function ConfidenceBadge({ value }: { value: number }) {
  if (value >= 0.8) return <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-green-100 text-green-700">{Math.round(value * 100)}%</span>;
  if (value >= 0.5) return <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-yellow-100 text-yellow-700">{Math.round(value * 100)}%</span>;
  return <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-red-100 text-red-700">{Math.round(value * 100)}%</span>;
}

// ============================================================================
// MAIN PAGE COMPONENT
// ============================================================================

export function DiaryScanPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [workspaceId, setWorkspaceId] = useState('');
  const [step, setStep] = useState<Step>('upload');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [scanId, setScanId] = useState('');
  const [extractionResult, setExtractionResult] = useState<ExtractionResult | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Review form state
  const [activity, setActivity] = useState<any>({});
  const [contacts, setContacts] = useState<Array<any>>([]);
  const [investments, setInvestments] = useState<Array<any>>([]);
  const [serviceTasks, setServiceTasks] = useState<Array<any>>([]);
  const [deals, setDeals] = useState<Array<any>>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [rawTranscription, setRawTranscription] = useState('');

  // Section toggles
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    transcription: false, activity: true, contacts: true, investments: true, tasks: true, deals: true,
  });

  // Matched candidates from backend
  const [contactCandidates, setContactCandidates] = useState<Array<MatchCandidate[]>>([]);
  const [productCandidates, setProductCandidates] = useState<Array<{ extracted: string; candidates: ProductMatchCandidate[] }>>([]);

  // Include/exclude toggles
  const [includeContacts, setIncludeContacts] = useState<boolean[]>([]);
  const [includeInvestments, setIncludeInvestments] = useState<boolean[]>([]);
  const [includeTasks, setIncludeTasks] = useState<boolean[]>([]);
  const [includeDeals, setIncludeDeals] = useState<boolean[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const res = await workspacesApi.list();
        const workspaces = res.data?.workspaces ?? [];
        if (workspaces.length > 0) setWorkspaceId(workspaces[0].id);
      } catch { /* ignore */ }
    })();
  }, []);

  const toggleSection = (key: string) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // ============================================================================
  // FILE HANDLING
  // ============================================================================

  const addFiles = (files: FileList | File[]) => {
    const newFiles: File[] = [];
    const newPreviews: string[] = [];
    const fileArray = Array.from(files);

    for (const file of fileArray) {
      if (file.size > 15 * 1024 * 1024) {
        toast.error(`${file.name} exceeds 15MB limit`);
        continue;
      }
      if (selectedFiles.length + newFiles.length >= 10) {
        toast.error('Maximum 10 files per scan');
        break;
      }
      newFiles.push(file);
      if (file.type.startsWith('image/')) {
        newPreviews.push(URL.createObjectURL(file));
      } else {
        newPreviews.push(''); // no preview for PDFs/docs
      }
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
    e.target.value = ''; // reset so same file can be re-selected
  };

  // ============================================================================
  // SCAN PROCESS
  // ============================================================================

  const handleScan = async () => {
    if (selectedFiles.length === 0 || !workspaceId) return;
    setStep('processing');

    try {
      // 1. Upload all files
      const uploadRes = await diaryScanApi.upload(workspaceId, selectedFiles);
      const scan = uploadRes.data!;
      setScanId(scan.id);

      // 2. Extract
      const extractRes = await diaryScanApi.extract(scan.id, workspaceId);
      const result = extractRes.data!;
      setExtractionResult(result);

      // 3. Populate review form
      const ext = result.extraction;
      setRawTranscription(ext.rawTranscription || '');
      setWarnings(ext.warnings || []);

      setActivity({
        type: ext.activity?.type || 'MEETING',
        subject: ext.activity?.subject || '',
        description: ext.activity?.description || '',
        date: ext.activity?.date || new Date().toISOString().split('T')[0],
        channel: ext.activity?.channel || 'F2F',
        duration: ext.activity?.duration || '',
        outcome: ext.activity?.outcome || '',
        confidence: ext.activity?.confidence || 0,
      });

      const extractedContacts = (ext.contacts || []).map((c: ExtractedContact) => ({
        existingContactId: '',
        firstName: c.firstName || '',
        lastName: c.lastName || '',
        email: c.email || '',
        phone: c.phone || '',
        type: c.type || 'CLIENT',
        notes: c.notes || '',
        confidence: c.confidence || 0,
      }));
      setContacts(extractedContacts);
      setIncludeContacts(extractedContacts.map(() => true));
      setContactCandidates(result.matchedContacts.map((mc) => mc.candidates));

      const extractedInvestments = (ext.investments || []).map((inv: ExtractedInvestment, i: number) => {
        const matchedProduct = result.matchedProducts.find((mp) => mp.extracted === inv.productName);
        return {
          contactIndex: 0,
          productId: matchedProduct?.candidates[0]?.id || '',
          amount: inv.amount || 0,
          amountRaw: inv.amountRaw || '',
          purchaseDate: inv.date || new Date().toISOString().split('T')[0],
          notes: inv.notes || '',
          confidence: inv.confidence || 0,
        };
      });
      setInvestments(extractedInvestments);
      setIncludeInvestments(extractedInvestments.map(() => true));
      setProductCandidates(result.matchedProducts);

      const extractedTasks = (ext.serviceTasks || []).map((t: ExtractedServiceTask) => ({
        contactIndex: 0,
        title: t.title || '',
        type: t.type || 'GENERAL',
        priority: t.priority || 'MEDIUM',
        dueDate: t.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
        description: t.description || '',
        confidence: t.confidence || 0,
      }));
      setServiceTasks(extractedTasks);
      setIncludeTasks(extractedTasks.map(() => true));

      const extractedDeals = (ext.deals || []).map((d: ExtractedDeal) => ({
        name: d.name || '',
        type: d.type || 'INVESTMENT',
        value: d.value || '',
        valueRaw: d.valueRaw || '',
        stage: d.stage || 'SOURCING',
        confidence: d.confidence || 0,
      }));
      setDeals(extractedDeals);
      setIncludeDeals(extractedDeals.map(() => true));

      setStep('review');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || 'Scan failed');
      setStep('upload');
    }
  };

  // ============================================================================
  // CONFIRM
  // ============================================================================

  const getIncludedCounts = () => ({
    contacts: contacts.filter((_, i) => includeContacts[i]).length,
    investments: investments.filter((_, i) => includeInvestments[i]).length,
    tasks: serviceTasks.filter((_, i) => includeTasks[i]).length,
    deals: deals.filter((_, i) => includeDeals[i]).length,
  });

  const handleConfirm = async () => {
    setConfirming(true);
    try {
      const included = getIncludedCounts();
      const payload = {
        workspaceId,
        activity: {
          type: activity.type,
          subject: activity.subject,
          description: activity.description || null,
          date: activity.date || null,
          channel: activity.channel || null,
          duration: activity.duration ? Number(activity.duration) : null,
          outcome: activity.outcome || null,
        },
        contacts: contacts
          .filter((_, i) => includeContacts[i])
          .map((c) => ({
            existingContactId: c.existingContactId || undefined,
            firstName: c.firstName,
            lastName: c.lastName,
            email: c.email || undefined,
            phone: c.phone || undefined,
            type: c.type,
            notes: c.notes || undefined,
          })),
        investments: investments
          .filter((_, i) => includeInvestments[i])
          .map((inv) => ({
            contactIndex: inv.contactIndex,
            productId: inv.productId || undefined,
            amount: Number(inv.amount),
            purchaseDate: inv.purchaseDate,
            notes: inv.notes || undefined,
          })),
        serviceTasks: serviceTasks
          .filter((_, i) => includeTasks[i])
          .map((t) => ({
            contactIndex: t.contactIndex,
            title: t.title,
            type: t.type,
            priority: t.priority,
            dueDate: t.dueDate,
            description: t.description || undefined,
          })),
        deals: deals
          .filter((_, i) => includeDeals[i])
          .map((d) => ({
            name: d.name,
            type: d.type,
            value: d.value ? Number(d.value) : undefined,
            stage: d.stage,
          })),
      };

      const res = await diaryScanApi.confirm(scanId, payload);
      const result = res.data!;

      const parts = [];
      if (result.contactIds.length) parts.push(`${result.contactIds.length} contact(s)`);
      parts.push('1 activity');
      if (result.investmentIds.length) parts.push(`${result.investmentIds.length} investment(s)`);
      if (result.serviceTaskIds.length) parts.push(`${result.serviceTaskIds.length} task(s)`);
      if (result.dealIds.length) parts.push(`${result.dealIds.length} deal(s)`);

      toast.success(`Created: ${parts.join(', ')}`);
      navigate('/crm/worklog');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to create records');
    } finally {
      setConfirming(false);
    }
  };

  // ============================================================================
  // RENDER: UPLOAD STEP
  // ============================================================================

  const getFileIcon = (file: File) => {
    if (file.type === 'application/pdf') return '📄';
    if (file.name.endsWith('.doc') || file.name.endsWith('.docx')) return '📝';
    return null; // images show thumbnail
  };

  const renderUploadStep = () => (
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

      {/* File previews */}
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

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.pdf,.doc,.docx"
        multiple
        onChange={handleFileInput}
        className="hidden"
      />

      <div className="flex gap-3">
        <button
          onClick={() => {
            if (fileInputRef.current) {
              fileInputRef.current.removeAttribute('multiple');
              fileInputRef.current.setAttribute('capture', 'environment');
              fileInputRef.current.setAttribute('accept', 'image/*');
              fileInputRef.current.click();
              // Restore after click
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
          <FileText className="h-4 w-4" /> Scan {selectedFiles.length > 1 ? `${selectedFiles.length} Files` : 'Notes'}
        </button>
      </div>
    </div>
  );

  // ============================================================================
  // RENDER: PROCESSING STEP
  // ============================================================================

  const renderProcessingStep = () => (
    <div className="text-center py-16 space-y-6">
      {previewUrls.length > 0 && (
        <div className="flex gap-2 justify-center flex-wrap">
          {previewUrls.slice(0, 4).map((url, i) => url ? (
            <img key={i} src={url} alt={`File ${i + 1}`} className="h-24 rounded-lg shadow opacity-75" />
          ) : (
            <div key={i} className="h-24 w-20 bg-gray-100 rounded-lg flex items-center justify-center text-2xl opacity-75">
              {selectedFiles[i]?.name.endsWith('.pdf') ? '📄' : '📝'}
            </div>
          ))}
          {selectedFiles.length > 4 && <div className="h-24 w-20 bg-gray-100 rounded-lg flex items-center justify-center text-sm text-gray-500">+{selectedFiles.length - 4}</div>}
        </div>
      )}
      <Loader2 className="h-10 w-10 animate-spin text-blue-600 mx-auto" />
      <div>
        <p className="text-lg font-medium text-gray-900">Analyzing {selectedFiles.length > 1 ? `${selectedFiles.length} files` : 'your notes'}...</p>
        <p className="text-sm text-gray-500 mt-1">This may take 10-30 seconds. AI is reading your diary pages.</p>
      </div>
    </div>
  );

  // ============================================================================
  // RENDER: REVIEW STEP
  // ============================================================================

  const renderSectionHeader = (key: string, title: string, count: number, icon: React.ReactNode) => (
    <button
      onClick={() => toggleSection(key)}
      className="flex items-center justify-between w-full p-4 text-left hover:bg-gray-50 transition-colors"
    >
      <div className="flex items-center gap-3">
        {icon}
        <span className="font-semibold text-gray-900">{title}</span>
        {count > 0 && <span className="px-2 py-0.5 text-xs bg-blue-100 text-blue-700 rounded-full">{count}</span>}
      </div>
      {expandedSections[key] ? <ChevronUp className="h-4 w-4 text-gray-400" /> : <ChevronDown className="h-4 w-4 text-gray-400" />}
    </button>
  );

  const renderReviewStep = () => (
    <div className="space-y-4">
      {/* Warnings */}
      {warnings.length > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-5 w-5 text-yellow-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium text-yellow-800">AI Notes</p>
              <ul className="mt-1 text-sm text-yellow-700 list-disc pl-4">
                {warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Raw Transcription */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {renderSectionHeader('transcription', 'Raw Transcription', 0, <FileText className="h-4 w-4 text-gray-500" />)}
        {expandedSections.transcription && (
          <div className="px-4 pb-4">
            <textarea
              readOnly
              value={rawTranscription}
              className="input min-h-[100px] resize-none bg-gray-50 text-sm"
            />
          </div>
        )}
      </div>

      {/* Activity */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {renderSectionHeader('activity', 'Activity', 1, <CheckCircle className="h-4 w-4 text-blue-500" />)}
        {expandedSections.activity && (
          <div className="px-4 pb-4 space-y-3">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs text-gray-500">Confidence:</span>
              <ConfidenceBadge value={activity.confidence} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="label">Type</label>
                <select className="input" value={activity.type} onChange={(e) => setActivity({ ...activity, type: e.target.value })}>
                  {ACTIVITY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Channel</label>
                <select className="input" value={activity.channel} onChange={(e) => setActivity({ ...activity, channel: e.target.value })}>
                  {CHANNELS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Date</label>
                <input className="input" type="date" value={activity.date} onChange={(e) => setActivity({ ...activity, date: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Subject</label>
              <input className="input" value={activity.subject} onChange={(e) => setActivity({ ...activity, subject: e.target.value })} />
            </div>
            <div>
              <label className="label">Description</label>
              <textarea className="input min-h-[60px] resize-none" value={activity.description} onChange={(e) => setActivity({ ...activity, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Duration (min)</label>
                <input className="input" type="number" value={activity.duration} onChange={(e) => setActivity({ ...activity, duration: e.target.value })} />
              </div>
              <div>
                <label className="label">Outcome</label>
                <input className="input" value={activity.outcome} onChange={(e) => setActivity({ ...activity, outcome: e.target.value })} />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Contacts */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {renderSectionHeader('contacts', 'Contacts', contacts.length, <span className="text-purple-500 font-bold text-sm">C</span>)}
        {expandedSections.contacts && (
          <div className="px-4 pb-4 space-y-3">
            {contacts.map((c, i) => (
              <div key={i} className={`p-3 border rounded-lg ${includeContacts[i] ? 'border-gray-200' : 'border-gray-100 opacity-50'}`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={includeContacts[i]}
                      onChange={(e) => {
                        const next = [...includeContacts];
                        next[i] = e.target.checked;
                        setIncludeContacts(next);
                      }}
                      className="rounded"
                    />
                    <span className="text-sm font-medium">Contact {i + 1}</span>
                    <ConfidenceBadge value={c.confidence} />
                  </div>
                  <button onClick={() => {
                    setContacts(contacts.filter((_, j) => j !== i));
                    setIncludeContacts(includeContacts.filter((_, j) => j !== i));
                    setContactCandidates(contactCandidates.filter((_, j) => j !== i));
                  }} className="p-1 text-gray-400 hover:text-red-500">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {contactCandidates[i]?.length > 0 && (
                  <div className="mb-2">
                    <label className="label">Match existing contact</label>
                    <select
                      className="input"
                      value={c.existingContactId}
                      onChange={(e) => {
                        const next = [...contacts];
                        next[i] = { ...next[i], existingContactId: e.target.value };
                        setContacts(next);
                      }}
                    >
                      <option value="">Create new contact</option>
                      {contactCandidates[i].map((cand) => (
                        <option key={cand.id} value={cand.id}>
                          {cand.firstName} {cand.lastName} {cand.email ? `(${cand.email})` : ''} — {Math.round(cand.score * 100)}% match
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {!c.existingContactId && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="label">First Name</label>
                      <input className="input" value={c.firstName} onChange={(e) => { const next = [...contacts]; next[i] = { ...next[i], firstName: e.target.value }; setContacts(next); }} />
                    </div>
                    <div>
                      <label className="label">Last Name</label>
                      <input className="input" value={c.lastName} onChange={(e) => { const next = [...contacts]; next[i] = { ...next[i], lastName: e.target.value }; setContacts(next); }} />
                    </div>
                    <div>
                      <label className="label">Email</label>
                      <input className="input" value={c.email} onChange={(e) => { const next = [...contacts]; next[i] = { ...next[i], email: e.target.value }; setContacts(next); }} />
                    </div>
                    <div>
                      <label className="label">Phone</label>
                      <input className="input" value={c.phone} onChange={(e) => { const next = [...contacts]; next[i] = { ...next[i], phone: e.target.value }; setContacts(next); }} />
                    </div>
                    <div>
                      <label className="label">Type</label>
                      <select className="input" value={c.type} onChange={(e) => { const next = [...contacts]; next[i] = { ...next[i], type: e.target.value }; setContacts(next); }}>
                        {CONTACT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            ))}
            {contacts.length === 0 && <p className="text-sm text-gray-500 text-center py-2">No contacts extracted</p>}
          </div>
        )}
      </div>

      {/* Investments */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {renderSectionHeader('investments', 'Investments', investments.length, <span className="text-green-600 font-bold text-sm">₹</span>)}
        {expandedSections.investments && (
          <div className="px-4 pb-4 space-y-3">
            {investments.map((inv, i) => (
              <div key={i} className={`p-3 border rounded-lg ${includeInvestments[i] ? 'border-gray-200' : 'border-gray-100 opacity-50'}`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <input type="checkbox" checked={includeInvestments[i]} onChange={(e) => { const next = [...includeInvestments]; next[i] = e.target.checked; setIncludeInvestments(next); }} className="rounded" />
                    <span className="text-sm font-medium">Investment {i + 1}</span>
                    <ConfidenceBadge value={inv.confidence} />
                    {inv.amountRaw && <span className="text-xs text-gray-400">(raw: {inv.amountRaw})</span>}
                  </div>
                  <button onClick={() => { setInvestments(investments.filter((_, j) => j !== i)); setIncludeInvestments(includeInvestments.filter((_, j) => j !== i)); }} className="p-1 text-gray-400 hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="label">Amount (INR)</label>
                    <input className="input" type="number" value={inv.amount} onChange={(e) => { const next = [...investments]; next[i] = { ...next[i], amount: e.target.value }; setInvestments(next); }} />
                  </div>
                  <div>
                    <label className="label">Purchase Date</label>
                    <input className="input" type="date" value={inv.purchaseDate} onChange={(e) => { const next = [...investments]; next[i] = { ...next[i], purchaseDate: e.target.value }; setInvestments(next); }} />
                  </div>
                  <div>
                    <label className="label">Product</label>
                    <select className="input" value={inv.productId} onChange={(e) => { const next = [...investments]; next[i] = { ...next[i], productId: e.target.value }; setInvestments(next); }}>
                      <option value="">Select product...</option>
                      {productCandidates.map((pc) => pc.candidates.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.category})</option>
                      ))).flat()}
                    </select>
                  </div>
                  <div>
                    <label className="label">Linked Contact</label>
                    <select className="input" value={inv.contactIndex} onChange={(e) => { const next = [...investments]; next[i] = { ...next[i], contactIndex: Number(e.target.value) }; setInvestments(next); }}>
                      {contacts.map((c, ci) => <option key={ci} value={ci}>{c.firstName} {c.lastName}</option>)}
                    </select>
                  </div>
                </div>
              </div>
            ))}
            {investments.length === 0 && <p className="text-sm text-gray-500 text-center py-2">No investments extracted</p>}
          </div>
        )}
      </div>

      {/* Service Tasks */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {renderSectionHeader('tasks', 'Service Tasks', serviceTasks.length, <CheckCircle className="h-4 w-4 text-orange-500" />)}
        {expandedSections.tasks && (
          <div className="px-4 pb-4 space-y-3">
            {serviceTasks.map((t, i) => (
              <div key={i} className={`p-3 border rounded-lg ${includeTasks[i] ? 'border-gray-200' : 'border-gray-100 opacity-50'}`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <input type="checkbox" checked={includeTasks[i]} onChange={(e) => { const next = [...includeTasks]; next[i] = e.target.checked; setIncludeTasks(next); }} className="rounded" />
                    <span className="text-sm font-medium">Task {i + 1}</span>
                    <ConfidenceBadge value={t.confidence} />
                  </div>
                  <button onClick={() => { setServiceTasks(serviceTasks.filter((_, j) => j !== i)); setIncludeTasks(includeTasks.filter((_, j) => j !== i)); }} className="p-1 text-gray-400 hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="col-span-2">
                    <label className="label">Title</label>
                    <input className="input" value={t.title} onChange={(e) => { const next = [...serviceTasks]; next[i] = { ...next[i], title: e.target.value }; setServiceTasks(next); }} />
                  </div>
                  <div>
                    <label className="label">Type</label>
                    <select className="input" value={t.type} onChange={(e) => { const next = [...serviceTasks]; next[i] = { ...next[i], type: e.target.value }; setServiceTasks(next); }}>
                      {TASK_TYPES.map((tt) => <option key={tt} value={tt}>{typeLabels[tt]}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Priority</label>
                    <select className="input" value={t.priority} onChange={(e) => { const next = [...serviceTasks]; next[i] = { ...next[i], priority: e.target.value }; setServiceTasks(next); }}>
                      {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Due Date</label>
                    <input className="input" type="date" value={t.dueDate} onChange={(e) => { const next = [...serviceTasks]; next[i] = { ...next[i], dueDate: e.target.value }; setServiceTasks(next); }} />
                  </div>
                  <div>
                    <label className="label">Linked Contact</label>
                    <select className="input" value={t.contactIndex} onChange={(e) => { const next = [...serviceTasks]; next[i] = { ...next[i], contactIndex: Number(e.target.value) }; setServiceTasks(next); }}>
                      {contacts.map((c, ci) => <option key={ci} value={ci}>{c.firstName} {c.lastName}</option>)}
                    </select>
                  </div>
                </div>
              </div>
            ))}
            {serviceTasks.length === 0 && <p className="text-sm text-gray-500 text-center py-2">No tasks extracted</p>}
          </div>
        )}
      </div>

      {/* Deals */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {renderSectionHeader('deals', 'Deals', deals.length, <span className="text-indigo-600 font-bold text-sm">D</span>)}
        {expandedSections.deals && (
          <div className="px-4 pb-4 space-y-3">
            {deals.map((d, i) => (
              <div key={i} className={`p-3 border rounded-lg ${includeDeals[i] ? 'border-gray-200' : 'border-gray-100 opacity-50'}`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <input type="checkbox" checked={includeDeals[i]} onChange={(e) => { const next = [...includeDeals]; next[i] = e.target.checked; setIncludeDeals(next); }} className="rounded" />
                    <span className="text-sm font-medium">Deal {i + 1}</span>
                    <ConfidenceBadge value={d.confidence} />
                    {d.valueRaw && <span className="text-xs text-gray-400">(raw: {d.valueRaw})</span>}
                  </div>
                  <button onClick={() => { setDeals(deals.filter((_, j) => j !== i)); setIncludeDeals(includeDeals.filter((_, j) => j !== i)); }} className="p-1 text-gray-400 hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="col-span-2">
                    <label className="label">Name</label>
                    <input className="input" value={d.name} onChange={(e) => { const next = [...deals]; next[i] = { ...next[i], name: e.target.value }; setDeals(next); }} />
                  </div>
                  <div>
                    <label className="label">Type</label>
                    <select className="input" value={d.type} onChange={(e) => { const next = [...deals]; next[i] = { ...next[i], type: e.target.value }; setDeals(next); }}>
                      {DEAL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Stage</label>
                    <select className="input" value={d.stage} onChange={(e) => { const next = [...deals]; next[i] = { ...next[i], stage: e.target.value }; setDeals(next); }}>
                      {DEAL_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Value (INR)</label>
                    <input className="input" type="number" value={d.value} onChange={(e) => { const next = [...deals]; next[i] = { ...next[i], value: e.target.value }; setDeals(next); }} />
                  </div>
                </div>
              </div>
            ))}
            {deals.length === 0 && <p className="text-sm text-gray-500 text-center py-2">No deals extracted</p>}
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex gap-3">
        <button onClick={() => { setStep('upload'); setSelectedFiles([]); setPreviewUrls([]); }} className="btn-secondary flex items-center gap-2">
          <ArrowLeft className="h-4 w-4" /> Re-scan
        </button>
        <button onClick={() => setStep('confirm')} className="btn-primary flex items-center gap-2 flex-1 justify-center">
          <ArrowRight className="h-4 w-4" /> Review & Confirm
        </button>
      </div>
    </div>
  );

  // ============================================================================
  // RENDER: CONFIRM STEP
  // ============================================================================

  const renderConfirmStep = () => {
    const counts = getIncludedCounts();
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Summary — Records to Create</h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
              <span className="text-sm font-medium text-blue-900">Activity</span>
              <span className="text-sm text-blue-700">{activity.type} — {activity.subject}</span>
            </div>
            {counts.contacts > 0 && (
              <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                <span className="text-sm font-medium text-purple-900">Contacts</span>
                <span className="text-sm text-purple-700">{counts.contacts} contact(s)</span>
              </div>
            )}
            {counts.investments > 0 && (
              <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                <span className="text-sm font-medium text-green-900">Investments</span>
                <span className="text-sm text-green-700">{counts.investments} investment(s)</span>
              </div>
            )}
            {counts.tasks > 0 && (
              <div className="flex items-center justify-between p-3 bg-orange-50 rounded-lg">
                <span className="text-sm font-medium text-orange-900">Service Tasks</span>
                <span className="text-sm text-orange-700">{counts.tasks} task(s)</span>
              </div>
            )}
            {counts.deals > 0 && (
              <div className="flex items-center justify-between p-3 bg-indigo-50 rounded-lg">
                <span className="text-sm font-medium text-indigo-900">Deals</span>
                <span className="text-sm text-indigo-700">{counts.deals} deal(s)</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-3">
          <button onClick={() => setStep('review')} className="btn-secondary flex items-center gap-2">
            <ArrowLeft className="h-4 w-4" /> Back to Edit
          </button>
          <button onClick={handleConfirm} disabled={confirming} className="btn-primary flex items-center gap-2 flex-1 justify-center">
            {confirming ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
            {confirming ? 'Creating...' : 'Confirm & Create All'}
          </button>
        </div>
      </div>
    );
  };

  // ============================================================================
  // MAIN RENDER
  // ============================================================================

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Diary Scan</h1>
        <p className="text-sm text-gray-500 mt-1">
          Upload photos of handwritten notes, PDFs, or documents and let AI extract contacts, investments, tasks, and more.
        </p>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-2 text-sm">
        {(['upload', 'processing', 'review', 'confirm'] as Step[]).map((s, i) => (
          <div key={s} className="flex items-center gap-2">
            {i > 0 && <div className="w-8 h-px bg-gray-300" />}
            <span className={`px-3 py-1 rounded-full text-xs font-medium ${
              step === s ? 'bg-blue-100 text-blue-700' :
              (['upload', 'processing', 'review', 'confirm'].indexOf(step) > i) ? 'bg-green-100 text-green-700' :
              'bg-gray-100 text-gray-500'
            }`}>
              {s === 'upload' ? 'Upload' : s === 'processing' ? 'Processing' : s === 'review' ? 'Review' : 'Confirm'}
            </span>
          </div>
        ))}
      </div>

      {step === 'upload' && renderUploadStep()}
      {step === 'processing' && renderProcessingStep()}
      {step === 'review' && renderReviewStep()}
      {step === 'confirm' && renderConfirmStep()}
    </div>
  );
}
