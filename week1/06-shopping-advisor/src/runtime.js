// runtime.js - the REAL wiring: Gemini model + 4 custom tools + Tavily, each created ONCE per process.
import { ChatGoogle } from "@langchain/google";
import { TavilySearch } from "@langchain/tavily";
import { config, assertConfig } from "./config.js";
import { products } from "./catalogData.js";
import { createShoppingTools } from "./tools.js";
import { createShoppingAgent, runAgent } from "./agent.js";

assertConfig();

const model = new ChatGoogle({
  model: config.model,
  apiKey: config.geminiApiKey,
  temperature: 0.2, // mostly factual; a little freedom for natural wording
});

// EXTERNAL evidence. It retrieves web pages; it knows nothing about our stock or prices.
// These options control HOW it searches, not whether results are true.
const tavily = new TavilySearch({
  tavilyApiKey: config.tavilyApiKey,
  maxResults: 5,        // enough to see a few offers, small enough to read
  topic: "general",     // product pages and reviews are general web content, not news
  searchDepth: "basic", // "advanced" costs more credits for richer snippets
  country: "india",     // store prices are INR: bias results toward the Indian market
});

const agent = createShoppingAgent({ model, tools: [...createShoppingTools({ catalog: products }), tavily] });

export const runShoppingAgent = (prompt, options) =>
  runAgent(agent, prompt, { timeoutMs: config.requestTimeoutMs, ...options });
