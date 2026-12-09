import { ReloadIcon } from '@radix-ui/react-icons';
import { ActionTooltip } from '../components/ActionTooltip';
import { useEffect, useRef, useState } from 'react';
import { toolingApi } from '../api/tooling';
import type { ToolSummary } from '../api/types';
import { ToolDetail, ToolList } from '../components/tooling';
import { useGlobalError } from '../context/GlobalErrorContext';
import { useToolingViewState } from '../context/ToolingViewStateContext';
import { getErrorMessage } from '../utils/errors';

export function ToolingView() {
  const [tools, setTools] = useState<ToolSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { setError } = useGlobalError();
  const { listScrollPosition, detailScrollPosition, selectedTool, setSelectedTool, setListScrollPosition, setDetailScrollPosition } = useToolingViewState();

  const listScrollRef = useRef<HTMLDivElement>(null);
  const detailScrollRef = useRef<HTMLDivElement>(null);

  // Restore scroll positions when component mounts
  useEffect(() => {
    if (listScrollRef.current && listScrollPosition > 0) {
      listScrollRef.current.scrollTop = listScrollPosition;
    }
    if (detailScrollRef.current && detailScrollPosition > 0) {
      detailScrollRef.current.scrollTop = detailScrollPosition;
    }
  }, [loading]); // Run after loading completes

  // Save scroll position on scroll events
  const handleListScroll = () => {
    if (listScrollRef.current) {
      setListScrollPosition(listScrollRef.current.scrollTop);
    }
  };

  const handleDetailScroll = () => {
    if (detailScrollRef.current) {
      setDetailScrollPosition(detailScrollRef.current.scrollTop);
    }
  };

  const fetchTools = async () => {
    try {
      const data = await toolingApi.listTools();
      setTools(data);
      setLoadError(null);
      setError(null);
    } catch (err) {
      const message = getErrorMessage(err);
      setLoadError(message);
      setError(`Failed to load tools: ${message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleReload = async () => {
    setReloading(true);
    try {
      const data = await toolingApi.reloadTools();
      setTools(data);
      setLoadError(null);
      setError(null);
    } catch (err) {
      const message = getErrorMessage(err);
      setLoadError(message);
      setError(`Failed to load tools: ${message}`);
    } finally {
      setReloading(false);
    }
  };

  useEffect(() => {
    void fetchTools();
  }, [setError]);

  const handleSelectTool = (name: string) => {
    setSelectedTool(name);
    setDetailScrollPosition(0);
    requestAnimationFrame(() => {
      const panel = detailScrollRef.current;
      if (!panel) return;
      panel.scrollTop = 0;
      if (window.matchMedia('(max-width: 1023px)').matches) {
        panel.scrollIntoView({ block: 'start' });
      }
    });
  };

  const activeTool = tools.find(tool => tool.name === selectedTool)?.name ?? tools[0]?.name;

  const groupCount = new Set(tools.map(tool => tool.group?.trim() || 'Ungrouped')).size;

  return (
    <>
      <section aria-label="Tooling toolbar" className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <h1 className="mr-2 text-lg font-semibold text-slate-900">Tools</h1>
          <div className="ml-auto flex items-center gap-2">
            <ActionTooltip content={reloading ? 'Reloading tool definitions…' : 'Reload tool definitions'}>
              <button
                type="button"
                onClick={handleReload}
                disabled={loading || reloading}
                aria-label="Reload tools"
                className="flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-40 focus-visible:outline-blue-500"
              >
                <ReloadIcon className={reloading ? 'animate-spin' : ''} />
              </button>
            </ActionTooltip>
          </div>
        </div>
        <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 px-4 py-2 text-sm">
          <div className="flex items-center gap-2"><dt className="text-slate-500">Total</dt><dd className="font-medium text-slate-900">{tools.length}</dd></div>
          <div className="flex items-center gap-2"><dt className="text-slate-500">Groups</dt><dd className="font-medium text-slate-900">{groupCount}</dd></div>
        </dl>
      </section>

      {loading ? (
        <div className="py-8 text-center text-sm text-slate-500">Loading tools...</div>
      ) : loadError && tools.length === 0 ? (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-6 text-center">
          <h2 className="mb-2 text-lg font-medium text-red-800">Unable to load tools</h2>
          <p className="text-sm text-red-700">Goose could not retrieve the tool list. Check that the API is running, then try again.</p>
          <button type="button" onClick={async () => {
            setReloading(true);
            try {
              await fetchTools();
            } finally {
              setReloading(false);
            }
          }} disabled={reloading} className="mt-4 rounded-md bg-blue-500 px-3 py-2 text-sm font-medium text-white hover:bg-blue-600 disabled:opacity-50">Retry loading tools</button>
        </div>
      ) : tools.length === 0 ? (
        <div className="mt-4 rounded-lg border border-yellow-200 bg-yellow-50 p-6">
          <h2 className="mb-2 text-lg font-medium text-yellow-800">No tools available</h2>
          <p className="text-sm text-yellow-700">No tools are registered. Add tools to your GooseApp configuration:</p>
          <pre className="mt-4 overflow-x-auto rounded bg-yellow-100 p-3 text-sm">
{`from goose import GooseApp
from my_agent.tools import get_products, create_order

app = GooseApp(
    tools=[get_products, create_order],
)`}
          </pre>
        </div>
      ) : (
        <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 lg:h-[calc(100dvh-15rem)] lg:min-h-[28rem] lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)]">
          <section aria-label="Tool list" ref={listScrollRef} onScroll={handleListScroll} className="min-h-0 min-w-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
            <ToolList tools={tools} selectedTool={activeTool ?? null} onSelectTool={handleSelectTool} />
          </section>
          {activeTool && (
            <aside aria-label="Tool details" ref={detailScrollRef} onScroll={handleDetailScroll} className="min-h-0 min-w-0 scroll-mt-20 rounded-lg border border-slate-200 bg-slate-100/50 p-3 lg:overflow-y-auto lg:overscroll-contain">
              <ToolDetail key={activeTool} toolName={activeTool} />
            </aside>
          )}
        </div>
      )}
    </>
  );
}
