import { PlusIcon } from "@radix-ui/react-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { chattingApi } from "../api/chatting";
import type { AgentSummary, ConversationSummary } from "../api/types";
import {
    AgentSelector,
    ChatPanel,
    ConversationList,
} from "../components/chatting";
import { useChattingViewState } from "../context/ChattingViewStateContext";
import { useGlobalError } from "../context/GlobalErrorContext";
import { getErrorMessage } from "../utils/errors";

export function ChattingView() {
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const { selectedConversationId, setSelectedConversationId } = useChattingViewState();
  const [loading, setLoading] = useState(true);
  const creatingRef = useRef(false);
  const [creating, setCreating] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState("");
  const { setError } = useGlobalError();

  // Fetch agents and conversations on mount
  useEffect(() => {
    let cancelled = false;
    const fetchData = async () => {
      try {
        const [agentsData, conversationsData] = await Promise.all([
          chattingApi.listAgents(),
          chattingApi.listConversations(),
        ]);
        if (cancelled) return;
        setAgents(agentsData);
        setConversations(conversationsData);
        if (!conversationsData.some(conversation => conversation.id === selectedConversationId)) {
          const emptyConversation = conversationsData.find(conversation =>
            conversation.message_count === 0 && conversation.agent_id === agentsData[0]?.id);
          setSelectedConversationId(emptyConversation?.id ?? null);
        }
        // Set default agent selection
        if (agentsData.length > 0) {
          setSelectedAgentId(agentsData[0].id);
        }
        setError(null);
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void fetchData();
    return () => { cancelled = true; };
  }, [setError]);

  const handleDeleteConversation = useCallback(
    async (id: string) => {
      try {
        await chattingApi.deleteConversation(id);
        setConversations((prev) => prev.filter((c) => c.id !== id));
        if (selectedConversationId === id) {
          setSelectedConversationId(null);
        }
      } catch (err) {
        setError(getErrorMessage(err));
      }
    },
    [selectedConversationId, setError]
  );

  const handleOpenNewChat = useCallback(async () => {
    if (agents.length === 0) {
      setError("No agents configured. Add agents to your GooseApp configuration.");
      return;
    }

    if (creatingRef.current) return;
    creatingRef.current = true;
    setCreating(true);
    try {
      const conversation = await chattingApi.createConversation({
        agent_id: selectedAgentId,
      });
      setSelectedConversationId(conversation.id);
      setConversations(previous => [{
        id: conversation.id, agent_id: conversation.agent_id, agent_name: conversation.agent_name,
        title: conversation.title, message_count: 0,
        created_at: conversation.created_at, updated_at: conversation.created_at,
      }, ...previous]);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }, [agents.length, selectedAgentId, setError, setSelectedConversationId]);

  useEffect(() => {
    if (!loading && selectedAgentId && !selectedConversationId) {
      void handleOpenNewChat();
    }
  }, [loading, selectedAgentId, selectedConversationId, handleOpenNewChat]);

  const handleSelectConversation = useCallback((id: string | null) => {
    setSelectedConversationId(id);
  }, []);

  const handlePanelError = useCallback(
    (message: string) => {
      setError(message);
    },
    [setError]
  );

  // Callback when conversation title updates (e.g., after first message)
  const handleConversationUpdate = useCallback(async () => {
    try {
      const conversationsData = await chattingApi.listConversations();
      setConversations(conversationsData);
    } catch {
      // Ignore - not critical
    }
  }, []);

  if (loading) {
    return <div className="text-center py-8">Loading...</div>;
  }

  if (agents.length === 0) {
    return (
      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6 text-center">
        <h3 className="text-lg font-medium text-yellow-800 mb-2">No Agents Configured</h3>
        <p className="text-yellow-700">
          Add a Goose-native agent to your GooseApp to start chatting. If you already have a
          LangChain agent, follow <code>docs/integrations/langchain.md</code>.
        </p>
        <pre className="mt-4 bg-yellow-100 rounded p-3 text-left text-sm overflow-x-auto">
{`from goose import GooseApp
from goose.chatting.agent_protocol import GooseAgentEvent

class MyAgent:
    name = "My Agent"

    async def astream_goose(self, *, conversation, messages):
        content = messages[-1].content if messages else ""
        yield GooseAgentEvent(type="token", data={"content": content})
        yield GooseAgentEvent(type="message_end")

app = GooseApp(agents=[MyAgent()])`}
        </pre>
      </div>
    );
  }

  return (
    <>
      <section aria-label="Chat toolbar" className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <h1 className="mr-2 text-lg font-semibold text-slate-900">Chat</h1>
          <button type="button" onClick={handleOpenNewChat} disabled={creating} className="inline-flex h-9 items-center gap-2 rounded-md bg-blue-500 px-3 text-sm font-medium text-white hover:bg-blue-600 focus-visible:outline-blue-500">
            <PlusIcon /> New chat
          </button>
          <div className="ml-auto min-w-0 max-w-full">
            <AgentSelector agents={agents} selectedAgentId={selectedAgentId} onAgentChange={setSelectedAgentId} />
          </div>
        </div>
        <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 px-4 py-2 text-xs">
          <div className="flex items-center gap-2"><dt className="text-slate-500">Conversations</dt><dd className="font-semibold tabular-nums text-slate-900">{conversations.length}</dd></div>
          <div className="flex items-center gap-2"><dt className="text-slate-500">Agents</dt><dd className="font-semibold tabular-nums text-slate-900">{agents.length}</dd></div>
        </dl>
      </section>
      <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 lg:h-[calc(100dvh-15rem)] lg:min-h-[28rem] lg:grid-cols-[minmax(16rem,20rem)_minmax(0,1fr)]">
        <ConversationList
          conversations={conversations}
          selectedId={selectedConversationId}
          onSelect={handleSelectConversation}
          onDelete={handleDeleteConversation}
        />
        <section aria-label="Chat conversation" className="flex min-h-[28rem] min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-100/50 lg:min-h-0">
          {selectedConversationId ? (
            <ChatPanel
              conversationId={selectedConversationId}
              title={conversations.find(conversation => conversation.id === selectedConversationId)?.title}
              onError={handlePanelError}
              onConversationUpdate={handleConversationUpdate}
            />
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-slate-500">
              {creating ? "Opening new conversation…" : "Unable to open a conversation. Click New chat to retry."}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
