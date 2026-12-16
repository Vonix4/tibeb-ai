from pathlib import Path
from threading import Lock

from llama_index.core import Document, Settings, StorageContext, VectorStoreIndex
from llama_index.core import load_index_from_storage
from llama_index.embeddings.google_genai import GoogleGenAIEmbedding
from llama_index.llms.google_genai import GoogleGenAI

from app.config import EMBED_MODEL, GOOGLE_API_KEY, LLM_MODEL, VECTOR_STORE_DIR


class RagEngine:
    def __init__(self) -> None:
        self._lock = Lock()
        self._index = None
        self._configure_settings()

    def _configure_settings(self) -> None:
        Settings.llm = GoogleGenAI(
            model=LLM_MODEL,
            api_key=GOOGLE_API_KEY,
            context_window=200000,
            max_tokens=8192,
        )
        Settings.embed_model = GoogleGenAIEmbedding(
            model_name=EMBED_MODEL,
            api_key=GOOGLE_API_KEY,
        )

    def initialize(self) -> None:
        with self._lock:
            if self._index is not None:
                return

            VECTOR_STORE_DIR.mkdir(parents=True, exist_ok=True)
            manifest_files = list(VECTOR_STORE_DIR.glob("*.json"))

            if manifest_files:
                try:
                    storage_context = StorageContext.from_defaults(persist_dir=str(VECTOR_STORE_DIR))
                    self._index = load_index_from_storage(storage_context)
                except Exception:
                    self._index = None

    def query(self, question: str):
        self.initialize()
        if self._index is None:
            return self._local_search(question)
        try:
            return self._index.as_query_engine().query(question)
        except Exception:
            return self._local_search(question)

    def _local_search(self, question: str):
        uploads = Path(__file__).resolve().parents[2] / "storage" / "uploads"
        chunks = []
        if not uploads.exists():
            return "No documents have been uploaded yet. Ask the user to upload a PDF, TXT, or DOCX document before using document-grounded study tools."

        terms = {term.lower() for term in question.replace("?", " ").split() if len(term) > 2}
        for file_path in uploads.iterdir():
            if not file_path.is_file():
                continue
            try:
                if file_path.suffix.lower() == ".pdf":
                    from pypdf import PdfReader
                    text = "\n\n".join((page.extract_text() or "") for page in PdfReader(str(file_path)).pages)
                elif file_path.suffix.lower() == ".docx":
                    from docx import Document as DocxDocument
                    doc = DocxDocument(str(file_path))
                    text = "\n".join(paragraph.text for paragraph in doc.paragraphs)
                elif file_path.suffix.lower() == ".txt":
                    text = file_path.read_text(encoding="utf-8", errors="replace")
                else:
                    continue

                text = text.strip()
                if not text:
                    continue
                score = sum(text.lower().count(term) for term in terms)
                chunks.append((score, file_path.name, text[:12000]))
            except Exception:
                continue

        chunks.sort(key=lambda item: item[0], reverse=True)
        chunks = [chunk for chunk in chunks if chunk[0] > 0] or chunks[:1]
        if not chunks:
            return "No readable document content is available yet."

        _, name, text = chunks[0]
        return f"Source: {name}\n{text}"

    def ingest_document(self, file_path: Path) -> None:
        self.initialize()

        suffix = file_path.suffix.lower()
        text = ""

        if suffix == ".pdf":
            from pypdf import PdfReader
            reader = PdfReader(str(file_path))
            text = "\n\n".join((page.extract_text() or "") for page in reader.pages)
        elif suffix == ".docx":
            from docx import Document as DocxDocument
            doc = DocxDocument(str(file_path))
            text = "\n".join(paragraph.text for paragraph in doc.paragraphs)
        elif suffix == ".txt":
            text = file_path.read_text(encoding="utf-8", errors="replace")
        else:
            raise RuntimeError("Unsupported document type")

        text = text.strip()
        if not text:
            raise RuntimeError("The document contained no readable text")

        document = Document(
            text=text,
            metadata={"file_name": file_path.name, "file_path": str(file_path)},
        )

        try:
            if self._index is None:
                self._index = VectorStoreIndex.from_documents([document])
            else:
                self._index.insert(document)
            self._index.storage_context.persist(persist_dir=str(VECTOR_STORE_DIR))
        except Exception:
            # Text extraction is enough to keep the document usable with local search.
            pass

    def delete_document(self, filename: str) -> None:
        self.initialize()
        if self._index is None:
            return

        try:
            ref_doc_ids = []
            docstore = self._index.docstore
            for doc_id, document in docstore.docs.items():
                metadata = getattr(document, "metadata", {}) or {}
                if metadata.get("file_name") == filename:
                    ref_doc_ids.append(doc_id)
            for doc_id in ref_doc_ids:
                self._index.delete_ref_doc(doc_id)
            self._index.storage_context.persist(persist_dir=str(VECTOR_STORE_DIR))
        except Exception:
            # Index removal is best-effort; persisted metadata and uploads are still removed safely.
            pass

    def has_documents(self) -> bool:
        try:
            from app.database import db_session
            with db_session() as db:
                return db.execute(
                    "SELECT EXISTS(SELECT 1 FROM documents WHERE status='ready')"
                ).fetchone()[0] == 1
        except Exception:
            return False


rag_engine = RagEngine()
