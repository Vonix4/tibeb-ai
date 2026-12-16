"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, BrainCircuit, FileText, LayoutDashboard, MessageSquarePlus, Library } from "lucide-react";

const links = [
	{ href: "/assistant", label: "Assistant", icon: MessageSquarePlus },
	{ href: "/documents", label: "My Documents", icon: FileText },
	{ href: "/quiz", label: "Quizzes", icon: BookOpen },
	{ href: "/flashcards", label: "Flashcards", icon: Library },
	{ href: "/dashboard", label: "Learning Dashboard", icon: LayoutDashboard },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
	const pathname = usePathname();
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
				<nav className="flex-1 space-y-1 px-3 py-4">
					{links.map(({ href, label, icon: Icon }) => {
						const active = pathname.startsWith(href);
						return (
							<Link
								key={href}
								href={href}
								className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
									active
										? "bg-[#edf1ff] font-medium text-[#315dfe]"
										: "text-[#667085] hover:bg-[#f1f3f6]"
								}`}
							>
								<Icon size={18} />
								{label}
							</Link>
						);
					})}
				</nav>
				<div className="m-4 rounded-xl border border-[#e6e9ef] bg-white p-4">
					<div className="text-xs font-medium text-[#8490a5]">Workspace</div>
					<div className="mt-1 text-sm">Personal study session</div>
				</div>
			</aside>
			<main className="pb-16 md:pb-0 md:pl-64">
				<div className="mx-auto min-h-screen max-w-[1450px]">{children}</div>
			</main>
			<nav className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-[#e7eaf0] bg-white px-1 md:hidden">
				{links.map(({ href, label, icon: Icon }) => {
					const active = pathname.startsWith(href);
					return (
						<Link
							key={href}
							href={href}
							className={`flex flex-col items-center justify-center gap-1 text-[10px] ${
								active ? "text-[#315dfe]" : "text-[#8490a5]"
							}`}
						>
							<Icon size={18} />
							<span>
								{label
									.replace("My Documents", "Docs")
									.replace("Learning Dashboard", "Dashboard")}
							</span>
						</Link>
					);
				})}
			</nav>
		</div>
	);
}
