# Understand before submitting

## 1. Core concepts

A rubric is instructor-defined assessment criteria. A submission is a claim plus optionally visible code. A review is an AI draft plus (later) human-approved feedback. The model can reason about visible syntax but cannot establish actual runtime success. Storing an AI response does not approve it.

## 2. Read in this order

1. `server/src/models/` — three schemas, IDs, enums, validation and timestamps. References don't enforce existence; controllers do.
2. `utils/validation.js` — reject wrong types, whitespace-only required fields, invalid ObjectIds, excessive lengths, duplicate criterion names. Construct explicit objects instead of spreading raw input. `codeExcerpt` may be missing or empty because absence is evidence.
3. `controllers/rubricController.js` and `submissionController.js` — deterministic CRUD, reference lookup before creation, server-owned status.
4. `prompts/reviewer.js` — trusted instructor rubric in system message and untrusted evidence JSON in human message. Distinguish summary claims from excerpt observations. JSON is serialization, not a security barrier.
5. `config/model.js` and `services/aiService.js` — configurable Gemini model and server-only API key; LangChain `invoke` receives system/human messages. Extract useful text, map failures to 502; 45s abort signal, no tools. `reviewService.js` bounds final text length before saving.
6. `controllers/reviewController.js` — trace generate, list and approve below. `routes/api.js` registers routes; `asyncRoute` forwards rejected promises to error middleware.
7. `app.js` composes dependencies; `server.js` connects MongoDB, checks replica set, creates indexes and listens locally. Factories enable tests without paid model calls.
8. `client/src/App.jsx` — state and effects fetch records, selection triggers history fetch; abort signals prevent stale response on selection changes. `api.js` handles HTTP; forms send JSON; ReviewCard edits local state and requires explicit confirmation before calling PATCH. React renders evidence as text, not raw HTML.

## 3. Trace generate

`POST /submissions/:id/reviews` → validate ID → find saved submission → find saved rubric → build messages → invoke model → validate nonempty bounded text → `Review.create` as draft → HTTP 201. The submission remains pending (or reviewed if previously approved). No model output can set status because the controller writes that field explicitly. Failure before create means no review write.

## 4. Trace approve

`PATCH /reviews/:id/approve` validates ID and final text first. Inside a transaction, fetch review and check draft, confirm submission exists, conditionally update review with `{_id,status:'draft'}`, then update submission to reviewed. Both writes commit together; failures abort both. No provider invocation in the transaction (network calls should not be repeated by transaction retries). Concurrent same-ID approval gets a write conflict/retry or fails the conditional state check; one wins, the other returns 409. This needs a replica set. Generating another draft creates a new ID and never overwrites existing review. A different draft may be approved separately; submission status stays reviewed.

## 5. Explain the division of responsibility

JavaScript/database: IDs, data types, bounds, uniqueness within rubric, reference checks, write order, approval, status, persistence, error codes. LLM: criterion observations, missing evidence, actionable suggestions. Human: verify semantic truth and decide what is approved. Prompt injection defenses reduce but do not eliminate model error. A draft may be misleading even if nonempty. No execution evidence means no claim that tests passed.

## 6. Viva questions (try before revealing the answers)

1. Why not store draft and final in one field? — An audit trail needs original text and human edits separately.
2. Why not let Gemini output approved? — The app owns deterministic state and user authorization, not the LLM.
3. Why fetch rubric from DB? — Authoritative saved context; client cannot override it through generation body.
4. What if ID is invalid vs valid but missing? — 400 vs 404.
5. What if provider fails? — 502 and no review creation.
6. Why permit empty code? — Summary-only submissions are a required scenario; label missing evidence.
7. Why use two messages? — Separate developer/instructor rules from untrusted candidate data; imperfect defense.
8. What is a transaction? — A group of DB operations that commit or abort together.
9. Why a replica set? — MongoDB multi-document transactions require a supported deployment, not standalone mongod.
10. Why use a conditional update? — Enforce expected draft state at write time, not just at a prior read.
11. What if update of submission fails after review update? — Transaction rolls back review update too.
12. What if Gemini output is nonempty but false? — It can be saved as a draft; instructor must check it; nonempty is not semantic verification.
13. Why no `dangerouslySetInnerHTML`? — Untrusted code and feedback should display as text, not run as HTML.
14. Does React state persist refresh? — No; history reloads from MongoDB via API.
15. What is dependency injection? — Pass model/DB/transaction functions into controllers or services so tests can isolate logic.
16. What if AI suggests a grade? — Violates prompt policy; flag or edit manually before approval. No grade field or automatic scoring exists.
17. Why no LLM call in approval transaction? — Approval is deterministic and retried DB work should not cause repeated model calls.
18. What happens when a second draft is generated? — New review ID, earlier approved document unchanged, submission remains reviewed.

## 7. Independent tasks

A. Reduce code limit to 4,000 chars in server validation/schema (shared constant), React input and tests; add boundary tests at 4,000 and 4,001. Then restore 16,000 for submission.
B. Add a filter for pending/reviewed submissions to the UI, without modifying DB state. Explain why it is derived state.
C. Add a unit test that a missing rubric prevents invocation; then explain how a live HTTP test differs from the fake model test.
D. Draw the transaction and manually predict the two-document state after every failure point. Then inspect the actual code and correct yourself.

## 8. Source references

Mongoose transaction documentation: https://mongoosejs.com/docs/8.x/docs/transactions.html
LangChain Gemini reference: https://reference.langchain.com/javascript/langchain-google-genai/ChatGoogleGenerativeAI
