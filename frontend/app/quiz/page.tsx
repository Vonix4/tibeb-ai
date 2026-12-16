"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Quiz, QuizQuestion, QuizResult, QuizSummary } from "@/lib/types";
import { Trash2 } from "lucide-react";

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
  const [hasDocuments, setHasDocuments] = useState(false);

  useEffect(() => {
    api<QuizSummary[]>("/api/quizzes")
      .then(setQuizzes)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    api<{ id: string }[]>("/api/documents")
      .then(documents => setHasDocuments(documents.length > 0))
      .catch(() => setHasDocuments(false));
  }, []);

  async function generate() { if (!topic.trim()) return; setLoading(true); setError(""); setResult(null); setAnswers({}); try { const quiz = await api<Quiz>("/api/quizzes/generate", { method:"POST", body:JSON.stringify({ topic, count, difficulty }) }); setSelected(quiz); setQuizzes(items => [quiz, ...items]); } catch (err) { setError(err instanceof Error ? err.message : "Unable to generate quiz."); } finally { setLoading(false); } }
  async function open(id:string) { try { setSelected(await api<Quiz>(`/api/quizzes/${id}`)); setAnswers({}); setResult(null); } catch (err) { setError(err instanceof Error ? err.message : "Unable to open quiz."); } }
  async function submit() { if (!selected) return; setLoading(true); try { setResult(await api<QuizResult>(`/api/quizzes/${selected.id}/submit`, { method:"POST", body:JSON.stringify({ answers }) })); } catch (err) { setError(err instanceof Error ? err.message : "Unable to submit quiz."); } finally { setLoading(false); } }
  async function remove(id: string, title: string) {
    if (!window.confirm(`Delete “${title}”?`)) return;
    setLoading(true);
    setError("");
    try {
      await api(`/api/quizzes/${id}`, { method: "DELETE" });
      setQuizzes(items => items.filter(quiz => quiz.id !== id));
      if (selected?.id === id) {
        setSelected(null);
        setAnswers({});
        setResult(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete quiz.");
    } finally {
      setLoading(false);
    }
  }

  return <div className="min-h-screen"><header className="flex h-20 items-center border-b border-[#e7eaf0] bg-white/95 px-6 backdrop-blur md:px-10"><div><h1 className="text-xl font-semibold tracking-tight">Quizzes</h1><p className="mt-0.5 text-xs text-[#8490a5]">Practice and identify weak topics</p></div></header>
    <div className="grid gap-6 p-6 md:grid-cols-[280px_1fr] md:p-10">
      <aside className="space-y-4"><div className="rounded-2xl border border-[#e7eaf0] bg-white p-5 shadow-[0_10px_35px_rgba(23,32,51,.04)]"><div className="mb-4 text-sm font-semibold">Create a quiz</div><label className="text-xs font-medium text-[#8490a5]">Topic</label><input value={topic} onChange={e=>setTopic(e.target.value)} placeholder="e.g. Python tuples" className="mt-2 w-full rounded-xl border border-[#dfe4ec] bg-[#fbfcfd] px-3 py-2.5 text-sm outline-none transition focus:border-[#315dfe] focus:ring-2 focus:ring-[#315dfe]/10"/><div className="mt-3 grid grid-cols-2 gap-2"><select value={difficulty} onChange={e=>setDifficulty(e.target.value)} className="rounded-xl border border-[#dfe4ec] bg-[#fbfcfd] px-2.5 py-2.5 text-xs outline-none"><option>easy</option><option>medium</option><option>hard</option></select><select value={count} onChange={e=>setCount(Number(e.target.value))} className="rounded-xl border border-[#dfe4ec] bg-[#fbfcfd] px-2.5 py-2.5 text-xs outline-none">{[5,10,15,20].map(n=><option key={n} value={n}>{n} questions</option>)}</select></div><button onClick={generate} disabled={loading || !topic.trim() || !hasDocuments} className="mt-3 w-full rounded-xl bg-[#315dfe] py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#244bea] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50">{loading ? "Generating quiz…" : "Generate quiz"}</button></div>
      <div className="space-y-1">{quizzes.map(quiz=><div key={quiz.id} className="group flex items-center gap-1"><button onClick={()=>open(quiz.id)} className="min-w-0 flex-1 rounded-xl border border-transparent px-3 py-3 text-left text-sm transition hover:border-[#e7eaf0] hover:bg-white hover:shadow-sm"><span className="block truncate font-medium">{quiz.title}</span><span className="mt-1 block text-xs capitalize text-[#8490a5]">{quiz.difficulty}</span></button><button onClick={()=>remove(quiz.id, quiz.title)} disabled={loading} aria-label={`Delete ${quiz.title}`} className="grid size-9 shrink-0 place-items-center rounded-xl text-[#8490a5] opacity-70 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-30"><Trash2 size={16}/></button></div>)}</div></aside>
      <main>{error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>} {!selected ? <div className="grid min-h-80 place-items-center rounded-[2rem] border border-dashed border-[#d9deea] bg-gradient-to-br from-white to-[#f5f7fb] text-sm font-medium text-[#8490a5]">Generate or select a quiz</div> : <div className="space-y-4">{(selected.questions as QuizQuestion[]).map((question,index)=><div key={question.id} className="rounded-2xl border border-[#e7eaf0] bg-white p-5 shadow-[0_8px_28px_rgba(23,32,51,.04)]"><div className="text-xs font-medium uppercase text-[#8490a5]">Question {index+1} · {question.topic}</div><p className="mt-2 text-sm font-medium">{question.question}</p>{question.type === "multiple_choice" || question.type === "true_false" ? <div className="mt-3 grid gap-2 sm:grid-cols-2">{question.options?.map(option=><label key={option} className={`rounded-xl border px-3 py-3 text-sm transition ${answers[question.id]===option ? "border-[#315dfe] bg-[#edf1ff] font-medium text-[#315dfe] shadow-sm" : "border-[#e7eaf0] bg-[#fbfcfd] hover:border-[#bdc7df]"}`}><input type="radio" name={question.id} className="mr-2" checked={answers[question.id]===option} onChange={()=>setAnswers(items=>({...items,[question.id]:option}))}/>{option}</label>)}</div> : <input value={answers[question.id]||""} onChange={e=>setAnswers(items=>({...items,[question.id]:e.target.value}))} className="mt-3 w-full rounded-xl border border-[#dfe4ec] bg-[#fbfcfd] px-3 py-2.5 text-sm outline-none transition focus:border-[#315dfe] focus:ring-2 focus:ring-[#315dfe]/10"/>}</div>)}<button onClick={submit} disabled={loading} className="rounded-xl bg-[#172033] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#315dfe] hover:shadow-md disabled:opacity-50">Submit answers</button>{result && <div className="rounded-2xl border border-[#e7eaf0] bg-gradient-to-br from-white to-[#f5f7ff] p-5 shadow-[0_10px_35px_rgba(23,32,51,.05)]"><h2 className="text-xl font-semibold">Score: {result.score}/{result.total_questions} ({result.percentage}%)</h2><div className="mt-4 space-y-3">{result.details.map((detail:{ question_id: string; correct: boolean; question: string; correct_answer: string; explanation: string; })=><div key={detail.question_id} className="border-t border-[#edf0f4] pt-3 text-sm"><div className="font-medium">{detail.correct ? "Correct" : "Needs review"}: {detail.question}</div><div className="mt-1 text-[#667085]">Correct answer: {detail.correct_answer}</div><div className="mt-1 text-xs text-[#8490a5]">{detail.explanation}</div></div>)}</div></div>}</div>}</main>
    </div>{!hasDocuments && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Upload at least one PDF, TXT, or DOCX document before generating a quiz.</div>}</div>;
}
