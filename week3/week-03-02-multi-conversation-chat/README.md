# Week 3 / 02 — Multi-Conversation AI Chat UI

Independent runnable continuation of `week-03-01-memory-enabled-tutor`. The `src/` and original backend tests are copied unchanged from the prior milestone. New React client, state transitions, API helper and 12 additional tests. Plain JavaScript, React, Vite, Express and LangChain Gemini. No MongoDB, browser storage, RAG or memory library.

## Run locally (Node 22 recommended)

1. Open this directory in VS Code, not its parent. Run `npm install`.
2. PowerShell: `Copy-Item .env.example .env` (macOS/Linux: `cp .env.example .env`). Set `GOOGLE_API_KEY` to your own Google AI Studio key. `GEMINI_MODEL=gemini-flash-latest` is configurable; use the model enabled for your key. Never share `.env`.
3. Terminal 1: `npm run dev:server` (Express at 127.0.0.1:4002 by default).
4. Terminal 2: `npm run dev:client` (Vite at http://127.0.0.1:5173). Open this exact URL. Loopback is a secure browser context for `crypto.randomUUID()`. The Vite proxy forwards `/api` to Express, so the client does not need CORS middleware or a secret. If port 5173 is in use, stop the other Vite server. If changing backend PORT, set it in root `.env` and restart both servers.
5. `npm run build` creates `client/dist/` (optional). For local preview, use `npx vite preview --config client/vite.config.js` while backend is running.

## Test and evidence

- `npm test`: Node's built-in runner; no installed packages needed. 26 tests, including 14 inherited backend tests and 12 new UI/API tests. The actual output from the authoring environment is under `evidence/`.
- `npm run trace`: synthetic data, actual reducer/API helper/controller/memory and simulated provider. In-process request adapter, **not browser or real HTTP**. Prints exact LangChain message tuples and UI/server states. No credentials required.
- `npm run dev:mock`: instead of `dev:server`, after npm install, start a local Express backend with a deliberately simulated model. No key needed. Responses are visibly labeled SIMULATED; 1.5-second delay makes switching testable; type `simulate-provider-error` to trigger HTTP 502. Never present this as actual Gemini evidence.
- `npm run evidence`: after npm install, starts a separate real Express server with a simulated provider on an ephemeral loopback port, sends synthetic HTTP requests, and saves `evidence/http-mock.json` including exact model inputs. Does not require a key. The script checks status and response contract; inspect the model inputs for isolation.
- `npm run evidence:live`: same HTTP scenarios with real Gemini (7 successful requests expected; can consume quota). Saves `evidence/http-live.json`. Verify semantic recall manually; a 200 alone does not guarantee correct recall. Does not deliberately induce a provider failure in live mode.
- Follow `docs/ACCEPTANCE_TESTS.md` for browser Network tab evidence (required for submission). Save sanitized screenshots or request/response JSON in evidence. No fabricated results.

Authoring environment: Node 22 ran 26/26 dependency-free tests successfully, and JS syntax / JSX transpilation checks passed. npm registry DNS resolution failed, so dependency installation, Vite build, real browser interaction, Express integration and Gemini have NOT been verified here. Generated live/mock HTTP evidence files are not included; run locally. No lockfile was fabricated; npm install generates one. Commit it if desired.

## API contracts (unchanged from 01)

`POST /api/tutor/chat` (200)

```json
{"conversationId":"d0a82e66-826c-4d65-9cb4-02d0b3547ca2","prompt":"Explain closures."}
```

Response shape (illustrative, not observed Gemini output):

```json
{"conversationId":"d0a82e66-826c-4d65-9cb4-02d0b3547ca2","response":"..."}
```

IDs: 1–100 ASCII letters, digits, hyphens or underscores. UI creates UUIDs. Prompt: nonempty string, max 4000 characters, sent verbatim. Invalid inputs 400; busy conversation 409; provider failure/empty result 502; unexpected server failure 500. Error shape: `{ "error": "..." }`.

`DELETE /api/tutor/conversations/:id` (204) clears one backend history, 400 invalid ID, 409 in-flight. **UI delete is local only**; this endpoint is still available separately. No history retrieval API in this milestone. `GET /health` checks server readiness. Prior `/api/tutor/demo/stateless` and `/api/tutor/demo/array` remain for synthetic classroom demos only; UI never uses these routes.

## Key design decisions

- `useReducer` lazy initializer creates first UUID; New Chat generates another. React StrictMode may call an initializer twice in development to check purity; only the committed ID is used. No ID is generated during send.
- Chat collection is keyed by ID; each record contains title, messages, draft and error. First successful question determines local title; no model call for titles.
- Capture ID and prompt before awaiting fetch. One global pending request is allowed in UI; switching and New Chat remain enabled. Reply or error is applied to origin ID only. `useRef` prevents rapid duplicate submissions before React rerenders.
- A pending question is displayed separately; only a successful pair is added to the transcript. Failed question remains available for retry. The backend similarly appends only successful pairs. A response lost in transit after a successful server write can still leave the two copies out of sync; no request deduplication or recovery API here.
- Local deletion removes a record and cannot delete the pending origin. Deleting the final chat creates a blank UUID. The old server entry survives until server clear/restart. Refresh loses all local IDs and transcripts but does not restart Node. Server restart loses all backend histories even if browser transcript is visible.
- No auth: UUID is an identifier, not permission. Anyone with an ID and API access can use its history. Local loopback only, synthetic content only. The backend's single-process busy Set rejects same-ID overlapping requests; it is not a distributed lock. History grows without bounds. No browser or database persistence; no guaranteed synchronization across tabs, restarts or network interruptions.
- React renders plain text (including code formatting via CSS whitespace), not unsanitized HTML. No external services besides Gemini.

## Structure

`client/src/App.jsx` — UI and async event handler; `chatState.js` — pure reducer; `api.js` — HTTP and response validation; `styles.css` — layout. `src/services/memory.js` — prior Map; `src/services/tutor.js` — context assembly and successful turns; `src/services/ai.js` — LangChain adapter. `test/`, `scripts/`, `docs/`, `evidence/` contain verification and learning material. See `docs/CODE_WALKTHROUGH.md` before the viva.
