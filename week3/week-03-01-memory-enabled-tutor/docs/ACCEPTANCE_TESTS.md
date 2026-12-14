# Acceptance testing (synthetic data)

Run `npm test` and `npm run trace`; compare with the included evidence. For real HTTP tests start the backend, create a Postman collection using the README's URLs and JSON body, and save only synthetic request/response screenshots or exports. Start with a fresh process.

| Case | Request sequence | Expected | Current evidence |
|---|---|---|---|
| Stateless | POST demo/stateless S: "My preferred language is JavaScript." then "Which language?" | Second model input contains only system + current question; cannot reliably recall | Simulated trace/test |
| Shared Array | POST demo/array A: "My preferred language is JavaScript." then B: "Which language was stated?" | B input includes A's history, intentional failure of isolation | Simulated trace/test |
| Map A/B | POST chat A JavaScript, B Python, ask each which language | Separate histories; expected correct semantic recall | Exact tuples tested; real responses pending |
| Previous assistant | A: "Show a closure example", then "Simplify the previous example" | Prior assistant output included | Exact tuples tested; real responses pending |
| Clear A | DELETE conversations/A, then ask A preferred language | 204, then no prior A data | Service/controller test; real HTTP pending |
| B unaffected | Ask B preferred language after clearing A | Python remains in B's context | Unit test; real response pending |
| Restart | Stop server, restart, ask B preferred language | No historical messages | Separate Node process test; actual backend restart pending |
| Bad ID/prompt | Missing ID, whitespace prompt, ID with space, >100 chars | 400, model not called | Controller tests; HTTP pending |
| Provider failure | Use an invalid key on a separate local backend, send valid chat | 502, no saved turn; then restore key and restart | Simulated provider failure and unchanged history tested; real HTTP pending |
| Empty result | Fake model returns blank | 502, no saved turn | Unit test |
| Overlap | Send simultaneous requests for same ID or clear mid-turn | 409 for overlapping request, other IDs can continue | Unit test |

The invalid-key real test verifies HTTP failure only: restarting to change keys clears RAM, so it cannot prove unchanged pre-existing history. The injected fake model test does prove that invariant without restarting. Never present simulated content as actual Gemini output.

`npm run evidence` automates actual HTTP requests and restart; inspect responses for semantic correctness and do not claim a passing acceptance test merely because status is 200. Keep request/response evidence synthetic and omit keys and private data. It does not run the invalid-key test. A provider can return a plausible answer by chance; the captured tuple trace is stronger evidence of what context was actually supplied.
