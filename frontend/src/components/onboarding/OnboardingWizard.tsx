import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight, Check, Zap, LayoutGrid, Users,
  Target, Megaphone, Code2, UserCheck, FileText, Clock, Briefcase,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { workspacesApi } from '../../services/workspaces';
import { api } from '../../services/api';

interface Props {
  userName: string;
  onComplete: () => void;
}

const TEMPLATE_CATEGORIES = [
  {
    icon: Target,
    name: 'Sales Pipeline',
    description: 'Track leads through your funnel',
    color: '#00c875',
    index: 0,
  },
  {
    icon: LayoutGrid,
    name: 'Project Tracker',
    description: 'Manage deliverables and deadlines',
    color: '#579bfc',
    index: 1,
  },
  {
    icon: Megaphone,
    name: 'Marketing Funnel',
    description: 'Plan campaigns and content',
    color: '#a25ddc',
    index: 2,
  },
  {
    icon: Code2,
    name: 'Sprint Board',
    description: 'Agile dev with story points',
    color: '#ff642e',
    index: 3,
  },
  {
    icon: UserCheck,
    name: 'Client Onboarding',
    description: 'Standardized onboarding checklist',
    color: '#037f4c',
    index: 4,
  },
  {
    icon: Users,
    name: 'HR Onboarding',
    description: 'New hire setup and 90-day plan',
    color: '#9cd326',
    index: 5,
  },
  {
    icon: FileText,
    name: 'Content Calendar',
    description: 'Schedule content across channels',
    color: '#ff158a',
    index: 6,
  },
  {
    icon: Clock,
    name: 'Weekly Operations',
    description: 'Recurring tasks and accountability',
    color: '#66ccff',
    index: 7,
  },
];

export function OnboardingWizard({ userName, onComplete }: Props) {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [workspaceName, setWorkspaceName] = useState('');
  const [selectedTemplates, setSelectedTemplates] = useState<number[]>([]);
  const [isCreating, setIsCreating] = useState(false);

  const toggleTemplate = (index: number) => {
    setSelectedTemplates((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  const handleFinish = async () => {
    if (!workspaceName.trim()) {
      toast.error('Please enter a workspace name');
      return;
    }

    setIsCreating(true);
    try {
      // Create workspace
      const wsResponse = await workspacesApi.create({
        name: workspaceName.trim(),
      });
      const workspace = wsResponse.data?.workspace;
      if (!workspace) throw new Error('Failed to create workspace');

      // Create boards from selected templates
      for (const templateIndex of selectedTemplates) {
        try {
          await api.post(`/boards/templates/${workspace.id}/create-built-in`, {
            templateIndex,
          });
        } catch {
          // Non-blocking — some boards might fail
        }
      }

      toast.success('Your workspace is ready!');
      onComplete();
      navigate(`/workspace/${workspace.id}`);
    } catch {
      toast.error('Something went wrong. You can set this up later.');
      onComplete();
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-white flex items-center justify-center overflow-y-auto">
      <div className="max-w-2xl w-full px-6 py-12">
        {/* Step 0: Welcome */}
        {step === 0 && (
          <div className="text-center animate-in fade-in">
            <div className="w-16 h-16 bg-indigo-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <Zap className="h-8 w-8 text-indigo-600" />
            </div>
            <h1 className="text-3xl font-bold text-gray-900 mb-3">
              Welcome, {userName}!
            </h1>
            <p className="text-lg text-gray-500 mb-8 max-w-md mx-auto">
              Let's set up your workspace so you can start planning, tracking, and getting things done.
            </p>
            <button
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 transition-colors"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Step 1: Workspace name */}
        {step === 1 && (
          <div className="animate-in fade-in">
            <p className="text-sm text-indigo-600 font-medium mb-2">Step 1 of 3</p>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              What's your team or company called?
            </h2>
            <p className="text-gray-500 mb-6">
              This will be the name of your workspace.
            </p>
            <input
              type="text"
              className="w-full px-4 py-3 border border-gray-300 rounded-lg text-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              placeholder="e.g., Acme Corp, Marketing Team, My Agency"
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && workspaceName.trim() && setStep(2)}
              autoFocus
            />
            <div className="flex justify-end mt-6">
              <button
                onClick={() => setStep(2)}
                disabled={!workspaceName.trim()}
                className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Continue
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Choose templates */}
        {step === 2 && (
          <div className="animate-in fade-in">
            <p className="text-sm text-indigo-600 font-medium mb-2">Step 2 of 3</p>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              What will you use boards for?
            </h2>
            <p className="text-gray-500 mb-6">
              Pick templates to get started quickly. You can always create more later.
            </p>

            <div className="grid grid-cols-2 gap-3">
              {TEMPLATE_CATEGORIES.map((template) => {
                const selected = selectedTemplates.includes(template.index);
                const Icon = template.icon;
                return (
                  <button
                    key={template.index}
                    onClick={() => toggleTemplate(template.index)}
                    className={`flex items-start gap-3 p-4 rounded-xl border-2 text-left transition-all ${
                      selected
                        ? 'border-indigo-500 bg-indigo-50'
                        : 'border-gray-200 hover:border-gray-300 bg-white'
                    }`}
                  >
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${template.color}20` }}
                    >
                      <Icon className="h-5 w-5" style={{ color: template.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-gray-900">{template.name}</span>
                        {selected && <Check className="h-4 w-4 text-indigo-600 flex-shrink-0" />}
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">{template.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between mt-6">
              <button
                onClick={() => setStep(1)}
                className="text-sm text-gray-500 hover:text-gray-700"
              >
                Back
              </button>
              <button
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 transition-colors"
              >
                {selectedTemplates.length > 0
                  ? `Continue with ${selectedTemplates.length} template${selectedTemplates.length > 1 ? 's' : ''}`
                  : 'Skip for now'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Confirm */}
        {step === 3 && (
          <div className="text-center animate-in fade-in">
            <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <Briefcase className="h-8 w-8 text-green-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              You're all set!
            </h2>
            <p className="text-gray-500 mb-2">
              Creating <strong>"{workspaceName}"</strong>
              {selectedTemplates.length > 0 && ` with ${selectedTemplates.length} board${selectedTemplates.length > 1 ? 's' : ''}`}
            </p>
            <div className="flex flex-wrap gap-2 justify-center mb-8">
              {selectedTemplates.map((idx) => {
                const t = TEMPLATE_CATEGORIES[idx]!;
                return (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-sm rounded-full"
                    style={{ backgroundColor: `${t.color}15`, color: t.color }}
                  >
                    {t.name}
                  </span>
                );
              })}
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => setStep(2)}
                className="px-4 py-2.5 text-sm text-gray-500 hover:text-gray-700"
              >
                Back
              </button>
              <button
                onClick={handleFinish}
                disabled={isCreating}
                className="inline-flex items-center gap-2 px-8 py-3 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
              >
                {isCreating ? (
                  <>
                    <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    Launch Workspace
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
