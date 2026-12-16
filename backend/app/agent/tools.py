import asyncio
import json

from llama_index.core import Settings

from app.rag.retrieval import rag_engine


async def knowledge_search(query: str) -> dict:
    response = await asyncio.to_thread(rag_engine.query, query)
    if isinstance(response, str):
        return {"answer": response, "sources": []}

    sources = []
    for node in getattr(response, "source_nodes", []) or []:
        metadata = getattr(node, "metadata", {}) or {}
        text = getattr(node, "text", None)
        sources.append({
            "document": metadata.get("file_name") or metadata.get("filename") or "knowledge.txt",
            "page": metadata.get("page_number"),
            "chunk": text[:300] if text else None,
        })
    return {"answer": str(response), "sources": sources}


async def generate_quiz(topic: str, count: int = 5, difficulty: str = "medium", document_id: str | None = None) -> dict:
    if not rag_engine.has_documents():
        raise RuntimeError("Upload at least one PDF, TXT, or DOCX document before generating a quiz.")
    retrieval = await knowledge_search(topic)
    prompt = f"""Create a {difficulty}-difficulty quiz with exactly {count} questions about: {topic}
Base every question only on this context:
{retrieval['answer']}

Return strict JSON with this shape:
{{"title":"...","topic":"{topic}","difficulty":"{difficulty}","questions":[
 {{"id":"q1","type":"multiple_choice","question":"...","options":["A","B","C","D"],"answer":"A","explanation":"...","topic":"...","source":"..."}}
]}}
Include multiple_choice, true_false, and short_answer where useful. For true_false use options ["True","False"] and answer "True" or "False". For short_answer, use answer as the expected concise answer and options []. Do not include markdown or extra text."""
    response = await Settings.llm.acomplete(prompt)
    try:
        data = json.loads(str(response).strip().strip("`"))
    except json.JSONDecodeError:
        text = str(response)
        start = text.find("{")
        end = text.rfind("}")
        data = json.loads(text[start:end + 1])
    for index, question in enumerate(data["questions"], start=1):
        question.setdefault("id", f"q{index}")
        question.setdefault("options", [])
        question.setdefault("explanation", "")
        question.setdefault("topic", topic)
        question.setdefault("source", "Uploaded knowledge base")
    return {"quiz": data, "sources": retrieval["sources"]}


async def summarize_document(topic: str) -> dict:
    retrieval = await knowledge_search(
        f"Summarize the important concepts, key definitions, main points, and exam focus about {topic}"
    )
    prompt = f"""Using only this retrieved academic context, create exam revision notes:
{retrieval['answer']}

Return strict JSON:
{{"summary":"...","key_concepts":["..."],"definitions":[{{"term":"...","definition":"..."}}],"exam_focus":["..."]}}
Do not include markdown or claims outside the context."""
    response = await Settings.llm.acomplete(prompt)
    text = str(response).strip().strip("`")
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        data = {"summary": text, "key_concepts": [], "definitions": [], "exam_focus": []}
    return {"summary": data, "sources": retrieval["sources"]}


async def generate_flashcards(topic: str, count: int = 8) -> dict:
    if not rag_engine.has_documents():
        raise RuntimeError("Upload at least one PDF, TXT, or DOCX document before generating flashcards.")
    retrieval = await knowledge_search(topic)
    prompt = f"""Create exactly {count} academic flashcards about {topic} using only this context:
{retrieval['answer']}
Return strict JSON:
{{"cards":[{{"question":"...","answer":"...","explanation":"...","source":"..."}}]}}
Do not include markdown or extra text."""
    response = await Settings.llm.acomplete(prompt)
    text = str(response).strip().strip("`")
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        data = json.loads(text[start:end + 1])
    return {"cards": data["cards"][:count], "sources": retrieval["sources"]}


def grade_quiz(questions: list[dict], answers: dict[str, str]) -> dict:
    details = []
    weak_topics = set()
    score = 0

    for question in questions:
        question_id = question["id"]
        student_answer = str(answers.get(question_id, "")).strip()
        expected = str(question["answer"]).strip()
        correct = student_answer.lower() == expected.lower()
        if correct:
            score += 1
        else:
            weak_topics.add(question.get("topic") or "General")
        details.append({
            "question_id": question_id,
            "question": question["question"],
            "student_answer": student_answer,
            "correct_answer": expected,
            "correct": correct,
            "explanation": question.get("explanation", ""),
            "topic": question.get("topic", "General"),
        })

    return {
        "score": score,
        "total_questions": len(questions),
        "percentage": round(score / len(questions) * 100, 1) if questions else 0,
        "details": details,
        "weak_topics": sorted(weak_topics),
    }
