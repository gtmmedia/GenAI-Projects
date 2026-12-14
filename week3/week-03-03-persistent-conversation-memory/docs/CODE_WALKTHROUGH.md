# Understand before submission — Assignment 03

## 1. Architecture and differences from earlier milestones

Assignment 01 used an Array then a Map inside Node.js. Assignment 02 added React state and stable UUIDs. Assignment 03 stores the same role/content history in MongoDB, and React reconstructs its sidebar via GET routes. An LLM is still invoked independently each time: storing documents does not grant model memory.

Trace a request: `App.jsx` captures ID → `api.js` POST → `routes/tutor.js` → `controllers/tutor.js` validates → `services/tutor.js` awaits `mongoMemory.get` → `buildMessages` → `ai.js` maps roles and invokes Gemini → `mongoMemory.appendTurn` → controller returns 200 → React reducer updates state.

## 2. Models: `src/models/Conversation.js` and `Message.js`

A conversation's `_id` is a string because it matches the UUID created in React. A message's `_id` is the normal MongoDB ObjectId; `conversationId` is a string reference. The separate message collection allows a query on a single conversation, ordering and future pagination. `ref` helps Mongoose population but does not enforce referential integrity. The required index is ordered by conversationId, createdAt, _id; equality filtering on the leading field helps ordered retrieval. Equal timestamps still get deterministic order by _id. There is no guaranteed global causal order across processes.

## 3. `mongoMemory.js`: read path

```js
const rows = await Message.find({ conversationId: id })
  .sort({ createdAt: 1, _id: 1 })
  .select({ role: 1, content: 1, _id: 0 }).lean();
return rows.map(({ role, content }) => ({ role, content }));
```

`find` returns a query; awaiting the chain executes it. Filter by ID before sorting; `1` ascending. `select` limits returned fields. `lean` returns plain objects rather than hydrated Mongoose documents (no `.save()` etc.). Mapping creates an explicit role/content contract. This is still O(n) output and context assembly for n selected historical messages; an index is not magic constant-time retrieval of n results.

## 4. `tutor.js`: build model context

History is awaited because it is now an asynchronous DB query. The system prompt comes first, historical messages follow, then the current question. `ai.js` maps user to human and assistant to ai; system stays system. Do not append current user to history before calling the model. Provider failure becomes 502; database reads and writes are outside the provider catch and become 500. The Set guard is released in `finally` after generation and writes; same ID overlapping calls get 409.

## 5. `mongoMemory.js`: write path

```js
await Conversation.updateOne({ _id: id }, {
  $setOnInsert: { title: prompt.slice(0, 100) }
}, { upsert: true, runValidators: true });
await Message.insertMany([
  { conversationId: id, role: 'user', content: prompt },
  { conversationId: id, role: 'assistant', content: response }
], { ordered: true });
```

Upsert = update if matched, insert if not. `$setOnInsert` runs only when inserting. Mongoose's timestamps set creation time on insertion and update activity on updates. `insertMany` adds both records in order, but ordered does not mean atomic. A failed insert can leave metadata or a first message. Do not promise rollback. The controller waits for the service before sending 200. Provider error cannot create metadata because both writes happen afterward. A DB failure can occur after consuming provider quota.

## 6. GET endpoints and UI

`memory.list()` reads metadata only, `memory.read()` checks existence and returns ordered role/content. No calls to `invoke`. React uses a lazy UUID initializer, a startup `useEffect`, `listChats`, `loadMessages`, and reducer actions `restore` and `hydrate`. List returns IDs and titles, not full transcripts. On refresh it restores newest conversation and fetches others on selection. `order` preserves server sort even for numeric-looking IDs. Empty chats are local-only until first success. The UI disables switching and sending while a request or history fetch is pending. No localStorage. An error displays separately from assistant messages.

## 7. Dry run

Start with empty DB. A says JavaScript → model sees system + A user → metadata A, 2 messages. B says Python → model sees system + B user → metadata B, 2 messages. Restart Node, not MongoDB. A asks which language → model sees system + A user + A assistant + new user → A 4 messages; B unchanged. GET A returns four pairs (messages, not four turns). A provider failure after this leaves counts unchanged. DB failure after metadata write may leave updatedAt changed even though no new complete turn exists.

## 8. Viva — answer without reading, then check

1. Why does persistence not equal model memory? The app must reconstruct and send context every time.
2. Why string `_id` for Conversation and ObjectId for Message? One matches external ID, the other uniquely identifies message documents.
3. Does `ref` enforce ownership? No, nor does it automatically enforce a foreign key.
4. Why `.lean()`? Read-only plain objects, less hydration overhead.
5. Why `select` and map? Limit fields, enforce the model message shape.
6. Why the compound index in that order? Equality on conversationId then ordered chronological retrieval with tie-breaker.
7. What if timestamps match? `_id` gives deterministic secondary ordering.
8. What does upsert do? Update match, insert otherwise.
9. Why `$setOnInsert` and not `$set` for title? Preserve first prompt on later turns.
10. What if provider succeeds but DB fails? 500; provider cost incurred; partial records possible.
11. Does `insertMany` guarantee pair atomicity? No. Ordered writes stop at failure, not roll back prior writes.
12. Why await DB operations? Avoid responding success before persistence.
13. Why not catch all errors as 502? Database failures and provider failures are different layers.
14. Why no model in GET? Retrieval is deterministic and doesn't require generation.
15. Why preserve the same UUID? Select the exact saved history.
16. Is the Set a distributed lock? No, only one Node process.
17. What happens when refresh occurs? Saved list and selected transcript fetched; empty unsaved chats lost.
18. How does context grow? All history is sent each time, increasing tokens/latency; not bounded here.

## 9. Independent exercises

- Write `get(id)` without looking, including sort and projection; explain every method.
- Replace `$setOnInsert` with `$set` in a disposable copy, predict the failing test, then revert.
- Remove `await` on `appendTurn` in a disposable copy and predict the test failure.
- Draw the DB state if metadata succeeds but only one message is written.
- Add a test where GET history returns a malformed role. Run `npm test`.
- Run the real evidence script and inspect database documents. Explain why test doubles are not proof of MongoDB persistence.
