// agent.js - builds and runs the agent. Model and tools are ARGUMENTS so tests can inject fakes
// into the SAME real createAgent.
import { createAgent } from "langchain";
import { buildSystemPrompt } from "./prompt.js";

// Safety brake against a model that keeps calling tools forever (-> error -> HTTP 502).
// A question about all 6 topics needs ~1-3 rounds, so 10 is generous.
const RECURSION_LIMIT = 10;

export function createHelpdeskAgent({ model, tools, data }) {
  // "Automatic tool selection": we do not tell the agent WHEN to call the tool in code.
  // The model decides, based on the tool's name/description and the question.
  return createAgent({ model, tools, systemPrompt: buildSystemPrompt(data) });
}

/** Runs the agent for one student question and returns the FULL message list (needed for the trace). */
export async function runAgent(agent, prompt) {
  const result = await agent.invoke(
    { messages: [{ role: "user", content: prompt }] },
    { recursionLimit: RECURSION_LIMIT }
  );
  return result.messages;
}
