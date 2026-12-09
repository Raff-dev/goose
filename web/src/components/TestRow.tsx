
import { MouseEvent } from 'react';

import type { TestHistorySummary, TestResultModel } from '../api/types';

function getActualToolCalls(result: TestResultModel | undefined): string[] {
  if (!result?.response?.messages) return [];
  const messages = result.response.messages as Array<{ tool_calls?: Array<{ name: string }> }>;
  return messages.flatMap(m => m.tool_calls?.map(tc => tc.name) ?? []);
}

function getExtraToolCalls(result: TestResultModel | undefined): string[] {
  if (!result) return [];
  const actual = new Set(getActualToolCalls(result));
  const expected = new Set(result.expected_tool_calls);
  return [...actual].filter(name => !expected.has(name));
}

interface TestRowProps {
  name: string;
  historySummary?: TestHistorySummary;
  historyLoaded: boolean;
  status: 'passed' | 'failed' | 'queued' | 'running' | 'not-run';
  duration?: number;
  result?: TestResultModel | undefined;
  onViewDetails: () => void;
  onRunTest: () => void;
  detailsHref: string;
}

export function TestRow({ historySummary, historyLoaded, name, status, duration, result, onViewDetails, onRunTest, detailsHref }: TestRowProps) {
  const failureType = result?.error_type ?? null;
  const totalTokens = result?.total_tokens ?? 0;
  const extraToolCalls = getExtraToolCalls(result);
  const hasExtraToolCalls = status === 'passed' && extraToolCalls.length > 0;
  const statusColor =
    status === 'passed' ? 'bg-green-50 text-green-700' :
    status === 'failed' ? 'bg-red-50 text-red-800' :
    status === 'queued' ? 'bg-yellow-50 text-yellow-700' :
    status === 'running' ? 'bg-blue-50 text-blue-700' :
    'bg-gray-100 text-gray-500';
  const statusLabel =
    status === 'passed' ? 'Passed' :
    status === 'failed' ? 'Failed' :
    status === 'queued' ? 'Queued' :
    status === 'running' ? 'Running' :
    'Not Run';
  const badgeIcon = status === 'passed'
    ? (<svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>)
    : status === 'failed'
    ? (<svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>)
    : status === 'queued'
    ? (<svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>)
    : status === 'running'
    ? (<svg className="w-4 h-4 animate-spin" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" strokeOpacity="0.25" /><path d="M12 2a10 10 0 0 1 10 10" /></svg>)
    : null;
  const durationLabel = duration !== undefined && (status === 'passed' || status === 'failed')
    ? `${duration.toFixed(2)}s`
    : null;
  return (
    <tr className="border-b border-slate-100 transition-colors hover:bg-slate-50/80 last:border-0">
      <td className="px-4 py-3">
        <a
          href={detailsHref}
          className="block min-w-48 font-medium text-slate-900 hover:text-blue-600 focus-visible:outline-blue-500"
          onClick={(event: MouseEvent<HTMLAnchorElement>) => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onViewDetails();
          }}
        >{name}</a>
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium ${statusColor}`}>
            {badgeIcon}{statusLabel}
          </span>
      {failureType && status !== 'queued' && status !== 'running' && (
        <div>
          <span className={`text-xs font-semibold px-2 py-1 rounded-full bg-red-50 text-red-800 border border-red-100`}>
            {failureType === 'tool_call'
              ? 'Tool Call Mismatch'
              : failureType === 'expectation'
              ? 'Expectations Unmet'
              : failureType === 'validation'
              ? 'Validation Failure'
              : 'Unexpected Error'}
          </span>
        </div>
      )}
      {hasExtraToolCalls && (
        <div>
          <span
            className="text-xs font-semibold px-2 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-100"
            title={`Extra tools: ${extraToolCalls.join(', ')}`}
          >
            Extra Tool Calls
          </span>
        </div>
      )}
        </div>
      </td>
      <td className="px-4 py-3 text-right tabular-nums text-slate-700" title="Completed results retained in history">
        {historyLoaded ? (historySummary?.run_count ?? 0).toLocaleString() : '—'}
      </td>
      <td className="px-4 py-3 text-right tabular-nums text-slate-500 whitespace-nowrap" title={historySummary ? `${historySummary.passed_count} passed / ${historySummary.run_count} completed` : undefined}>
        {historySummary?.run_count ? `${Math.round(historySummary.passed_count / historySummary.run_count * 100)}%` : '—'}
      </td>
      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
        {historySummary?.last_run_at ? <time dateTime={historySummary.last_run_at} title={new Date(historySummary.last_run_at).toLocaleString()}>
          {new Date(historySummary.last_run_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </time> : '—'}
      </td>
      <td className="px-4 py-3 text-right tabular-nums text-slate-500 whitespace-nowrap">{durationLabel ?? '—'}</td>
      <td className="px-4 py-3 text-right tabular-nums text-slate-500">{result && (status === 'passed' || status === 'failed') ? totalTokens.toLocaleString() : '—'}</td>
      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-2 whitespace-nowrap">
        <button
          className={
            `flex items-center gap-1 border rounded-md px-3 py-1 text-sm font-medium transition ` +
            (status === 'running' || status === 'queued'
              ? 'border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed opacity-70'
              : 'border-gray-300 text-gray-700 hover:bg-gray-50')
          }
          aria-label={`Run ${name}`}
          onClick={onRunTest}
          disabled={status === 'running' || status === 'queued'}
          title={status === 'running' || status === 'queued' ? 'Test is running or queued' : 'Run test'}
        >
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z"/>
          </svg>
          Run
        </button>
        <a
          href={detailsHref}
          onClick={(event: MouseEvent<HTMLAnchorElement>) => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
              return;
            }
            event.preventDefault();
            onViewDetails();
          }}
          className="border border-gray-300 rounded-md px-4 py-1 text-sm font-medium text-gray-700 hover:bg-gray-50 transition"
        >
          View Details
        </a>
        </div>
      </td>
    </tr>
  );
}
