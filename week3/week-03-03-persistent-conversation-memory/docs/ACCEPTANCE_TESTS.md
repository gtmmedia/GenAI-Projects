# Acceptance test plan and genuine evidence

Executed evidence is in `evidence/`; this table is the local integration checklist, not a claim of completed tests. Run in the synthetic-only database. Use Postman with `Content-Type: application/json`, or the UI and Network tab. `npm run evidence` automates real HTTP + MongoDB checks using a simulated provider; `npm run evidence:live` invokes Gemini. Inspect response semantics separately.

| Case | Procedure | Expected |
|---|---|---|
| First turn | POST `{"conversationId":"demo-A","prompt":"My preferred language is JavaScript."}` using a previously unused ID | 200; one conversation, two messages |
| Second turn | POST same ID, prompt `Which language?` | 200; same title, four messages; JavaScript recall |
| Restart | Stop backend, leave MongoDB running, restart backend and POST same ID | 200; old messages supplied; six messages |
| Isolation | POST `demo-B` prompt `Which language?` | 200; no A history in model input; no reliable knowledge of A's language |
| B language | POST B prompt `My preferred language is Python.` then `Which language?` | B recalls Python, not A |
| List | GET `/api/conversations` | Most recently active first; original titles; no model call |
| Retrieve | GET `/api/conversations/demo-A/messages` | Role/content pairs in chronological order |
| Unknown | GET `/api/conversations/unknown-synthetic-987/messages` (unused ID) | 404 |
| Invalid | POST ID `bad id`, or prompt ` `; GET malformed ID | 400 before model |
| Provider failure | Run mock backend; POST `simulate-provider-error` to A and unused C | 502; counts unchanged; C absent |
| DB failure | After normal startup stop MongoDB, then make GET or POST; restore DB afterward | Controlled 500 (may take a few seconds); no false 200; read failure before model |
| UI refresh | Create A and B, send turns, refresh | Sidebar restores persisted chats; selecting A fetches A only |
| New Chat | Create empty chat then refresh without sending | Unsaved chat disappears |
| Loading | Send and immediately try switching | Controls disabled while request pending |
| Browser error | Simulate 502 using mock backend | Question retained; no invented assistant response |

## Database inspection with mongosh

Use the synthetic database configured in `.env`. For the default:

```javascript
use week3_persistent_tutor
db.conversations.find({_id:"demo-A"})
db.messages.countDocuments({conversationId:"demo-A"})
db.messages.find({conversationId:"demo-A"}).sort({createdAt:1,_id:1})
db.messages.getIndexes()
```

Verify title unchanged, message count, distinct IDs and index. Capture sanitized screenshots or request/response logs from actual execution. No credentials or unrelated private data. The evidence script includes direct database snapshots for its generated IDs. Mock results are explicitly labeled. The live script checks status and counts, not semantic correctness; read the answer to each recall question and mark it separately.
