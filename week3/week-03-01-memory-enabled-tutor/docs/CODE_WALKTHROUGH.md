# Code walkthrough and viva — learn before submitting

## 1. Trace a request

POST /api/tutor/chat -> Express JSON parser -> router -> controller -> validateChat -> tutor.chat -> memory.get -> buildMessages -> AI adapter -> model.invoke -> extract text -> appendTurn -> HTTP 200. If any earlier step throws, the append never happens. The router's wrap forwards asynchronous errors to Express 4 error middleware.

## 2. Why three implementations?

Stateless get always returns []. Array get ignores the ID; the single captured array is shared by all requests to that route. Map holds a separate array for each ID. Router constructs them once, not on every request. Creating a Map in the controller function would forget history every request. Closure here means a function retains access to its surrounding lexical variables (`conversations`, `history`).

Map API: `has(id)` tests membership, `set(id, [])` initializes a new value, `get(id)` reads it, `delete(id)` removes one entry. `?? []` returns a new empty array when an ID is absent. `copy` returns fresh message objects to prevent accidental mutation by consumers. `pair` creates two chronological records. The system message is never stored.

## 3. Dry run

After A says JavaScript and gets response R1, Map A = [{role:user,content:JavaScript},{role:assistant,content:R1}]. After B says Python and gets R2, Map B has a different pair. A's next invocation = system, A user, A assistant, current A user. B is not included. If the provider fails, Map A is unchanged. If it succeeds, append current user and new assistant. Clearing A deletes just that key. A new process starts with an empty Map.

`buildMessages` spreads prior messages into a new array. The current prompt is appended once as the latest user message (an identical question from an earlier turn may legitimately appear in history). `ai.js` maps `user` to LangChain `human`, `assistant` to `ai`, system to system. It extracts text from the AIMessage's content; it does not store provider metadata or hidden reasoning. A timeout and generic 502 handle provider failures without leaking raw provider errors.

## 4. Concurrency and complexity

An async function runs synchronously until its first await. The busy Set is checked and updated before awaiting the model. Same-history overlap gets 409; the finally block releases the guard even if a provider fails. Shared Array uses one common key to prevent overlapping operations. Different Map IDs can run concurrently. Clear is blocked during a turn to prevent a late response recreating deleted history. This is single-process only, no distributed guarantees.

For n historical messages in one chat, Map lookup is typically O(1) average, copying and building input are O(n), append of two records is amortized O(1), and stored memory is O(total messages and text size across chats). Actual token cost depends on text length. Deleting a Map entry is typically O(1) average, garbage collection is separate. Context grows; provider may eventually reject a request. No sliding window or summarization in this milestone.

## 5. What JavaScript does versus the LLM

JavaScript validates IDs and prompts, selects the exact history, creates roles, saves turns, clears memory and handles errors. Gemini interprets the supplied history and generates a coding explanation. The model does not choose which IDs to read and does not have independent access to the Map. A correct tuple trace proves selection, not semantic accuracy. A conversation ID is not authentication.

## 6. Viva (answer aloud before checking)

1. Why does a stateless follow-up fail? — History is absent from the input.
2. Why is the global Array unsafe? — All IDs read the same storage.
3. Why use a Map rather than an Array of chats? — Key-based lookup and simple isolation; an array of keyed records could also work but needs a search.
4. Where does memory actually live? — Inside the running Node process in a closure.
5. Why instantiate once in the router? — So successive requests share the same store.
6. Why keep the system prompt separate? — It is developer-controlled policy, not a historical conversational turn.
7. Why include assistant messages? — Follow-ups may refer to examples or explanations in the assistant's prior reply.
8. What if you push the user message before calling Gemini? — Failed attempts remain in history and the current prompt can be duplicated if you append it again.
9. Why do we return 502 for an empty result? — No usable provider response; do not commit a partial turn.
10. Why is `await` important? — Resolve the provider promise before storing the answer.
11. How does `finally` help? — Releases the busy guard even when an exception is thrown.
12. Does Map isolation equal authorization? — No; callers can supply any valid ID.
13. What happens after restart? — All in-process Map/Array memory disappears.
14. What is dependency injection here? — Service receives memory and model invocation rather than constructing them; tests can inject substitutes.
15. Why not log raw provider errors? — They may expose credentials or submitted data.
16. What happens if two clients use the same ID? — They share the same history; overlapping requests are rejected locally.
17. What does a 200 prove? — The request succeeded and a nonempty response was returned, not that Gemini's answer is factually correct.
18. How would you persist across restarts? — Store conversations and turns in a database and retrieve matching history in order; next milestone.

## 7. Independent exercises

A. Predict the tuples printed by `npm run trace` for B in Array and Map modes before running it. B. Temporarily change Map get to ignore the ID and identify the failing tests; revert. C. Move append before invoke in a throwaway copy, predict the failure-history test result, then revert. D. Add a test proving an empty response on an existing conversation leaves both earlier messages intact. E. Draw the request lifecycle without looking. F. Change prompt max to 1000 and update tests/docs, then restore the submitted limit. Do not submit until you can explain all six tasks.
