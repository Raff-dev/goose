import type { TestHistorySummary, TestResultModel, TestStatus, TestSummary } from '../api/types';

export type TestSortColumn = 'name' | 'status' | 'runs' | 'passRate' | 'lastCompleted' | 'duration' | 'tokens';
export interface TestSort { column: TestSortColumn; direction: 'asc' | 'desc' }

export function sortTests(
  tests: TestSummary[], sort: TestSort | null,
  history: Record<string, TestHistorySummary> | undefined,
  results: Map<string, TestResultModel>, statuses: Map<string, TestStatus | 'not-run'>,
): TestSummary[] {
  if (!sort) return tests;
  const value = (test: TestSummary): string | number | null => {
    const name = test.qualified_name;
    const summary = history?.[name];
    const result = results.get(name);
    const status = statuses.get(name) ?? 'not-run';
    const completed = status === 'passed' || status === 'failed';
    switch (sort.column) {
      case 'name': return test.name;
      case 'status': return status;
      case 'runs': return history ? summary?.run_count ?? 0 : null;
      case 'passRate': return summary?.run_count ? summary.passed_count / summary.run_count : null;
      case 'lastCompleted': return summary?.last_run_at ? Date.parse(summary.last_run_at) : null;
      case 'duration': return completed ? result?.duration ?? null : null;
      case 'tokens': return completed ? result?.total_tokens ?? null : null;
    }
  };
  return [...tests].sort((a, b) => {
    const av = value(a), bv = value(b);
    // Missing values stay at the bottom in both directions.
    if (av === null) return bv === null ? 0 : 1;
    if (bv === null) return -1;
    const comparison = typeof av === 'string' && typeof bv === 'string'
      ? av.localeCompare(bv) : Number(av) - Number(bv);
    return sort.direction === 'asc' ? comparison : -comparison;
  });
}
