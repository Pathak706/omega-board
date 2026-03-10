import { useState, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Upload, FileSpreadsheet, FileJson, AlertCircle, CheckCircle, Loader2, X, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { importApi, ImportPreview } from '../services/import';
import { cn } from '../lib/utils';

type ImportStep = 'upload' | 'preview' | 'importing' | 'complete';

export function ImportPage() {
  const navigate = useNavigate();
  const { workspaceId } = useParams();
  const [step, setStep] = useState<ImportStep>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      handleFileSelect(droppedFile);
    }
  }, []);

  const handleFileSelect = async (selectedFile: File) => {
    const validTypes = [
      'text/csv',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/json',
    ];
    const validExtensions = ['.csv', '.xlsx', '.xls', '.json'];
    
    const hasValidExtension = validExtensions.some(ext => 
      selectedFile.name.toLowerCase().endsWith(ext)
    );
    
    if (!validTypes.includes(selectedFile.type) && !hasValidExtension) {
      setError('Please upload a CSV, Excel (.xlsx), or JSON file');
      return;
    }

    setFile(selectedFile);
    setError(null);
    setIsLoading(true);

    if (!workspaceId) {
      setError('Workspace ID is required');
      setIsLoading(false);
      return;
    }

    try {
      const response = await importApi.preview(selectedFile, workspaceId);
      if (response.data) {
        setPreview(response.data);
        setStep('preview');
      }
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to parse file';
      setError(message);
      setFile(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleImport = async () => {
    if (!file || !workspaceId) return;

    setStep('importing');
    setIsLoading(true);

    try {
      const isJson = file.name.toLowerCase().endsWith('.json');
      const response = isJson 
        ? await importApi.importJSON(file, workspaceId)
        : await importApi.importCSV(file, workspaceId);

      if (response.data?.boardId) {
        const boardId = response.data.boardId;
        setStep('complete');
        toast.success('Board imported successfully!');
        
        // Navigate to the new board after a short delay
        setTimeout(() => {
          navigate(`/project/${boardId}`);
        }, 2000);
      }
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Import failed';
      setError(message);
      setStep('preview');
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const resetImport = () => {
    setFile(null);
    setPreview(null);
    setError(null);
    setStep('upload');
  };

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      {/* Header */}
      <div className="flex items-center gap-4 mb-8">
        <button
          onClick={() => navigate(-1)}
          className="p-2 rounded-lg hover:bg-gray-100"
        >
          <ArrowLeft className="h-5 w-5 text-gray-600" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Import Board</h1>
          <p className="text-gray-500 mt-1">
            Import from Monday.com exports (CSV, Excel, JSON)
          </p>
        </div>
      </div>

      {/* Progress Steps */}
      <div className="flex items-center gap-4 mb-8">
        {['Upload', 'Preview', 'Import'].map((label, index) => {
          const stepIndex = ['upload', 'preview', 'importing'].indexOf(step);
          const isActive = index <= stepIndex || step === 'complete';
          const isCurrent = index === stepIndex;
          
          return (
            <div key={label} className="flex items-center gap-2">
              <div
                className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium",
                  isActive
                    ? "bg-blue-600 text-white"
                    : "bg-gray-200 text-gray-500"
                )}
              >
                {step === 'complete' && index <= 2 ? (
                  <CheckCircle className="h-5 w-5" />
                ) : (
                  index + 1
                )}
              </div>
              <span className={cn(
                "text-sm font-medium",
                isCurrent ? "text-blue-600" : isActive ? "text-gray-900" : "text-gray-500"
              )}>
                {label}
              </span>
              {index < 2 && (
                <div className={cn(
                  "w-12 h-0.5",
                  isActive ? "bg-blue-600" : "bg-gray-200"
                )} />
              )}
            </div>
          );
        })}
      </div>

      {/* Upload Step */}
      {step === 'upload' && (
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          className={cn(
            "border-2 border-dashed rounded-xl p-12 text-center transition-colors",
            dragActive
              ? "border-blue-500 bg-blue-50"
              : "border-gray-300 hover:border-gray-400"
          )}
        >
          {isLoading ? (
            <div className="flex flex-col items-center">
              <Loader2 className="h-12 w-12 text-blue-600 animate-spin mb-4" />
              <p className="text-gray-600">Parsing file...</p>
            </div>
          ) : (
            <>
              <Upload className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Drop your file here
              </h3>
              <p className="text-gray-500 mb-6">
                or click to browse
              </p>
              
              <input
                type="file"
                id="file-upload"
                className="hidden"
                accept=".csv,.xlsx,.xls,.json"
                onChange={(e) => {
                  const selectedFile = e.target.files?.[0];
                  if (selectedFile) handleFileSelect(selectedFile);
                }}
              />
              <label
                htmlFor="file-upload"
                className="btn-primary cursor-pointer inline-flex items-center gap-2"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Choose File
              </label>

              <div className="flex items-center justify-center gap-6 mt-8 text-sm text-gray-500">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4" />
                  CSV
                </div>
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4" />
                  Excel (.xlsx)
                </div>
                <div className="flex items-center gap-2">
                  <FileJson className="h-4 w-4" />
                  JSON
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Preview Step */}
      {step === 'preview' && preview && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {/* File Info */}
          <div className="p-4 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="h-8 w-8 text-blue-600" />
              <div>
                <h3 className="font-semibold text-gray-900">{preview.preview.boardName}</h3>
                <p className="text-sm text-gray-500">{file?.name || 'Uploaded file'}</p>
              </div>
            </div>
            <button
              onClick={resetImport}
              className="p-2 rounded hover:bg-gray-200"
            >
              <X className="h-5 w-5 text-gray-500" />
            </button>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-4 p-4 border-b border-gray-200">
            <div className="text-center">
              <div className="text-2xl font-bold text-gray-900">{preview.preview.itemsCount}</div>
              <div className="text-sm text-gray-500">Items</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-gray-900">{preview.preview.groupsCount}</div>
              <div className="text-sm text-gray-500">Groups</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-gray-900">{preview.preview.columnsCount}</div>
              <div className="text-sm text-gray-500">Columns</div>
            </div>
          </div>

          {/* Warnings */}
          {preview.dryRunResult.warnings.length > 0 && (
            <div className="p-4 bg-yellow-50 border-b border-yellow-100">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-5 w-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-medium text-yellow-800">Warnings</h4>
                  <ul className="mt-1 text-sm text-yellow-700 list-disc list-inside">
                    {preview.dryRunResult.warnings.map((warning: string, i: number) => (
                      <li key={i}>{warning}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Columns Preview */}
          <div className="p-4 border-b border-gray-200">
            <h4 className="font-medium text-gray-900 mb-3">Detected Columns</h4>
            <div className="grid grid-cols-2 gap-2">
              {preview.preview.columns.map((col) => (
                <div
                  key={col.title}
                  className="flex items-center justify-between p-2 bg-gray-50 rounded-lg"
                >
                  <span className="text-sm font-medium text-gray-900">{col.title}</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-700">
                    {col.type}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Groups Preview */}
          <div className="p-4 border-b border-gray-200">
            <h4 className="font-medium text-gray-900 mb-3">Groups</h4>
            <div className="flex flex-wrap gap-2">
              {preview.preview.groups.map((group) => (
                <span
                  key={group.name}
                  className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm"
                >
                  {group.name}
                </span>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="p-4 flex items-center justify-end gap-3">
            <button onClick={resetImport} className="btn-secondary">
              Cancel
            </button>
            <button onClick={handleImport} className="btn-primary">
              Import Board
            </button>
          </div>
        </div>
      )}

      {/* Importing Step */}
      {step === 'importing' && (
        <div className="text-center py-12">
          <Loader2 className="h-12 w-12 text-blue-600 animate-spin mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Importing...</h3>
          <p className="text-gray-500">
            Creating board with {preview?.preview.itemsCount} items
          </p>
        </div>
      )}

      {/* Complete Step */}
      {step === 'complete' && (
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="h-8 w-8 text-green-600" />
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Import Complete!</h3>
          <p className="text-gray-500 mb-6">
            Your board has been created successfully
          </p>
          <p className="text-sm text-gray-400">Redirecting to board...</p>
        </div>
      )}

      {/* Error Display */}
      {error && (
        <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="font-medium text-red-800">Error</h4>
            <p className="text-sm text-red-600">{error}</p>
          </div>
        </div>
      )}
    </div>
  );
}
