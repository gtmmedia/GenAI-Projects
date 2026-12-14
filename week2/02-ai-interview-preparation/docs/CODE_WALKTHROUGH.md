# Learn the code — not just the submission

## 1. Mental model

React holds temporary screen state. Express handles HTTP. Mongoose maps JavaScript objects to MongoDB documents. LangChain wraps the Gemini provider. Gemini produces language, not database writes or HTTP status codes. Imagine the model as a specialist consulted by your application, not the application's boss.

## 2. Read files in this order

| File | What to understand |
|---|---|
| `server/src/server.js` | ES modules, dotenv, top-level await, connect before listen |
| `server/src/app.js` | Express app factory, JSON middleware, routes, final error middleware, dependency injection |
| `server/src/models/*.js` | Schema vs model vs document; required fields, enum, timestamps, ObjectId refs |
| `server/src/utils/validation.js` | Why validate before any model call; strict numeric input, string trim, whitelist |
| `server/src/routes/api.js` | HTTP method + path map to async handlers |
| `server/src/controllers/profileController.js` | Create/find/list; why `requireProfile` is shared; scoped history |
| `server/src/controllers/practiceController.js` | Validate → look up → invoke → save → respond |
| `server/src/prompts/*.js` | System instructions vs JSON human data, distinct evaluation goals |
| `server/src/config/model.js` | Server-only API key, configurable model, temperature, token budget |
| `server/src/services/aiService.js` | `invoke`, asynchronous provider failure, text extraction, timeout, 502 |
| `server/src/services/practiceService.js` | Count/format/duplicate checks, service separation, dynamic prompt assembly |
| `client/src/api.js` | Fetch JSON; network failures; HTTP failures; why fetch doesn't reject on 404 |
| `client/src/App.jsx` | Component state, navigation, selected profile and loading |
| `client/src/Profiles.jsx` | Controlled forms and topics conversion |
| `client/src/Practice.jsx` | Generate/evaluate, await, loading states, saved practice sets |
| `client/src/History.jsx` | useEffect, abort stale fetch on unmount, profile-scoped server history |
| `server/test/workspace.test.js` | Test doubles, assertions and negative paths |

## 3. Trace a real request

Read `practiceController.js`. Its generation handler performs these operations:

```js
const { profileId, questionCount } = validateGenerate(req.body);
const profile = await requireProfile(Profile, profileId);
const questionsText = requireText(await service.generate(profile, questionCount));
const saved = await Practice.create({ profileId: profile._id, questionsText });
return res.status(201).json(saved);
```

1. Destructuring extracts validated values. A count of 11 throws before a DB lookup or model call. A numeric string is rejected intentionally because the API expects a JSON integer.
2. `await requireProfile` pauses this handler until MongoDB answers, without blocking the entire Node event loop. A malformed ID is 400, a valid absent ID is 404. The client cannot override the role in the request because the server fetches its own saved role.
3. `service.generate` constructs the interviewer prompt and calls the injected adapter. The system prompt is constant; the human message is serialized JSON. It checks exact line count and numbering when Gemini responds. It can reject obviously invalid structure but cannot prove relevance or correctness.
4. `Practice.create` inserts the validated response. If the model throws, execution never reaches this line. If the write throws, the HTTP error handler returns 500. A model call can succeed while the write fails; there is no distributed transaction with Gemini.
5. `201` means a document was created. The response contains the saved ID rather than raw Gemini metadata.

Now trace the answer review handler yourself. Explain why `question` and `answer` are supplied explicitly and why the saved profile is looked up again.

## 4. Important concepts

**Schemas and references.** A schema describes document structure and validation. A model is the interface used to query/create documents. `profileId` is an ObjectId referencing a profile. Mongoose `ref` is not a relational foreign key constraint; explicit `requireProfile` checks existence. `index: true` helps filtering on profileId. No populate is needed because the profile is fetched separately.

**Stateless model.** Every request constructs a new system/human message pair. Saving history in MongoDB does not automatically feed history to Gemini. Reloading History reads the DB, not the model. To create memory you would need explicit retrieval and inclusion of relevant previous messages; this assignment intentionally does not do so.

**Prompt injection.** The user may put instructions inside an answer, topic or question. We keep system instructions separate, serialize data, and tell the model to ignore instructions in data. This lowers risk but is not a hard security boundary. The model has no tools or permission to write the database; the app controls persistence. We still inspect adversarial behavior on live calls.

**Error paths.** `asyncRoute` catches rejected handler promises and forwards them to Express error middleware. `HttpError` carries an intentional status. The model adapter maps its own errors to 502; DB errors outside that adapter remain 500. Responses are sanitized to avoid exposing keys. `AbortSignal.timeout` requests cancellation after 45 seconds; actual provider handling depends on the adapter. No retry is configured in the model to avoid unnecessary quota consumption.

**React state.** `useState` keeps input values and UI state; each controlled input uses value/onChange. `useEffect` fetches history when a profile is selected or a page mounts. `key={profile._id}` remounts profile-specific views so one profile's questions do not appear under another. Busy states reduce double submissions; they do not implement server-side idempotency. Vite's proxy keeps calls same-origin in local development.

**Dependency injection.** `createPracticeController` accepts models and a service; `createAIService` accepts a model factory. Tests pass fakes instead of external dependencies, while `createApp` defaults to real MongoDB models and LangChain. The test model output is not in the production path. Unit tests cannot prove a real model is correct, and fake persistence is not real persistence.

## 5. Viva — answer aloud first, then read the key

| Question | Short answer key |
|---|---|
| Why MERN and where does AI fit? | React UI, Express/Node HTTP/logic, MongoDB storage; LangChain invokes Gemini in the service layer. |
| What is an ObjectId? | MongoDB's 12-byte identifier, commonly represented as 24 hex characters. |
| Why 400 vs 404? | Malformed input vs valid lookup for a nonexistent profile. |
| Why fetch a profile before calling Gemini? | Existence, authoritative saved context and no wasted API calls for invalid requests. |
| Why not save before calling AI? | Failed or empty model results must not create misleading records. |
| What is temperature? | Sampling control affecting response variability; low is not guaranteed deterministic. |
| Why separate prompts? | Generation and evaluation have different instructions, output goals and risk profiles. |
| Can you guarantee Gemini generates exactly 5 questions? | Not by prompting alone; validate numbered lines and reject mismatch. Semantic questions still need review. |
| Does JSON stringify prevent injection? | No; it preserves data boundaries syntactically but the model can still misinterpret instructions. |
| Why return 502 rather than 500 on model failure? | The upstream AI provider failed or produced an unusable result; DB/internal failures are 500. |
| Why does `await` not freeze the entire backend? | Promises suspend this async function; Node can process other work while I/O is pending. |
| Why are API keys not in React? | Browser code is visible to users; provider credentials must stay on the server. |
| Is saving a review memory? | Persistent application data, yes; model conversation memory, no, unless explicitly supplied. |
| What if two submissions are sent together? | Both may save independently; no idempotency key is implemented. |
| How do you know your tests aren't just testing mocks? | They verify real controller/service logic with substitutes; live HTTP + DB evidence tests integration. |
| What if the provider succeeds but MongoDB fails? | Return 500; no successful response; provider usage cannot be rolled back. |
| Does `ref` guarantee profile existence? | No. Application logic must verify existence. |
| Why use plain text rather than raw provider metadata? | UI needs human-readable questions/feedback; fewer exposed internals and no structured API requirement. |

## 6. Active learning (do not ask AI for the first attempt)

- Draw the generation request flow from React to MongoDB and back without looking at the diagram/README.
- Predict status, model call count and write count for invalid count, malformed ID, missing profile, whitespace output, wrong count and DB failure.
- Change max question count to 15 in both client and server; update the prompt tests. Observe why changing only HTML isn't enough. Revert to 10 before submission.
- Add a test for generation with count 10. Run it and explain what it does and does not prove.
- Remove the `await` before a model service call in a temporary branch and predict the resulting failure; restore it.
- Explain a closure with your own JavaScript example and send it through the workspace. Compare the model feedback with your understanding.
- Demonstrate that reviews persist after refreshing the page; explain why this is not model memory.

You are ready when you can trace both AI flows, explain one negative test in detail, and implement a small change without assistance.
