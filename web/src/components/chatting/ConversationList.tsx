import { TrashIcon } from "@radix-ui/react-icons";
import { ActionTooltip } from "../ActionTooltip";
import type { ConversationSummary } from "../../api/types";

interface ConversationListProps {
  conversations: ConversationSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

export function ConversationList({
  conversations,
  selectedId,
  onSelect,
  onDelete,
}: ConversationListProps) {
  return (
    <section aria-label="Conversation list" className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900">Conversations</h2>
      </div>
      <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto overscroll-contain lg:max-h-none lg:flex-1">
        {conversations.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            No conversations yet. Click "New chat" to start chatting.
          </div>
        ) : (
          conversations.map((conv) => (
            <div key={conv.id} className={`group flex items-center gap-2 border-l-2 px-3 py-1 transition-colors ${selectedId === conv.id ? "border-blue-500 bg-blue-50" : "border-transparent hover:bg-slate-50"}`}>
              <button type="button" onClick={() => onSelect(conv.id)} aria-current={selectedId === conv.id ? "true" : undefined} className="min-w-0 flex-1 rounded py-2 text-left focus-visible:outline-blue-500">
                <p className="truncate text-sm font-medium text-slate-900">{conv.title}</p>
                <p className="mt-1 truncate text-xs text-slate-500">{conv.agent_name}</p>
                <p className="mt-0.5 text-xs text-slate-500">{conv.message_count} messages · {formatDate(conv.updated_at)}</p>
              </button>
              <ActionTooltip content="Delete conversation">
                <button type="button" onClick={() => onDelete(conv.id)} aria-label={`Delete conversation: ${conv.title}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 focus-visible:outline-blue-500">
                  <TrashIcon className="h-4 w-4" />
                </button>
              </ActionTooltip>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
