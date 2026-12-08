// runtime.js - the REAL wiring: Gemini model + the expense tools over one in-memory store.
import { ChatGoogle } from "@langchain/google";
import { config, assertConfig } from "./config.js";
import { createExpenseStore } from "./store.js";
import { createExpenseTools } from "./tools.js";
import { createExpenseAgent, runAgent } from "./agent.js";

assertConfig();

const model = new ChatGoogle({
  model: config.model,
  apiKey: config.apiKey,
  temperature: 0, // financial answers: the most consistent wording
});

const store = createExpenseStore(); // starts from the starter data; resets on every restart
const agent = createExpenseAgent({ model, tools: createExpenseTools({ store }) });

export const runExpenseAgent = (prompt, options) => runAgent(agent, prompt, options);
