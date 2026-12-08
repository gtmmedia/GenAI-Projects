// runtime.js - the REAL wiring: Gemini model + Tavily search, each created ONCE per process.
import { ChatGoogle } from "@langchain/google";
import { TavilySearch } from "@langchain/tavily";
import { config, assertConfig } from "./config.js";
import { createResearchAgent, runAgent } from "./agent.js";

assertConfig();

const model = new ChatGoogle({
  model: config.model,
  apiKey: config.geminiApiKey,
  temperature: 0.3, // some flexibility for writing, not too creative for factual work
});

// Search options control HOW Tavily searches. They do not make the results true.
const searchTool = new TavilySearch({
  tavilyApiKey: config.tavilyApiKey,
  maxResults: 5,        // up to 5 results per search: enough to see repetition, small enough to read
  topic: "general",     // "news" would suit headlines; job requirements are "general" web content
  searchDepth: "basic", // "advanced" gives richer snippets but costs more credits
});

const agent = createResearchAgent({ model, tools: [searchTool] });

export const runResearchAgent = (userMessage) => runAgent(agent, userMessage);
