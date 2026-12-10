import type { TestResultModel, TestStatus, TestSummary } from '../api/types';

interface SummaryProps {
  tests: TestSummary[];
  resultsMap: Map<string, TestResultModel>;
  statusMap: Map<string, TestStatus | 'not-run'>;
}

export function Summary({ tests, resultsMap, statusMap }: SummaryProps) {
  const statuses = [...statusMap.values()];
  const count = (status: TestStatus) => statuses.filter(value => value === status).length;
  const passed = count('passed'), failed = count('failed');
  const results = [...resultsMap.values()];
  const duration = results.reduce((sum, result) => sum + result.duration, 0);
  const tokens = results.reduce((sum, result) => sum + (result.total_tokens ?? 0), 0);
  return (
    <section aria-label="Test suite summary" className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 px-4 py-2.5 text-xs">
      <dl className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {[
          ['Total', tests.length, 'text-slate-700'], ['Executed', passed + failed, 'text-slate-700'],
          ['Running', count('running'), 'text-blue-600'], ['Queued', count('queued'), 'text-amber-600'],
          ['Passed', passed, 'text-green-700'], ['Failed', failed, 'text-red-700'],
        ].map(([label, value, color]) => <div key={label} className="flex items-baseline gap-1.5">
          <dt className="text-slate-500">{label}</dt><dd className={`font-semibold tabular-nums ${color}`}>{value}</dd>
        </div>)}
      </dl>
      <p className="ml-auto text-slate-400" title="Totals for the latest saved result of each test">
        <span className="tabular-nums">{Math.floor(duration / 60)}m {Math.floor(duration % 60)}s</span>
        <span className="mx-2">·</span><span className="tabular-nums">{tokens.toLocaleString()} tokens</span>
      </p>
    </section>
  );
}
