import type { QueryClient } from '@tanstack/react-query';
import type { JobResource } from '../api/types';

export type RunsStreamMessage =
  | { type: 'snapshot'; jobs: JobResource[] }
  | { type: 'job'; job: JobResource };

const sortRuns = (runs: JobResource[]): JobResource[] =>
  [...runs].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

export function applyRunsStreamMessage(client: QueryClient, payload: RunsStreamMessage): void {
  if (payload.type === 'snapshot') {
    const jobs = sortRuns(payload.jobs || []);
    client.setQueryData(['runs'], jobs);
    jobs.forEach(job => client.setQueryData(['runs', job.id], job));
    // A reconnect can miss completion events, including jobs no longer in the queue snapshot.
    void client.invalidateQueries({ queryKey: ['history'] });
  } else if (payload.type === 'job' && payload.job) {
    const job = payload.job;
    client.setQueryData(['runs'], (current: JobResource[] | undefined) =>
      sortRuns([...(current || []).filter(item => item.id !== job.id), job]));
    client.setQueryData(['runs', job.id], job);
    if (job.status === 'succeeded' || job.status === 'failed') {
      void client.invalidateQueries({ queryKey: ['history'] });
    }
  }
}

export async function clearHistoryCache(client: QueryClient): Promise<void> {
  // Cancel pre-clear reads so they cannot restore deleted history in a mounted detail panel.
  await client.cancelQueries({ queryKey: ['history'] });
  client.setQueriesData({ queryKey: ['history'] }, (old: unknown) => Array.isArray(old) ? [] : {});
  client.setQueryData(['history'], {});
  client.setQueryData(['runs'], []);
  await client.invalidateQueries({ queryKey: ['history'] });
}
