import * as Tooltip from '@radix-ui/react-tooltip';
import type { ButtonHTMLAttributes, ReactElement } from 'react';

interface ActionTooltipProps {
  content: string;
  children: ReactElement<ButtonHTMLAttributes<HTMLButtonElement>>;
}

export function ActionTooltip({ content, children }: ActionTooltipProps) {
  const disabled = children.props.disabled;
  return (
    <Tooltip.Provider delayDuration={250}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          {disabled ? <span
            className="inline-flex rounded-md focus-visible:outline-blue-500 [&>button:disabled]:pointer-events-none"
            tabIndex={0}
            aria-label={content}
          >
            {children}
          </span> : children}
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="top"
            sideOffset={6}
            className="z-50 max-w-xs rounded-md bg-slate-900 px-3 py-2 text-xs leading-relaxed text-white shadow-lg"
          >
            {content}
            <Tooltip.Arrow className="fill-slate-900" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
