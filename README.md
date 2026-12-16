# ጥበብ AI (TIBEB AI)

### Your Intelligence. Your Learning. Your Future.

TIBEB AI is an AI-powered learning assistant that helps students understand academic materials, prepare for examinations, and improve their learning through intelligent AI agents and Retrieval-Augmented Generation (RAG).

## Features

- **AI Learning Assistant:** Understands requests and executes learning tasks using an intelligent central agent.
- **Document-Based RAG:** Upload academic materials and receive context-aware answers.
- **Conversation Memory:** Maintains conversation context and restores previous conversations.
- **Quiz Generation:** Generate multiple-choice, true/false, and short-answer questions.
- **Automatic Grading:** Evaluate answers, calculate scores, and explain mistakes.
- **Document Summarization:** Generate summaries, key concepts, and revision notes.
- **AI Flashcards:** Create interactive study cards.
- **Learning Recommendations:** Identify weak topics and suggest what to study next.
- **Learning Dashboard:** Track study activities and performance.

## Technology Stack

- **Frontend:** Next.js, TypeScript, Tailwind CSS
- **Backend:** Python, FastAPI
- **AI:** Google Gemini API
- **RAG & Agents:** LlamaIndex
- **Database:** SQLite
- **Storage:** Vector Store and Local File Storage

## Architecture

```text
Next.js Frontend
       ↓
FastAPI Backend
       ↓
Central TIBEB AI Agent
       ↓
Conversation Context Manager
       ↓
Knowledge Search | Quiz | Grading | Summary | Flashcards
       ↓
LlamaIndex + Gemini | SQLite | Vector Store
```

## Prerequisites

- Python 3.10+
- Node.js 20+
- Google Gemini API key   

## Backend Setup

```bash
git clone https://github.com/Vonix4/tibeb-ai.git
cd tibeb-ai

python -m venv .venv
source .venv/bin/activate

pip install -r backend/requirements.txt
cp backend/.env.example backend/.env
```

Add your `GOOGLE_API_KEY` to `backend/.env`.

Start the backend:

```bash
cd backend
python -m uvicorn app.main:app --reload
```

API documentation: `http://127.0.0.1:8000/docs`

## Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

## Main API Routes

- `GET /api/health`
- `POST /api/chat`
- `GET /api/conversations`
- `POST /api/conversations`
- `GET /api/conversations/{id}`
- `DELETE /api/conversations/{id}`
- `POST /api/documents/upload`
- `GET /api/documents`
- `POST /api/quizzes/generate`
- `POST /api/quizzes/{id}/submit`
- `POST /api/flashcards/generate`
- `GET /api/dashboard`

## Demonstration

1. Upload an academic document.
2. Ask questions using the AI assistant.
3. Generate an examination quiz.
4. Submit answers and receive automatic grading.
5. Review weak topics and learning recommendations.
6. Generate flashcards and track learning progress.


## Author

**Vonix4** · NATHAN DANIEL

---

*Built with a passion for Artificial Intelligence, software engineering, and the future of education.*