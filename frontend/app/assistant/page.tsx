"use client";

import { useEffect, useState } from "react";
import { ArrowUp, Bot, MessageSquarePlus, Trash2, User } from "lucide-react";
import { api } from "@/lib/api";
import type { ChatResponse, ConversationDetail, ConversationSummary } from "@/lib/types";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  response?: ChatResponse;
};

const ACTIVE_CONVERSATION_KEY = "tibeb-active-conversation";

export default function AssistantPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [input, setInput] = useState("");
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [conversationBusy, setConversationBusy] = useState(false);
  const [conversationListLoading, setConversationListLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function initializeConversations() {
      try {
        const items = await api<ConversationSummary[]>("/api/conversations");
        if (cancelled) return;
        setConversations(items);

        const storedConversationId = window.localStorage.getItem(ACTIVE_CONVERSATION_KEY);
        if (!storedConversationId) return;
        if (!items.some(item => item.id === storedConversationId)) {
          window.localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
          return;
        }

        const conversation = await api<ConversationDetail>(`/api/conversations/${storedConversationId}`);
        if (cancelled) return;
        setConversationId(conversation.id);
        setMessages(conversation.messages.map(message => ({
          role: message.role,
          content: message.content,
        })));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to restore conversations.");
        }
      } finally {
        if (!cancelled) setConversationListLoading(false);
      }
    }

    void initializeConversations();
    return () => {
      cancelled = true;
    };
  }, []);

  async function refreshConversations() {
    setConversations(await api<ConversationSummary[]>("/api/conversations"));
  }

  async function startNewConversation() {
    if (loading || conversationBusy) return;
    setConversationBusy(true);
    setError("");
    try {
      const conversation = await api<ConversationSummary>("/api/conversations", {
        method: "POST",
        body: JSON.stringify({}),
      });
      setConversations(items => [conversation, ...items]);
      setConversationId(conversation.id);
      setMessages([]);
      window.localStorage.setItem(ACTIVE_CONVERSATION_KEY, conversation.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create a conversation.");
    } finally {
      setConversationBusy(false);
    }
  }

  async function openConversation(id: string) {
    if (id === conversationId || loading || conversationBusy) return;
    setConversationBusy(true);
    setError("");
    try {
      const conversation = await api<ConversationDetail>(`/api/conversations/${id}`);
      setConversationId(conversation.id);
      setMessages(conversation.messages.map(message => ({
        role: message.role,
        content: message.content,
      })));
      window.localStorage.setItem(ACTIVE_CONVERSATION_KEY, conversation.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open this conversation.");
    } finally {
      setConversationBusy(false);
    }
  }

  async function removeConversation(id: string, title: string) {
    if (loading || conversationBusy || !window.confirm(`Delete “${title}” and its messages?`)) return;
    setConversationBusy(true);
    setError("");
    try {
      await api(`/api/conversations/${id}`, { method: "DELETE" });
      setConversations(items => items.filter(item => item.id !== id));
      if (conversationId === id) {
        setConversationId(undefined);
        setMessages([]);
        window.localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete this conversation.");
    } finally {
      setConversationBusy(false);
    }
  }

  async function send() {
    const message = input.trim();
    if (!message || loading || conversationBusy) return;

    setInput("");
    setError("");
    setLoading(true);
    setMessages(items => [...items, { role: "user", content: message }]);

    try {
      let activeConversationId = conversationId;
      if (!activeConversationId) {
        const conversation = await api<ConversationSummary>("/api/conversations", {
          method: "POST",
          body: JSON.stringify({}),
        });
        activeConversationId = conversation.id;
        setConversationId(activeConversationId);
        window.localStorage.setItem(ACTIVE_CONVERSATION_KEY, activeConversationId);
        setConversations(items => [conversation, ...items]);
      }

      const response = await api<ChatResponse>("/api/chat", {
        method: "POST",
        body: JSON.stringify({ message, conversation_id: activeConversationId }),
      });

      setConversationId(response.conversation_id);
      window.localStorage.setItem(ACTIVE_CONVERSATION_KEY, response.conversation_id);
      setMessages(items => [...items, {
        role: "assistant",
        content: response.answer,
        response,
      }]);
      void refreshConversations().catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach the assistant.");
      void refreshConversations().catch(() => undefined);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-20 items-center justify-between border-b border-[#e7eaf0] bg-white px-6 md:px-10">
        <div>
          <h1 className="text-lg font-semibold">Assistant</h1>
          <p className="text-xs text-[#8490a5]">Document-grounded study help</p>
        </div>
      </header>

      <div className="flex flex-1 flex-col md:flex-row">
        <aside className="shrink-0 border-b border-[#e7eaf0] bg-[#fbfcfd] md:w-64 md:border-b-0 md:border-r">
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <h2 className="text-sm font-semibold">Conversations</h2>
            {conversationListLoading && <span className="text-xs text-[#8490a5]">Loading…</span>}
          </div>
          <div className="px-3 pb-3">
            <button
              onClick={startNewConversation}
              disabled={loading || conversationBusy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#315dfe] px-3 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[#244bea] hover:shadow-md active:translate-y-px disabled:opacity-50"
            >
              <MessageSquarePlus size={16} />
              New conversation
            </button>
          </div>
          <div className="max-h-36 overflow-y-auto px-2 pb-3 md:max-h-[calc(100vh-9rem)]">
            {!conversationListLoading && conversations.length === 0 ? (
              <p className="px-2 py-3 text-xs text-[#8490a5]">No conversations yet.</p>
            ) : conversations.map(conversation => (
              <div key={conversation.id} className="group flex items-center gap-1">
                <button
                  onClick={() => openConversation(conversation.id)}
                  disabled={loading || conversationBusy}
                  aria-current={conversation.id === conversationId ? "page" : undefined}
                  className={`min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left text-sm transition disabled:opacity-50 ${conversation.id === conversationId ? "bg-[#edf1ff] font-medium text-[#315dfe]" : "text-[#667085] hover:bg-[#f1f3f6]"}`}
                >
                  <span className="block truncate">{conversation.title}</span>
                </button>
                <button
                  onClick={() => removeConversation(conversation.id, conversation.title)}
                  disabled={loading || conversationBusy}
                  aria-label={`Delete ${conversation.title}`}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-[#8490a5] opacity-70 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-30 md:opacity-0 md:group-hover:opacity-100"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        </aside>

        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-5 py-8">
        {messages.length === 0 && (
          <div className="my-auto text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#edf1ff] text-[#315dfe]">
              <Bot />
            </div>
            <h2 className="mt-5 text-2xl font-semibold">What would you like to learn?</h2>
            <p className="mt-2 text-sm text-[#8490a5]">
              Ask a question, summarize concepts, or generate a study quiz.
            </p>
          </div>
        )}

        <div className="space-y-6 pb-28">
          {messages.map((message, index) => (
            <div
              key={index}
              className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {message.role === "assistant" && (
                <div className="grid size-8 shrink-0 place-items-center rounded-full bg-[#edf1ff] text-[#315dfe]">
                  <Bot size={16} />
                </div>
              )}

              <div className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-7 ${message.role === "user" ? "bg-[#315dfe] text-white" : "border border-[#e7eaf0] bg-white"}`}>
                {message.content}

                {message.response?.activity && message.response.activity.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[#edf0f4] pt-3">
                    {message.response.activity.map((item, i) => (
                      <span key={i} className="rounded-full bg-[#f3f5f8] px-2 py-1 text-[11px] text-[#667085]">
                        {item.status}
                      </span>
                    ))}
                  </div>
                )}

                {message.response?.sources && message.response.sources.length > 0 && (
                  <div className="mt-3 text-xs text-[#8490a5]">
                    Sources: {message.response.sources.map(source => source.document).join(", ")}
                  </div>
                )}
              </div>

              {message.role === "user" && (
                <div className="grid size-8 shrink-0 place-items-center rounded-full bg-[#172033] text-white">
                  <User size={16} />
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-3 text-sm text-[#8490a5]">
              <div className="size-2 animate-pulse rounded-full bg-[#315dfe]" />
              The assistant is working…
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 md:left-64">
        <div className="mx-auto max-w-4xl px-5 pb-6">
          <div className="flex items-end gap-2 rounded-2xl border border-[#dfe4ec] bg-white p-2 shadow-[0_8px_30px_rgba(23,32,51,.08)]">
            <textarea
              value={input}
              onChange={event => setInput(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey && !loading && !conversationBusy) {
                  event.preventDefault();
                  void send();
                }
              }}
              placeholder="Ask ጥበብ AI (TIBEB AI)…"
              className="max-h-32 min-h-11 flex-1 resize-none border-0 bg-transparent px-3 py-3 text-sm outline-none"
            />
            <button
              onClick={() => void send()}
              disabled={loading || conversationBusy}
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#315dfe] text-white disabled:opacity-50"
              aria-label="Send"
            >
              <ArrowUp size={18} />
            </button>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
