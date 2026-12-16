"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import type { Flashcard, FlashcardSet } from "@/lib/types";

export default function FlashcardsPage() {
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [topic, setTopic] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasDocuments, setHasDocuments] = useState(false);

  useEffect(() => {
    api<{ id: string }[]>("/api/documents")
      .then((documents) => setHasDocuments(documents.length > 0))
      .catch(() => setHasDocuments(false));
  }, []);

  async function generate() {
    if (!topic.trim()) return;
    setLoading(true);
    setError("");
    try {
      const result = await api<FlashcardSet>(
        "/api/flashcards/generate",
        {
          method: "POST",
          body: JSON.stringify({ topic, count: 8 }),
        }
      );
      setCards(result.cards);
      setIndex(0);
      setFlipped(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to generate flashcards."
      );
    } finally {
      setLoading(false);
    }
  }

  const card = cards[index];
  return (
    <div className="min-h-screen">
      <header className="flex h-20 items-center border-b border-[#e7eaf0] bg-white/95 px-6 backdrop-blur md:px-10">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Flashcards</h1>
          <p className="mt-0.5 text-xs text-[#8490a5]">
            Build recall through active practice
          </p>
        </div>
      </header>
      <div className="mx-auto max-w-4xl p-6 md:p-10">
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-[#e7eaf0] bg-white p-3 shadow-[0_10px_35px_rgba(23,32,51,.04)] sm:flex-row">
          <div className="flex min-w-0 flex-1 items-center gap-3 px-1">
            <div className="hidden size-9 shrink-0 place-items-center rounded-xl bg-[#edf1ff] text-[#315dfe] sm:grid">
              <Sparkles size={17} />
            </div>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Enter a topic or concept"
              className="min-h-11 min-w-0 flex-1 border-0 bg-transparent px-1 text-sm outline-none placeholder:text-[#adb5c3]"
            />
          </div>
          <button
            onClick={generate}
            disabled={loading || !topic.trim() || !hasDocuments}
            className="min-h-11 rounded-xl bg-[#315dfe] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#244bea] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Generating…" : "Generate flashcards"}
          </button>
        </div>
        {error && (
          <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}
        {!hasDocuments && (
          <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Upload at least one PDF, TXT, or DOCX document before generating flashcards.
          </p>
        )}
        {card ? (
          <>
            <button
              onClick={() => setFlipped((v) => !v)}
              className={`group relative grid min-h-96 w-full place-items-center overflow-hidden rounded-[2rem] border p-10 text-center transition-all duration-300 ${flipped ? "border-[#315dfe]/20 bg-gradient-to-br from-white via-white to-[#edf1ff] shadow-[0_18px_50px_rgba(49,93,254,.12)]" : "border-[#e7eaf0] bg-white shadow-[0_14px_45px_rgba(23,32,51,.07)] hover:-translate-y-1 hover:shadow-[0_20px_55px_rgba(23,32,51,.10)]"}`}
            >
              <div className="absolute left-6 top-6 rounded-full border border-[#e7eaf0] bg-white/80 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8490a5]">
                {flipped ? "Answer" : "Question"}
              </div>
              <div className="max-w-2xl">
                <div className="mx-auto mb-5 grid size-11 place-items-center rounded-2xl bg-[#edf1ff] text-[#315dfe]">
                  {flipped ? <RotateCcw size={20} /> : <Sparkles size={20} />}
                </div>
                <div className="text-2xl font-semibold leading-relaxed tracking-tight text-[#172033]">
                  {flipped ? card.answer : card.question}
                </div>
                {flipped && card.explanation && (
                  <p className="mx-auto mt-5 max-w-xl rounded-2xl bg-[#f7f8fa] px-5 py-3 text-sm leading-6 text-[#667085]">
                    {card.explanation}
                  </p>
                )}
                <div className="mt-7 flex items-center justify-center gap-2 text-xs font-medium text-[#8490a5]">
                  <RotateCcw size={14} />
                  Click to flip
                </div>
              </div>
            </button>
            <div className="mt-5 flex items-center justify-center gap-4">
              <button
                onClick={() => {
                  setIndex((i) => Math.max(0, i - 1));
                  setFlipped(false);
                }}
                className="grid size-11 place-items-center rounded-full border border-[#dfe4ec] bg-white text-[#667085] shadow-sm transition hover:border-[#315dfe]/30 hover:text-[#315dfe] disabled:opacity-40"
                disabled={index === 0}
              >
                <ArrowLeft size={18} />
              </button>
              <span className="min-w-16 rounded-full bg-white px-3 py-2 text-center text-sm font-medium text-[#667085] shadow-sm">
                {index + 1} / {cards.length}
              </span>
              <button
                onClick={() => {
                  setIndex((i) => Math.min(cards.length - 1, i + 1));
                  setFlipped(false);
                }}
                className="grid size-11 place-items-center rounded-full border border-[#dfe4ec] bg-white text-[#667085] shadow-sm transition hover:border-[#315dfe]/30 hover:text-[#315dfe] disabled:opacity-40"
                disabled={index === cards.length - 1}
              >
                <ArrowRight size={18} />
              </button>
            </div>
          </>
        ) : (
          <div className="grid min-h-96 place-items-center rounded-[2rem] border border-dashed border-[#d9deea] bg-gradient-to-br from-white to-[#f4f6fb] text-center">
            <div>
              <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#edf1ff] text-[#315dfe]">
                <Sparkles size={24} />
              </div>
              <p className="mt-4 text-sm font-medium text-[#667085]">
                Generate flashcards to begin studying
              </p>
              <p className="mt-1 text-xs text-[#8490a5]">
                Enter a topic above to create your study deck
              </p>
            </div>
          </div>
        )}
        <div className="mt-10 text-center">
          <Sparkles className="mx-auto mb-2 h-8 w-8 text-[#315dfe]" />
          <p className="text-sm text-[#8490a5]">
            Enhance your learning with spaced repetition
          </p>
        </div>
      </div>
    </div>
  );
}
