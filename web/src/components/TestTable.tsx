
import { EraserIcon } from '@radix-ui/react-icons';
import { useMemo } from 'react';

import type { TestHistorySummary, TestResultModel, TestStatus, TestSummary } from '../api/types';
import { useTestingViewState } from '../context/TestingViewStateContext';
import { sortTests, type TestSortColumn } from '../utils/testTable';
import { ActionTooltip } from './ActionTooltip';
import { TestRow } from './TestRow';

interface TestTableProps {
  compact: boolean;
  selectedTest: string | null;
  tests: TestSummary[];
  historySummary?: Record<string, TestHistorySummary>;
  resultsMap: Map<string, TestResultModel>;
  statusMap: Map<string, TestStatus | 'not-run'>;
  onlyFailures: boolean;
  isClearing: boolean;
  activeTestNames: Set<string>;
  onClearTests: (names: string[]) => void;
  onViewDetails: (testName: string) => void;
  onRunTest: (testName: string) => void;
  onRunModule: (moduleName: string, moduleTests: TestSummary[]) => void;
}

export function TestTable({ compact, selectedTest, historySummary, tests, resultsMap, statusMap, onlyFailures, activeTestNames, isClearing, onClearTests, onViewDetails, onRunTest, onRunModule }: TestTableProps) {
  const { collapsedModules, toggleModule, tableSort, setTableSort } = useTestingViewState();

  const filtered = useMemo(() => {
    return tests.filter(test => {
      if (!onlyFailures) {
        return true;
      }
      const status = statusMap.get(test.qualified_name) || 'not-run';
      return status === 'failed';
    });
  }, [tests, statusMap, onlyFailures]);

  const groupedByModule = useMemo(() => {
    return filtered.reduce((map, test) => {
      const existing = map.get(test.module) ?? [];
      existing.push(test);
      map.set(test.module, existing);
      return map;
    }, new Map<string, TestSummary[]>());
  }, [filtered]);

  const columns: { key: TestSortColumn; label: string; numeric?: boolean }[] = [
    { key: 'name', label: 'Test name' }, { key: 'status', label: 'Status' },
    { key: 'runs', label: 'Runs', numeric: true }, { key: 'passRate', label: 'Pass rate', numeric: true },
    { key: 'lastCompleted', label: 'Last completed' },
    { key: 'duration', label: 'Duration', numeric: true }, { key: 'tokens', label: 'Tokens', numeric: true },
  ];
  const toggleSort = (column: TestSortColumn) => setTableSort({
    column,
    direction: tableSort?.column === column
      ? tableSort.direction === 'asc' ? 'desc' : 'asc'
      : column === 'name' || column === 'status' ? 'asc' : 'desc',
  });

  return (
    <section>
      {filtered.length === 0 ? (
        <p className="text-sm text-slate-500">No tests match the current filters.</p>
      ) : (
        <div className="space-y-8">
          {[...groupedByModule.entries()].map(([moduleName, moduleTests], index) => {
            const isCollapsed = collapsedModules[moduleName] ?? false;
            const allModuleTests = tests.filter(test => test.module === moduleName);
            const moduleBusy = allModuleTests.some(test => {
              const status = statusMap.get(test.qualified_name);
              return status === 'running' || status === 'queued';
            });
            return (
              <div
                key={moduleName}
                className={`pt-4 ${index === 0 ? 'border-t border-transparent' : 'border-t border-slate-200'} `}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <ActionTooltip content={isClearing ? 'Clearing history…' : moduleBusy ? 'Tests in this group are running or queued' : onlyFailures ? 'Run the visible failing tests in this group' : 'Run all tests in this group'}>
                      <button
                        type="button"
                        onClick={() => onRunModule(moduleName, moduleTests)}
                        className={`text-blue-500 hover:text-blue-600 disabled:text-blue-300 disabled:hover:text-blue-300 ${moduleBusy ? 'cursor-not-allowed' : ''}`}
                        disabled={moduleBusy || isClearing}
                      >
                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M8 5v14l11-7z" />
                        </svg>
                        <span className="sr-only">Run {moduleName}</span>
                      </button>
                    </ActionTooltip>
                    <h3 className="min-w-0 break-all text-sm font-semibold">{moduleName}</h3>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => toggleModule(moduleName)}
                      className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"
                      aria-expanded={!isCollapsed}
                      aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${moduleName}`}
                    >
                      <svg
                        className="w-3.5 h-3.5 text-slate-500"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                      >
                        {isCollapsed ? (
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                        ) : (
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 9l7 7 7-7" />
                        )}
                      </svg>
                      {isCollapsed ? 'Expand' : 'Collapse'}
                    </button>
                    <ActionTooltip content={isClearing ? 'Clearing history…' : allModuleTests.some(test => activeTestNames.has(test.qualified_name)) ? 'Wait for the active job to finish before clearing group history' : !allModuleTests.some(test => historySummary?.[test.qualified_name]?.run_count) ? 'No history to clear' : 'Clear all saved results for this group, including hidden tests'}>
                      <button
                        type="button"
                        aria-label={`Clear history for ${moduleName}`}
                        onClick={() => onClearTests(allModuleTests.map(test => test.qualified_name))}
                        disabled={isClearing || allModuleTests.some(test => activeTestNames.has(test.qualified_name)) || !allModuleTests.some(test => historySummary?.[test.qualified_name]?.run_count)}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-blue-500"
                      >
                        <EraserIcon className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </ActionTooltip>
                  </div>
                </div>
                <div
                  className="relative overflow-x-auto rounded-lg border border-slate-200 bg-white"
                  hidden={isCollapsed}
                >
                  <table className="w-full text-sm">
                    <caption className="sr-only">Tests in {moduleName}</caption>
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/50 text-left text-xs text-slate-500">
                        <th scope="col" className="w-14 px-3 py-2.5 font-medium"><span className="sr-only">Run test</span></th>
                        {columns.filter(column => !compact || !['lastCompleted', 'duration', 'tokens'].includes(column.key)).map(column => (
                          <th key={column.key} scope="col"
                            aria-sort={tableSort?.column === column.key ? tableSort.direction === 'asc' ? 'ascending' : 'descending' : 'none'}
                            className="px-4 py-2.5 font-medium whitespace-nowrap">
                            <button type="button" onClick={() => toggleSort(column.key)}
                              className={`flex w-full items-center gap-1 hover:text-blue-600 focus-visible:outline-blue-500 ${column.numeric ? 'justify-end' : ''}`}
                              title={`Sort by ${column.label}`}>
                              {column.label}
                              <span aria-hidden="true" className={tableSort?.column === column.key ? 'text-blue-500' : 'text-slate-300'}>
                                {tableSort?.column === column.key ? tableSort.direction === 'asc' ? '↑' : '↓' : '↕'}
                              </span>
                            </button>
                          </th>
                        ))}
                        <th scope="col" className="w-14 px-3 py-2.5"><span className="sr-only">Clear history</span></th>
                      </tr>
                    </thead>
                    <tbody>
                    {sortTests(moduleTests, tableSort, historySummary, resultsMap, statusMap).map(test => {
                      const status = (statusMap.get(test.qualified_name) || 'not-run') as 'passed'|'failed'|'queued'|'running'|'not-run';
                      const result = resultsMap.get(test.qualified_name);
                      return (
                        <TestRow
                          key={test.qualified_name}
                          name={test.name}
                          compact={compact}
                          selected={selectedTest === test.qualified_name}
                          historySummary={historySummary?.[test.qualified_name]}
                          historyLoaded={historySummary !== undefined}
                          status={status}
                          duration={result?.duration}
                          result={result}
                          onViewDetails={() => onViewDetails(test.qualified_name)}
                          onRunTest={() => onRunTest(test.qualified_name)}
                          onClearHistory={() => onClearTests([test.qualified_name])}
                          isClearing={isClearing}
                          clearBlocked={activeTestNames.has(test.qualified_name)}
                          detailsHref={`/testing/tests/${encodeURIComponent(test.qualified_name)}`}
                        />
                      );
                    })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
