import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Plus, Settings, Trash2, Loader2, BarChart3, PieChart, LineChart,
  Lock, Globe, ArrowLeft, X, GripVertical, Download
} from 'lucide-react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import toast from 'react-hot-toast';
import { 
  dashboardsApi, 
  Dashboard, 
  Widget, 
  WidgetType, 
  WidgetConfig, 
  WidgetData,
  AvailableBoard 
} from '../services/dashboards';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart as RechartsPie, Pie, Cell, LineChart as RechartsLine, Line, Area, AreaChart,
  ReferenceLine, LabelList
} from 'recharts';

const CHART_COLORS = [
  '#00c875', '#fdab3d', '#e2445c', '#0086c0', '#a25ddc', 
  '#037f4c', '#9cd326', '#cab641', '#ffcb00', '#ff158a',
  '#ff5ac4', '#784bd1', '#579bfc', '#66ccff', '#68a1bd'
];

const WIDGET_TYPES: { value: WidgetType; label: string; icon: typeof BarChart3 }[] = [
  { value: 'BAR', label: 'Bar Chart', icon: BarChart3 },
  { value: 'COLUMN', label: 'Column Chart', icon: BarChart3 },
  { value: 'PIE', label: 'Pie Chart', icon: PieChart },
  { value: 'DONUT', label: 'Donut Chart', icon: PieChart },
  { value: 'LINE', label: 'Line Chart', icon: LineChart },
  { value: 'AREA', label: 'Area Chart', icon: LineChart },
];

export function AnalyticsDashboardPage() {
  const { dashboardId } = useParams();
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [availableBoards, setAvailableBoards] = useState<AvailableBoard[]>([]);
  const [widgetData, setWidgetData] = useState<Record<string, WidgetData>>({});
  const [loadingWidgets, setLoadingWidgets] = useState<Set<string>>(new Set());
  
  // Modal states
  const [showAddWidget, setShowAddWidget] = useState(false);
  const [showEditDashboard, setShowEditDashboard] = useState(false);
  const [selectedWidget, setSelectedWidget] = useState<Widget | null>(null);
  
  // Form states
  const [dashboardForm, setDashboardForm] = useState({ name: '', description: '', privacy: 'MAIN' as 'MAIN' | 'PRIVATE' });
  const [widgetForm, setWidgetForm] = useState<{
    name: string;
    type: WidgetType;
    config: WidgetConfig;
  }>({
    name: 'New Chart',
    type: 'BAR',
    config: {
      xAxis: { type: 'status' },
      yAxis: { type: 'count' },
      boards: [],
      customize: { sortBy: 'y-desc', showLabels: true, showEmptyValues: false }
    }
  });

  useEffect(() => {
    if (dashboardId) {
      loadDashboard();
    }
  }, [dashboardId]);

  const loadDashboard = async () => {
    if (!dashboardId) return;
    setIsLoading(true);
    try {
      const response = await dashboardsApi.get(dashboardId);
      if (response.data) {
        setDashboard(response.data.dashboard);
        setDashboardForm({
          name: response.data.dashboard.name,
          description: response.data.dashboard.description || '',
          privacy: response.data.dashboard.privacy
        });
        
        // Load available boards
        const boardsResponse = await dashboardsApi.getAvailableBoards(response.data.dashboard.workspaceId);
        if (boardsResponse.data?.boards) {
          setAvailableBoards(boardsResponse.data.boards);
        }
        
        // Load widget data for each widget
        for (const widget of response.data.dashboard.widgets || []) {
          loadWidgetData(widget.id);
        }
      }
    } catch (error) {
      toast.error('Failed to load dashboard');
      navigate(-1);
    } finally {
      setIsLoading(false);
    }
  };

  const loadWidgetData = async (widgetId: string) => {
    setLoadingWidgets(prev => new Set(prev).add(widgetId));
    try {
      const response = await dashboardsApi.getWidgetData(widgetId);
      if (response.data?.data) {
        setWidgetData(prev => ({ ...prev, [widgetId]: response.data!.data }));
      }
    } catch (error) {
      console.error('Failed to load widget data:', error);
      // Set empty data on error so we don't keep showing loading
      setWidgetData(prev => ({ ...prev, [widgetId]: { labels: [], values: [], colors: [] } }));
    } finally {
      setLoadingWidgets(prev => {
        const next = new Set(prev);
        next.delete(widgetId);
        return next;
      });
    }
  };

  const handleUpdateDashboard = async () => {
    if (!dashboard) return;
    try {
      await dashboardsApi.update(dashboard.id, dashboardForm);
      toast.success('Dashboard updated');
      setShowEditDashboard(false);
      loadDashboard();
    } catch (error) {
      toast.error('Failed to update dashboard');
    }
  };

  const handleDeleteDashboard = async () => {
    if (!dashboard || !confirm('Delete this dashboard?')) return;
    try {
      await dashboardsApi.delete(dashboard.id);
      toast.success('Dashboard deleted');
      navigate(`/workspace/${dashboard.workspaceId}`);
    } catch (error) {
      toast.error('Failed to delete dashboard');
    }
  };

  const handleAddWidget = async () => {
    if (!dashboard) return;
    try {
      await dashboardsApi.createWidget(dashboard.id, {
        name: widgetForm.name,
        type: widgetForm.type,
        config: widgetForm.config,
      });
      toast.success('Widget added');
      setShowAddWidget(false);
      setWidgetForm({
        name: 'New Chart',
        type: 'BAR',
        config: {
          xAxis: { type: 'status' },
          yAxis: { type: 'count' },
          boards: [],
          customize: { sortBy: 'y-desc', showLabels: true, showEmptyValues: false }
        }
      });
      loadDashboard();
    } catch (error) {
      toast.error('Failed to add widget');
    }
  };

  const handleUpdateWidget = async () => {
    if (!selectedWidget) return;
    try {
      await dashboardsApi.updateWidget(selectedWidget.id, {
        name: widgetForm.name,
        type: widgetForm.type,
        config: widgetForm.config,
      });
      toast.success('Widget updated');
      setSelectedWidget(null);
      loadDashboard();
    } catch (error) {
      toast.error('Failed to update widget');
    }
  };

  const handleDeleteWidget = async (widgetId: string) => {
    if (!confirm('Delete this widget?')) return;
    try {
      await dashboardsApi.deleteWidget(widgetId);
      toast.success('Widget deleted');
      loadDashboard();
    } catch (error) {
      toast.error('Failed to delete widget');
    }
  };

  const handleWidgetDragEnd = async (result: DropResult) => {
    if (!result.destination || !dashboard) return;
    
    const sourceIndex = result.source.index;
    const destIndex = result.destination.index;
    
    if (sourceIndex === destIndex) return;
    
    // Reorder widgets locally
    const reorderedWidgets = Array.from(dashboard.widgets || []);
    const [removed] = reorderedWidgets.splice(sourceIndex, 1);
    reorderedWidgets.splice(destIndex, 0, removed);
    
    // Update local state immediately for smooth UX
    setDashboard({ ...dashboard, widgets: reorderedWidgets });
    
    // Update grid positions on server
    try {
      for (let i = 0; i < reorderedWidgets.length; i++) {
        const widget = reorderedWidgets[i];
        await dashboardsApi.updateWidget(widget.id, { gridY: i });
      }
    } catch (error) {
      toast.error('Failed to save widget order');
      loadDashboard(); // Reload to restore original order
    }
  };

  const openWidgetSettings = (widget: Widget) => {
    setSelectedWidget(widget);
    setWidgetForm({
      name: widget.name,
      type: widget.type,
      config: widget.config || {
        xAxis: { type: 'status' },
        yAxis: { type: 'count' },
        boards: [],
        customize: { sortBy: 'y-desc', showLabels: true, showEmptyValues: false }
      }
    });
  };

  const renderChart = (widget: Widget) => {
    // Show loading indicator while fetching data
    if (loadingWidgets.has(widget.id)) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-gray-400">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500 mb-2" />
          <p className="text-sm">Loading chart data...</p>
        </div>
      );
    }

    const data = widgetData[widget.id];
    if (!data || !data.labels || data.labels.length === 0) {
      return (
        <div className="flex items-center justify-center h-full text-gray-400">
          <p>No data available. Configure widget settings.</p>
        </div>
      );
    }

    const chartData = data.labels.map((label, i) => ({
      name: label,
      value: data.values[i],
      fill: data.colors?.[i] || CHART_COLORS[i % CHART_COLORS.length]
    }));

    switch (widget.type) {
      case 'PIE':
      case 'DONUT':
        return (
          <ResponsiveContainer width="100%" height="100%">
            <RechartsPie>
              <Pie
                data={chartData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={widget.type === 'DONUT' ? '50%' : 0}
                outerRadius="80%"
                label={({ name, value }) => `${name}: ${value}`}
              >
                {chartData.map((entry, index) => (
                  <Cell key={index} fill={entry.fill} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </RechartsPie>
          </ResponsiveContainer>
        );

      case 'LINE':
        return (
          <ResponsiveContainer width="100%" height="100%">
            <RechartsLine data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="value" stroke="#0086c0" strokeWidth={2} />
              {data.benchmarks?.map((bench, i) => (
                <ReferenceLine key={i} y={bench.value} stroke={bench.color} label={bench.label} />
              ))}
            </RechartsLine>
          </ResponsiveContainer>
        );

      case 'AREA':
        return (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Area type="monotone" dataKey="value" fill="#0086c0" fillOpacity={0.3} stroke="#0086c0" />
              {data.benchmarks?.map((bench, i) => (
                <ReferenceLine key={i} y={bench.value} stroke={bench.color} label={bench.label} />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        );

      case 'BAR':
      case 'COLUMN':
      default:
        return (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} layout={widget.type === 'BAR' ? 'vertical' : 'horizontal'}>
              <CartesianGrid strokeDasharray="3 3" />
              {widget.type === 'BAR' ? (
                <>
                  <XAxis type="number" />
                  <YAxis dataKey="name" type="category" width={100} />
                </>
              ) : (
                <>
                  <XAxis dataKey="name" />
                  <YAxis />
                </>
              )}
              <Tooltip />
              <Legend />
              <Bar dataKey="value" name="Count">
                {chartData.map((entry, index) => (
                  <Cell key={index} fill={entry.fill} />
                ))}
                <LabelList dataKey="value" position={widget.type === 'BAR' ? 'right' : 'top'} fill="#374151" fontSize={12} />
              </Bar>
              {data.benchmarks?.map((bench, i) => (
                <ReferenceLine key={i} y={bench.value} stroke={bench.color} label={bench.label} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        );
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-500">Dashboard not found</p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 px-6 pt-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate(`/workspace/${dashboard.workspaceId}`)}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="h-5 w-5 text-gray-600" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-gray-900">{dashboard.name}</h1>
              {dashboard.privacy === 'PRIVATE' ? (
                <Lock className="h-4 w-4 text-gray-400" />
              ) : (
                <Globe className="h-4 w-4 text-gray-400" />
              )}
            </div>
            {dashboard.description && (
              <p className="text-gray-500 mt-1">{dashboard.description}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAddWidget(true)}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            Add Widget
          </button>
          <button
            onClick={() => {
              // Print the dashboard area as PDF
              const printArea = document.getElementById('dashboard-content');
              if (printArea) {
                const printWindow = window.open('', '_blank');
                if (printWindow) {
                  printWindow.document.write(`
                    <html><head><title>${dashboard.name}</title>
                    <style>body{font-family:system-ui;padding:24px}h1{font-size:24px;margin-bottom:8px}
                    .widget{border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin-bottom:16px;break-inside:avoid}
                    canvas{max-width:100%!important;height:auto!important}</style></head>
                    <body><h1>${dashboard.name}</h1>
                    <p style="color:#6b7280">${dashboard.description || ''}</p>
                    <p style="color:#9ca3af;font-size:12px">Exported ${new Date().toLocaleDateString()}</p>
                    <hr style="margin:16px 0"/>
                    ${printArea.innerHTML}</body></html>
                  `);
                  printWindow.document.close();
                  setTimeout(() => { printWindow.print(); }, 500);
                }
              }
            }}
            className="btn-ghost"
            title="Export as PDF"
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            onClick={() => setShowEditDashboard(true)}
            className="btn-ghost"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            onClick={handleDeleteDashboard}
            className="btn-ghost text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Widgets Grid */}
      <div className="flex-1 px-6 pb-6 overflow-auto">
        {dashboard.widgets && dashboard.widgets.length > 0 ? (
          <DragDropContext onDragEnd={handleWidgetDragEnd}>
            <Droppable droppableId="widgets" direction="vertical">
              {(provided) => (
                <div
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  id="dashboard-content"
                  className="grid grid-cols-12 gap-4 auto-rows-[200px]"
                >
                  {(dashboard.widgets || []).map((widget, index) => (
                    <Draggable key={widget.id} draggableId={widget.id} index={index}>
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.draggableProps}
                          className={`bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden ${snapshot.isDragging ? 'shadow-lg ring-2 ring-blue-400' : ''}`}
                          style={{
                            gridColumn: `span ${widget.gridW}`,
                            gridRow: `span ${widget.gridH}`,
                            ...provided.draggableProps.style,
                          }}
                        >
                          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                            <div className="flex items-center gap-2">
                              <div {...provided.dragHandleProps} className="cursor-grab active:cursor-grabbing p-1 hover:bg-gray-100 rounded">
                                <GripVertical className="h-4 w-4 text-gray-400" />
                              </div>
                              <h3 className="font-semibold text-gray-900">{widget.name}</h3>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => openWidgetSettings(widget)}
                                className="p-1.5 hover:bg-gray-100 rounded transition-colors"
                                title="Widget settings"
                              >
                                <Settings className="h-4 w-4 text-gray-500" />
                              </button>
                              <button
                                onClick={() => handleDeleteWidget(widget.id)}
                                className="p-1.5 hover:bg-red-50 rounded transition-colors"
                                title="Delete widget"
                              >
                                <Trash2 className="h-4 w-4 text-gray-500 hover:text-red-500" />
                              </button>
                            </div>
                          </div>
                          <div className="p-4 h-[calc(100%-56px)]">
                            {renderChart(widget)}
                          </div>
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </DragDropContext>
        ) : (
          <div className="flex flex-col items-center justify-center h-64 text-gray-500">
            <BarChart3 className="h-12 w-12 mb-4 text-gray-300" />
            <p className="text-lg font-medium">No widgets yet</p>
            <p className="text-sm">Add your first widget to start visualizing data</p>
            <button
              onClick={() => setShowAddWidget(true)}
              className="btn-primary mt-4"
            >
              <Plus className="h-4 w-4" />
              Add Widget
            </button>
          </div>
        )}
      </div>

      {/* Edit Dashboard Modal */}
      {showEditDashboard && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">Edit Dashboard</h2>
              <button onClick={() => setShowEditDashboard(false)} className="p-1 hover:bg-gray-100 rounded">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="label">Dashboard Name</label>
                <input
                  type="text"
                  className="input"
                  value={dashboardForm.name}
                  onChange={(e) => setDashboardForm({ ...dashboardForm, name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea
                  className="input min-h-[80px]"
                  value={dashboardForm.description}
                  onChange={(e) => setDashboardForm({ ...dashboardForm, description: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Privacy</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={dashboardForm.privacy === 'MAIN'}
                      onChange={() => setDashboardForm({ ...dashboardForm, privacy: 'MAIN' })}
                    />
                    <Globe className="h-4 w-4" />
                    <span>Main</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={dashboardForm.privacy === 'PRIVATE'}
                      onChange={() => setDashboardForm({ ...dashboardForm, privacy: 'PRIVATE' })}
                    />
                    <Lock className="h-4 w-4" />
                    <span>Private</span>
                  </label>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowEditDashboard(false)} className="btn-secondary flex-1">
                  Cancel
                </button>
                <button onClick={handleUpdateDashboard} className="btn-primary flex-1">
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Widget Modal */}
      {(showAddWidget || selectedWidget) && (
        <WidgetSettingsModal
          isOpen={showAddWidget || !!selectedWidget}
          onClose={() => {
            setShowAddWidget(false);
            setSelectedWidget(null);
          }}
          widgetForm={widgetForm}
          setWidgetForm={setWidgetForm}
          availableBoards={availableBoards}
          onSave={selectedWidget ? handleUpdateWidget : handleAddWidget}
          isEditing={!!selectedWidget}
        />
      )}
    </div>
  );
}

// Widget Settings Modal Component
function WidgetSettingsModal({
  isOpen,
  onClose,
  widgetForm,
  setWidgetForm,
  availableBoards,
  onSave,
  isEditing
}: {
  isOpen: boolean;
  onClose: () => void;
  widgetForm: { name: string; type: WidgetType; config: WidgetConfig };
  setWidgetForm: React.Dispatch<React.SetStateAction<{ name: string; type: WidgetType; config: WidgetConfig }>>;
  availableBoards: AvailableBoard[];
  onSave: () => void;
  isEditing: boolean;
}) {
  const [activeSection, setActiveSection] = useState<string>('chart');

  if (!isOpen) return null;

  const selectedBoardIds = widgetForm.config.boards?.map(b => b.boardId) || [];
  const selectedBoards = availableBoards.filter(b => selectedBoardIds.includes(b.id));
  
  // Get all columns from selected boards
  const allColumns = selectedBoards.flatMap(b => 
    b.columns.map(c => ({ ...c, boardName: b.name }))
  );

  const toggleBoard = (boardId: string) => {
    const boards = widgetForm.config.boards || [];
    const exists = boards.find(b => b.boardId === boardId);
    if (exists) {
      setWidgetForm({
        ...widgetForm,
        config: {
          ...widgetForm.config,
          boards: boards.filter(b => b.boardId !== boardId)
        }
      });
    } else {
      setWidgetForm({
        ...widgetForm,
        config: {
          ...widgetForm.config,
          boards: [...boards, { boardId }]
        }
      });
    }
  };

  const toggleGroup = (boardId: string, groupId: string) => {
    const boards = widgetForm.config.boards || [];
    const boardConfig = boards.find(b => b.boardId === boardId);
    if (!boardConfig) return;

    const groupIds = boardConfig.groupIds || [];
    const exists = groupIds.includes(groupId);
    
    setWidgetForm({
      ...widgetForm,
      config: {
        ...widgetForm.config,
        boards: boards.map(b => 
          b.boardId === boardId 
            ? { ...b, groupIds: exists ? groupIds.filter(g => g !== groupId) : [...groupIds, groupId] }
            : b
        )
      }
    });
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-xl font-bold text-gray-900">
            {isEditing ? 'Edit Widget' : 'Add Widget'}
          </h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex flex-1 overflow-hidden">
          {/* Settings Panel */}
          <div className="w-80 border-r overflow-y-auto">
            <div className="p-4 space-y-4">
              {/* Widget Name */}
              <div>
                <label className="label">Widget Name</label>
                <input
                  type="text"
                  className="input"
                  value={widgetForm.name}
                  onChange={(e) => setWidgetForm({ ...widgetForm, name: e.target.value })}
                />
              </div>

              {/* Collapsible Sections */}
              <SettingsSection title="Chart Type" isOpen={activeSection === 'chart'} onToggle={() => setActiveSection(activeSection === 'chart' ? '' : 'chart')}>
                <div className="grid grid-cols-3 gap-2">
                  {WIDGET_TYPES.map((type) => (
                    <button
                      key={type.value}
                      onClick={() => setWidgetForm({ ...widgetForm, type: type.value })}
                      className={`p-3 rounded-lg border text-center transition-colors ${
                        widgetForm.type === type.value
                          ? 'border-blue-500 bg-blue-50 text-blue-700'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <type.icon className="h-5 w-5 mx-auto mb-1" />
                      <span className="text-xs">{type.label}</span>
                    </button>
                  ))}
                </div>
              </SettingsSection>

              <SettingsSection title="X-Axis" isOpen={activeSection === 'xaxis'} onToggle={() => setActiveSection(activeSection === 'xaxis' ? '' : 'xaxis')}>
                <select
                  className="input"
                  value={widgetForm.config.xAxis?.type || 'status'}
                  onChange={(e) => setWidgetForm({
                    ...widgetForm,
                    config: { ...widgetForm.config, xAxis: { type: e.target.value as any } }
                  })}
                >
                  <option value="status">Status Column</option>
                  <option value="group">Group</option>
                  <option value="people">People</option>
                  <option value="date">Date</option>
                </select>
                {widgetForm.config.xAxis?.type === 'status' && allColumns.length > 0 && (
                  <select
                    className="input mt-2"
                    value={widgetForm.config.xAxis?.columnId || ''}
                    onChange={(e) => setWidgetForm({
                      ...widgetForm,
                      config: { ...widgetForm.config, xAxis: { ...widgetForm.config.xAxis, columnId: e.target.value } }
                    })}
                  >
                    <option value="">Select column...</option>
                    {allColumns.filter(c => c.type === 'STATUS').map(col => (
                      <option key={col.id} value={col.id}>{col.title} ({col.boardName})</option>
                    ))}
                  </select>
                )}
                {widgetForm.config.xAxis?.type === 'people' && allColumns.length > 0 && (
                  <select
                    className="input mt-2"
                    value={widgetForm.config.xAxis?.columnId || ''}
                    onChange={(e) => setWidgetForm({
                      ...widgetForm,
                      config: { ...widgetForm.config, xAxis: { ...widgetForm.config.xAxis, columnId: e.target.value } }
                    })}
                  >
                    <option value="">Select people column...</option>
                    {allColumns.filter(c => c.type === 'PEOPLE').map(col => (
                      <option key={col.id} value={col.id}>{col.title} ({col.boardName})</option>
                    ))}
                  </select>
                )}
              </SettingsSection>

              <SettingsSection title="Y-Axis" isOpen={activeSection === 'yaxis'} onToggle={() => setActiveSection(activeSection === 'yaxis' ? '' : 'yaxis')}>
                <select
                  className="input"
                  value={widgetForm.config.yAxis?.type || 'count'}
                  onChange={(e) => setWidgetForm({
                    ...widgetForm,
                    config: { ...widgetForm.config, yAxis: { type: e.target.value as any } }
                  })}
                >
                  <option value="count">Count Items</option>
                  <option value="sum">Sum</option>
                  <option value="avg">Average</option>
                </select>
                {(widgetForm.config.yAxis?.type === 'sum' || widgetForm.config.yAxis?.type === 'avg') && (
                  <select
                    className="input mt-2"
                    value={widgetForm.config.yAxis?.columnId || ''}
                    onChange={(e) => setWidgetForm({
                      ...widgetForm,
                      config: { ...widgetForm.config, yAxis: { ...widgetForm.config.yAxis, columnId: e.target.value } }
                    })}
                  >
                    <option value="">Select column...</option>
                    {allColumns.filter(c => c.type === 'NUMBER').map(col => (
                      <option key={col.id} value={col.id}>{col.title} ({col.boardName})</option>
                    ))}
                  </select>
                )}
              </SettingsSection>

              <SettingsSection title="Boards" isOpen={activeSection === 'boards'} onToggle={() => setActiveSection(activeSection === 'boards' ? '' : 'boards')}>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {availableBoards.map((board) => (
                    <label key={board.id} className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedBoardIds.includes(board.id)}
                        onChange={() => toggleBoard(board.id)}
                      />
                      <div
                        className="w-3 h-3 rounded"
                        style={{ backgroundColor: board.color }}
                      />
                      <span className="text-sm">{board.name}</span>
                    </label>
                  ))}
                </div>
              </SettingsSection>

              <SettingsSection title="Groups" isOpen={activeSection === 'groups'} onToggle={() => setActiveSection(activeSection === 'groups' ? '' : 'groups')}>
                <div className="space-y-3 max-h-48 overflow-y-auto">
                  {selectedBoards.map((board) => (
                    <div key={board.id}>
                      <p className="text-xs font-medium text-gray-500 mb-1">{board.name}</p>
                      <div className="space-y-1">
                        {board.groups.map((group) => {
                          const boardConfig = widgetForm.config.boards?.find(b => b.boardId === board.id);
                          const isSelected = !boardConfig?.groupIds || boardConfig.groupIds.includes(group.id);
                          return (
                            <label key={group.id} className="flex items-center gap-2 p-1.5 hover:bg-gray-50 rounded cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleGroup(board.id, group.id)}
                              />
                              <div
                                className="w-2.5 h-2.5 rounded"
                                style={{ backgroundColor: group.color }}
                              />
                              <span className="text-sm">{group.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  {selectedBoards.length === 0 && (
                    <p className="text-sm text-gray-400">Select boards first</p>
                  )}
                </div>
              </SettingsSection>

              <SettingsSection title="Customize" isOpen={activeSection === 'customize'} onToggle={() => setActiveSection(activeSection === 'customize' ? '' : 'customize')}>
                <div className="space-y-3">
                  <div>
                    <label className="text-sm text-gray-600">Sort by</label>
                    <select
                      className="input mt-1"
                      value={widgetForm.config.customize?.sortBy || 'y-desc'}
                      onChange={(e) => setWidgetForm({
                        ...widgetForm,
                        config: { 
                          ...widgetForm.config, 
                          customize: { ...widgetForm.config.customize, sortBy: e.target.value as any } 
                        }
                      })}
                    >
                      <option value="y-desc">Y-axis descending</option>
                      <option value="y-asc">Y-axis ascending</option>
                      <option value="x-asc">X-axis A-Z</option>
                      <option value="x-desc">X-axis Z-A</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={widgetForm.config.customize?.showEmptyValues || false}
                      onChange={(e) => setWidgetForm({
                        ...widgetForm,
                        config: { 
                          ...widgetForm.config, 
                          customize: { ...widgetForm.config.customize, showEmptyValues: e.target.checked } 
                        }
                      })}
                    />
                    <span className="text-sm">Show empty values</span>
                  </label>
                </div>
              </SettingsSection>
            </div>
          </div>

          {/* Preview Panel */}
          <div className="flex-1 p-6 bg-gray-50 overflow-y-auto">
            <h3 className="text-sm font-medium text-gray-500 mb-4">Preview</h3>
            <div className="bg-white rounded-xl border border-gray-200 p-4 h-80">
              <WidgetPreview widgetForm={widgetForm} />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t">
          <button onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button onClick={onSave} className="btn-primary">
            {isEditing ? 'Save Changes' : 'Add Widget'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Widget Preview Component - shows sample chart based on current settings
function WidgetPreview({ widgetForm }: { widgetForm: { name: string; type: WidgetType; config: WidgetConfig } }) {
  const hasBoards = widgetForm.config.boards && widgetForm.config.boards.length > 0;
  
  if (!hasBoards) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-400">
        <BarChart3 className="h-10 w-10 mb-2 text-gray-300" />
        <p className="text-sm">Select boards to see preview</p>
      </div>
    );
  }

  // Generate sample data for preview
  const sampleLabels = ['Working', 'Stuck', 'Done', 'Review', 'Pending'];
  const sampleData = sampleLabels.map((label, i) => ({
    name: label,
    value: Math.floor(Math.random() * 50) + 10,
    fill: CHART_COLORS[i % CHART_COLORS.length]
  }));

  switch (widgetForm.type) {
    case 'PIE':
    case 'DONUT':
      return (
        <ResponsiveContainer width="100%" height="100%">
          <RechartsPie>
            <Pie
              data={sampleData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={widgetForm.type === 'DONUT' ? '40%' : 0}
              outerRadius="70%"
              label={({ name, value }) => `${name}: ${value}`}
            >
              {sampleData.map((entry, index) => (
                <Cell key={index} fill={entry.fill} />
              ))}
            </Pie>
            <Tooltip />
          </RechartsPie>
        </ResponsiveContainer>
      );

    case 'LINE':
      return (
        <ResponsiveContainer width="100%" height="100%">
          <RechartsLine data={sampleData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Line type="monotone" dataKey="value" stroke="#0086c0" strokeWidth={2} dot={{ r: 4 }} />
          </RechartsLine>
        </ResponsiveContainer>
      );

    case 'AREA':
      return (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={sampleData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Area type="monotone" dataKey="value" fill="#0086c0" fillOpacity={0.3} stroke="#0086c0" />
          </AreaChart>
        </ResponsiveContainer>
      );

    case 'BAR':
      return (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={sampleData} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis type="number" tick={{ fontSize: 11 }} />
            <YAxis dataKey="name" type="category" width={60} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="value">
              {sampleData.map((entry, index) => (
                <Cell key={index} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      );

    case 'COLUMN':
    default:
      return (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={sampleData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="value">
              {sampleData.map((entry, index) => (
                <Cell key={index} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      );
  }
}

// Collapsible Settings Section
function SettingsSection({ 
  title, 
  children, 
  isOpen, 
  onToggle 
}: { 
  title: string; 
  children: React.ReactNode; 
  isOpen: boolean; 
  onToggle: () => void;
}) {
  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-3 py-2.5 bg-gray-50 hover:bg-gray-100 transition-colors"
      >
        <span className="font-medium text-sm text-gray-700">{title}</span>
        <svg
          className={`h-4 w-4 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {isOpen && (
        <div className="px-3 py-3 bg-white">
          {children}
        </div>
      )}
    </div>
  );
}
