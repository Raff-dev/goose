import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { applyRunsStreamMessage, clearHistoryCache } from '../src/utils/testingCache.ts';
import type { JobResource, TestResultModel } from '../src/api/types.ts';

const failed: TestResultModel = {
  qualified_name: 'demo.test_price', module: 'demo', name: 'test_price', passed: false,
  duration: 1, total_tokens: 10, error: 'Wrong price', expectations_unmet: [], failure_reasons: {},
  expectations: [], expected_tool_calls: [], response: null,
};
const passed = { ...failed, passed: true, error: null };

test('clearing all history clears an open detail and prevents an older pending read restoring it', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let releaseRead!: (value: TestResultModel[]) => void;
  const oldRead = new Promise<TestResultModel[]>(resolve => { releaseRead = resolve; });
  let deleted = false;
  client.setQueryData(['history'], { [failed.qualified_name]: failed });
  client.setQueryData(['history', 'summary'], { [failed.qualified_name]: { run_count: 1 } });
  client.setQueryData(['history', failed.qualified_name], [failed]);
  const detail = new QueryObserver(client, {
    queryKey: ['history', failed.qualified_name],
    queryFn: () => deleted ? Promise.resolve([]) : oldRead,
  });
  const unsubscribe = detail.subscribe(() => {});
  deleted = true;
  await clearHistoryCache(client);
  releaseRead([failed]);
  await oldRead;
  assert.deepEqual(detail.getCurrentResult().data, []);
  assert.deepEqual(client.getQueryData(['history']), {});
  assert.deepEqual(client.getQueryData(['history', 'summary']), {});
  unsubscribe();
  client.clear();
});

test('reconnect refreshes list, counts and mounted detail after a missed completion event', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const name = failed.qualified_name;
  const observerOptions = [
    { queryKey: ['history'], initialData: { [name]: failed }, queryFn: async () => ({ [name]: passed }) },
    { queryKey: ['history', name], initialData: [failed], queryFn: async () => [failed, passed] },
    { queryKey: ['history', 'summary'], initialData: { [name]: { run_count: 1 } }, queryFn: async () => ({ [name]: { run_count: 2 } }) },
  ];
  const observers = observerOptions.map(options => new QueryObserver<unknown>(client, options));
  const subscriptions = observers.map(observer => observer.subscribe(() => {}));
  const job: JobResource = {
    id: 'completed-while-offline', status: 'succeeded', tests: [name],
    created_at: '2026-12-09T10:00:00Z', updated_at: '2026-12-09T10:00:01Z',
    error: null, results: [passed], test_statuses: { [name]: 'passed' },
  };
  applyRunsStreamMessage(client, { type: 'snapshot', jobs: [job] });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(observers[0].getCurrentResult().data, { [name]: passed });
  assert.deepEqual(observers[1].getCurrentResult().data, [failed, passed]);
  assert.deepEqual(observers[2].getCurrentResult().data, { [name]: { run_count: 2 } });
  assert.deepEqual(client.getQueryData(['runs', job.id]), job);
  subscriptions.forEach(unsubscribe => unsubscribe());
  client.clear();
});
