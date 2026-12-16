from pathlib import Path
from threading import Lock

from llama_index.core import Settings, SimpleDirectoryReader, StorageContext, VectorStoreIndex
from llama_index.core import load_index_from_storage
from llama_index.embeddings.google_genai import GoogleGenAIEmbedding
from llama_index.llms.google_genai import GoogleGenAI

from app.config import EMBED_MODEL, GOOGLE_API_KEY, KNOWLEDGE_FILE, LLM_MODEL, VECTOR_STORE_DIR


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
                    return
                except Exception:
                    self._index = None

            if not KNOWLEDGE_FILE.exists():
                raise RuntimeError(f"Knowledge source not found: {KNOWLEDGE_FILE}")

            documents = SimpleDirectoryReader(
                input_files=[str(KNOWLEDGE_FILE)]
            ).load_data()
            self._index = VectorStoreIndex.from_documents(documents)
            self._index.storage_context.persist(persist_dir=str(VECTOR_STORE_DIR))

    def query(self, question: str):
        self.initialize()
        if self._index is None:
            raise RuntimeError("RAG index is unavailable")
        return self._index.as_query_engine().query(question)

    def ingest_document(self, file_path: Path) -> None:
        self.initialize()
        if self._index is None:
            raise RuntimeError("RAG index is unavailable")

        documents = SimpleDirectoryReader(input_files=[str(file_path)]).load_data()
        if not documents:
            raise RuntimeError("The document contained no readable text")

        for document in documents:
            document.metadata["file_name"] = file_path.name
            self._index.insert(document)

        self._index.storage_context.persist(persist_dir=str(VECTOR_STORE_DIR))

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


rag_engine = RagEngine()
