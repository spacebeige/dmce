# MindBridge Platform (Integrated Frontend + Backend)

This workspace now includes a complete professional prototype for a student mental wellness platform with:

- **Frontend:** `mindbridge_platform.html`
  - Professional UI (reduced gamification)
  - Architecture and pipeline views
  - Live dashboard from backend APIs
  - LLM chat interaction
  - Google TTS playback with browser fallback

- **Backend:** `backend/`
  - Express API server
  - SQLite database (`better-sqlite3`) with seeded demo data
  - Real-time ingestion endpoints for smartphone/wearable/environment/voice
  - Behavioral risk engine for burnout/stress/addiction/sleep/isolation scoring
  - Intervention recommendation engine
  - LLM service integration (OpenAI-compatible)
  - Google Cloud Text-to-Speech integration (free-tier capable)

## Quick Start

1. Open terminal in `backend`.
2. Install dependencies: `npm install`
3. Start backend: `npm run dev`
4. Open `mindbridge_platform.html` in browser.

## Environment

Configured in root `.env`:

- `OPENAI_API_KEY` + `OPENAI_BASE_URL` + `LLM_MODEL`
- `GOOGLE_TTS_API_KEY` + `GOOGLE_TTS_VOICE`
- `PORT`

If API keys are not set, the app still works with fallback wellness responses and browser TTS.

## Primary API Endpoints

- `GET /api/health`
- `GET /api/profile/:userId`
- `GET /api/dashboard/:userId`
- `GET /api/schema`
- `POST /api/ingest/smartphone`
- `POST /api/ingest/wearable`
- `POST /api/ingest/environment`
- `POST /api/voice/checkin`
- `POST /api/tts`

## Demo User

- `student-demo-001`
