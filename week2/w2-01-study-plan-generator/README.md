# Week 2 - Assignment 01: Personalized AI Study Plan Generator

A StudyPilot extension. A student picks a saved study goal, **previews** an AI-written day-by-day plan, edits it if they like, and **saves it only when satisfied**. Previewing and regenerating never write to the database. If the goal changes after a preview, saving is refused and a new preview is required.

```
React (client/)  --/api-->  Express (server/)  --->  MongoDB  (goals, saved plans)
                                   |
                                   +--->  Gemini via LangChain  (plan TEXT only)
```

## Read this first: what I assumed about your StudyPilot

I could not see your StudyPilot repository, so I **reconstructed a minimal baseline** with the architecture the brief describes. The extension is built on top of it. To move this into your real project, map these pieces:

| In this project | Assumed to match your StudyPilot |
| --- | --- |
| `models/StudyGoal.js`: `title, topics[], deadline, hoursPerDay, proficiency` + timestamps | your existing `StudyGoal` (field names may differ) |
| `models/StudyPlan.js`: `goalId, generatedPlan (max 50,000), source: "ai"/"manual"` + timestamps | your existing `StudyPlan`. **One field is new:** optional `idempotencyKey` (unique, sparse) for the bonus |
| `config/model.js`: one `ChatGoogle` instance, `llm.invoke` | the model already used in class |
| `prompts/goalPrompt.js` + `services/plannerService.js` | your `GoalPrompt` and planner service. **Key change:** the service now only *generates text*; it no longer saves |
| `services/planService.js` | **new**: the preview/confirm workflow (this is where generation and persistence were pulled apart) |
| `pages/PlansPage.jsx` | your Plans page |
| `services/goalService.js`, goal routes | existing goal CRUD, included only so the app runs end to end |

Copy over: `utils/studyDays.js`, `utils/planStructure.js`, `validators/planValidators.js`, `services/planService.js`, the two plan routes/controller, and the client `state/planReducer.js` + `components/PlanPreview.jsx`.

## Setup

Requirements: **Node.js 22.12 or newer** (the client toolchain, Vite 8 and Vitest 5, needs it; I tested on 22) and a **MongoDB** you can reach locally, for example `mongod`, or `docker run -p 27017:27017 mongo`.

```bash
npm run install:all                 # installs server/ and client/
cp server/.env.example server/.env  # then fill in the values (see below)
```

`server/.env`:

| Variable | Meaning |
| --- | --- |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | your Gemini key and model id (never commit them) |
| `MONGODB_URI` | for example `mongodb://127.0.0.1:27017/studypilot` |
| `PORT` | default 5000 |
| `CLIENT_ORIGIN` | default `http://localhost:5173` |
| `MONGODB_URI_TEST` | server for the tests, default `mongodb://127.0.0.1:27017` |

## Run

Three terminals:

```bash
npm run seed            # 1. creates the synthetic goal: React, Hooks/Routing/Redux, deadline today+4, 1.5 h/day, Beginner
npm run start:server    # 2. API on http://localhost:5000
npm run start:client    # 3. UI on http://localhost:5173
```

**No Gemini key yet?** `npm run start:offline` (instead of `start:server`) runs the same API with a canned planner so you can try the UI and the whole preview/confirm flow. Its text is clearly marked as *not* written by an AI. It is for exploring only, so use the real server for your submission evidence.

## API

All bodies are JSON. Errors look like `{ "error": "...", "details": ["..."] }`.

### `POST /api/plans/preview` (never writes)
Request: `{ "goalId": "<24-hex id>" }`. Hours and deadline are read from MongoDB; anything else in the body is ignored.

200: `{ goalId, days, availableHours, goalVersion, generatedPlan }`
- `goalVersion` is the goal's `updatedAt` as an ISO string.
- A `warnings` array is added **only** when the plan does not have a heading for every scheduled day. The preview is still returned so the student can decide.

### `POST /api/plans/confirm` (the only write; never calls the model)
Request: `{ goalId, goalVersion, generatedPlan }`. The text is the draft the student approved (possibly edited).

201: the saved StudyPlan: `{ _id, goalId, generatedPlan, source: "ai", createdAt, updatedAt }`.
**200** (bonus): the same body when this exact approved draft was already saved, so a double click never creates a second plan.

### Status codes

| Code | When |
| --- | --- |
| 400 | malformed JSON / body, invalid id, blank or > 50,000-character text, bad `goalVersion`, **past deadline, plan over 30 days** (checked before any model call) |
| 404 | goal does not exist |
| 409 | the goal was edited after the preview (`goalVersion` no longer matches) |
| 502 | model failed or returned empty text |
| 500 | database error |
| 429 / other | not used here |

### Supporting endpoints
`GET /api/goals`, `GET /api/goals/:id`, `POST /api/goals`, `PATCH /api/goals/:id` (partial edit; bumps `updatedAt` only when something changed), `GET /api/plans?goalId=`.

## Design decisions worth knowing

- **Two steps, one write.** `preview` has no database write anywhere in its code path; only `confirm` creates a document. That is what makes "regenerate" safe.
- **Version = `updatedAt`.** It changes on every real edit and not on a no-op save, which is exactly when a preview becomes wrong. Compared as an instant, exactly.
- **Order of checks on confirm:** 400 input, 404 goal, 409 stale, then 400 date rules. A stale preview is reported as stale first, since a new preview is the fix.
- **UTC calendar days.** The time of day is ignored and both ends count: deadline 4 days ahead = 5 days; deadline today = 1 day. The student's own timezone is not used.
- **Idempotency (bonus).** `idempotencyKey = sha256(goalId + goalVersion + text)` with a **unique index**. A repeat returns the existing plan (200). Two truly simultaneous requests are settled by the database: one insert wins, the others hit a duplicate-key error and return the winner. Different text for the same goal is a different plan.
- **The saved text is a student-approved editable draft.** It is stored exactly as submitted, labelled `source: "ai"` as the brief requires, and is **not** claimed to be verified model output.
- **UI:** a pure reducer drives the workflow. Switching goals resets everything, late responses for a previous goal are ignored, buttons are disabled while a request runs, and editing the goal marks the preview stale at once. The server remains the real guard.

## Testing

```bash
npm test                      # server (114 tests, needs MongoDB) + client (45 tests)
npm --prefix server run test:unit   # server unit tests only: no database needed (49)
npm run build                 # production build of the client
```

- **Server integration tests use a real MongoDB** (a throwaway database per test file, dropped afterwards). Only the AI model is faked, so tests can count model calls.
- **Client tests** drive the page the way a student would (click, type, edit) with a fake API.
- I also broke the code on purpose in about 25 ways (removing the 30-day cap, making preview save, dropping the unique index, and so on) and confirmed the tests fail each time.
- **Not tested here: real Gemini output.** The tests prove the plumbing and the rules, not that the plan text is good. Check that manually (see below).

## Evidence for your submission

```bash
npm run seed && npm run evidence      # with the real server running
```

It prints the number of StudyPlan documents in MongoDB **before and after** each step, ending with the saved document read straight from the database:

```
StudyPlan documents BEFORE                     0
POST /preview -> HTTP                          200  (days=5, availableHours=7.5)
StudyPlan documents after preview              0   <- must be unchanged
POST /preview again (regenerate) -> HTTP       200
StudyPlan documents after regenerate           0   <- must be unchanged
POST /confirm -> HTTP                          201  (201 = created)
StudyPlan documents after confirm              1   <- exactly one more
POST /confirm AGAIN (double click) -> HTTP     200  (200 = already saved)
StudyPlan documents after duplicate            1   <- still the same
```

The server terminal also logs model failures. Check the generated plan by eye: does each day stay within 1.5 hours, include practice, and end with revision? (This is the part a prompt cannot guarantee. See `WHO-DOES-WHAT.md`.)

## Acceptance checklist

| Scenario | Expected | Result (fill in) |
| --- | --- | --- |
| Goal 4 days ahead, 1.5 h/day | 5 days; 7.5 h | |
| Deadline today | one-day plan | |
| Past deadline / over 30 days | 400, no model call | |
| Preview and regenerate | no new StudyPlan | |
| Confirm a preview | one saved plan, correct goalId | |
| Goal edited after preview | 409; new preview needed | |
| Invalid id / unknown id | 400 / 404 | |
| Empty model answer | 502; nothing saved | |
| Bonus: double confirm | one plan only | |

> No real secrets, public deployment or real student data. The seed goal is synthetic.
