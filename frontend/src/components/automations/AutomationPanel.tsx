import { useState, useEffect } from 'react';
import {
  Zap, Plus, Trash2, Power, PowerOff, ChevronRight,
  Clock, X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { automationsApi, Automation, AUTOMATION_RECIPES } from '../../services/automations';

const TRIGGER_LABELS: Record<string, string> = {
  STATUS_CHANGE: 'When status changes',
  ITEM_CREATED: 'When item is created',
  PERSON_ASSIGNED: 'When person is assigned',
  DATE_ARRIVED: 'When date arrives',
  COLUMN_CHANGED: 'When column value changes',
  ITEM_MOVED_TO_GROUP: 'When item moves to group',
};

const ACTION_LABELS: Record<string, string> = {
  notify: 'Send notification',
  change_status: 'Change status',
  assign_person: 'Assign person',
  create_item: 'Create item',
  move_to_group: 'Move to group',
  send_email: 'Send email',
};

interface Props {
  boardId: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function AutomationPanel({ boardId, isOpen, onClose }: Props) {
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showRecipes, setShowRecipes] = useState(false);

  useEffect(() => {
    if (isOpen) loadAutomations();
  }, [isOpen, boardId]);

  async function loadAutomations() {
    setIsLoading(true);
    try {
      const data = await automationsApi.getByBoard(boardId);
      setAutomations(data);
    } catch {
      toast.error('Failed to load automations');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleToggle(automation: Automation) {
    try {
      const updated = await automationsApi.update(automation.id, { isActive: !automation.isActive });
      setAutomations((prev) => prev.map((a) => (a.id === automation.id ? { ...a, ...updated } : a)));
      toast.success(updated.isActive ? 'Automation enabled' : 'Automation disabled');
    } catch {
      toast.error('Failed to update automation');
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this automation?')) return;
    try {
      await automationsApi.delete(id);
      setAutomations((prev) => prev.filter((a) => a.id !== id));
      toast.success('Automation deleted');
    } catch {
      toast.error('Failed to delete automation');
    }
  }

  async function handleCreateFromRecipe(recipe: typeof AUTOMATION_RECIPES[0]) {
    try {
      const automation = await automationsApi.create(boardId, {
        name: recipe.name,
        description: recipe.description,
        triggerType: recipe.triggerType,
        triggerConfig: recipe.triggerConfig,
        actions: recipe.actions,
      });
      setAutomations((prev) => [automation, ...prev]);
      setShowRecipes(false);
      toast.success('Automation created');
    } catch {
      toast.error('Failed to create automation');
    }
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />

      {/* Panel */}
      <div className="relative w-full max-w-lg bg-white shadow-xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-yellow-500" />
            <h2 className="text-lg font-semibold text-gray-900">Automations</h2>
            <span className="text-xs text-gray-400">({automations.length})</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowRecipes(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100">
              <X className="h-5 w-5 text-gray-400" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <div className="animate-spin h-6 w-6 border-2 border-indigo-600 border-t-transparent rounded-full" />
            </div>
          ) : automations.length === 0 ? (
            <div className="text-center py-16 px-6">
              <Zap className="h-12 w-12 text-gray-300 mx-auto mb-3" />
              <h3 className="text-sm font-medium text-gray-900 mb-1">No automations yet</h3>
              <p className="text-sm text-gray-500 mb-4">
                Automate repetitive tasks like notifications, status changes, and assignments.
              </p>
              <button
                onClick={() => setShowRecipes(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
              >
                <Plus className="h-4 w-4" />
                Add from recipes
              </button>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {automations.map((automation) => (
                <div key={automation.id} className="px-6 py-4 hover:bg-gray-50 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-block h-2 w-2 rounded-full ${
                            automation.isActive ? 'bg-green-500' : 'bg-gray-300'
                          }`}
                        />
                        <h4 className="text-sm font-medium text-gray-900 truncate">
                          {automation.name}
                        </h4>
                      </div>
                      {automation.description && (
                        <p className="text-xs text-gray-500 mt-1 truncate">{automation.description}</p>
                      )}
                      <div className="flex items-center gap-3 mt-2 text-xs text-gray-400">
                        <span className="flex items-center gap-1">
                          <ChevronRight className="h-3 w-3" />
                          {TRIGGER_LABELS[automation.triggerType] || automation.triggerType}
                        </span>
                        <span>
                          {automation.executionCount} runs
                        </span>
                        {automation.lastExecutedAt && (
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            Last: {new Date(automation.lastExecutedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      {/* Actions summary */}
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {(automation.actions as any[]).map((action: any, i: number) => (
                          <span
                            key={i}
                            className="inline-flex items-center px-2 py-0.5 text-xs bg-gray-100 text-gray-600 rounded"
                          >
                            {ACTION_LABELS[action.type] || action.type}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        onClick={() => handleToggle(automation)}
                        className={`p-1.5 rounded-lg transition-colors ${
                          automation.isActive
                            ? 'text-green-600 hover:bg-green-50'
                            : 'text-gray-400 hover:bg-gray-100'
                        }`}
                        title={automation.isActive ? 'Disable' : 'Enable'}
                      >
                        {automation.isActive ? <Power className="h-4 w-4" /> : <PowerOff className="h-4 w-4" />}
                      </button>
                      <button
                        onClick={() => handleDelete(automation.id)}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recipe picker overlay */}
        {showRecipes && (
          <div className="absolute inset-0 bg-white z-10 flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900">Choose a recipe</h3>
              <button onClick={() => setShowRecipes(false)} className="p-1.5 rounded-lg hover:bg-gray-100">
                <X className="h-4 w-4 text-gray-400" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
              {AUTOMATION_RECIPES.map((recipe, idx) => (
                <button
                  key={idx}
                  onClick={() => handleCreateFromRecipe(recipe)}
                  className="w-full text-left px-6 py-4 hover:bg-indigo-50 transition-colors"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <Zap className="h-4 w-4 text-yellow-500 flex-shrink-0" />
                    <span className="text-sm font-medium text-gray-900">{recipe.name}</span>
                  </div>
                  <p className="text-xs text-gray-500 ml-6">{recipe.description}</p>
                  <div className="flex items-center gap-2 mt-2 ml-6">
                    <span className="text-xs px-2 py-0.5 bg-blue-50 text-blue-600 rounded">
                      {TRIGGER_LABELS[recipe.triggerType] || recipe.triggerType}
                    </span>
                    <ChevronRight className="h-3 w-3 text-gray-300" />
                    {recipe.actions.map((a: any, i: number) => (
                      <span key={i} className="text-xs px-2 py-0.5 bg-green-50 text-green-600 rounded">
                        {ACTION_LABELS[a.type] || a.type}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
