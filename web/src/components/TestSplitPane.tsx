import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

const STORAGE_KEY = 'goose.testing.splitWidth';
const DEFAULT_WIDTH = 45;
const MIN_WIDTH = 30;
const MAX_WIDTH = 65;
const SEPARATOR_WIDTH = 12;

const clampWidth = (width: number) => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width));

function readWidth(): number {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    const value = stored === null ? DEFAULT_WIDTH : Number(stored);
    return Number.isFinite(value) ? clampWidth(value) : DEFAULT_WIDTH;
  } catch {
    return DEFAULT_WIDTH;
  }
}

interface TestSplitPaneProps {
  list: ReactNode;
  detail: ReactNode | null;
  expanded: boolean;
}

export function TestSplitPane({ list, detail, expanded }: TestSplitPaneProps) {
  const [listWidth, setListWidth] = useState(readWidth);
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const listId = useId();
  const hasDetail = detail !== null;
  const split = hasDetail && !expanded;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(listWidth));
    } catch {
      // Resizing remains available when browser storage is unavailable.
    }
  }, [listWidth]);

  const resizeAt = (clientX: number) => {
    const bounds = containerRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width <= SEPARATOR_WIDTH) return;
    const availableWidth = bounds.width - SEPARATOR_WIDTH;
    setListWidth(clampWidth(((clientX - bounds.left - SEPARATOR_WIDTH / 2) / availableWidth) * 100));
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerIdRef.current = event.pointerId;
    setDragging(true);
  };

  const stopDragging = (event: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== event.pointerId) return;
    pointerIdRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = {
      ArrowLeft: -2,
      ArrowRight: 2,
    };
    if (event.key in steps) {
      event.preventDefault();
      setListWidth(width => clampWidth(width + steps[event.key]));
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      setListWidth(event.key === 'Home' ? MIN_WIDTH : MAX_WIDTH);
    }
  };

  const style = {
    '--test-panel-columns': split
      ? `minmax(0, ${listWidth}fr) ${SEPARATOR_WIDTH}px minmax(0, ${100 - listWidth}fr)`
      : 'minmax(0, 1fr)',
  } as CSSProperties;

  return (
    <div
      ref={containerRef}
      style={style}
      className={`mt-4 grid min-w-0 grid-cols-1 gap-y-5 lg:h-[calc(100dvh-15rem)] lg:min-h-[28rem] lg:grid-cols-[var(--test-panel-columns)] lg:gap-0 ${dragging ? 'cursor-col-resize select-none' : ''}`}
    >
      <div
        id={listId}
        className={hasDetail && expanded ? 'min-h-0 min-w-0 lg:hidden' : 'min-h-0 min-w-0 lg:flex lg:[&>*]:min-h-0 lg:[&>*]:flex-1'}
      >
        {list}
      </div>
      {split && (
        <div
          role="separator"
          aria-label="Resize test panels"
          aria-controls={listId}
          aria-orientation="vertical"
          aria-valuemin={MIN_WIDTH}
          aria-valuemax={MAX_WIDTH}
          aria-valuenow={Math.round(listWidth)}
          aria-valuetext={`${Math.round(listWidth)}% list width`}
          tabIndex={0}
          title="Drag to resize. Use arrow keys to adjust, or double-click to reset."
          onPointerDown={handlePointerDown}
          onPointerMove={event => {
            if (pointerIdRef.current === event.pointerId) resizeAt(event.clientX);
          }}
          onPointerUp={stopDragging}
          onPointerCancel={stopDragging}
          onLostPointerCapture={() => {
            pointerIdRef.current = null;
            setDragging(false);
          }}
          onKeyDown={handleKeyDown}
          onDoubleClick={() => setListWidth(DEFAULT_WIDTH)}
          className={`group relative hidden touch-none cursor-col-resize items-center justify-center rounded-md outline-none hover:bg-blue-50 focus-visible:bg-blue-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400 lg:flex ${dragging ? 'bg-blue-50' : ''}`}
        >
          <span aria-hidden="true" className={`h-12 w-0.5 rounded-full transition-colors group-hover:bg-blue-400 group-focus-visible:bg-blue-400 ${dragging ? 'bg-blue-500' : 'bg-slate-200'}`} />
        </div>
      )}
      {hasDetail && (
        <div className="min-h-0 min-w-0 lg:flex lg:[&>*]:min-h-0 lg:[&>*]:flex-1">
          {detail}
        </div>
      )}
    </div>
  );
}
