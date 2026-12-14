# Code walkthrough / Viva preparation

## First principles

There are three separate copies or views of conversation data:
1. React state: what the browser displays. It stores chat IDs and transcripts until refresh.
2. Node Map: authoritative successful turn history used for model requests. It persists only while that Node process lives.
3. Model invocation: system message + matching Map history + current user message. The model does not read React or the Map directly.

## Read code in this order

1. `client/src/chatState.js`: `newChat` makes a record; `initialState` sets one active ID; `chatReducer` calculates next state from current state and an action. No network side effects. `updateChat` copies the collection and just the target record. `success` appends both messages to the original ID; `failure` restores the prompt and keeps messages unchanged. `delete` only changes React state. Understand each spread and computed property `[id]`.
2. `client/src/App.jsx`: `useReducer(chatReducer, undefined, () => initialState(crypto.randomUUID()))` invokes an initializer on mount. The New Chat click generates its own UUID. `active` is derived, not redundant state. The input is controlled (`value` plus `onChange`). `handleSend` captures `id` and `prompt` before `await`; it dispatches start/success/failure and releases the ref in finally. Switching doesn't change the captured ID. The effect scrolls to the end when the active transcript changes. `useRef` stores the DOM element and a synchronous send guard without forcing renders.
3. `client/src/api.js`: `fetch` POSTs JSON containing only ID and question. It checks the HTTP status and verifies the response ID and nonempty response. `fetch` does not reject on a 502; check `result.ok` yourself. It returns plain text, not raw provider metadata. Dependency injection (`fetcher`, `base`) lets tests exercise the same helper without a browser.
4. `src/routes/tutor.js`, controller and validator: requests enter Map-backed `/chat`; validation rejects missing ID/blank prompt before invocation. Router constructs one memory service for the process.
5. `src/services/memory.js`: Map lookup gets a copy of selected history or empty array. Append both messages on success. The shared Array and stateless routes remain from assignment 01 but are not used by React.
6. `src/services/tutor.js`: `buildMessages` prepends system, spreads old history, appends current user once. `busy` Set blocks simultaneous turns with same ID. It only appends after a nonempty response. `finally` releases the lock.
7. `src/services/ai.js`: maps stored `user`/`assistant` to LangChain `human`/`ai`, calls `model.invoke`, extracts text and converts provider exceptions to 502. Model configuration is in `src/config/model.js` and system prompt in `src/prompts/tutor.js`.
8. `client/vite.config.js`: proxy routes local `/api` requests to backend, without exposing the Gemini key to browser. It is a development convenience, not authentication.

## Dry run: asynchronous response routing

Initial state: A active, A and B have empty arrays (after creating B and selecting A). A send starts, state.pending = `{ id: A, prompt: 'Explain closures' }`. User switches to B; only activeId changes. The Promise resolves, and success action uses A captured before await. Reducer updates chats[A], not chats[activeId]. B remains empty. Switch back to A: both messages are visible. If failure occurs, A receives error and draft, B stays untouched. A new send is blocked while any request is pending; deleting origin is blocked too.

## Model context example (illustrative)

A1 payload: `{conversationId:'A', prompt:'I prefer JavaScript'}`; model messages `[system, user A1]`. A2: same ID, model messages `[system, user A1, assistant A1, user A2]`. B1: new ID, model messages `[system, user B1]`. Browser transcript is not submitted; the server selects history by ID.

## Complexity and limits

UUID generation constant-sized; typical Map lookup O(1) average. With C local chats and M messages in a target chat, immutable reducer update copies O(C) object keys and O(M) messages for append; server history copy and context assembly O(M). Actual memory and token use also depend on text lengths. Full history grows without bounds. React state is not a database. ID is not authorization. Same-ID calls are protected in one server process; multi-process deployment is not supported. A lost HTTP response can diverge client/server state even if model succeeded. No retry deduplication or history reconciliation in this milestone.

## Viva questions (attempt before answers)

1. Why is UUID generation in a lazy initializer / event handler? **A:** To create one stable identifier per chat rather than resetting memory for each request. Development StrictMode may invoke initializers twice; only the committed state matters.
2. Why not generate a UUID in `handleSend`? **A:** Every request would select a new empty server history.
3. Why use a reducer instead of mutating the chat object? **A:** Pure immutable updates give React new references and centralize state transitions for tests. Mutating existing state can lead to missed renders and corrupted snapshots.
4. What is the difference between `activeId` and captured `id`? **A:** Active ID follows UI selection; captured ID belongs to a particular async request. Use the latter to route replies.
5. What if A completes while B is active? **A:** A record receives the result, B stays active and untouched.
6. Why use `useRef` for `sending`? **A:** It changes immediately without waiting for a React render, closing rapid double-submit gaps. Pending state renders the visible status.
7. Why check response ID? **A:** Avoid appending a misrouted or malformed server response.
8. Does fetch throw on 502? **A:** Not normally; HTTP errors produce a Response. `ok` must be checked explicitly.
9. Why store assistant messages in server history? **A:** Follow-ups can refer to earlier assistant examples.
10. What happens on refresh? **A:** React state and local IDs disappear; a running backend still retains its Map. New browser chat UUID doesn't access old history.
11. What happens on backend restart with browser open? **A:** Old UI messages still display but server context is empty; future requests cannot rely on old context.
12. Is local delete a server delete? **A:** No. The Map entry stays until separate DELETE or restart.
13. Does UUID provide authentication? **A:** No; it partitions state, without checking access rights.
14. Does a 200 prove a semantically correct answer? **A:** No, status/shape only. Compare actual model response with known supplied context.
15. What is the difference between mock and live tests? **A:** Mock tests verify logic using controlled simulated outputs; live tests verify actual installed services/provider, still requiring semantic review.
16. What happens when the model succeeds but the client loses the response? **A:** Backend might have committed the turn while UI reports failure; this design cannot reconcile or deduplicate it.

## Independent exercises

- Recreate `initialState`, `new` and `select` transitions without reading the code.
- Deliberately change success routing to `state.activeId`, predict which test fails, run `npm test`, then restore.
- Draw the exact model input for A2 and B1, then compare `npm run trace`.
- Add a character counter test or a reducer test that deleting inactive B keeps A selected.
- Explain aloud why browser persistence alone would not solve server memory loss. Assignment 03 adds MongoDB and history retrieval.
