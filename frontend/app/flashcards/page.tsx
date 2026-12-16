"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { api } from "@/lib/api";
import type { Flashcard, FlashcardSet } from "@/lib/types";

export default function FlashcardsPage() {
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [topic, setTopic] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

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
      <header className="flex h-20 items-center border-b border-[#e7eaf0] bg-white px-6 md:px-10">
        <div>
          <h1 className="text-lg font-semibold">Flashcards</h1>
          <p className="text-xs text-[#8490a5]">Build recall through active practice</p>
        </div>
      </header>
      <div className="mx-auto max-w-4xl p-6 md:p-10">
        <div className="mb-6 flex gap-2">
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic or concept"
            className="flex-1 rounded-lg border border-[#dfe4ec] bg-white px-3 py-2.5 text-sm"
          />
          <button
            onClick={generate}
            disabled={loading}
            className="rounded-lg bg-[#315dfe] px-4 text-sm font-medium text-white"
          >
            Generate
          </button>
        </div>
        {error && (
          <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}
        {card ? (
          <>
            <button
              onClick={() => setFlipped((v) => !v)}
              className="grid min-h-80 w-full place-items-center rounded-3xl border border-[#e7eaf0] bg-white p-10 text-center shadow-[0_12px_35px_rgba(23,32,51,.05)]"
            >
              <div>
                <div className="text-xs font-medium uppercase text-[#8490a5]">
                  {flipped ? "Answer" : "Question"}
                </div>
                <div className="mt-4 max-w-xl text-xl font-semibold">
                  {flipped ? card.answer : card.question}
                </div>
                {flipped && card.explanation && (
                  <p className="mt-4 text-sm text-[#667085]">
                    {card.explanation}
                  </p>
                )}
                <div className="mt-6 flex items-center justify-center gap-2 text-xs text-[#8490a5]">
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
                className="grid size-10 place-items-center rounded-full border border-[#dfe4ec] bg-white"
              >
                <ArrowLeft size={18} />
              </button>
              <span className="text-sm text-[#8490a5]">
                {index + 1} / {cards.length}
              </span>
              <button
                onClick={() => {
                  setIndex((i) => Math.min(cards.length - 1, i + 1));
                  setFlipped(false);
                }}
                className="grid size-10 place-items-center rounded-full border border-[#dfe4ec] bg-white"
              >
                <ArrowRight size={18} />
              </button>
            </div>
          </>
        ) : (
          <div className="grid min-h-80 place-items-center rounded-2xl border border-[#e7eaf0] bg-white text-sm text-[#8490a5]">
            Generate flashcards to begin studying
          </div>
        )}
      </div>
    </div>
  );
}
