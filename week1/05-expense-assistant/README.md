# Assignment 05 - AI Smart Expense Assistant

An Express backend with a **LangChain agent** that answers natural-language questions about spending using **four independent custom tools** (plus the optional `add_expense` bonus tool). All arithmetic is plain JavaScript; the model never calculates a number.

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
npm run try:finance     # test the calculations WITHOUT any AI (no key needed)
npm start               # API on http://localhost:3000 (watch the [tool] and [trace] lines)
npm test                # 92 offline tests (no API key needed)
npm run live            # 12 read-only prompts against the running server
npm run live -- 5       # only prompt 5
npm run live -- bonus   # add_expense permission scenarios (these CHANGE in-memory data until restart)
```

## Project structure

```
src/
  config.js        reads env vars, fails fast if missing
  expenseData.js   starter expenses, INR budget
  finance.js       PURE JS calculations: total, category, breakdown, budget status
  store.js         in-memory store: copies the starter data, validates writes
  tools.js         wraps each function as a tool (Zod schemas); logs every execution
  prompt.js        agent instructions: HOW to work, no data values
  agent.js         createExpenseAgent() and runAgent() (model and tools are arguments)
  runtime.js       REAL wiring: ChatGoogle + tools over one store
  trace.js         reads the message list: which tools ran, with what input, how they ended
  validate.js      request validation
  app.js           Express route; createApp(runExpenseAgent) for testability
  server.js        entry point
test/              92 tests, including the real createAgent + 5 real tools + scripted model
scripts/           try-finance.js (no AI) and live-check.js
```

## Tools

| Tool | Input (Zod) | Output (JSON string) |
| --- | --- | --- |
| `get_total_expenses` | `{}` | `{ totalSpent, expenseCount, currency }` |
| `get_category_expenses` | `{ category: string }` | `{ found: true, category, totalSpent, expenseCount }` or `{ found: false, message, knownCategories }` |
| `get_expense_breakdown` | `{}` | categories (highest first) with total and percent of total, `highestCategory`, `highestIsTie` |
| `get_budget_status` | `{ proposedAmount?: number > 0 }` | budget, spent, remaining, over-budget flags, percent used; with `proposedAmount`: `remainingAfterPurchase`, `withinBudget`, `exceedsBudgetBy` |
| `add_expense` (bonus) | `{ category: string, amount: number > 0 }` | `{ ok: true, expense, note }` or `{ ok: false, ... }` |

`proposedAmount` is an extension of the tool contract allowed by the brief, so "Can I spend another INR 8,000?" is answered by JavaScript ("exceeds by 1,500"), not by the model.

Reference values (verified by tests): food 2,200 - travel 1,800 - shopping 5,500 - entertainment 2,200 - utilities 1,800 - total 13,500 - remaining 6,500.

## Endpoint: `POST /expenses/chat`

| Field | Type | Rules |
| --- | --- | --- |
| `prompt` | string | required, non-blank, max 1000 characters |
| `authorizeAddExpense` | boolean | **optional (bonus)**, must be a real boolean; default `false` |

```bash
curl -X POST http://localhost:3000/expenses/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt":"Where am I spending the most money and how much budget is left?"}'
```

| Status | When | Body |
| --- | --- | --- |
| 200 | Answer produced | `{ "response": "<final text>" }` |
| 400 | Missing/blank/non-string prompt, too long, non-boolean flag, malformed JSON | `{ "error": "Invalid request.", "details": ["..."] }` |
| 502 | Agent/model failure, step limit hit, or no final text | `{ "error": "..." }` (generic) |

## Bonus: `add_expense` and authorization

- Writing data needs **explicit authorization**: the request must contain `"authorizeAddExpense": true`.
- The server passes that flag into the agent run as `configurable.writesAuthorized`. The `add_expense` callback checks `=== true` **in application code** before writing. The flag is not part of the tool schema, so the model cannot set it, and a sentence like "I authorize this" in the prompt does nothing. Tests cover refusal when the flag is absent, `false`, the string `"true"`, and when the model tries to smuggle an authorization argument.
- Amounts must be positive, finite, at most 10,000,000 and have at most 2 decimals (validated by Zod **and** again by the store).
- The store works on a **copy** of the starter data; the starter array is never mutated.
- **Changes live in memory only and are lost when the server restarts.** After a successful add the server guarantees this note appears in the response, even if the model forgets it.

```bash
curl -X POST http://localhost:3000/expenses/chat -H "Content-Type: application/json" \
  -d '{"prompt":"Add an expense of 500 for food","authorizeAddExpense":true}'
```

## Design notes

- **Numbers come from code.** Tools call pure functions in `finance.js`. The prompt forbids model arithmetic, and a test fails if any data value (13,500, 6,500, ...) appears in the prompt or tool descriptions.
- **One agent, five tools, no keyword routing.** The model picks tools from their names and descriptions; a combined question triggers several calls.
- **Unknown category = not found**, never a silent zero. The result lists the known categories.
- **Only the final text is returned.** Tool messages stay on the server and in the terminal log.

## Terminal log (proof of tool execution)

```
[tool] get_expense_breakdown executed | input={} | result={...}
[tool] get_budget_status executed | input={} | result={...}
[trace] tool calls requested: 2, executed: 2 (ok: 2, not found: 0, refused: 0, errors: 0)
[trace]   #1 get_expense_breakdown({}) -> ok
[trace]   #2 get_budget_status({}) -> ok
```

## Known risk to check on your first live run

Three tools use an empty-object schema (`{}`). If Gemini rejects the request with an error about empty `properties`, change the single line `const EMPTY_INPUT = z.object({})` in `src/tools.js` (for example add an optional dummy field); all three tools follow.

## Acceptance test results

| Prompt | Expected | Result (fill in) | Screenshot |
| --- | --- | --- | --- |
| How much have I spent? | INR 13,500 | | |
| How much did I spend on food? | INR 2,200 | | |
| Which category is highest? | Shopping | | |
| How much budget remains? | INR 6,500 | | |
| Can I spend another INR 8,000? | Exceeds budget by INR 1,500 | | |
| How can I reduce expenses? | Suggestions grounded in the breakdown | | |
| How much did I spend on rent? | No recorded category | | |
| Bonus: add without / with authorization | Refused / added + restart note | | |

> Do not include API keys or personal data in screenshots.
