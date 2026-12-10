import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { TestResultModel, TestStatus, TestSummary } from '../api/types';
import { RunControls } from '../components/RunControls';
import { Summary } from '../components/Summary';
import { TestDetail } from '../components/TestDetail';
import { TestSplitPane } from '../components/TestSplitPane';
import { TestTable } from '../components/TestTable';
import { useGlobalError } from '../context/GlobalErrorContext';
import { useClearHistory, useClearTestHistory, useCreateRun, useHistory, useHistorySummary, useRun, useRuns, useTests } from '../hooks';
import { getErrorMessage } from '../utils/errors';

export function TestingView() {
  const navigate = useNavigate();
  const location = useLocation();
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const detailPanelRef = useRef<HTMLElement>(null);
  const {
    data: tests = [],
    isLoading: testsLoading,
    isFetching: testsFetching,
    refetch: refetchTests,
    error: testsError,
  } = useTests();
  const { data: runs = [], isLoading: runsLoading } = useRuns();
  const { data: history = {}, isLoading: historyLoading } = useHistory();
  const { data: historySummary, error: historySummaryError } = useHistorySummary();
  const createRunMutation = useCreateRun();
  const clearHistoryMutation = useClearHistory();
  const clearTestHistoryMutation = useClearTestHistory();
  const [isClearingTests, setIsClearingTests] = useState(false);
  const [clearError, setClearError] = useState<unknown>(null);

  // Parse view state from URL
  const selectedTest = useMemo(() => {
    const path = location.pathname;
    const match = path.match(/^\/testing\/tests\/(.+)$/);
    if (match) {
      return decodeURIComponent(match[1]);
    }
    return null;
  }, [location.pathname]);
  const [onlyFailures, setOnlyFailures] = useState(false);
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const { setError } = useGlobalError();

  useEffect(() => {
    const panel = detailPanelRef.current;
    if (!selectedTest || !panel) return;
    panel.scrollTop = 0;
    if (window.matchMedia('(max-width: 1023px)').matches) {
      panel.scrollIntoView({ block: 'start' });
    }
  }, [selectedTest, testsLoading, runsLoading, historyLoading]);

  const { data: currentJob } = useRun(currentJobId || '', !!currentJobId);

  const activeRuns = useMemo(() => runs.filter(job => job.status === 'running' || job.status === 'queued'), [runs]);
  const activeTestNames = useMemo(() => new Set(activeRuns.flatMap(job => job.tests)), [activeRuns]);

  // Persisted history owns completed results, so deleted results cannot return
  // from older jobs. Active jobs also provide live results until they finish.
  const resultsMap = useMemo(() => {
    const map = new Map<string, TestResultModel>(Object.entries(history));
    for (const run of [...activeRuns].reverse()) {
      for (const result of run.results) map.set(result.qualified_name, result);
    }
    return map;
  }, [history, activeRuns]);

  const statusMap = useMemo(() => {
    const map = new Map<string, TestStatus | 'not-run'>();
    for (const [name, result] of resultsMap) map.set(name, result.passed ? 'passed' : 'failed');
    // Running takes priority if a test also appears in a queued job.
    for (const run of activeRuns) {
      for (const [name, status] of Object.entries(run.test_statuses)) {
        if (status === 'running' || (status === 'queued' && map.get(name) !== 'running')) map.set(name, status);
      }
    }
    return map;
  }, [activeRuns, resultsMap]);

  useEffect(() => {
    if (currentJob && (currentJob.status === 'succeeded' || currentJob.status === 'failed')) {
      setCurrentJobId(null);
    }
  }, [currentJob]);

  const handleViewDetails = (testName: string) => {
    navigate(`/testing/tests/${encodeURIComponent(testName)}`);
  };

  const handleBack = () => {
    setDetailsExpanded(false);
    navigate('/testing');
  };

  const handleRunTest = async (testName: string) => {
    try {
      await createRunMutation.mutateAsync({ tests: [testName] });
    } catch {
      // Error captured in mutation
    }
  };

  const handleRunModule = async (_moduleName: string, moduleTests: TestSummary[]) => {
    const names = moduleTests.map(test => test.qualified_name);
    if (!names.length) return;
    try {
      await createRunMutation.mutateAsync({ tests: names });
    } catch {
      // Error captured in mutation
    }
  };

  const handleReloadTests = () => {
    void refetchTests();
  };

  const handleClearHistory = async () => {
    try {
      await clearHistoryMutation.mutateAsync();
    } catch {
      // Error captured in mutation
    }
  };

  const handleClearTests = async (names: string[]) => {
    if (isClearingTests || names.some(name => activeTestNames.has(name))) return;
    setIsClearingTests(true);
    setClearError(null);
    try {
      // Each successful deletion updates its cache even if another request fails.
      const outcomes = await Promise.allSettled(names.map(name => clearTestHistoryMutation.mutateAsync(name)));
      const failure = outcomes.find(outcome => outcome.status === 'rejected');
      if (failure?.status === 'rejected') setClearError(failure.reason);
    } finally {
      setIsClearingTests(false);
    }
  };

  const latestRun = runs[0];
  const currentError = getErrorMessage(clearError) || getErrorMessage(clearHistoryMutation.error) || getErrorMessage(testsError) || getErrorMessage(historySummaryError) || getErrorMessage(createRunMutation.error) || latestRun?.error || null;

  useEffect(() => {
    setError(currentError);
  }, [currentError, setError]);

  const handleRunAll = async () => {
    try {
      await createRunMutation.mutateAsync(undefined);
    } catch {
      // Error captured in mutation
    }
  };

  if (testsLoading || runsLoading || historyLoading) {
    return <div className="text-center py-8">Loading...</div>;
  }

  const selectedTestData = tests.find(t => t.qualified_name === selectedTest);
  const rawSelectedResult = selectedTest ? resultsMap.get(selectedTest) : undefined;
  let selectedStatus: TestStatus | 'not-run' = 'not-run';

  if (selectedTest) {
    const statusValue = statusMap.get(selectedTest);
    if (statusValue) {
      selectedStatus = statusValue;
    } else if (rawSelectedResult) {
      selectedStatus = rawSelectedResult.passed ? 'passed' : 'failed';
    }
  }

  const selectedResult = selectedStatus === 'passed' || selectedStatus === 'failed' ? rawSelectedResult : undefined;
  const isRunning = runs.some(job => job.status === 'running' || job.status === 'queued');

  return (
    <>
      <section aria-label="Testing toolbar" className="rounded-lg border border-slate-200 bg-white">
      <RunControls
        tests={tests}
        onlyFailures={onlyFailures}
        onOnlyFailuresChange={setOnlyFailures}
        onRunAll={handleRunAll}
        isRunning={isRunning}
        onReloadTests={handleReloadTests}
        isReloadingTests={testsFetching}
        onClearHistory={handleClearHistory}
        isClearingHistory={clearHistoryMutation.isPending || isClearingTests}
      />
      <Summary tests={tests} resultsMap={resultsMap} statusMap={statusMap} />
      </section>
      <TestSplitPane expanded={detailsExpanded} list={
        <section aria-label="Test list" className="min-w-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          <TestTable
            selectedTest={selectedTest}
            compact={!!selectedTest}
            historySummary={historySummary}
            onClearTests={handleClearTests}
            isClearing={isClearingTests || clearHistoryMutation.isPending}
            activeTestNames={activeTestNames}
            tests={tests}
            resultsMap={resultsMap}
            statusMap={statusMap}
            onlyFailures={onlyFailures}
            onViewDetails={handleViewDetails}
            onRunTest={handleRunTest}
            onRunModule={handleRunModule}
          />
        </section>
      } detail={selectedTest ? (
          <aside ref={detailPanelRef} aria-label="Test details" className="min-w-0 scroll-mt-20 rounded-lg border border-slate-200 bg-slate-100/50 p-3 lg:overflow-y-auto lg:overscroll-contain">
            {selectedTestData ? (
              <TestDetail
                key={selectedTestData.qualified_name}
                test={selectedTestData}
                result={selectedResult}
                status={selectedStatus}
                expanded={detailsExpanded}
                onToggleExpanded={() => setDetailsExpanded(value => !value)}
                clearBlocked={activeTestNames.has(selectedTest)}
                onBack={handleBack}
                onRunTest={handleRunTest}
              />
            ) : (
              <div className="p-4 text-sm text-slate-600">
                <p>This test is not in the current test list.</p>
                <button type="button" className="mt-3 text-blue-600" onClick={handleBack}>Close details</button>
              </div>
            )}
          </aside>
        ) : null}
      />
    </>
  );
}
