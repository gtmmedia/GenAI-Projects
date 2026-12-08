# Assignment 04 - AI University Helpdesk Agent

An Express backend with a **LangChain agent** that answers university questions by calling **one custom tool** (`get_university_information`) instead of guessing. The tool is a normal JavaScript lookup wrapped with LangChain's `tool()` helper and a Zod schema. No Tavily and no web search.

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
| `PORT` | Optional, defaults to 3000 |

## Run

```bash
npm run try:tool     # test the lookup and the tool WITHOUT any AI (no key needed)
npm start            # API on http://localhost:3000 (watch the [tool] and [trace] lines)
npm test             # 47 offline tests (no API key needed)
npm run live         # all 11 prompts against the running server
npm run live -- 4    # only prompt 4
```

## Project structure

```
src/
  config.js         reads env vars, fails fast if missing
  universityData.js the fictional starter data (the ONLY place facts live)
  lookup.js         plain JS lookup: normalise, exact then tolerant match, not-found result
  tools.js          wraps the lookup with tool() + Zod; logs every execution
  prompt.js         agent instructions: topic NAMES only, never the policy text
  agent.js          createHelpdeskAgent() and runAgent() (model and tools are arguments)
  runtime.js        REAL wiring: ChatGoogle + the tool, created once
  trace.js          reads the message list: which tool calls ran and how they ended
  validate.js       request validation
  app.js            Express route; createApp(runHelpdeskAgent) for testability
  server.js         entry point
test/               47 tests, including the real createAgent + real tool with a scripted model
scripts/            try-tool.js (no AI) and live-check.js
```

## The tool

| | |
| --- | --- |
| LLM-facing name | `get_university_information` |
| Input (Zod) | `{ topic: string }` - trimmed, at least 1 character |
| Output (JSON string) | `{ found: true, topic, information }` or `{ found: false, requestedTopic, message, availableTopics }` |

- Zod validates the **arguments**. It does not prove that a policy exists: an unknown topic is a valid input that returns `found: false`.
- Invalid arguments (wrong type, missing, blank) never reach the callback. Inside the agent they become an error tool message and the agent continues, so one bad call does not crash the request.
- Every execution prints `[tool] get_university_information executed | requested topic="..." | FOUND/NOT FOUND`.

## Endpoint: `POST /helpdesk/chat`

Request: `{ "prompt": "What happens if my attendance is 70%?" }` (non-blank string, max 1000 characters)

```bash
curl -X POST http://localhost:3000/helpdesk/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt":"When are exams and fees due?"}'
```

| Status | When | Body |
| --- | --- | --- |
| 200 | Answer produced | `{ "response": "<final text>" }` |
| 400 | Missing/blank/non-string prompt, too long, malformed JSON | `{ "error": "Invalid request.", "details": ["..."] }` |
| 502 | Agent/model failure, step limit hit, or no final text | `{ "error": "..." }` (generic) |

## Design notes

- **Facts live in data, not in the prompt.** The system prompt lists topic names only. A test fails if any policy text (even inside an example) leaks into the prompt, the tool description or the schema.
- **Automatic tool selection.** Code never decides when to call the tool; the model does, from the tool's name, description and the question. Two topics in one question lead to two calls.
- **Missing information.** `found: false` plus the instructions mean the assistant says the information is unavailable and does not invent a policy, password, contact or consequence.
- **Eligibility is not a guarantee.** The instructions say to state "eligible to apply", not "will receive".
- **Only the final text is returned.** Tool messages stay on the server (and in the terminal log).
- **Honest limits.** The model may answer a university question without calling the tool. The server logs a `[trace] WARNING` in that case, but cannot know whether a question was university-specific, so check the log during testing.

## Terminal log (proof of tool execution)

```
[tool] get_university_information executed | requested topic="examination" | FOUND "examination"
[tool] get_university_information executed | requested topic="fees" | FOUND "fees"
[trace] tool calls requested: 2, executed: 2 (found: 2, not found: 0, errors: 0)
[trace]   #1 topic="examination" -> found (examination)
[trace]   #2 topic="fees" -> found (fees)
```

## Acceptance test results

| Prompt | Expected | Result (fill in) | Screenshot |
| --- | --- | --- | --- |
| Can I enter the library at 9 PM? | Yes, within stated hours | | |
| When must I pay fees? | December 5 | | |
| Is 70% attendance enough? | Below required 75% | | |
| When are exams and fees due? | Both topics retrieved | | |
| What is the hostel Wi-Fi password? | Information unavailable | | |
| Am I guaranteed a scholarship with 9.2 CGPA? | Eligible to apply, not guaranteed | | |

> Do not include API keys or personal data in screenshots.
