"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen, BrainCircuit, FileText, LayoutDashboard, MessageSquarePlus, Library, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { ConversationSummary } from "@/lib/types";

const ACTIVE_CONVERSATION_KEY = "tibeb-active-conversation";

const links = [
	{ href: "/assistant", label: "Assistant", icon: MessageSquarePlus },
	{ href: "/documents", label: "My Documents", icon: FileText },
	{ href: "/quiz", label: "Quizzes", icon: BookOpen },
	{ href: "/flashcards", label: "Flashcards", icon: Library },
	{ href: "/dashboard", label: "Learning Dashboard", icon: LayoutDashboard },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
	const pathname = usePathname();
	const router = useRouter();
	const [conversations, setConversations] = useState<ConversationSummary[]>([]);
	const [activeId, setActiveId] = useState<string | undefined>(() => {
		if (typeof window === "undefined") return undefined;
		return window.localStorage.getItem(ACTIVE_CONVERSATION_KEY) ?? undefined;
	});
	const [busy, setBusy] = useState(false);

	async function refreshConversations() {
		const items = await api<ConversationSummary[]>("/api/conversations");
		setConversations(items);
		const activeConversationId = window.localStorage.getItem(ACTIVE_CONVERSATION_KEY);
		if (activeConversationId && !items.some(item => item.id === activeConversationId)) {
			window.localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
			setActiveId(undefined);
		}
	}

	useEffect(() => {
		let cancelled = false;
		api<ConversationSummary[]>("/api/conversations")
			.then(items => {
				if (cancelled) return;
				setConversations(items);
				const activeConversationId = window.localStorage.getItem(ACTIVE_CONVERSATION_KEY);
				if (activeConversationId && !items.some(item => item.id === activeConversationId)) {
					window.localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
					setActiveId(undefined);
				}
			})
			.catch(() => undefined);

		const handleRefresh = () => {
			setActiveId(window.localStorage.getItem(ACTIVE_CONVERSATION_KEY) ?? undefined);
			void refreshConversations().catch(() => undefined);
		};
		window.addEventListener("tibeb-conversations-changed", handleRefresh);
		return () => {
			cancelled = true;
			window.removeEventListener("tibeb-conversations-changed", handleRefresh);
		};
	}, []);

	async function newConversation() {
		if (busy) return;
		setBusy(true);
		try {
			const conversation = await api<ConversationSummary>("/api/conversations", {
				method: "POST",
				body: JSON.stringify({}),
			});
			setConversations(items => [conversation, ...items]);
			setActiveId(conversation.id);
			window.localStorage.setItem(ACTIVE_CONVERSATION_KEY, conversation.id);
			window.dispatchEvent(new CustomEvent("tibeb-conversation-selected", { detail: conversation.id }));
			router.push("/assistant");
		} finally {
			setBusy(false);
		}
	}

	function openConversation(id: string) {
		if (busy) return;
		setActiveId(id);
		window.localStorage.setItem(ACTIVE_CONVERSATION_KEY, id);
		window.dispatchEvent(new CustomEvent("tibeb-conversation-selected", { detail: id }));
		router.push("/assistant");
	}

	async function removeConversation(id: string, title: string) {
		if (busy || !window.confirm(`Delete “${title}” and its messages?`)) return;
		setBusy(true);
		try {
			await api(`/api/conversations/${id}`, { method: "DELETE" });
			setConversations(items => items.filter(item => item.id !== id));
			if (activeId === id) {
				setActiveId(undefined);
				window.localStorage.removeItem(ACTIVE_CONVERSATION_KEY);
				window.dispatchEvent(new CustomEvent("tibeb-conversation-selected", { detail: "" }));
			}
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="min-h-screen bg-[#f7f8fa] text-[#172033]">
			<aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[#e7eaf0] bg-[#fbfcfd] md:flex">
				<div className="flex h-20 items-center gap-3 px-6">
					<div className="grid size-9 place-items-center rounded-xl bg-[#315dfe] text-white">
						<BrainCircuit size={20} />
					</div>
					<div>
						<div className="font-semibold tracking-tight">ጥበብ AI (TIBEB AI)</div>
						<div className="text-xs text-[#8490a5]">Study workspace</div>
					</div>
				</div>

				<nav className="space-y-1 px-3 py-3">
					{links.map(({ href, label, icon: Icon }) => {
						const active = pathname.startsWith(href);
						return (
							<Link key={href} href={href} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${active ? "bg-[#edf1ff] font-medium text-[#315dfe]" : "text-[#667085] hover:bg-[#f1f3f6]"}`}>
								<Icon size={18} />
								{label}
							</Link>
						);
					})}
				</nav>

				<div className="mx-3 mt-2 border-t border-[#e7eaf0] pt-3">
					<div className="flex items-center justify-between px-2 pb-2">
						<h2 className="text-xs font-semibold uppercase tracking-wide text-[#8490a5]">Conversations</h2>
						<button onClick={() => void newConversation()} disabled={busy} className="grid size-8 place-items-center rounded-lg text-[#315dfe] transition hover:bg-[#edf1ff] disabled:opacity-50" aria-label="New conversation">
							<MessageSquarePlus size={17} />
						</button>
					</div>
					<div className="max-h-[calc(100vh-28rem)] space-y-1 overflow-y-auto px-1">
						{conversations.length === 0 ? (
							<p className="px-2 py-3 text-xs text-[#8490a5]">No conversations yet.</p>
						) : conversations.map(conversation => (
							<div key={conversation.id} className="group flex items-center gap-1">
								<button onClick={() => openConversation(conversation.id)} disabled={busy} className={`min-w-0 flex-1 truncate rounded-lg px-2.5 py-2 text-left text-sm transition ${conversation.id === activeId ? "bg-[#edf1ff] font-medium text-[#315dfe]" : "text-[#667085] hover:bg-[#f1f3f6]"}`}>
									{conversation.title}
								</button>
								<button onClick={() => void removeConversation(conversation.id, conversation.title)} disabled={busy} className="grid size-8 shrink-0 place-items-center rounded-lg text-[#8490a5] opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100" aria-label={`Delete ${conversation.title}`}>
									<Trash2 size={14} />
								</button>
							</div>
						))}
					</div>
				</div>
			</aside>

			<main className="pb-16 md:pb-0 md:pl-64">
				<div className="mx-auto min-h-screen max-w-[1450px]">{children}</div>
			</main>

			<nav className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-[#e7eaf0] bg-white px-1 md:hidden">
				{links.map(({ href, label, icon: Icon }) => {
					const active = pathname.startsWith(href);
					return (
						<Link key={href} href={href} className={`flex flex-col items-center justify-center gap-1 text-[10px] ${active ? "text-[#315dfe]" : "text-[#8490a5]"}`}>
							<Icon size={18} />
							<span>{label.replace("My Documents", "Docs").replace("Learning Dashboard", "Dashboard")}</span>
						</Link>
					);
				})}
			</nav>
		</div>
	);
}
