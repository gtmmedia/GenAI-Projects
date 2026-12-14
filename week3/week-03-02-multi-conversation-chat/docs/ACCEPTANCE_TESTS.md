# Acceptance tests and evidence checklist

Open DevTools > Network > Fetch/XHR. Use only synthetic questions below. For screenshots, show request payload and response, not `.env`, provider dashboard, keys, or personal browser data. Record exact test outcomes and whether provider was mock or live. A simulated test is not a live Gemini result.

| # | Steps | Expected | Evidence to collect |
|---|---|---|---|
| 1 | Start A; send `My preferred language is JavaScript.` then `Which language?` | Two requests have identical UUID; two message pairs; model should recall JavaScript | Network payloads and transcript |
| 2 | New Chat | Different UUID, empty transcript | Screenshot with new UUID and sidebar |
| 3 | In B ask `Which language?` | No A history; model should ask for clarification or say absent | B request and response; inspect mock `modelInputs` from `npm run evidence` |
| 4 | In B state `My preferred language is Python.`; switch back to A and ask again | A local transcript restored; A ID sent; no Python from B | Two payloads, A response |
| 5 | Start a request in A then immediately click New Chat or B | Sending disabled while pending; switching allowed; reply only in A | Screenshots of pending A and blank B; switch back after response |
| 6 | Start `npm run dev:mock` instead of real server; type `simulate-provider-error` | HTTP 502, visible error, question retained; no assistant bubble | Network 502 and UI error; explicitly label mock |
| 7 | Try sending blank text, then send invalid ID via Postman | UI disables send; API returns 400 before model | Disabled send and sanitized 400 response |
| 8 | Refresh browser while backend remains running | New UUID, old chat list gone; old backend Map still exists | Before/after browser screenshots; use old ID in Postman to demonstrate server retention |
| 9 | Stop and restart backend; use old ID via Postman | Model input no longer includes old history | Actual request/response; exact fresh Map input proven in inherited test |
| 10 | Delete inactive local chat; delete final remaining chat | Local list changes; last deletion creates blank chat; backend ID still exists | Screenshots and old ID request if desired |

## Current evidence included

`evidence/unit-test-results.txt`: actual Node test results, using dependency substitutes. `evidence/model-input-trace.txt`: actual in-process execution with synthetic messages and a simulated model. No actual browser/Postman/Express HTTP/live model evidence has been collected in authoring environment. `npm run evidence` generates real Express HTTP evidence with mock provider; `npm run evidence:live` generates real Gemini HTTP responses. Run browser checklist yourself.

## Postman example

Method POST, URL `http://127.0.0.1:4002/api/tutor/chat`, raw JSON body `{ "conversationId": "synthetic-postman-A", "prompt": "My preferred language is JavaScript." }`. Send follow-up with same ID; compare with a different ID. For the invalid case send `{"conversationId":"bad id","prompt":"test"}`. Do not export environment credentials. A UUID separates histories but is not an authentication token.
