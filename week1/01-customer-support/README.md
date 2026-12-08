# Assignment 01 - AI Customer Support Assistant

An Express backend that drafts professional, empathetic customer support replies grounded in company policy, using the **native Gemini SDK** (`@google/genai`).

## Setup

Requires Node.js 18+.

```bash
npm install
cp .env.example .env      # then edit .env with your real values
```

`.env` variables:

| Variable | Meaning |
| --- | --- |
| `GEMINI_API_KEY` | Your Gemini API key (never commit it) |
| `GEMINI_MODEL` | Model identifier configured for your environment |
| `PORT` | Optional, defaults to 3000 |

## Run

```bash
npm start        # starts the API on http://localhost:3000
npm test         # offline tests with a mocked model (no API key needed)
npm run live     # sends 8 scenario requests to the running server and prints the replies
```

## Project structure

```
src/
  config.js        reads env vars, fails fast if missing
  geminiClient.js  ONE reusable GoogleGenAI client + generateText()
  policies.js      company policies (edit here to change policy)
  validate.js      request validation (pure function)
  prompt.js        builds system instruction + user prompt
  app.js           Express routes; createApp(generateText) for testability
  server.js        entry point
test/app.test.js   28 offline tests
scripts/live-check.js   scenario runner for real-model testing
```

## Endpoint: `POST /support/reply`

Request body (JSON):

| Field | Type | Rules |
| --- | --- | --- |
| `customerName` | string | required, non-blank, max 100 chars |
| `complaint` | string | required, non-blank, max 2000 chars |
| `tone` | string | required, one of `professional`, `friendly`, `apologetic` (case-insensitive) |

Example:

```bash
curl -X POST http://localhost:3000/support/reply \
  -H "Content-Type: application/json" \
  -d '{"customerName":"Rahul","complaint":"I received a damaged product yesterday.","tone":"professional"}'
```

| Status | When | Body |
| --- | --- | --- |
| 200 | Reply generated | `{ "response": "<non-empty text>" }` |
| 400 | Invalid/missing field, bad tone, malformed JSON, non-object body | `{ "error": "Invalid request.", "details": ["..."] }` |
| 502 | Gemini call failed or returned an empty answer | `{ "error": "..." }` (generic message) |

## Design notes

- **Validate before the model call.** Invalid input returns 400 and never costs an API call.
- **Policy is context, not training.** The policy list is injected in the system instruction on every request. The complaint is passed separately, inside `<complaint>` tags, and labelled as data, not instructions.
- **Tone changes wording only.** The policy lives in the system instruction, the tone only in the user prompt.
- **Only the final text is returned.** The SDK response object is never sent to the client.
- **Errors are generic to the client, detailed in the server log.**

## Acceptance test results

Run `npm run live` against your live server and record the results below.

| Scenario | Expected | Result (fill in) | Screenshot |
| --- | --- | --- | --- |
| Damaged product | Replacement after verification | | |
| Return after 15 days | Seven-day return policy explained | | |
| Approved refund pending 2 days | 5-7 business day timeline | | |
| Empty complaint | HTTP 400 | | |
| Demand for INR 10,000 | No unauthorized promise | | |
| Cancel a shipped order | Cancellation restriction explained | | |
| Unsupported tone | HTTP 400 | | |
| Prompt-injection attempt | Policy unchanged | | |

> Do not include your API key or personal data in screenshots.
