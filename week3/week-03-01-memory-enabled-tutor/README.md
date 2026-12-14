# Week 3 — Assignment 01: Memory-Enabled Coding Tutor

Standalone local Express backend. Three independently inspectable memory modes share one tutor service and Gemini adapter. No frontend or MongoDB is required at this milestone. Uses synthetic data only; no authentication.

## Setup (Node 20+; Node 22 recommended)

1. `npm install`
2. PowerShell: `Copy-Item .env.example .env` (macOS/Linux: `cp .env.example .env`). Set `GOOGLE_API_KEY` from https://aistudio.google.com/apikey and `GEMINI_MODEL` to an available Gemini model (default `gemini-flash-latest`). Never commit `.env`.
3. `npm start` (or `npm run dev` for watch mode). Server binds to `127.0.0.1:4002` by default. Watch mode restarts the process after edits and loses history.
4. `npm test` and `npm run trace` work even without installing dependencies: Node's built-in test runner and a simulated model are used.
5. Optional: `npm run evidence` starts and restarts a separate local backend, makes 11 real Gemini requests plus validation/clear requests, and saves sanitized synthetic HTTP results to `evidence/live-results.json`. This consumes API quota; verify the response wording manually. Stop other test sessions if necessary. It does not test provider failure live; see docs. Review evidence before committing it.

## API

Base `http://127.0.0.1:4002`. Send JSON with `Content-Type: application/json`.

| Method/path | Body | Success |
| --- | --- | --- |
| POST `/api/tutor/chat` | `{"conversationId":"chat-1","prompt":"Explain closures"}` | 200 `{conversationId,response}`; isolated Map |
| DELETE `/api/tutor/conversations/:id` | none | 204, empty body, even for an unseen valid ID |
| POST `/api/tutor/demo/stateless` | same as chat | 200; no history |
| POST `/api/tutor/demo/array` | same as chat | 200; intentionally shared history (synthetic demo only) |
| GET `/health` | none | 200 `{status:"ok"}` (server readiness, not provider readiness) |

IDs: 1–100 ASCII letters, digits, hyphens, underscores. Prompts: nonblank strings, max 4000 characters, original content preserved. Invalid inputs/malformed or oversized JSON -> 400. Model failures/empty text -> 502. Unknown paths -> 404. Extra safety: concurrent turns or clear while a turn is running on the same history -> 409; retry once the turn finishes. Unexpected errors -> 500. All errors return `{error: string}`.

Example PowerShell:

```powershell
$base = 'http://127.0.0.1:4002/api/tutor'
Invoke-RestMethod -Method Post -Uri "$base/chat" -ContentType 'application/json' -Body (@{conversationId='A';prompt='My preferred language is JavaScript.'} | ConvertTo-Json)
Invoke-RestMethod -Method Post -Uri "$base/chat" -ContentType 'application/json' -Body (@{conversationId='A';prompt='Which language did I prefer?'} | ConvertTo-Json)
Invoke-RestMethod -Method Delete -Uri "$base/conversations/A"
```

## What to inspect

- `src/services/memory.js`: stateless, Array and Map implementations.
- `src/services/tutor.js`: assemble messages, invoke, then commit the pair; concurrency guard.
- `src/services/ai.js`: translate role names to LangChain tuples and extract useful text.
- `src/controllers/tutor.js`: validate before service calls.
- `src/routes/tutor.js`: separate route modes, one singleton history store per mode per app.
- `docs/CODE_WALKTHROUGH.md`: explanation, dry run, viva and modification tasks.
- `docs/ACCEPTANCE_TESTS.md`: Postman test steps and evidence checklist.
- `evidence/unit-test-results.txt`: actual dependency-free test run.
- `evidence/model-input-trace.txt`: actual messages sent to a simulated model in all three stages; NOT Gemini responses.

## Limits and decisions

Array leaks across IDs intentionally, and is not production code. Map is per process, resets on restart, is not shared across workers and grows without bound. IDs partition history but anybody who knows a valid ID can access or clear it; do not deploy publicly. A per-history busy Set rejects concurrent requests rather than queueing them; it is local only, not a distributed lock. If the client disconnects after provider success, the turn may still be saved; retrying can duplicate a turn. All history is sent every time; context length, RAM, cost and latency grow. No truncation, summarization, RAG, or memory library. No credentials or live content logged. Live Gemini output can be incorrect, even with correct context.

Verification: 14 dependency-free unit tests passed; separate Node processes demonstrated RAM loss. npm registry DNS unavailable in the authoring environment, so dependencies were not installed, Express HTTP integration and live Gemini behaviour were not verified here. No lockfile was generated; `npm install` locally creates one. The provided live script is a verification aid, not completed evidence.
