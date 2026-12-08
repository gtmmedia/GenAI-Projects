// agent.js - builds the agent and runs it. It receives the model and tools as ARGUMENTS,
// so tests can pass a scripted fake model and a fake search tool into the SAME real createAgent.
import { createAgent } from "langchain";
import { buildSystemPrompt } from "./prompt.js";

// Safety brake: each model->tool->model round trip costs steps. If the model keeps calling
// tools forever, the run stops with an error (we return 502) instead of burning money.
const RECURSION_LIMIT = 15;

/**
 * An agent = a loop: the model may ask for a tool, the runtime runs it, the result goes back
 * to the model, repeat until the model answers without asking for a tool.
 */
export function createResearchAgent({ model, tools }) {
  return createAgent({ model, tools, systemPrompt: buildSystemPrompt() });
}

/** Runs the agent for one user message and returns the FULL message list (needed for the trace). */
export async function runAgent(agent, userMessage) {
  const result = await agent.invoke(
    { messages: [{ role: "user", content: userMessage }] },
    { recursionLimit: RECURSION_LIMIT }
  );
  return result.messages;
}
