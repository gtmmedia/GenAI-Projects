# Week 3 / 03 — Persistent AI Conversation History

Standalone continuation of Week 3 Assignment 02. The earlier ZIPs are independent milestones. This version replaces the Map with two MongoDB collections and restores saved conversations in the React sidebar. No RAG, embeddings, memory abstraction, or browser storage.

## Run locally (Node 20+, MongoDB Community or an existing local MongoDB instance)

1. Extract the archive and open its root in VS Code. Run `npm install`.
2. Windows PowerShell: `Copy-Item .env.example .env` (macOS/Linux: `cp .env.example .env`). Set `GOOGLE_API_KEY` from Google AI Studio and `MONGODB_URI` to a local synthetic-only database. The default is `mongodb://127.0.0.1:27017/week3_persistent_tutor`. `GEMINI_MODEL` is configurable. The inherited Gemini integration is `@langchain/google-genai`.
3. Start MongoDB (e.g. Windows Services > MongoDB Server > Start). A standalone server is enough; no replica set is required. Alternative, if Docker is installed: `docker run --name week3-mongo -p 127.0.0.1:27017:27017 -v week3-mongo-data:/data/db -d mongo:8` (only if port 27017 is free). For an existing container use `docker start week3-mongo`.
4. Terminal 1: `npm run dev:server` (port 4003). Terminal 2: `npm run dev:client` (port 5173). Open http://127.0.0.1:5173. Vite proxies `/api` to the server. Stop Assignment 02 frontend first to avoid a port clash.
5. `npm test` and `npm run trace` work without external dependencies. `npm run build` verifies the Vite build after installing dependencies. `npm run evidence` uses real HTTP + MongoDB and simulated model, including an actual backend process restart. `npm run evidence:live` uses real Gemini instead (5 calls if all normal requests succeed; quota applies). The evidence script uses distinct synthetic IDs, saves their database records and does not delete them. Use a synthetic-only DB. Check semantic accuracy manually.
6. For testing the UI without a key, run `npm run dev:mock` instead of the backend (still needs real MongoDB). The exact prompt `simulate-provider-error` returns a simulated 502. Mock replies are labeled. Never mix mock test data with real conversations.

## API contracts

All routes bind to loopback; no public deployment. JSON input/output. IDs are case-sensitive strings of 1–100 ASCII letters, digits, underscores or hyphens. Prompt nonblank, maximum 4000 characters, preserved exactly.

| Method | Path | Request | Success |
|---|---|---|---|
| POST | `/api/tutor/chat` | `{ "conversationId":"chat-a", "prompt":"Explain closures" }` | 200 `{ "conversationId":"chat-a", "response":"..." }` |
| GET | `/api/conversations` | none | 200 array of `{id,title,updatedAt}` sorted updatedAt descending, ID ascending for ties |
| GET | `/api/conversations/:id/messages` | none | 200 `{conversationId,messages:[{role,content}]}` sorted createdAt then _id ascending |
| GET | `/health` | none | 200 process liveness only; not a DB health probe |

Errors: 400 invalid ID, prompt or JSON; 404 unknown ID for retrieval (POST creates on first successful turn); 409 same-ID request in progress; 502 provider error or empty output; 500 database/unexpected error. Response `{ "error": "safe message" }`. Startup failure before server listens is different from runtime HTTP 500. Earlier Array/Map demo routes and delete are not exposed in this milestone; use earlier ZIPs to evaluate them.

## Data model and flow

`Conversation` uses string `_id` (external UUID or valid synthetic ID), title and timestamps. `Message` uses default ObjectId `_id`, string `conversationId` with `ref: 'Conversation'`, role enum, content and timestamps. `ref` does not enforce a foreign key. Compound index `{conversationId:1,createdAt:1,_id:1}` supports filtered chronological reads; a separate list index sorts updatedAt and _id.

1. Validate input; retrieve only the requested history via `find`, `sort`, `select`, `lean` and map to role/content.
2. Assemble `[system, ...history, current user]`. The new question is appended to model input exactly once per request (a prior identical question may legitimately be present). System prompt is not stored as conversation history.
3. Invoke Gemini through the existing LangChain adapter. The model receives `system`, `human`, `ai` tuples. No memory is supplied automatically by LangChain or the provider.
4. Only after a nonempty response, `updateOne` with `$setOnInsert: {title: prompt.slice(0,100)}` and `upsert:true` creates the metadata if absent and keeps the original title. Mongoose timestamps manage createdAt/updatedAt.
5. `insertMany` writes user then assistant. Await both operations before HTTP 200. No transaction: metadata, timestamp or a partial pair can remain after a write failure. A 500 does not imply rollback. A failed provider call never reaches the writes.
6. The React startup effect lists conversations, loads the newest one and fetches a saved transcript when selected. New Chat creates a UUID and empty local record. Unsaved empty chats disappear on refresh. Switching/sending is blocked during fetch or generation; the send handler still captures the ID. GET routes never invoke Gemini.

## What is verified here?

- `evidence/unit-test-results.txt`: 25 passing dependency-free tests using Mongoose-shaped doubles and a simulated provider, plus frontend reducer and HTTP-helper tests. No real DB/HTTP/browser claims.
- `evidence/model-input-trace.txt`: actual output from `npm run trace`, with simulated DB and provider; shows exact model tuples and synthetic records. The trace recreates a service instance, not a real backend process or DB restart.
- `evidence/syntax-checks.txt`: JS syntax and JSX transpilation checks. Not a production build.
- npm registry DNS was unavailable, and neither MongoDB nor Gemini credentials were present. Full install/build, real MongoDB, actual Express integration and browser interaction are unverified here. Run the scripts above locally to generate genuine evidence. No fabricated screenshots.
- `docs/ACCEPTANCE_TESTS.md` includes manual browser, Postman and failure tests. `docs/CODE_WALKTHROUGH.md` includes learning and viva tasks.

## Limitations / decisions

Single-user local classroom app: IDs partition history but do not authorize ownership; no authentication. A local Set guards concurrent same-ID requests through read, inference and write in one Node process; different IDs can proceed. Multiple backend processes or tabs can still interleave turns or display stale state; no distributed lock, idempotency, or retry reconciliation. If HTTP is lost after writes, retry may duplicate a turn. Reload to reconcile saved history; partial failure recovery needs inspection. A metadata-only conversation may appear in the list after a failed message write. No atomicity is claimed. Timestamp ties use ObjectId ordering (deterministic, not a global causality guarantee). History is unbounded, so memory, token cost and model context limits grow. Model output is plain text, not executed. The model may hallucinate. No logging of credentials or private conversations. No browser persistence. New Chat does not write until a successful generation. No delete endpoint in this milestone, because deleting durable history is outside the contract.
