# Assignment 02 — AI Interview Preparation Workspace

A local MERN application for placement practice. Create a role/level/topics profile, generate a saved question set, evaluate an answer with Gemini, and revisit feedback. Includes the optional conceptual/coding rubric selector. No chatbot memory, authentication, RAG, agents, or real student data.

## 1. Setup (Windows PowerShell / VS Code)

Requirements: Node.js 22 LTS (or Node >=20.19), npm, running local MongoDB Community Server, and your own Google AI Studio API key. Use a new synthetic-data database. A free-tier model may have limits; verify availability and billing in your account.

Extract this ZIP, open the `02-ai-interview-preparation` directory in VS Code, and run:

```powershell
npm install
Copy-Item server/.env.example server/.env
```

On Linux/macOS use `cp server/.env.example server/.env` instead. Open `server/.env`, add your API key, and leave the MongoDB URI as shown if running locally. `GEMINI_MODEL` is configurable; the sample uses `gemini-flash-latest`. If your class specifies another supported Gemini model ID, use that. Keep the API key out of React, Git and screenshots. Start MongoDB via Windows Services, or use your existing local MongoDB installation. Optionally seed the two synthetic profiles:

```sh
npm run seed
```

Run two terminals from the project root:

```sh
# Terminal 1
npm run dev:server
# Terminal 2
npm run dev:client
```

Open the Vite URL (normally http://127.0.0.1:5173). Express binds to 127.0.0.1:4000; Vite proxies `/api` to it. If you change `PORT`, update `client/vite.config.js` too. This is intentionally local-only, not a public deployment. A missing key lets the profile features work; AI requests return 502.

## 2. Use the app

1. Create a Frontend Developer / Intermediate profile with JavaScript, React, browser APIs.
2. Select the profile and generate 5 questions. They are saved and shown as plain text. You may select a saved set or click a question to copy it into the answer form.
3. Write your own answer, choose conceptual or coding rubric, and evaluate it.
4. Visit Feedback history. Refresh, select the same profile and reopen history; feedback is read from MongoDB. Practice sets are also reloaded.

## 3. API contracts

All bodies are JSON; errors are `{ "error": "message" }`. All paths start with `/api`. IDs are MongoDB ObjectId strings (24 hexadecimal characters).

| Method / route | Body | Success |
|---|---|---|
| POST /profiles | `{role, experienceLevel, topics}` | 201 profile document |
| GET /profiles | — | 200 profile array |
| POST /practice/generate | `{profileId, questionCount}` | 201 saved PracticeSet |
| POST /practice/review | `{profileId, question, answer, rubric?}` | 201 saved AnswerReview |
| GET /profiles/:id/reviews | — | 200 reviews for that profile, newest first |
| GET /profiles/:id/practice | — | 200 practice sets for that profile, newest first (extra endpoint) |

Profile document includes `_id`, role, experienceLevel, topics, createdAt, updatedAt. PracticeSet includes `_id`, profileId, questionsText, createdAt. AnswerReview includes `_id`, profileId, question, answer, rubric, feedback, createdAt. Mongoose may include `__v`. Experience levels: Beginner/Intermediate/Advanced. Topics: 1–20 nonblank strings (100 characters each); role max 120 characters. Count must be a JSON number, integer 1–10. Question max 2000; answer max 12000. Rubric defaults to conceptual and also accepts coding. Blank strings are rejected. Extra request fields are ignored, not trusted.

| Status | Meaning |
|---|---|
| 400 | Invalid body, fields, count, ID format or rubric |
| 404 | Well-formed ID but no saved profile; unknown route |
| 502 | Provider failure, empty response, invalid generated question format/count or duplicates |
| 500 | Unexpected/database operation failure (sanitized) |

Example request (PowerShell, replace ID with actual created profile ID):

```powershell
$profile = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:4000/api/profiles -ContentType 'application/json' -Body (@{role='Frontend Developer';experienceLevel='Intermediate';topics=@('JavaScript','React','browser APIs')} | ConvertTo-Json)
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:4000/api/practice/generate -ContentType 'application/json' -Body (@{profileId=$profile._id;questionCount=5} | ConvertTo-Json)
```

## 4. Architecture and responsibility

`React → Vite proxy → Express route → controller → input validation → Mongoose profile lookup → practice service → separate system prompt + JSON context → reusable LangChain adapter → Gemini → text validation → Mongoose create → HTTP 201 → React`.

JavaScript enforces input types, limits, existence, exact numbered question count, nonempty model output and save-after-success. MongoDB stores the profile, practice sets and reviews using ObjectId references. The model writes questions and assesses answers; relevance, difficulty and factual correctness are semantic judgments and need human verification. Prompts reduce injection risk but do not guarantee immunity. Neither a DB record nor a candidate answer is given the system-message role. There is no model memory: prior reviews are not added to future model invocations. React escapes strings by default, and raw HTML rendering is not used.

## 5. Tests and submission evidence

```sh
npm test
npm run build
npm run evidence
```

`npm test` uses Node's built-in runner and dependency injection; it runs without installed packages or real MongoDB/Gemini. `npm run build` requires installation. `npm run evidence` requires the running backend, the same MongoDB connection, and a working Gemini key. It creates synthetic profiles and uses six live model calls; repeated runs create additional documents and may consume quota. It captures actual HTTP JSON and checks saved records directly with Mongoose. It writes `evidence/live-results.json`; inspect it for secrets and private data before submitting (it is ignored by Git by default; explicitly include the sanitized file in the submission). It checks statuses/counts/writes, not semantic quality. See `docs/ACCEPTANCE_TESTS.md` for manual grading, simulated and real provider failure, and refresh screenshots. See `docs/CODE_WALKTHROUGH.md` for your viva preparation.

**Verification status at delivery:** 12/12 isolated automated tests passed; all server JavaScript files passed `node --check`; six client JS/JSX files passed TypeScript syntax/transpile checks (not a Vite production build). Test output is in `evidence/unit-test-results.txt`. npm registry access was unavailable in the build environment, so dependency installation, production build, browser test, real MongoDB and live Gemini calls were not verified here. No lockfile was generated; `npm install` on your machine will create one. No live outputs or screenshots have been fabricated. Complete live verification before submitting.

## 6. File map

- `server/src/config`: MongoDB connection, Gemini model configuration.
- `server/src/models`: three Mongoose schemas.
- `server/src/prompts`: two distinct system prompts and dynamic JSON context builders.
- `server/src/services`: model adapter and output validation / practice orchestration.
- `server/src/controllers`: input checks, saved profile lookup, DB reads/writes, HTTP response.
- `server/src/routes`: endpoint declarations.
- `server/src/utils`: deterministic input checks and error handling.
- `client/src`: profile, practice and history pages, shared API helper and styling.
- `server/test`: isolated executable tests; `server/scripts`: seed and live evidence script.

References: [LangChain Gemini integration](https://reference.langchain.com/javascript/langchain-google-genai), [Google Gemini model documentation](https://ai.google.dev/gemini-api/docs/models), [MongoDB Community installation](https://www.mongodb.com/docs/manual/administration/install-community/).
