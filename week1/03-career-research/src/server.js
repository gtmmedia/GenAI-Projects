// server.js - entry point. Wires the REAL agent (Gemini + Tavily) into the app and starts listening.
import { config } from "./config.js";
import { runResearchAgent } from "./runtime.js"; // also validates env vars at import time
import { createApp } from "./app.js";

const app = createApp(runResearchAgent);

app.listen(config.port, () => {
  console.log(`Career research API listening on http://localhost:${config.port}`);
  console.log(
    `Model: ${config.model} (Gemini key loaded: ${Boolean(config.geminiApiKey)}, Tavily key loaded: ${Boolean(config.tavilyApiKey)})`
  ); // never print the keys themselves
});
