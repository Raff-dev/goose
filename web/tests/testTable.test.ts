import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { sortTests } from '../src/utils/testTable.ts';
import type { TestHistorySummary, TestSummary } from '../src/api/types.ts';

const tests: TestSummary[] = ['alpha', 'beta', 'empty'].map(name => ({ name, qualified_name: name, module: 'demo' }));
const history: Record<string, TestHistorySummary> = {
  alpha: { run_count: 12, passed_count: 3, last_run_at: '2026-12-01T10:00:00Z' },
  beta: { run_count: 2, passed_count: 2, last_run_at: '2026-12-09T10:00:00Z' },
};
const names = (column: Parameters<typeof sortTests>[1], data = history) =>
  sortTests(tests, column, data, new Map(), new Map()).map(test => test.name);

test('sorts run counts numerically in both directions without mutating discovery order', () => {
  assert.deepEqual(names({ column: 'runs', direction: 'desc' }), ['alpha', 'beta', 'empty']);
  assert.deepEqual(names({ column: 'runs', direction: 'asc' }), ['empty', 'beta', 'alpha']);
  assert.deepEqual(tests.map(test => test.name), ['alpha', 'beta', 'empty']);
});
test('sorts pass rates as ratios and puts missing results last in both directions', () => {
  assert.deepEqual(names({ column: 'passRate', direction: 'desc' }), ['beta', 'alpha', 'empty']);
  assert.deepEqual(names({ column: 'passRate', direction: 'asc' }), ['alpha', 'beta', 'empty']);
});
test('sorts dates chronologically and keeps ties stable after history is cleared', () => {
  assert.deepEqual(names({ column: 'lastCompleted', direction: 'desc' }), ['beta', 'alpha', 'empty']);
  assert.deepEqual(names({ column: 'runs', direction: 'asc' }, {}), ['alpha', 'beta', 'empty']);
});
