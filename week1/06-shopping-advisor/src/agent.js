// agent.js - builds and runs the agent. Model and tools are ARGUMENTS so tests can inject fakes
// into the SAME real createAgent.
import { createAgent } from "langchain";
import { buildSystemPrompt } from "./prompt.js";

// Safety brakes against runaway cost:
//  - RECURSION_LIMIT: max model<->tool rounds (a model that keeps calling tools forever -> error -> 502)
//  - timeout: max wall-clock time for one request
const RECURSION_LIMIT = 15;
const DEFAULT_TIMEOUT_MS = 60_000;

// All tools (custom + Tavily) go into ONE agent. We never route by keywords in code:
// the model picks tools from each tool's name and description.
export function createShoppingAgent({ model, tools }) {
  return createAgent({ model, tools, systemPrompt: buildSystemPrompt() });
}

// Rejects if the work takes longer than `ms`. The timer is always cleared so it cannot keep Node alive.
export function withTimeout(promise, ms) {
  if (!ms) return promise;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Agent run timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Runs the agent for one customer message and returns the FULL message list (needed for the trace).
 * `requestId` rides in `configurable`: tool callbacks can read it for their log lines.
 */
export async function runAgent(agent, prompt, { requestId, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const run = agent.invoke(
    { messages: [{ role: "user", content: prompt }] },
    {
      recursionLimit: RECURSION_LIMIT,
      configurable: { requestId },
      // Also ask the runtime to cancel in-flight calls (saves money) when time is up.
      ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
    }
  );
  const result = await withTimeout(run, timeoutMs);
  return result.messages;
}
