"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Quiz, QuizQuestion, QuizResult, QuizSummary } from "@/lib/types";

export default function QuizPage() {
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [selected, setSelected] = useState<Quiz | null>(null);
  const [answers, setAnswers] = useState<Record<string,string>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("medium");
  const [count, setCount] = useState(5);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<QuizSummary[]>("/api/quizzes")
      .then(setQuizzes)
      .catch(() => undefined);
  }, []);

  async function generate() { if (!topic.trim()) return; setLoading(true); setError(""); setResult(null); setAnswers({}); try { const quiz = await api<Quiz>("/api/quizzes/generate", { method:"POST", body:JSON.stringify({ topic, count, difficulty }) }); setSelected(quiz); setQuizzes(items => [quiz, ...items]); } catch (err) { setError(err instanceof Error ? err.message : "Unable to generate quiz."); } finally { setLoading(false); } }
  async function open(id:string) { try { setSelected(await api<Quiz>(`/api/quizzes/${id}`)); setAnswers({}); setResult(null); } catch (err) { setError(err instanceof Error ? err.message : "Unable to open quiz."); } }
  async function submit() { if (!selected) return; setLoading(true); try { setResult(await api<QuizResult>(`/api/quizzes/${selected.id}/submit`, { method:"POST", body:JSON.stringify({ answers }) })); } catch (err) { setError(err instanceof Error ? err.message : "Unable to submit quiz."); } finally { setLoading(false); } }

  return <div className="min-h-screen"><header className="flex h-20 items-center border-b border-[#e7eaf0] bg-white px-6 md:px-10"><div><h1 className="text-lg font-semibold">Quizzes</h1><p className="text-xs text-[#8490a5]">Practice and identify weak topics</p></div></header>
    <div className="grid gap-6 p-6 md:grid-cols-[260px_1fr] md:p-10">
      <aside className="space-y-4"><div className="rounded-2xl border border-[#e7eaf0] bg-white p-4"><label className="text-xs font-medium text-[#8490a5]">Topic</label><input value={topic} onChange={e=>setTopic(e.target.value)} placeholder="e.g. Python tuples" className="mt-2 w-full rounded-lg border border-[#dfe4ec] px-3 py-2 text-sm outline-none"/><div className="mt-3 grid grid-cols-2 gap-2"><select value={difficulty} onChange={e=>setDifficulty(e.target.value)} className="rounded-lg border border-[#dfe4ec] px-2 py-2 text-xs"><option>easy</option><option>medium</option><option>hard</option></select><select value={count} onChange={e=>setCount(Number(e.target.value))} className="rounded-lg border border-[#dfe4ec] px-2 py-2 text-xs">{[5,10,15,20].map(n=><option key={n} value={n}>{n} questions</option>)}</select></div><button onClick={generate} disabled={loading} className="mt-3 w-full rounded-lg bg-[#315dfe] py-2.5 text-sm font-medium text-white disabled:opacity-50">Generate quiz</button></div>
      <div className="space-y-1">{quizzes.map(quiz=><button key={quiz.id} onClick={()=>open(quiz.id)} className="w-full rounded-lg px-3 py-3 text-left text-sm hover:bg-white"><div className="truncate font-medium">{quiz.title}</div><div className="mt-1 text-xs capitalize text-[#8490a5]">{quiz.difficulty}</div></button>)}</div></aside>
      <main>{error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>} {!selected ? <div className="grid min-h-80 place-items-center rounded-2xl border border-[#e7eaf0] bg-white text-sm text-[#8490a5]">Generate or select a quiz</div> : <div className="space-y-4">{(selected.questions as QuizQuestion[]).map((question,index)=><div key={question.id} className="rounded-2xl border border-[#e7eaf0] bg-white p-5"><div className="text-xs font-medium uppercase text-[#8490a5]">Question {index+1} · {question.topic}</div><p className="mt-2 text-sm font-medium">{question.question}</p>{question.type === "multiple_choice" || question.type === "true_false" ? <div className="mt-3 grid gap-2 sm:grid-cols-2">{question.options?.map(option=><label key={option} className={`rounded-lg border px-3 py-2 text-sm ${answers[question.id]===option ? "border-[#315dfe] bg-[#edf1ff]" : "border-[#e7eaf0]"}`}><input type="radio" name={question.id} className="mr-2" checked={answers[question.id]===option} onChange={()=>setAnswers(items=>({...items,[question.id]:option}))}/>{option}</label>)}</div> : <input value={answers[question.id]||""} onChange={e=>setAnswers(items=>({...items,[question.id]:e.target.value}))} className="mt-3 w-full rounded-lg border border-[#dfe4ec] px-3 py-2 text-sm"/>}</div>)}<button onClick={submit} disabled={loading} className="rounded-lg bg-[#172033] px-5 py-3 text-sm font-medium text-white">Submit answers</button>{result && <div className="rounded-2xl border border-[#e7eaf0] bg-white p-5"><h2 className="text-xl font-semibold">Score: {result.score}/{result.total_questions} ({result.percentage}%)</h2><div className="mt-4 space-y-3">{result.details.map((detail:{ question_id: string; correct: boolean; question: string; correct_answer: string; explanation: string; })=><div key={detail.question_id} className="border-t border-[#edf0f4] pt-3 text-sm"><div className="font-medium">{detail.correct ? "Correct" : "Needs review"}: {detail.question}</div><div className="mt-1 text-[#667085]">Correct answer: {detail.correct_answer}</div><div className="mt-1 text-xs text-[#8490a5]">{detail.explanation}</div></div>)}</div></div>}</div>}</main>
    </div></div>;
}
