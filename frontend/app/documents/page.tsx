"use client";

import { useEffect, useState } from "react";
import { FileText, Trash2, Upload } from "lucide-react";
import { api } from "@/lib/api";
import type { DocumentItem } from "@/lib/types";

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    try {
      setDocuments(await api<DocumentItem[]>("/api/documents"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load documents.");
    }
  }
  useEffect(() => {
    api<DocumentItem[]>("/api/documents")
      .then(setDocuments)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Unable to load documents."));
  }, []);

  async function upload(file: File) {
    setLoading(true);
    setError("");
    const form = new FormData();
    form.append("file", file);
    try {
      await api("/api/documents/upload", { method: "POST", body: form });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setLoading(false);
    }
  }

  async function remove(id: string) {
    try {
      await api(`/api/documents/${id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f8fa]">
      <header className="flex h-20 items-center border-b border-[#e7eaf0] bg-white px-6 md:px-10">
        <div>
          <h1 className="text-lg font-semibold">My Documents</h1>
          <p className="text-xs text-[#8490a5]">Manage academic source material</p>
        </div>
      </header>
      <div className="mx-auto max-w-5xl p-6 md:p-10">
        <label className="flex min-h-44 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#cbd3e1] bg-white text-center">
          <Upload className="text-[#315dfe]" />
          <span className="mt-3 text-sm font-medium">Upload a lecture, textbook, or notes</span>
          <span className="mt-1 text-xs text-[#8490a5]">PDF, TXT, or DOCX · 25 MB maximum</span>
          <input
            type="file"
            accept=".pdf,.txt,.docx"
            className="hidden"
            onChange={(event) => event.target.files?.[0] && upload(event.target.files[0])}
          />
        </label>
        {loading && <p className="mt-4 text-sm text-[#8490a5]">Processing and indexing document…</p>}
        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <div className="mt-8 overflow-hidden rounded-2xl border border-[#e7eaf0] bg-white">
          <div className="border-b border-[#edf0f4] px-5 py-4 text-sm font-medium">
            Documents{" "}
            <span className="ml-1 text-[#8490a5]">({documents.length})</span>
          </div>
          {documents.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-[#8490a5]">No documents uploaded yet.</div>
          ) : (
            documents.map((document) => (
              <div
                key={document.id}
                className="flex items-center gap-4 border-b border-[#f0f2f5] px-5 py-4 last:border-0"
              >
                <div className="grid size-10 place-items-center rounded-lg bg-[#edf1ff] text-[#315dfe]">
                  <FileText size={19} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{document.filename}</div>
                  <div className="mt-1 text-xs text-[#8490a5]">
                    {document.file_type.replace(".", "").toUpperCase()} · {document.status}
                  </div>
                </div>
                <button
                  onClick={() => remove(document.id)}
                  className="grid size-9 place-items-center rounded-lg text-[#8490a5] hover:bg-red-50 hover:text-red-600"
                  aria-label="Delete"
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
