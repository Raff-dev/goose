import { useMemo } from 'react';

import type { ToolSummary } from '../../api/types';
import { useToolingViewState } from '../../context/ToolingViewStateContext';
import { ChevronDownIcon, ChevronRightIcon } from '@radix-ui/react-icons';
import { ActionTooltip } from '../ActionTooltip';

interface ToolListProps {
  tools: ToolSummary[];
  selectedTool: string | null;
  onSelectTool: (name: string) => void;
}

export function ToolList({ tools, selectedTool, onSelectTool }: ToolListProps) {
  const { collapsedGroups, toggleGroup } = useToolingViewState();

  const groupedByGroup = useMemo(() => {
    return tools.reduce((map, tool) => {
      const groupName = tool.group && tool.group.trim().length > 0 ? tool.group.trim() : 'Ungrouped';
      const existing = map.get(groupName) ?? [];
      existing.push(tool);
      map.set(groupName, existing);
      return map;
    }, new Map<string, ToolSummary[]>());
  }, [tools]);

  return (
    <div className="space-y-4">
      {[...groupedByGroup.entries()].map(([groupName, groupTools]) => {
        const isCollapsed = collapsedGroups[groupName] ?? false;
        return (
          <section key={groupName} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-sm font-semibold text-slate-700">{groupName}</h2>
                <span className="text-xs text-slate-400">{groupTools.length}</span>
              </div>
              <ActionTooltip content={`${isCollapsed ? 'Expand' : 'Collapse'} group`}>
                <button type="button" onClick={() => toggleGroup(groupName)} aria-expanded={!isCollapsed} aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${groupName}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 focus-visible:outline-blue-500">
                  {isCollapsed ? <ChevronRightIcon /> : <ChevronDownIcon />}
                </button>
              </ActionTooltip>
            </div>
            {!isCollapsed && (
              <table className="w-full table-fixed text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr><th scope="col" className="px-3 py-2 font-medium">Tool</th><th scope="col" className="w-24 px-3 py-2 text-right font-medium">Parameters</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {groupTools.map(tool => (
                    <tr key={tool.name} onClick={() => onSelectTool(tool.name)} className={`cursor-pointer ${selectedTool === tool.name ? 'bg-blue-50' : 'hover:bg-slate-50'}`}>
                      <td className="px-3 py-3">
                        <button type="button" onClick={event => { event.stopPropagation(); onSelectTool(tool.name); }} aria-current={selectedTool === tool.name ? 'true' : undefined} className="break-words text-left font-medium text-slate-900 focus-visible:outline-blue-500">{tool.name}</button>
                        <p className="mt-1 truncate text-xs text-slate-500" title={tool.description}>{tool.description}</p>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-600">{tool.parameter_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        );
      })}
    </div>
  );
}
