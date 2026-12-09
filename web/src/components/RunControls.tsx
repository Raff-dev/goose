import { EraserIcon, MixerHorizontalIcon, PlayIcon, ReloadIcon } from '@radix-ui/react-icons';
import type { TestSummary } from '../api/types';
import { ActionTooltip } from './ActionTooltip';
import LoadingDots from './LoadingDots';

interface RunControlsProps {
  tests: TestSummary[];
  onlyFailures: boolean;
  onOnlyFailuresChange: (value: boolean) => void;
  onRunAll: () => void;
  isRunning: boolean;
  onReloadTests: () => void;
  isReloadingTests: boolean;
  onClearHistory: () => void;
  isClearingHistory: boolean;
}

export function RunControls({ tests, onlyFailures, onOnlyFailuresChange, onRunAll, isRunning, onReloadTests, isReloadingTests, onClearHistory, isClearingHistory }: RunControlsProps) {
  const iconClass = 'flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-40 focus-visible:outline-blue-500';
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <h1 className="mr-2 text-lg font-semibold text-slate-900">Tests</h1>
      <button type="button" onClick={onRunAll} disabled={!tests.length || isRunning || isClearingHistory} className="inline-flex h-9 items-center gap-2 rounded-md bg-blue-500 px-3 text-sm font-medium text-white hover:bg-blue-600 disabled:opacity-50 focus-visible:outline-blue-500">
        {isRunning ? <LoadingDots /> : <PlayIcon />} {isRunning ? 'Running' : 'Run all'}
      </button>
      <div className="ml-auto flex items-center gap-2">
        <button type="button" aria-pressed={onlyFailures} onClick={() => onOnlyFailuresChange(!onlyFailures)} className={`inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm transition-colors ${onlyFailures ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
          <MixerHorizontalIcon /> Only failures
        </button>
        <ActionTooltip content={isReloadingTests ? 'Reloading test definitions…' : 'Reload test definitions'}>
          <button type="button" onClick={onReloadTests} disabled={isReloadingTests} aria-label="Reload tests" className={iconClass}><ReloadIcon className={isReloadingTests ? 'animate-spin' : ''} /></button>
        </ActionTooltip>
        <ActionTooltip content={isRunning ? 'Wait for active jobs to finish before clearing all history' : isClearingHistory ? 'Clearing history…' : 'Clear all test history'}>
          <button type="button" onClick={onClearHistory} disabled={isRunning || isClearingHistory} aria-label="Clear all history" className={`${iconClass} hover:text-red-600`}><EraserIcon /></button>
        </ActionTooltip>
      </div>
    </div>
  );
}
