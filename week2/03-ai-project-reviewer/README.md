# Assignment 03 — AI Project Submission Review Dashboard

Standalone MERN mini-app for Week 2. Save an instructor rubric and a synthetic submission, generate a Gemini draft, then explicitly edit/approve it. Multiple drafts may coexist. The original AI text never changes on approval.

## Run locally (Windows / macOS / Linux)

Prerequisites: Node 20.19+ (Node 22 recommended), npm, a Gemini API key, and MongoDB configured as a replica set. **A standalone MongoDB instance is not sufficient** because approval uses a multi-document transaction. Keep everything local and synthetic. There is no authentication; do not deploy publicly.

1. Open this folder (the one containing `package.json`) in VS Code. Run `npm install`.
2. In PowerShell: `Copy-Item server/.env.example server/.env` (macOS/Linux: `cp server/.env.example server/.env`). Set `GOOGLE_API_KEY` from https://aistudio.google.com/apikey. Keep it out of Git. The default model `gemini-flash-latest` is configurable; use a compatible model available to your key / taught in class.
3. Start MongoDB using either option below.
4. Optional: `npm run seed` to add a rubric and three synthetic submissions (no AI reviews fabricated).
5. In terminal 1: `npm run dev:server`. In terminal 2: `npm run dev:client`. Open http://localhost:5173 (or the URL printed by Vite). Backend: http://127.0.0.1:4001. Stop Assignment 02's frontend or use the port Vite prints.
6. `npm test` runs the dependency-free unit tests; `npm run build` builds the client after installation. While the server is running, run `npm run evidence` for real HTTP/Gemini/MongoDB evidence. Review semantic quality manually; see `docs/ACCEPTANCE_TESTS.md`.

### MongoDB option A — Docker (recommended)

With Docker Desktop running: `docker compose up -d --wait`. The included Compose file starts MongoDB on local port 27018 and initializes single-node replica set rs0. The example URI matches it. `docker compose ps` shows health. To stop without deleting data: `docker compose down`. Do not use `down -v` if you want to preserve coursework.

### MongoDB option B — installed MongoDB Community Server

Use a fresh data directory, not the one belonging to your existing MongoDB service. PowerShell:

```powershell
New-Item -ItemType Directory -Force "$HOME/mongo-review-data"
mongod --dbpath "$HOME/mongo-review-data" --replSet rs0 --bind_ip 127.0.0.1 --port 27018
```

Keep that terminal open. In a second terminal, initialize once:

```powershell
mongosh --port 27018 --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"127.0.0.1:27018"}]})'
```

If shell quoting fails, enter `mongosh --port 27018` and paste `rs.initiate({_id:"rs0",members:[{_id:0,host:"127.0.0.1:27018"}]})` interactively. Wait for a primary (`db.hello().isWritablePrimary` should return true). On macOS/Linux use `mkdir -p ~/mongo-review-data` and the same mongod command. If already initialized, do not initiate again. The server initializes collections and indexes on startup. An existing replica set or Atlas cluster also works if you configure its URI; prefer local synthetic data.

## Usage

Create rubric → Use mock rubric → save. Add submission → Use sample → save. Select it on dashboard → Generate AI draft. Read original feedback, edit the final feedback box, tick the evidence confirmation, click Approve final feedback. Refresh and compare both texts. Generate another draft to see the bonus behavior. No action releases feedback externally; approval is the local release state.

## API contract

All bodies JSON. IDs are 24 hex characters. Successful create returns the saved document; lists return arrays. Errors return `{ "error": "message" }`.

| Method | Endpoint | Body / behavior | Success |
|---|---|---|---|
| POST | `/api/rubrics` | `{title, criteria:[{name,description}], assignmentInstructions}` | 201 |
| GET | `/api/rubrics` | Extra endpoint for UI selection | 200 |
| POST | `/api/submissions` | `{rubricId,projectName,summary,codeExcerpt?}`; status forced pending | 201 |
| GET | `/api/submissions` | Saved submissions newest first | 200 |
| POST | `/api/submissions/:id/reviews` | No body required; loads stored submission and rubric | 201 |
| GET | `/api/submissions/:id/reviews` | All drafts and approvals, newest first | 200 |
| PATCH | `/api/reviews/:id/approve` | `{finalFeedback}`; only a draft can transition | 200 |

400 invalid ID/body/criteria/length; 404 valid but missing references; 409 already-approved review; 502 provider failure/empty or oversized output; 500 unexpected database/server error. No AI call before relevant ID/reference validation. All lengths measured in JS string units: title/project name/criterion name 120, criterion description 1,000, instructions 6,000, summary 8,000, code 16,000, feedback 20,000. 1–12 distinct criteria. Empty code allowed; summary required. Status fields cannot be set by client creation requests.

## Data and state

Rubric 1:N Submission 1:N Review. Mongoose refs store IDs, not enforced foreign keys; controllers check referenced records. Submission pending until at least one review approved; stays reviewed if later drafts are generated. Review draft → approved once. Original `draftFeedback` is immutable; `finalFeedback` is separate and set only on approval. `approvedAt` and Mongoose timestamps record lifecycle. Multiple approvals of different draft IDs are permitted; repeat approval of the same ID is forbidden. Approval is a transaction with a conditional status filter, protecting against concurrent repeated approvals and partial writes. No deletion/edit API is provided for rubric or submission evidence.

## Architecture and boundaries

React → Express routes → controllers → Mongoose or review service → prompt module → reusable LangChain adapter → Gemini. The adapter uses `ChatGoogleGenerativeAI` from `@langchain/google-genai`, as in Assignment 02. Each invocation includes the stored rubric in the system message and student evidence in a separate human message. No tools, code execution, repository browsing, model memory, RAG, grades, or autonomous approval. The model drafts criterion-by-criterion observations; JavaScript enforces request validity, references, nonempty output, state transitions, transactions, and error handling. Semantic accuracy cannot be guaranteed by prompt separation; the instructor must check unsupported claims and injection attempts before approving. This is a local prototype, not a secure multi-user application. No secrets or real student data in inputs.

## Submission evidence and verification status

`evidence/unit-test-results.txt` contains actual output from 15 passing tests with injected in-memory dependencies. `npm run evidence` generates `evidence/live-results.json` with actual responses and direct DB assertions, including an explicitly simulated provider error against a real database. It does not prove semantic quality or browser behavior; inspect outputs and take screenshots following the acceptance guide. The live file is gitignored by default; inspect it and explicitly include a sanitized copy in your coursework if appropriate. The development environment had no npm registry access, local mongod or Gemini API key. Full npm install, Vite production build, real database transactions, Gemini responses and UI testing have not been verified here. Do not present the unit test output as live integration evidence.

## Learning files

- `docs/CODE_WALKTHROUGH.md` — architecture, code trace, viva and independent modifications.
- `docs/ACCEPTANCE_TESTS.md` — checklist for genuine live evidence.
- `server/test/workspace.test.js` — dependency injection and deterministic tests.
- `server/scripts/live-evidence.js` — integration evidence runner.

References: https://mongoosejs.com/docs/8.x/docs/transactions.html and https://reference.langchain.com/javascript/langchain-google-genai/ChatGoogleGenerativeAI
