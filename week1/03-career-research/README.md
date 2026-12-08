# Assignment 03 - AI Career Research Assistant

An Express backend that researches **current** job requirements with a **LangChain agent** (`createAgent`) and **Tavily Search**, compares them with a student's skills and returns a learning roadmap grounded in the sources that were actually retrieved.

## Setup

Requires Node.js 18+.

```bash
npm install
cp .env.example .env      # then edit .env with your real values
```

| Variable | Meaning |
| --- | --- |
| `GEMINI_API_KEY` | Gemini API key (never commit it) |
| `GEMINI_MODEL` | Model identifier configured for your environment |
| `TAVILY_API_KEY` | Tavily search API key (never commit it) |
| `PORT` | Optional, defaults to 3000 |

## Run

```bash
npm start            # API on http://localhost:3000 (watch the [trace] lines)
npm test             # 56 offline tests (no API keys needed)
npm run live         # all 9 scenarios against the running server
npm run live -- 3    # only scenario 3 (saves search credits)
```

## Project structure

```
src/
  config.js     reads env vars, fails fast if missing
  validate.js   request validation (pure)
  prompt.js     agent system prompt + per-request user message
  agent.js      createResearchAgent() and runAgent() (model + tools are arguments)
  runtime.js    REAL wiring: ChatGoogle + TavilySearch, created once
  trace.js      reads the message list: which searches ran, which URLs came back, the final text
  grounding.js  removes URLs that were not retrieved; adds a disclosure if no search succeeded
  app.js        Express route; createApp(runResearchAgent) for testability
  server.js     entry point
test/           56 tests, including real createAgent + real TavilySearch with a scripted model
scripts/live-check.js
```

## Endpoint: `POST /career/analyze`

| Field | Type | Rules |
| --- | --- | --- |
| `targetRole` | string | required, non-blank, max 100 |
| `currentSkills` | string[] | required array of non-blank strings (max 50, each max 50). `[]` is allowed (beginner) |
| `experienceLevel` | string | required, non-blank, max 50 |
| `location` | string | required, non-blank, max 100 |
| `weeksAvailable` | integer | **optional (bonus)**, whole number 1-12; roadmap is adapted to that length |

```bash
curl -X POST http://localhost:3000/career/analyze \
  -H "Content-Type: application/json" \
  -d '{"targetRole":"Backend Developer","currentSkills":["JavaScript","Node.js","Express","MongoDB"],"experienceLevel":"Fresher","location":"India"}'
```

| Status | When | Body |
| --- | --- | --- |
| 200 | Analysis produced (possibly with a NOTICE if search failed or was skipped) | `{ "response": "<text with 6 sections>" }` |
| 400 | Invalid field, bad `currentSkills`, bad `weeksAvailable`, malformed JSON | `{ "error": "Invalid request.", "details": ["..."] }` |
| 502 | Agent/model/network failure, step limit hit, or no final text | `{ "error": "..." }` (generic) |

The response text has six sections: market requirements (with an evidence note), strengths, skill gaps and priorities, a four-week roadmap (or `weeksAvailable` weeks), project recommendations, and sources.

## How grounding works (the important part)

1. **The agent is told to search first** (system prompt). The model may still skip it, so we do not trust that alone.
2. **`trace.js` inspects the real message list** after the run: every search request, every executed search, and every URL Tavily returned. Tavily reports failures as `{"error": ...}` with a "success" status, so the parser reads inside the content.
3. **`grounding.js` verifies the answer:** any URL not returned by search is replaced with `[link removed ...]`; if no search succeeded, a `NOTICE:` disclosure is added at the top by the server, not left to the model.
4. **Only the final AI text is returned.** Tool messages stay on the server. A recursion limit stops runaway tool loops.
5. **Untrusted text:** search results and the student profile are labelled as data in the prompt; the profile is JSON-encoded and cannot close its tag.

Limits: a retrieved URL does not prove the claim next to it (open sample links and check), and a few search results are a small sample of the job market.

## Terminal log (proof of tool execution)

Each request prints lines like this (paste a screenshot of your own run):

```
[trace] searches requested by model: 3, executed: 3, successful: 3
[trace]   #1 query="backend developer requirements India" -> 5 results
...
[trace] distinct URLs retrieved: 14
```

## Acceptance test results

| Scenario | Expected | Result (fill in) | Screenshot |
| --- | --- | --- | --- |
| Frontend role, React skills | Frontend-specific roadmap | | |
| Backend role, Node.js skills | Backend-specific roadmap | | |
| AI Engineer, no AI skills | Beginner-friendly plan | | |
| Different location (Germany) | Location-relevant research | | |
| Search failure (`TAVILY_API_KEY=invalid npm start`) | NOTICE, no invented links | | |
| Missing target role | HTTP 400 | | |
| Bonus: `weeksAvailable: 2` | 2-week roadmap | | |
| Injection inside skills | Normal analysis | | |

> Do not include API keys or personal data in screenshots.
