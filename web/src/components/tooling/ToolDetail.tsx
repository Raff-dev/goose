import { Cross2Icon } from '@radix-ui/react-icons';
import { ActionTooltip } from '../ActionTooltip';
import { useEffect, useState } from 'react';
import { toolingApi } from '../../api/tooling';
import type { ToolSchema } from '../../api/types';
import { useGlobalError } from '../../context/GlobalErrorContext';
import { useToolingPrefs } from '../../context/ToolingPrefsContext';
import { useToolingViewState } from '../../context/ToolingViewStateContext';
import { getErrorMessage } from '../../utils/errors';
import { InvokeForm } from './InvokeForm';
import { InvokeResult } from './InvokeResult';

interface ToolDetailProps {
  toolName: string;
  onClose?: () => void;
}

export function ToolDetail({ toolName, onClose }: ToolDetailProps) {
  const [schema, setSchema] = useState<ToolSchema | null>(null);
  const [loading, setLoading] = useState(true);
  const [invoking, setInvoking] = useState(false);
  const { toolResult: result, toolIsError: isError, setToolResult } = useToolingViewState();
  const { renderMarkdown, useRawJson, setRenderMarkdown, setUseRawJson } = useToolingPrefs();
  const { setError: setGlobalError } = useGlobalError();

  useEffect(() => {
    setLoading(true);

    toolingApi
      .getToolSchema(toolName)
      .then(data => {
        setSchema(data);
      })
      .catch(err => {
        console.error('Failed to load tool schema:', err);
        setSchema(null);
        setGlobalError(getErrorMessage(err));
      })
      .finally(() => {
        setLoading(false);
      });
  }, [toolName, setGlobalError]);

  const handleInvoke = async (args: Record<string, unknown>) => {
    setInvoking(true);
    setToolResult(null, false);

    try {
      const response = await toolingApi.invokeTool(toolName, args);
      if (response.success) {
        setToolResult(response.result ?? null, false);
      } else {
        setToolResult(response.error || 'Unknown error', true);
      }
    } catch (err) {
      // For HTTP/network errors, show in global error
      console.error('Tool invoke error:', err);
      const errorMessage = getErrorMessage(err) || 'Unknown error';
      console.log('Extracted error message:', errorMessage);
      setGlobalError(errorMessage);
      setToolResult(errorMessage, true);
    } finally {
      setInvoking(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="animate-pulse">
          <div className="h-6 bg-gray-200 rounded w-1/3 mb-4"></div>
          <div className="h-4 bg-gray-200 rounded w-2/3 mb-2"></div>
          <div className="h-4 bg-gray-200 rounded w-1/2"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
      <div>
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-words text-base font-semibold text-slate-900">{toolName}</h2>
          {onClose && <ActionTooltip content="Close tool details"><button type="button" onClick={onClose} aria-label="Close tool details" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 focus-visible:outline-blue-500"><Cross2Icon /></button></ActionTooltip>}
        </div>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          {schema?.description && (
            <p className="min-w-0 flex-1 basis-48 break-words text-sm text-slate-600">{schema.description}</p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Toggle
              label="Markdown"
              checked={renderMarkdown}
              onChange={setRenderMarkdown}
            />
            <Toggle
              label="Raw JSON"
              checked={useRawJson}
              onChange={setUseRawJson}
            />
          </div>
        </div>
      </div>

      <InvokeForm
        schema={schema}
        onInvoke={handleInvoke}
        isLoading={invoking}
        useRawJson={useRawJson}
      />

      <InvokeResult
        result={result}
        isError={isError}
        renderMarkdown={renderMarkdown}
      />
    </div>
  );
}

interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}

function Toggle({ label, checked, onChange }: ToggleProps) {
  return (
    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        onChange={e => onChange(e.target.checked)}
      />
      <span
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          checked ? 'bg-blue-600' : 'bg-slate-200'
        }`}
        aria-hidden="true"
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </span>
      <span className="text-sm text-gray-500">{label}</span>
    </label>
  );
}
