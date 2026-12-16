"use client";

import { useEffect, useState } from "react";
import { ArrowUp, Bot, User } from "lucide-react";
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
  const [input, setInput] = useState("");
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [conversationBusy, setConversationBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadConversation(id: string) {
      setConversationBusy(true);
      setError("");
      try {
        const conversation = await api<ConversationDetail>(`/api/conversations/${id}`);
        if (cancelled) return;
        setConversationId(conversation.id);
        setMessages(conversation.messages.map(message => ({
          role: message.role,
          content: message.content,
        })));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Unable to open this conversation.");
      } finally {
        if (!cancelled) setConversationBusy(false);
      }
    }

    const storedConversationId = window.localStorage.getItem(ACTIVE_CONVERSATION_KEY);
    if (storedConversationId) void loadConversation(storedConversationId);

    const handleSelected = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (!id) {
        setConversationId(undefined);
        setMessages([]);
        return;
      }
      void loadConversation(id);
    };

    window.addEventListener("tibeb-conversation-selected", handleSelected);
    return () => {
      cancelled = true;
      window.removeEventListener("tibeb-conversation-selected", handleSelected);
    };
  }, []);

  async function refreshConversations() {
    window.dispatchEvent(new Event("tibeb-conversations-changed"));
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
        void refreshConversations();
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
      void refreshConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach the assistant.");
      void refreshConversations();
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

      <div className="flex flex-1 flex-col">
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-8">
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
        <div className="mx-auto max-w-5xl px-5 pb-6">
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
