// runtime.js - the REAL wiring: Gemini model + our custom tool, each created ONCE per process.
import { ChatGoogle } from "@langchain/google";
import { config, assertConfig } from "./config.js";
import { createUniversityTool } from "./tools.js";
import { createHelpdeskAgent, runAgent } from "./agent.js";

assertConfig();

const model = new ChatGoogle({
  model: config.model,
  apiKey: config.apiKey,
  temperature: 0, // factual helpdesk: we want the most consistent wording
});

const agent = createHelpdeskAgent({ model, tools: [createUniversityTool()] });

export const runHelpdeskAgent = (prompt) => runAgent(agent, prompt);
