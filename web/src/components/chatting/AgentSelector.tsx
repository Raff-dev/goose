import { useId } from "react";
import type { AgentSummary } from "../../api/types";

interface AgentSelectorProps {
  agents: AgentSummary[];
  selectedAgentId: string;
  onAgentChange: (agentId: string) => void;
}

export function AgentSelector({
  agents,
  selectedAgentId,
  onAgentChange,
}: AgentSelectorProps) {
  const id = useId();
  return (
    <div className="flex min-w-0 items-center gap-2">
      <label htmlFor={id} className="shrink-0 text-sm text-slate-500">
        Agent
      </label>
      <select
        id={id}
        value={selectedAgentId}
        onChange={(e) => onAgentChange(e.target.value)}
        className="h-9 min-w-0 max-w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        {agents.map((agent) => (
          <option key={agent.id} value={agent.id}>
            {agent.name}
          </option>
        ))}
      </select>
    </div>
  );
}
