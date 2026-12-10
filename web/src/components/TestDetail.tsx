import { ChevronLeftIcon, ChevronRightIcon, Cross2Icon, EnterFullScreenIcon, ExitFullScreenIcon, EraserIcon, PlayIcon } from '@radix-ui/react-icons';
import * as Tabs from '@radix-ui/react-tabs';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { TestResultModel, TestStatus, TestSummary } from '../api/types';
import { useDeleteTestRun, useTestHistory } from '../hooks';
import { ActionTooltip } from './ActionTooltip';
import CodeBlock from './CodeBlock';
import LoadingDots from './LoadingDots';
import MessageCards from './MessageCards';
import { ToastContainer, useToast } from './Toast';

const STATUS_META = {
  passed: { label: 'Passed', chip: 'bg-green-50 text-green-700' },
  failed: { label: 'Failed', chip: 'bg-red-50 text-red-700' },
  queued: { label: 'Queued', chip: 'bg-yellow-50 text-yellow-700' },
  running: { label: 'Running', chip: 'bg-blue-50 text-blue-700' },
  'not-run': { label: 'Not run', chip: 'bg-slate-100 text-slate-500' },
};

interface TestDetailProps {
  test: TestSummary;
  result?: TestResultModel;
  status?: TestStatus | 'not-run';
  clearBlocked: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  onBack: () => void;
  onRunTest: (testName: string) => void;
}

export function TestDetail({ test, result, status: statusProp, clearBlocked, expanded, onToggleExpanded, onBack, onRunTest }: TestDetailProps) {
  // Fetch historical results for this test
  const { data: historyResults = [], refetch: refetchHistory } = useTestHistory(test.qualified_name);

  // Mutations for deleting runs
  const deleteRunMutation = useDeleteTestRun();

  // Toast for undo functionality
  const { toasts, showToast, dismissToast } = useToast();

  // Build combined history: historical results + current result (only while test is running)
  const allResults = useMemo(() => {
    // Start with history
    const combined = [...historyResults];

    // Only add current result if test is actively running/queued (live progress)
    // Once test completes (passed/failed), history will be refetched and include it
    const isActivelyRunning = statusProp === 'running' || statusProp === 'queued';
    if (result && isActivelyRunning) {
      const lastHistoryResult = combined[combined.length - 1];
      // Check if the current result is different from the last historical one
      const isDifferent = !lastHistoryResult ||
        lastHistoryResult.duration !== result.duration ||
        lastHistoryResult.passed !== result.passed;
      if (isDifferent) {
        combined.push(result);
      }
    }

    return combined;
  }, [historyResults, result, statusProp]);

  // Store pending deletions for soft delete (undo functionality)
  const [pendingDeletions, setPendingDeletions] = useState<Set<number>>(new Set());

  // Filter out pending deletions from allResults for display
  const visibleResults = useMemo(() => {
    return allResults.filter((_, index) => !pendingDeletions.has(index));
  }, [allResults, pendingDeletions]);

  // History navigation state - default to showing the latest (last in array)
  const [historyIndex, setHistoryIndex] = useState<number>(-1); // -1 means "latest"

  // Reset to latest and clear pending deletions when test changes
  useEffect(() => {
    setHistoryIndex(-1);
    setPendingDeletions(new Set());
  }, [test.qualified_name]);

  // Reset to latest when visible results change
  useEffect(() => {
    setHistoryIndex(-1);
  }, [visibleResults.length]);

  // Compute the actual index and displayed result (using visibleResults)
  const effectiveIndex = historyIndex === -1 ? visibleResults.length - 1 : historyIndex;
  const displayedResult = visibleResults.length > 0 ? visibleResults[effectiveIndex] : result;
  const totalRuns = visibleResults.length;
  const currentRunNumber = totalRuns > 0 ? effectiveIndex + 1 : 0;

  const canGoBack = effectiveIndex > 0;
  const canGoForward = effectiveIndex < totalRuns - 1;

  const handlePrevious = () => {
    if (canGoBack) {
      setHistoryIndex(effectiveIndex - 1);
    }
  };

  const handleNext = () => {
    if (canGoForward) {
      setHistoryIndex(effectiveIndex + 1);
    }
  };

  const handleDeleteCurrentRun = () => {
    if (totalRuns === 0 || clearBlocked || pendingDeletions.size > 0) return;

    // Map from visible index to actual allResults index
    let actualIndex = -1;
    let visibleCount = 0;
    for (let i = 0; i < allResults.length; i++) {
      if (!pendingDeletions.has(i)) {
        if (visibleCount === effectiveIndex) {
          actualIndex = i;
          break;
        }
        visibleCount++;
      }
    }

    if (actualIndex === -1) return;

    // Check if we're trying to delete a run that's actually in history
    const historyLength = historyResults.length;
    if (actualIndex >= historyLength) {
      console.warn('Cannot delete run that is not yet persisted');
      return;
    }

    // Mark as pending deletion (soft delete)
    setPendingDeletions(prev => new Set(prev).add(actualIndex));

    // Navigate to appropriate index after deletion
    const newVisibleCount = visibleResults.length - 1;
    if (newVisibleCount > 0) {
      if (effectiveIndex >= newVisibleCount) {
        setHistoryIndex(newVisibleCount - 1);
      }
    }

    // Show toast with undo and onExpire callbacks
    showToast(
      'Run deleted',
      // onUndo: restore the run (cancel soft delete)
      () => {
        setPendingDeletions(prev => {
          const next = new Set(prev);
          next.delete(actualIndex);
          return next;
        });
      },
      // onExpire: actually delete via API
      async () => {
        try {
          await deleteRunMutation.mutateAsync({
            qualifiedName: test.qualified_name,
            index: actualIndex,
          });
          // Clear from pending and refetch to sync state
          setPendingDeletions(prev => {
            const next = new Set(prev);
            next.delete(actualIndex);
            return next;
          });
          refetchHistory();
        } catch (error) {
          console.error('Failed to delete run:', error);
          // Restore on error
          setPendingDeletions(prev => {
            const next = new Set(prev);
            next.delete(actualIndex);
            return next;
          });
        }
      }
    );
  };

  const isPending = statusProp === 'queued' || statusProp === 'running';
  // The badge describes the selected historical result; execution state belongs to Run.
  const status = displayedResult ? (displayedResult.passed ? 'passed' : 'failed') : statusProp ?? 'not-run';
  const statusMeta = STATUS_META[status];
  const detailRootRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState('expectations');
  const [copiedError, setCopiedError] = useState(false);
  useEffect(() => {
    detailRootRef.current?.closest('aside')?.scrollTo({ top: 0 });
  }, [tab, effectiveIndex]);
  const hasFailure = !!displayedResult && !displayedResult.passed;
  useEffect(() => {
    if (!hasFailure && tab === 'error') setTab('expectations');
    setCopiedError(false);
  }, [displayedResult, hasFailure, tab]);

  const messages = displayedResult?.response?.messages;
  const actualToolCalls = useMemo(() => {
    if (!Array.isArray(messages)) return [] as string[];
    return messages.flatMap(message => (message.tool_calls ?? []).map((call: { name: string }) => call.name)) as string[];
  }, [messages]);
  const expectedTools = displayedResult?.expected_tool_calls ?? [];
  const extraTools = [...new Set(actualToolCalls)].filter(name => !expectedTools.includes(name));
  const missingTools = expectedTools.filter(name => !actualToolCalls.includes(name));
  const errorText = displayedResult?.error ?? '';
  const copyError = async () => {
    try {
      await navigator.clipboard.writeText(errorText);
      setCopiedError(true);
    } catch { showToast('Could not copy error details'); }
  };
  const iconClass = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-blue-500';
  const tabClass = 'border-b-2 border-transparent px-3 py-2.5 text-sm font-medium text-slate-500 hover:text-slate-900 data-[state=active]:border-blue-500 data-[state=active]:text-blue-600 disabled:opacity-40 focus-visible:outline-blue-500';

  return (
    <Tabs.Root ref={detailRootRef} value={tab} onValueChange={setTab} className="min-w-0 [overflow-wrap:anywhere]">
      <header className="sticky -top-3 z-10 rounded-t-lg border-b border-slate-200 bg-white px-4 pt-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="break-all text-sm font-semibold text-slate-900">{test.name}</h2>
            <p className="mt-1 break-all text-xs text-slate-400">{test.module}</p>
          </div>
          <div className="hidden lg:block">
            <ActionTooltip content={expanded ? 'Restore split view' : 'Expand details'}>
              <button type="button" className={iconClass} onClick={onToggleExpanded} aria-label={expanded ? 'Restore split view' : 'Expand details'}>
                {expanded ? <ExitFullScreenIcon /> : <EnterFullScreenIcon />}
              </button>
            </ActionTooltip>
          </div>
          <ActionTooltip content="Close details">
            <button type="button" className={iconClass} onClick={onBack} aria-label="Close details"><Cross2Icon /></button>
          </ActionTooltip>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-slate-500">
          <span className={`rounded-full px-2 py-1 font-medium ${statusMeta.chip}`}>{statusMeta.label}</span>
          {displayedResult && <>
            <span className="tabular-nums">{displayedResult.duration.toFixed(2)}s</span>
            <span className="tabular-nums">{(displayedResult.total_tokens ?? 0).toLocaleString()} tokens</span>
          </>}
          <nav aria-label="Test execution history" className="ml-auto flex items-center gap-1">
            <ActionTooltip content="Previous run"><button type="button" className={iconClass} disabled={!canGoBack} onClick={handlePrevious} aria-label="Previous run"><ChevronLeftIcon /></button></ActionTooltip>
            <span className="whitespace-nowrap tabular-nums" aria-live="polite">Run {currentRunNumber} / {totalRuns}</span>
            <ActionTooltip content="Next run"><button type="button" className={iconClass} disabled={!canGoForward} onClick={handleNext} aria-label="Next run"><ChevronRightIcon /></button></ActionTooltip>
            <ActionTooltip content={clearBlocked ? 'Wait for the active job to finish' : 'Clear this execution (undo available)'}>
              <button type="button" className={iconClass} disabled={!totalRuns || clearBlocked || deleteRunMutation.isPending || pendingDeletions.size > 0} onClick={handleDeleteCurrentRun} aria-label="Clear this execution"><EraserIcon /></button>
            </ActionTooltip>
          </nav>
          <ActionTooltip content={isPending ? 'Test is running or queued' : 'Run this test'}>
            <button type="button" onClick={() => onRunTest(test.qualified_name)} disabled={isPending} aria-label={`Run ${test.name}`} className="flex h-8 items-center gap-1.5 rounded-md bg-blue-500 px-3 text-xs font-medium text-white hover:bg-blue-600 disabled:opacity-50">
              {isPending ? <LoadingDots /> : <PlayIcon />} {isPending ? statusProp === 'queued' ? 'Queued' : 'Running' : 'Run'}
            </button>
          </ActionTooltip>
        </div>
        <Tabs.List aria-label="Test detail sections" className="mt-2 flex gap-2">
          <Tabs.Trigger value="expectations" className={tabClass}>Expectations</Tabs.Trigger>
          <Tabs.Trigger value="trace" className={tabClass}>Trace</Tabs.Trigger>
          <Tabs.Trigger value="error" disabled={!hasFailure} className={tabClass}>Error{hasFailure && <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-red-500" />}</Tabs.Trigger>
        </Tabs.List>
      </header>

      <Tabs.Content value="trace" className="space-y-3 pt-3 focus-visible:outline-blue-500">
        {!displayedResult ? (
          <div className="rounded-lg bg-white p-5 text-sm text-slate-500" aria-live="polite">
            {isPending ? 'Waiting for this execution to finish…' : 'No executions yet. Run this test to see its trace.'}
          </div>
        ) : <>
          {isPending && <p className="rounded-md bg-yellow-50 px-3 py-2 text-xs text-yellow-700" role="status">A new execution is {statusProp}. Showing a saved execution.</p>}
          {Array.isArray(messages) && messages.length > 0 ? <MessageCards messages={messages} /> : <CodeBlock value={displayedResult.response ?? 'No response captured.'} className="text-sm whitespace-pre-wrap" />}
        </>}
      </Tabs.Content>

      <Tabs.Content value="expectations" className="space-y-5 rounded-b-lg bg-white p-4 text-sm focus-visible:outline-blue-500">
        {displayedResult?.query && <section><h3 className="mb-2 font-semibold text-slate-700">Prompt</h3><CodeBlock value={displayedResult.query} /></section>}
        {test.docstring && <section><h3 className="mb-2 font-semibold text-slate-700">Description</h3><p className="text-slate-500">{test.docstring}</p></section>}
        <section>
          <h3 className="mb-2 font-semibold text-slate-700">Expectations</h3>
          {!displayedResult?.expectations.length ? <p className="text-slate-500">{displayedResult ? 'No expectations recorded.' : 'Run this test to capture its expectations.'}</p> : (
            <ul className="space-y-2">{displayedResult.expectations.map((expectation, index) => {
              const unmet = displayedResult.expectations_unmet.includes(expectation);
              const reason = displayedResult.failure_reasons[expectation];
              return <li key={index} className={`rounded-md border p-3 ${unmet ? 'border-red-100 bg-red-50 text-red-800' : displayedResult.error_type === 'tool_call' ? 'border-slate-100 bg-slate-50 text-slate-500' : 'border-green-100 bg-green-50 text-green-800'}`}>
                <span className="mr-2 text-xs font-semibold">{unmet ? 'Failed' : displayedResult.error_type === 'tool_call' ? 'Not evaluated' : 'Passed'}</span>{expectation}
                {reason && <p className="mt-1 text-xs">{reason}</p>}
              </li>;
            })}</ul>
          )}
        </section>
        <section>
          <h3 className="mb-2 font-semibold text-slate-700">Tool calls</h3>
          {!expectedTools.length && !extraTools.length ? <p className="text-slate-500">No specific tool expectations.</p> : (
            <ul className="space-y-2">
              {expectedTools.map(name => <li key={name} className={`rounded-md border p-3 ${missingTools.includes(name) ? 'border-red-100 bg-red-50 text-red-800' : 'border-green-100 bg-green-50 text-green-800'}`}><span className="mr-2 text-xs font-semibold">{missingTools.includes(name) ? 'Missing' : 'Called'}</span><code>{name}</code></li>)}
              {extraTools.map(name => <li key={name} className="rounded-md border border-amber-100 bg-amber-50 p-3 text-amber-800"><span className="mr-2 text-xs font-semibold">Unexpected</span><code>{name}</code></li>)}
            </ul>
          )}
        </section>
      </Tabs.Content>

      <Tabs.Content value="error" className="space-y-4 rounded-b-lg bg-white p-4 text-sm focus-visible:outline-blue-500">
        <h3 className="font-semibold text-red-700">Execution failed</h3>
        {!!displayedResult?.expectations_unmet.length && <ul className="list-inside list-disc space-y-2 text-red-800">{displayedResult.expectations_unmet.map(item => <li key={item}>{item}{displayedResult.failure_reasons[item] && <p className="mt-1 text-slate-600">{displayedResult.failure_reasons[item]}</p>}</li>)}</ul>}
        {!!missingTools.length && <p>Missing tool calls: <code>{missingTools.join(', ')}</code></p>}
        {!!extraTools.length && <p>Unexpected tool calls: <code>{extraTools.join(', ')}</code></p>}
        {errorText ? <>
          <button type="button" onClick={copyError} className="text-xs font-medium text-blue-600">{copiedError ? 'Copied' : 'Copy error details'}</button>
          <CodeBlock value={errorText} className="max-h-[32rem] overflow-auto text-xs" />
        </> : !displayedResult?.expectations_unmet.length && !missingTools.length && <p className="text-slate-500">No additional error details were captured.</p>}
      </Tabs.Content>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </Tabs.Root>
  );
}
