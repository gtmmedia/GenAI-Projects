# What the model does vs. what JavaScript and MongoDB enforce

A prompt is a *request*. Code and the database are *rules*. Every hard requirement of this assignment is a rule, not a request.

## The model's only job

Write the **wording** of a day-by-day plan: what to study each day, how to split the time between learning, practice and revision. That is the only thing in the application that Gemini decides.

## Everything else

| Requirement | Enforced by | Where | Proven by |
| --- | --- | --- | --- |
| Goal details (topics, hours, deadline) come from MongoDB, never from the client | JavaScript + MongoDB | `planService.preview` reads the goal by id; the request body is only `{ goalId }` | test: client-sent hours / deadline / topics are ignored |
| Number of days (inclusive UTC calendar days) and total hours | JavaScript | `utils/studyDays.js` | unit tests: today+4 -> 5 days / 7.5 h, deadline today -> 1 day, month, leap-day and timezone cases |
| Reject past deadlines and plans over 30 days, **before** any model call | JavaScript | `computeSchedule` throws 400 first | tests: model call count is 0 |
| The plan respects the time budget | **Partly the model** (asked in the prompt). Code supplies the numbers and checks the day headings | `prompts/goalPrompt.js`, `utils/planStructure.js` | warning test. See "Why a prompt cannot enforce a hard rule" below |
| Preview and regenerate never save | JavaScript | `planService.preview` has no write; only `confirm` writes | test: 4 previews, 0 documents in real MongoDB |
| Confirm does not call the model | JavaScript | `planService.confirm` never touches the planner | test: model call count unchanged |
| Stale preview detection (409) | MongoDB `updatedAt` + JavaScript | `goal.updatedAt` is the version; compared on confirm | tests: edit via API, edit straight in the DB, 1 ms off |
| Revalidate the goal and date on confirm | JavaScript | `confirm` re-runs `computeSchedule` with the current clock | test: deadline passes between preview and confirm |
| Reject blank text and text over 50,000 characters | JavaScript **and** the Mongoose model | `validateConfirmBody` + `maxlength` on `StudyPlan` | tests for both layers |
| Saved plan has `source: "ai"` and the right `goalId` | JavaScript | set by the server; client values ignored | test: client sends `source: "manual"`, still `"ai"` |
| No duplicate plans from a double click | **MongoDB** unique index + JavaScript | `idempotencyKey` (hash of goal + version + text) | test with a barrier that forces 5 simultaneous inserts: exactly 1 document |
| HTTP 400 / 404 / 409 / 502 / 500 | JavaScript | `AppError` + `middleware/errorHandler.js` | one test per code |
| API keys and DB address | Environment variables | `config/env.js`, `.env.example` | server refuses to start without them |

## Why a prompt cannot enforce a hard rule

The prompt tells the model "write exactly 5 days and do not exceed 1.5 hours per day". Most of the time it will. But a model produces text by predicting likely words: it has no mechanism that *guarantees* it counts days correctly, adds minutes correctly, or follows an instruction when a long conversation, an odd topic name or a prompt-injection attempt pulls the other way. A rule enforced only by a prompt is a rule that is *usually* followed.

That is why the design splits the work:

1. **JavaScript decides the facts** (5 days, 7.5 hours, the dates) and writes them into the prompt as given, so the model never has to calculate anything.
2. **JavaScript refuses the impossible** (past deadline, > 30 days) before the model is ever called.
3. **JavaScript checks what it can** in the answer (the day headings) and shows a warning instead of silently trusting the text.
4. **The student stays in the loop**: the plan is an editable draft that is saved only on an explicit click. The saved text is *student-approved*, not independently verified model output.

Total time per day is not verified by code, because free-form text has no reliable way to read "30 min" and "an hour" out of every possible phrasing. That is a real limit, and it is why the brief says to check allocations manually.
