import { useState, useEffect } from 'react';
import { X, Plus, Trash2, AlertTriangle } from 'lucide-react';
import { Column, ColumnType, ColumnSettings, StatusLabel, TypeChangeInfo } from '../../hooks/useBoardColumns';
import { ColumnTypeSelector } from './ColumnHeader';
import { COLUMN_TYPE_INFO } from './ColumnMenu';

interface ColumnSettingsModalProps {
  column: Column;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updates: { title?: string; type?: ColumnType; settings?: ColumnSettings; confirmLossy?: boolean }) => Promise<void>;
  onCheckTypeChange: (fromType: ColumnType, toType: ColumnType) => Promise<TypeChangeInfo | null>;
  getAllowedTypeChanges: (type: ColumnType) => Promise<ColumnType[]>;
}

type TabType = 'general' | 'type' | 'options';

export function ColumnSettingsModal({
  column,
  isOpen,
  onClose,
  onSave,
  onCheckTypeChange,
  getAllowedTypeChanges,
}: ColumnSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<TabType>('general');
  const [title, setTitle] = useState(column.title);
  const [selectedType, setSelectedType] = useState<ColumnType>(column.type);
  const [settings, setSettings] = useState<ColumnSettings>(column.settings);
  const [allowedTypes, setAllowedTypes] = useState<ColumnType[]>([]);
  const [typeChangeInfo, setTypeChangeInfo] = useState<TypeChangeInfo | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmLossy, setConfirmLossy] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTitle(column.title);
      setSelectedType(column.type);
      setSettings(column.settings);
      setConfirmLossy(false);
      setTypeChangeInfo(null);
      
      // Fetch allowed type changes
      getAllowedTypeChanges(column.type).then(setAllowedTypes);
    }
  }, [isOpen, column, getAllowedTypeChanges]);

  useEffect(() => {
    if (selectedType !== column.type) {
      onCheckTypeChange(column.type, selectedType).then(setTypeChangeInfo);
    } else {
      setTypeChangeInfo(null);
    }
  }, [selectedType, column.type, onCheckTypeChange]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const updates: Parameters<typeof onSave>[0] = {};
      
      if (title !== column.title) {
        updates.title = title;
      }
      
      if (selectedType !== column.type) {
        updates.type = selectedType;
        if (typeChangeInfo?.isLossy) {
          updates.confirmLossy = confirmLossy;
        }
      }
      
      // Always include settings for STATUS/DROPDOWN to ensure changes are saved
      // (comparison can fail due to object vs array normalization)
      if (selectedType === 'STATUS' || selectedType === 'DROPDOWN') {
        updates.settings = settings;
      } else if (JSON.stringify(settings) !== JSON.stringify(column.settings)) {
        updates.settings = settings;
      }

      console.log('[ColumnSettings] Saving updates:', JSON.stringify(updates, null, 2));

      if (Object.keys(updates).length > 0) {
        await onSave(updates);
      }
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const canSave = () => {
    if (selectedType !== column.type && typeChangeInfo?.isLossy && !confirmLossy) {
      return false;
    }
    if (selectedType !== column.type && !typeChangeInfo?.canChange) {
      return false;
    }
    return true;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[80vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Column Settings</h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100">
            <X className="h-5 w-5 text-gray-500" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-200">
          {(['general', 'type', 'options'] as TabType[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 text-sm font-medium capitalize ${
                activeTab === tab
                  ? 'text-blue-600 border-b-2 border-blue-600'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {activeTab === 'general' && (
            <GeneralTab title={title} setTitle={setTitle} column={column} />
          )}

          {activeTab === 'type' && (
            <TypeTab
              currentType={column.type}
              selectedType={selectedType}
              setSelectedType={setSelectedType}
              allowedTypes={allowedTypes}
              typeChangeInfo={typeChangeInfo}
              confirmLossy={confirmLossy}
              setConfirmLossy={setConfirmLossy}
            />
          )}

          {activeTab === 'options' && (
            <OptionsTab
              selectedType={selectedType}
              settings={settings}
              setSettings={setSettings}
            />
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-4 border-t border-gray-200">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving || !canSave()}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}

// General Tab
function GeneralTab({
  title,
  setTitle,
  column,
}: {
  title: string;
  setTitle: (t: string) => void;
  column: Column;
}) {
  const typeInfo = COLUMN_TYPE_INFO[column.type];

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Column Name</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
        <div className="flex items-center gap-2 px-3 py-2 bg-gray-100 rounded-lg">
          <span className="text-lg">{typeInfo?.icon}</span>
          <span className="text-gray-700">{typeInfo?.label}</span>
        </div>
        <p className="text-xs text-gray-500 mt-1">
          Go to the "Type" tab to change the column type
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Width</label>
        <p className="text-sm text-gray-600">{column.userWidth ?? column.width}px</p>
      </div>
    </div>
  );
}

// Type Tab
function TypeTab({
  currentType,
  selectedType,
  setSelectedType,
  allowedTypes,
  typeChangeInfo,
  confirmLossy,
  setConfirmLossy,
}: {
  currentType: ColumnType;
  selectedType: ColumnType;
  setSelectedType: (t: ColumnType) => void;
  allowedTypes: ColumnType[];
  typeChangeInfo: TypeChangeInfo | null;
  confirmLossy: boolean;
  setConfirmLossy: (c: boolean) => void;
}) {
  const allTypesWithCurrent = [currentType, ...allowedTypes.filter(t => t !== currentType)];

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Select Column Type
        </label>
        <ColumnTypeSelector
          selectedType={selectedType}
          onSelect={setSelectedType}
          allowedTypes={allTypesWithCurrent}
        />
      </div>

      {typeChangeInfo && selectedType !== currentType && (
        <div className={`p-3 rounded-lg ${typeChangeInfo.isLossy ? 'bg-yellow-50 border border-yellow-200' : 'bg-green-50 border border-green-200'}`}>
          {typeChangeInfo.isLossy ? (
            <>
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-5 w-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-yellow-800">Warning: Potential Data Loss</p>
                  <p className="text-sm text-yellow-700 mt-1">{typeChangeInfo.warning}</p>
                </div>
              </div>
              <label className="flex items-center gap-2 mt-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmLossy}
                  onChange={(e) => setConfirmLossy(e.target.checked)}
                  className="rounded border-yellow-400 text-yellow-600 focus:ring-yellow-500"
                />
                <span className="text-sm text-yellow-800">I understand and want to proceed</span>
              </label>
            </>
          ) : (
            <p className="text-sm text-green-700">
              ✓ Safe conversion - no data will be lost
            </p>
          )}
        </div>
      )}

      {allowedTypes.length === 0 && (
        <p className="text-sm text-gray-500">
          This column type cannot be converted to other types.
        </p>
      )}
    </div>
  );
}

// Options Tab (for status labels, dropdown options, etc.)
function OptionsTab({
  selectedType,
  settings,
  setSettings,
}: {
  selectedType: ColumnType;
  settings: ColumnSettings;
  setSettings: (s: ColumnSettings) => void;
}) {
  const effectiveType = selectedType;

  if (effectiveType === 'STATUS') {
    let labelsArray: StatusLabel[] = [];
    if (Array.isArray(settings.labels)) {
      labelsArray = settings.labels;
    } else if (settings.labels && typeof settings.labels === 'object') {
      labelsArray = Object.values(settings.labels as Record<string, StatusLabel>);
    }

    labelsArray = labelsArray
      .filter((l): l is StatusLabel => !!l && typeof l === 'object')
      .map((l, idx) => ({
        id: l.id || `status_${idx}`,
        label: l.label || 'Option',
        color: l.color || '#c4c4c4',
      }));

    return (
      <StatusOptionsEditor
        labels={labelsArray}
        onChange={(labels) => setSettings({ ...settings, labels })}
      />
    );
  }

  if (effectiveType === 'DROPDOWN') {
    const opts = Array.isArray(settings.options) ? settings.options : [];
    const labelsArray: StatusLabel[] = opts.map((o, idx) => ({
      id: o.id || `option_${idx}`,
      label: o.label || 'Option',
      color: o.color || '#c4c4c4',
    }));

    return (
      <StatusOptionsEditor
        labels={labelsArray}
        onChange={(labels) =>
          setSettings({
            ...settings,
            options: labels.map((l) => ({ id: l.id, label: l.label, color: l.color })),
          })
        }
      />
    );
  }

  if (effectiveType === 'RATING') {
    return (
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Max Rating</label>
        <select
          value={settings.maxRating || 5}
          onChange={(e) => setSettings({ ...settings, maxRating: Number(e.target.value) })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        >
          {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
            <option key={n} value={n}>{n} stars</option>
          ))}
        </select>
      </div>
    );
  }

  if (effectiveType === 'NUMBER') {
    return (
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Format</label>
          <select
            value={settings.format || 'number'}
            onChange={(e) => setSettings({ ...settings, format: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          >
            <option value="number">Number</option>
            <option value="currency">Currency</option>
            <option value="percent">Percentage</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Decimal Places</label>
          <input
            type="number"
            min={0}
            max={10}
            value={settings.decimals ?? 0}
            onChange={(e) => setSettings({ ...settings, decimals: Number(e.target.value) })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
        </div>
      </div>
    );
  }

  if (effectiveType === 'DATE') {
    return (
      <div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={settings.includeTime || false}
            onChange={(e) => setSettings({ ...settings, includeTime: e.target.checked })}
            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          <span className="text-sm text-gray-700">Include time</span>
        </label>
      </div>
    );
  }

  return (
    <p className="text-sm text-gray-500">
      No additional options available for this column type.
    </p>
  );
}

// Status/Dropdown Options Editor
function StatusOptionsEditor({
  labels,
  onChange,
}: {
  labels: StatusLabel[];
  onChange: (labels: StatusLabel[]) => void;
}) {
  const colors = [
    '#00c875', '#00d2d2', '#0086c0', '#579bfc', '#a25ddc',
    '#fdab3d', '#ffcb00', '#ff5ac4', '#ff642e', '#e2445c',
    '#c4c4c4', '#333333',
  ];

  const addLabel = () => {
    const newLabel: StatusLabel = {
      id: `status_${Date.now()}`,
      label: 'New Option',
      color: colors[labels.length % colors.length],
    };
    onChange([...labels, newLabel]);
  };

  const updateLabel = (id: string, updates: Partial<StatusLabel>) => {
    onChange(labels.map((l) => (l.id === id ? { ...l, ...updates } : l)));
  };

  const removeLabel = (id: string) => {
    onChange(labels.filter((l) => l.id !== id));
  };

  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium text-gray-700">Options</label>
      
      {labels.map((label, idx) => (
        <div key={label.id || String(idx)} className="flex items-center gap-2">
          <input
            type="color"
            value={label.color}
            onChange={(e) => updateLabel(label.id, { color: e.target.value })}
            className="w-8 h-8 rounded cursor-pointer border border-gray-300"
          />
          <input
            type="text"
            value={label.label}
            onChange={(e) => updateLabel(label.id, { label: e.target.value })}
            className="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
          />
          <button
            onClick={() => removeLabel(label.id)}
            className="p-1 text-gray-400 hover:text-red-500"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}

      <button
        onClick={addLabel}
        className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700"
      >
        <Plus className="h-4 w-4" />
        Add option
      </button>
    </div>
  );
}
