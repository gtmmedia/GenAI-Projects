// agent.js - builds and runs the agent. Model and tools are ARGUMENTS so tests can inject fakes
// into the SAME real createAgent.
import { createAgent } from "langchain";
import { buildSystemPrompt } from "./prompt.js";

// Safety brake against a model that keeps calling tools forever (-> error -> HTTP 502).
// Even a question needing all five tools finishes in a few rounds, so 12 is generous.
const RECURSION_LIMIT = 12;

// All tools go into ONE agent. We never say which tool to use for which words:
// the model chooses from each tool's name + description (no keyword matching in our code).
export function createExpenseAgent({ model, tools }) {
  return createAgent({ model, tools, systemPrompt: buildSystemPrompt() });
}

/**
 * Runs the agent for one user message and returns the FULL message list (needed for the trace).
 * `writesAuthorized` travels in the run's `configurable` settings: tool callbacks can read it,
 * but the model cannot see or change it.
 */
export async function runAgent(agent, prompt, { writesAuthorized = false } = {}) {
  const result = await agent.invoke(
    { messages: [{ role: "user", content: prompt }] },
    { recursionLimit: RECURSION_LIMIT, configurable: { writesAuthorized: writesAuthorized === true } }
  );
  return result.messages;
}
