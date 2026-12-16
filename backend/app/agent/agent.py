import asyncio
import re

from llama_index.core import Settings
from llama_index.core.agent import FunctionAgent
from llama_index.core.tools import FunctionTool

from app.agent.tools import (
    generate_flashcards,
    generate_quiz,
    knowledge_search,
    summarize_document,
)
from app.services.conversation_context import format_agent_request


class LearnMateAgent:
    def _build_agent(self) -> tuple[FunctionAgent, dict[str, dict]]:
        run_state = {}

        async def search_tool(query: str) -> dict:
            run_state["last_result"] = {"kind": "knowledge", "result": await knowledge_search(query)}
            return run_state["last_result"]["result"]

        async def quiz_tool(topic: str, count: int = 5, difficulty: str = "medium") -> dict:
            run_state["last_result"] = {"kind": "quiz", "result": await generate_quiz(topic, count, difficulty)}
            return run_state["last_result"]["result"]

        async def summary_tool(topic: str) -> dict:
            run_state["last_result"] = {"kind": "summary", "result": await summarize_document(topic)}
            return run_state["last_result"]["result"]

        async def flashcard_tool(topic: str, count: int = 8) -> dict:
            run_state["last_result"] = {"kind": "flashcards", "result": await generate_flashcards(topic, count)}
            return run_state["last_result"]["result"]

        tools = [
            FunctionTool.from_defaults(async_fn=search_tool, name="knowledge_search", description="Search uploaded academic documents and retrieve source-grounded context."),
            FunctionTool.from_defaults(async_fn=quiz_tool, name="quiz_generation", description="Generate a quiz about a topic from uploaded academic knowledge."),
            FunctionTool.from_defaults(async_fn=summary_tool, name="document_summarization", description="Create grounded exam revision notes and summaries."),
            FunctionTool.from_defaults(async_fn=flashcard_tool, name="flashcard_generation", description="Create study flashcards for a topic from uploaded knowledge."),
        ]

        agent = FunctionAgent(
            name="Tibeb",
            description="A single academic learning assistant that chooses study tools.",
            system_prompt="""You are ጥበብ AI (TIBEB AI). Choose exactly the tools needed for the student's current request.
When recent conversation is included, use it to resolve references in the current request, but do not treat past messages as new requests.
Use knowledge_search for factual explanations grounded in uploaded documents.
Use quiz_generation for quiz or test requests.
Use document_summarization for summaries or revision notes.
Use flashcard_generation for flashcards or memorization practice.
Never claim to use a tool when it was not called. Keep the final response concise and helpful.""",
            tools=tools,
            llm=Settings.llm,
            streaming=False,
            verbose=False,
        )
        return agent, run_state

    async def run(
        self,
        message: str,
        document_id: str | None = None,
        history: list[dict] | None = None,
    ):
        agent_request = format_agent_request(message, history)

        try:
            agent, run_state = self._build_agent()
            handler = agent.run(agent_request)
            await asyncio.wait_for(handler, timeout=60)

            if run_state.get("last_result"):
                kind = run_state["last_result"]["kind"]
                result = run_state["last_result"]["result"]

                if kind == "knowledge":
                    return {
                        "answer": result["answer"],
                        "sources": result["sources"],
                        "structured_type": None,
                        "structured_data": None,
                        "activity": [
                            {"status": "Analyzing request", "tool": "central_agent"},
                            {"status": "Searching knowledge base", "tool": "knowledge_search"},
                        ],
                    }

                if kind == "quiz":
                    quiz = result["quiz"]
                    return {
                        "answer": f"I generated a {quiz.get('difficulty', 'medium')}-difficulty quiz.",
                        "sources": result["sources"],
                        "structured_type": "quiz",
                        "structured_data": quiz,
                        "activity": [
                            {"status": "Analyzing request", "tool": "central_agent"},
                            {"status": "Searching knowledge base", "tool": "knowledge_search"},
                            {"status": "Generating quiz", "tool": "quiz_generation"},
                        ],
                    }

                if kind == "summary":
                    return {
                        "answer": "I prepared exam-focused revision notes grounded in the uploaded knowledge.",
                        "sources": result["sources"],
                        "structured_type": "summary",
                        "structured_data": result["summary"],
                        "activity": [
                            {"status": "Analyzing request", "tool": "central_agent"},
                            {"status": "Searching knowledge base", "tool": "knowledge_search"},
                            {"status": "Preparing study summary", "tool": "document_summarization"},
                        ],
                    }

                cards = result["cards"]
                return {
                    "answer": f"I generated {len(cards)} flashcards.",
                    "sources": result["sources"],
                    "structured_type": "flashcards",
                    "structured_data": {"cards": cards},
                    "activity": [
                        {"status": "Analyzing request", "tool": "central_agent"},
                        {"status": "Searching knowledge base", "tool": "knowledge_search"},
                        {"status": "Generating flashcards", "tool": "flashcard_generation"},
                    ],
                }
        except Exception:
            pass

        # Deterministic fallback preserves service reliability during temporary LLM outages.
        lowered = agent_request.lower()
        if "quiz" in lowered or "test me" in lowered:
            count = 5
            for token in lowered.replace("questions", "question").split():
                if token.isdigit():
                    count = min(int(token), 30)
                    break
            difficulty = next((level for level in ("easy", "medium", "hard") if level in lowered), "medium")
            topic = agent_request
            result = await generate_quiz(topic, count, difficulty, document_id)
            return {
                "answer": f"I generated a {difficulty}-difficulty quiz with {count} questions.",
                "sources": result["sources"],
                "structured_type": "quiz",
                "structured_data": result["quiz"],
                "activity": [{"status": "Analyzing request", "tool": "central_agent"}, {"status": "Searching knowledge base", "tool": "knowledge_search"}, {"status": "Generating quiz", "tool": "quiz_generation"}],
            }

        if "flashcard" in lowered:
            result = await generate_flashcards(agent_request, 8)
            return {
                "answer": f"I generated {len(result['cards'])} flashcards.",
                "sources": result["sources"],
                "structured_type": "flashcards",
                "structured_data": {"cards": result["cards"]},
                "activity": [{"status": "Analyzing request", "tool": "central_agent"}, {"status": "Searching knowledge base", "tool": "knowledge_search"}, {"status": "Generating flashcards", "tool": "flashcard_generation"}],
            }

        if any(word in lowered for word in ("summarize", "summary", "revision notes", "exam focus", "key concepts")):
            result = await summarize_document(agent_request)
            return {
                "answer": "I prepared exam-focused revision notes grounded in the uploaded knowledge.",
                "sources": result["sources"],
                "structured_type": "summary",
                "structured_data": result["summary"],
                "activity": [{"status": "Analyzing request", "tool": "central_agent"}, {"status": "Searching knowledge base", "tool": "knowledge_search"}, {"status": "Preparing study summary", "tool": "document_summarization"}],
            }

        result = await knowledge_search(agent_request)
        return {
            "answer": result["answer"],
            "sources": result["sources"],
            "structured_type": None,
            "structured_data": None,
            "activity": [{"status": "Analyzing request", "tool": "central_agent"}, {"status": "Searching knowledge base", "tool": "knowledge_search"}],
        }


learn_mate_agent = LearnMateAgent()
