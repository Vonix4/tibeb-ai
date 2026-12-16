import json
import logging
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel, Field, field_validator

from app.agent.agent import learn_mate_agent
from app.agent.tools import generate_flashcards, grade_quiz
from app.database import db_session
from app.rag.retrieval import rag_engine
from app.services.conversation_context import (
    create_conversation as create_conversation_record,
    delete_conversation as delete_conversation_record,
    get_conversation as get_conversation_record,
    list_conversations as list_conversation_records,
    recent_history,
    save_message,
)


router = APIRouter(prefix="/api")
UPLOAD_DIR = Path(__file__).resolve().parents[2] / "storage" / "uploads"
ALLOWED_TYPES = {".pdf", ".txt", ".docx"}
MAX_UPLOAD_BYTES = 25 * 1024 * 1024
logger = logging.getLogger(__name__)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: str | None = Field(default=None, min_length=1, max_length=64)
    document_id: str | None = None

    @field_validator("message")
    @classmethod
    def validate_message(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Message cannot be empty")
        return value


class ConversationCreateRequest(BaseModel):
    title: str | None = Field(default=None, max_length=72)


def normalize_conversation_id(conversation_id: str) -> str:
    try:
        return str(uuid.UUID(conversation_id))
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=422, detail="Invalid conversation ID") from exc


class SourceReference(BaseModel):
    document: str
    page: int | None = None
    chunk: str | None = None


class ActivityEvent(BaseModel):
    status: str
    tool: str


class ChatResponse(BaseModel):
    answer: str
    conversation_id: str
    sources: list[SourceReference]
    activity: list[ActivityEvent]
    structured_type: str | None = None
    structured_data: dict | list | None = None


class QuizGenerateRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=300)
    count: int = Field(default=5, ge=1, le=30)
    difficulty: str = Field(default="medium", pattern="^(easy|medium|hard)$")
    document_id: str | None = None


class QuizSubmitRequest(BaseModel):
    answers: dict[str, str]


class FlashcardGenerateRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=300)
    count: int = Field(default=8, ge=1, le=30)
    document_id: str | None = None


@router.get("/health")
def health():
    return {"status": "ok", "service": "ጥበብ AI (TIBEB AI) backend", "rag": "ready"}


@router.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    conversation_id = request.conversation_id
    if conversation_id:
        conversation_id = normalize_conversation_id(conversation_id)
    else:
        conversation_id = create_conversation_record()["id"]

    try:
        history = recent_history(conversation_id)
        save_message(conversation_id, "user", request.message)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc

    try:
        result = await learn_mate_agent.run(request.message, request.document_id, history)
    except Exception as exc:
        raise HTTPException(status_code=503, detail="The AI service is temporarily unavailable.") from exc

    answer_at = utc_now()
    save_message(conversation_id, "assistant", result["answer"])

    sources = [SourceReference(**source) for source in result["sources"]]
    activity = [ActivityEvent(**event) for event in result["activity"]]

    if result["structured_type"] == "quiz":
        quiz = result["structured_data"]
        quiz_id = str(uuid.uuid4())
        with db_session() as db:
            db.execute(
                "INSERT INTO quizzes (id, title, topic, difficulty, document_id, questions_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (quiz_id, quiz.get("title", "Generated quiz"), quiz.get("topic", "General"), quiz.get("difficulty", "medium"), request.document_id, json.dumps(quiz["questions"]), answer_at),
            )
        result["structured_data"] = {**quiz, "id": quiz_id}

    elif result["structured_type"] == "flashcards":
        cards = result["structured_data"]
        flashcard_id = str(uuid.uuid4())
        with db_session() as db:
            db.execute(
                "INSERT INTO flashcards (id, title, document_id, cards_json, created_at) VALUES (?, ?, ?, ?, ?)",
                (flashcard_id, f"Flashcards: {request.message[:50]}", request.document_id, json.dumps(cards["cards"]), answer_at),
            )
        result["structured_data"] = {**cards, "id": flashcard_id}

    return ChatResponse(
        answer=result["answer"],
        conversation_id=conversation_id,
        sources=sources,
        activity=activity,
        structured_type=result["structured_type"],
        structured_data=result["structured_data"],
    )


@router.post("/conversations", status_code=201)
def create_conversation(request: ConversationCreateRequest | None = None):
    return create_conversation_record(request.title if request else None)


@router.get("/conversations")
def list_conversations():
    return list_conversation_records()


@router.get("/conversations/{conversation_id}")
def get_conversation(conversation_id: str):
    conversation = get_conversation_record(normalize_conversation_id(conversation_id))
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conversation


@router.delete("/conversations/{conversation_id}")
def delete_conversation(conversation_id: str):
    normalized_id = normalize_conversation_id(conversation_id)
    if not delete_conversation_record(normalized_id):
        raise HTTPException(status_code=404, detail="Conversation not found")
    return {"deleted": True, "id": normalized_id}


@router.post("/documents/upload")
async def upload_document(file: UploadFile = File(...)):
    filename = Path(file.filename or "document").name
    suffix = Path(filename).suffix.lower()
    if suffix not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported file type. Upload PDF, TXT, or DOCX.")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    document_id = str(uuid.uuid4())
    stored_name = f"{document_id}{suffix}"
    stored_path = UPLOAD_DIR / stored_name

    size = 0
    with stored_path.open("wb") as output:
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_UPLOAD_BYTES:
                output.close()
                stored_path.unlink(missing_ok=True)
                raise HTTPException(status_code=413, detail="Document exceeds the 25 MB upload limit.")
            output.write(chunk)

    if size == 0:
        stored_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="The uploaded document is empty.")

    created_at = utc_now()
    with db_session() as db:
        db.execute(
            "INSERT INTO documents (id, filename, file_path, file_type, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (document_id, filename, str(stored_path), suffix, "processing", created_at),
        )

    try:
        rag_engine.ingest_document(stored_path)
        with db_session() as db:
            db.execute("UPDATE documents SET status = 'ready' WHERE id = ?", (document_id,))
        return {"id": document_id, "filename": filename, "file_type": suffix, "status": "ready", "created_at": created_at}
    except Exception as exc:
        logger.exception("Failed to process uploaded document %s", filename)
        with db_session() as db:
            db.execute("UPDATE documents SET status = 'failed' WHERE id = ?", (document_id,))
        message = "The document contains no readable text. Export it as text-based PDF, TXT, or DOCX."
        if "no readable text" not in str(exc).lower():
            message = "The document could not be processed. Check that it is valid and under 25 MB."
        raise HTTPException(status_code=422, detail=message) from exc


@router.get("/documents")
def list_documents():
    with db_session() as db:
        rows = db.execute("SELECT * FROM documents ORDER BY created_at DESC").fetchall()
    return [{"id": row["id"], "filename": row["filename"], "file_type": row["file_type"], "status": row["status"], "created_at": row["created_at"]} for row in rows]


@router.get("/documents/{document_id}")
def get_document(document_id: str):
    with db_session() as db:
        row = db.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"id": row["id"], "filename": row["filename"], "file_type": row["file_type"], "status": row["status"], "created_at": row["created_at"]}


@router.delete("/documents/{document_id}")
def delete_document(document_id: str):
    with db_session() as db:
        row = db.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Document not found")
        db.execute("DELETE FROM documents WHERE id = ?", (document_id,))

    stored_path = Path(row["file_path"])
    rag_engine.delete_document(stored_path.name)
    stored_path.unlink(missing_ok=True)
    return {"deleted": True, "id": document_id}


@router.post("/quizzes/generate")
async def generate_quiz(request: QuizGenerateRequest):
    if not rag_engine.has_documents():
        raise HTTPException(status_code=400, detail="Upload at least one PDF, TXT, or DOCX document before generating a quiz.")
    from app.agent.tools import generate_quiz
    result = await generate_quiz(request.topic, request.count, request.difficulty, request.document_id)
    quiz = result["quiz"]
    quiz_id = str(uuid.uuid4())
    created_at = utc_now()
    with db_session() as db:
        db.execute(
            "INSERT INTO quizzes (id, title, topic, difficulty, document_id, questions_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (quiz_id, quiz.get("title", "Generated quiz"), quiz.get("topic", request.topic), quiz.get("difficulty", request.difficulty), request.document_id, json.dumps(quiz["questions"]), created_at),
        )
    return {**quiz, "id": quiz_id, "sources": result["sources"]}


@router.get("/quizzes")
def list_quizzes():
    with db_session() as db:
        rows = db.execute("SELECT id, title, topic, difficulty, document_id, created_at FROM quizzes ORDER BY created_at DESC").fetchall()
    return [dict(row) for row in rows]


@router.get("/quizzes/{quiz_id}")
def get_quiz(quiz_id: str):
    with db_session() as db:
        row = db.execute("SELECT * FROM quizzes WHERE id = ?", (quiz_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Quiz not found")
    return {"id": row["id"], "title": row["title"], "topic": row["topic"], "difficulty": row["difficulty"], "document_id": row["document_id"], "questions": json.loads(row["questions_json"]), "created_at": row["created_at"]}


@router.post("/quizzes/{quiz_id}/submit")
def submit_quiz(quiz_id: str, request: QuizSubmitRequest):
    with db_session() as db:
        row = db.execute("SELECT * FROM quizzes WHERE id = ?", (quiz_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Quiz not found")

    questions = json.loads(row["questions_json"])
    result = grade_quiz(questions, request.answers)
    attempt_id = str(uuid.uuid4())
    created_at = utc_now()
    with db_session() as db:
        db.execute(
            "INSERT INTO quiz_attempts (id, quiz_id, score, total_questions, answers_json, weak_topics_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (attempt_id, quiz_id, result["score"], result["total_questions"], json.dumps(request.answers), json.dumps(result["weak_topics"]), created_at),
        )
    return {"id": attempt_id, **result, "created_at": created_at}


@router.post("/flashcards/generate")
async def generate_flashcard_set(request: FlashcardGenerateRequest):
    if not rag_engine.has_documents():
        raise HTTPException(status_code=400, detail="Upload at least one PDF, TXT, or DOCX document before generating flashcards.")
    result = await generate_flashcards(request.topic, request.count)
    flashcard_id = str(uuid.uuid4())
    created_at = utc_now()
    with db_session() as db:
        db.execute(
            "INSERT INTO flashcards (id, title, document_id, cards_json, created_at) VALUES (?, ?, ?, ?, ?)",
            (flashcard_id, f"Flashcards: {request.topic}", request.document_id, json.dumps(result["cards"]), created_at),
        )
    return {"id": flashcard_id, "title": f"Flashcards: {request.topic}", "cards": result["cards"][:request.count], "sources": result["sources"], "created_at": created_at}


@router.get("/flashcards")
def list_flashcards():
    with db_session() as db:
        rows = db.execute("SELECT id, title, document_id, created_at FROM flashcards ORDER BY created_at DESC").fetchall()
    return [dict(row) for row in rows]


@router.get("/dashboard")
def dashboard():
    with db_session() as db:
        documents = db.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
        attempts = db.execute("SELECT COUNT(*), COALESCE(AVG(score * 100.0 / NULLIF(total_questions, 0)), 0) FROM quiz_attempts").fetchone()
        recent = db.execute("SELECT q.topic, a.score, a.total_questions, a.weak_topics_json, a.created_at FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id ORDER BY a.created_at DESC LIMIT 5").fetchall()

    weak_topics = {}
    for row in recent:
        for topic in json.loads(row["weak_topics_json"]):
            weak_topics[topic] = weak_topics.get(topic, 0) + 1

    weak_sorted = sorted(weak_topics, key=weak_topics.get, reverse=True)
    recommendations = []
    if weak_sorted:
        recommendations = [f"Revise {topic}" for topic in weak_sorted[:3]]
        recommendations.append("Complete a new quiz on the weakest topics")

    return {
        "total_documents": documents,
        "quiz_attempts": attempts[0],
        "average_score": round(attempts[1], 1),
        "weak_topics": weak_sorted,
        "recommendations": recommendations,
        "recent_activity": [dict(row) for row in recent],
    }


@router.delete("/quizzes/{quiz_id}")
def delete_quiz(quiz_id: str):
    with db_session() as db:
        row = db.execute("SELECT id FROM quizzes WHERE id = ?", (quiz_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Quiz not found")
        db.execute("DELETE FROM quizzes WHERE id = ?", (quiz_id,))
    return {"deleted": True, "id": quiz_id}
