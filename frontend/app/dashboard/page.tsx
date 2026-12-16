"use client";

import { useEffect, useState } from "react";
import { FileText, Target, TrendingUp } from "lucide-react";
import { api } from "@/lib/api";

type RecentActivity = { topic: string; score: number; total_questions: number };
type DashboardData = {
  total_documents: number;
  quiz_attempts: number;
  average_score: number;
  weak_topics: string[];
  recommendations: string[];
  recent_activity: RecentActivity[];
};

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    api<DashboardData>("/api/dashboard").then(setData).catch(() => setData(null));
  }, []);

  return (
    <div className="min-h-screen">
      <header className="flex h-20 items-center border-b border-[#e7eaf0] bg-white px-6 md:px-10">
        <div>
          <h1 className="text-lg font-semibold">Learning Dashboard</h1>
          <p className="text-xs text-[#8490a5]">Progress based on recorded activity</p>
        </div>
      </header>
      <div className="p-6 md:p-10">
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat icon={<FileText />} label="Uploaded documents" value={data?.total_documents ?? 0} />
          <Stat icon={<Target />} label="Quiz attempts" value={data?.quiz_attempts ?? 0} />
          <Stat icon={<TrendingUp />} label="Average score" value={`${data?.average_score ?? 0}%`} />
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#e7eaf0] bg-white p-5">
            <h2 className="font-semibold">Weak topics</h2>
            {data?.weak_topics?.length ? (
              <div className="mt-4 space-y-2">
                {data.weak_topics.map(topic => <div key={topic} className="rounded-lg bg-[#fff7ed] px-3 py-2 text-sm text-[#9a5310]">{topic}</div>)}
              </div>
            ) : <p className="mt-4 text-sm text-[#8490a5]">No weak topics recorded yet.</p>}
          </section>
          <section className="rounded-2xl border border-[#e7eaf0] bg-white p-5">
            <h2 className="font-semibold">Recommended next</h2>
            {data?.recommendations?.length ? (
              <div className="mt-4 space-y-2">
                {data.recommendations.map(item => <div key={item} className="rounded-lg border border-[#edf0f4] px-3 py-2 text-sm">{item}</div>)}
              </div>
            ) : <p className="mt-4 text-sm text-[#8490a5]">Complete a quiz to receive recommendations.</p>}
          </section>
        </div>
        <section className="mt-6 rounded-2xl border border-[#e7eaf0] bg-white p-5">
          <h2 className="font-semibold">Recent learning activity</h2>
          {data?.recent_activity?.length ? (
            <div className="mt-4 divide-y divide-[#edf0f4]">
              {data.recent_activity.map((item, index) => (
                <div key={`${item.topic}-${index}`} className="flex justify-between py-3 text-sm">
                  <span>{item.topic}</span><span className="text-[#667085]">{item.score}/{item.total_questions}</span>
                </div>
              ))}
            </div>
          ) : <p className="mt-4 text-sm text-[#8490a5]">No quiz attempts yet.</p>}
        </section>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-[#e7eaf0] bg-white p-5">
      <div className="flex items-center gap-3">
        <div className="grid size-10 place-items-center rounded-xl bg-[#edf1ff] text-[#315dfe">{icon}</div>
        <div><div className="text-xs text-[#8490a5]">{label}</div><div className="mt-1 text-2xl font-semibold">{value}</div></div>
      </div>
    </div>
  );
}
