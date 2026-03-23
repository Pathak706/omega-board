import { useMemo } from 'react';
import { User2 } from 'lucide-react';
import { Item, Column } from '../../services/boards';

interface Group {
  id: string;
  name: string;
  color: string;
}

interface WorkloadViewProps {
  groups: Group[];
  items: Item[];
  columns: Column[];
  onItemClick: (item: Item) => void;
}

interface PersonWorkload {
  id: string;
  name: string;
  avatarUrl?: string;
  items: Item[];
  totalEffort: number;
  statusBreakdown: Record<string, { count: number; color: string }>;
}

export function WorkloadView({ groups: _groups, items, columns, onItemClick }: WorkloadViewProps) {
  // Find people columns and effort/number columns
  const peopleColumn = columns.find((c) => c.type === 'PEOPLE');
  const statusColumn = columns.find((c) => c.type === 'STATUS');
  const effortColumn = columns.find((c) => c.type === 'NUMBER' || c.type === 'TIME_TRACKING');

  const workloads = useMemo(() => {
    const byPerson = new Map<string, PersonWorkload>();

    for (const item of items) {
      const peopleVal = item.values?.find((v) => v.columnId === peopleColumn?.id);
      const people = (peopleVal?.value as any)?.people as Array<{ id: string; name?: string; firstName?: string; lastName?: string; avatarUrl?: string }> | undefined;

      if (!people || people.length === 0) {
        // Unassigned
        if (!byPerson.has('unassigned')) {
          byPerson.set('unassigned', {
            id: 'unassigned',
            name: 'Unassigned',
            items: [],
            totalEffort: 0,
            statusBreakdown: {},
          });
        }
        const entry = byPerson.get('unassigned')!;
        addItemToWorkload(entry, item, statusColumn, effortColumn);
        continue;
      }

      for (const person of people) {
        const personId = person.id;
        const personName = person.name || `${person.firstName || ''} ${person.lastName || ''}`.trim() || 'User';

        if (!byPerson.has(personId)) {
          byPerson.set(personId, {
            id: personId,
            name: personName,
            avatarUrl: person.avatarUrl,
            items: [],
            totalEffort: 0,
            statusBreakdown: {},
          });
        }
        const entry = byPerson.get(personId)!;
        addItemToWorkload(entry, item, statusColumn, effortColumn);
      }
    }

    return Array.from(byPerson.values()).sort((a, b) => b.items.length - a.items.length);
  }, [items, peopleColumn, statusColumn, effortColumn]);

  const maxItems = Math.max(...workloads.map((w) => w.items.length), 1);

  if (!peopleColumn) {
    return (
      <div className="flex items-center justify-center py-16 text-gray-500">
        <div className="text-center">
          <User2 className="h-12 w-12 text-gray-300 mx-auto mb-3" />
          <p className="text-sm">Add a People column to see workload distribution</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {workloads.map((person) => (
        <div key={person.id} className="bg-white rounded-lg border border-gray-200 p-4">
          {/* Person header */}
          <div className="flex items-center gap-3 mb-3">
            {person.avatarUrl ? (
              <img src={person.avatarUrl} alt={person.name} className="w-8 h-8 rounded-full object-cover" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center">
                <span className="text-xs font-medium text-indigo-600">
                  {person.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                </span>
              </div>
            )}
            <div>
              <span className="text-sm font-medium text-gray-900">{person.name}</span>
              <span className="text-xs text-gray-400 ml-2">{person.items.length} items</span>
              {person.totalEffort > 0 && (
                <span className="text-xs text-gray-400 ml-2">
                  {effortColumn?.type === 'TIME_TRACKING'
                    ? `${Math.floor(person.totalEffort / 3600)}h ${Math.floor((person.totalEffort % 3600) / 60)}m`
                    : `${person.totalEffort} ${effortColumn?.title || 'pts'}`}
                </span>
              )}
            </div>
          </div>

          {/* Capacity bar */}
          <div className="h-6 bg-gray-100 rounded-full overflow-hidden flex mb-3">
            {Object.entries(person.statusBreakdown).map(([label, { count, color }]) => {
              const width = (count / maxItems) * 100;
              return (
                <div
                  key={label}
                  className="h-full flex items-center justify-center transition-all"
                  style={{ width: `${width}%`, backgroundColor: color || '#c4c4c4', minWidth: count > 0 ? '20px' : 0 }}
                  title={`${label}: ${count}`}
                >
                  {width > 8 && <span className="text-[10px] text-white font-medium truncate px-1">{count}</span>}
                </div>
              );
            })}
          </div>

          {/* Item chips */}
          <div className="flex flex-wrap gap-1.5">
            {person.items.slice(0, 20).map((item) => {
              const statusVal = item.values?.find((v) => v.columnId === statusColumn?.id)?.value as any;
              return (
                <button
                  key={item.id}
                  onClick={() => onItemClick(item)}
                  className="px-2 py-1 text-xs rounded-md border border-gray-200 hover:bg-gray-50 truncate max-w-[200px] transition-colors"
                  style={statusVal?.color ? { borderLeftColor: statusVal.color, borderLeftWidth: 3 } : undefined}
                >
                  {item.name}
                </button>
              );
            })}
            {person.items.length > 20 && (
              <span className="px-2 py-1 text-xs text-gray-400">+{person.items.length - 20} more</span>
            )}
          </div>
        </div>
      ))}

      {workloads.length === 0 && (
        <div className="text-center py-16 text-gray-500">
          <p className="text-sm">No items with assigned people</p>
        </div>
      )}

      {/* Legend */}
      {statusColumn && workloads.length > 0 && (
        <div className="flex flex-wrap gap-3 pt-2">
          {Object.entries(
            workloads.reduce<Record<string, string>>((acc, w) => {
              Object.entries(w.statusBreakdown).forEach(([label, { color }]) => {
                acc[label] = color;
              });
              return acc;
            }, {})
          ).map(([label, color]) => (
            <div key={label} className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: color }} />
              <span className="text-xs text-gray-500">{label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function addItemToWorkload(
  entry: PersonWorkload,
  item: Item,
  statusColumn: Column | undefined,
  effortColumn: Column | undefined
) {
  entry.items.push(item);

  // Effort
  if (effortColumn) {
    const effortVal = item.values?.find((v) => v.columnId === effortColumn.id)?.value as any;
    if (effortColumn.type === 'TIME_TRACKING') {
      entry.totalEffort += (effortVal?.duration as number) || 0;
    } else {
      entry.totalEffort += (effortVal?.number as number) || 0;
    }
  }

  // Status breakdown
  if (statusColumn) {
    const statusVal = item.values?.find((v) => v.columnId === statusColumn.id)?.value as any;
    const label = statusVal?.label || 'No Status';
    const color = statusVal?.color || '#c4c4c4';
    if (!entry.statusBreakdown[label]) {
      entry.statusBreakdown[label] = { count: 0, color };
    }
    entry.statusBreakdown[label]!.count++;
  }
}
