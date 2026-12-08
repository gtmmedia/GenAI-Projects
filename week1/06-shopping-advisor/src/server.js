// server.js - entry point. Wires the REAL agent (Gemini + custom tools + Tavily) into the app.
import { config } from "./config.js";
import { runShoppingAgent } from "./runtime.js"; // also validates env vars at import time
import { createApp } from "./app.js";

const app = createApp(runShoppingAgent, { rateLimit: { limit: config.rateLimitPerMinute } });

const server = app.listen(config.port, () => {
  console.log(`Shopping advisor API listening on http://localhost:${config.port}`);
  console.log(
    `Model: ${config.model} (Gemini key loaded: ${Boolean(config.geminiApiKey)}, Tavily key loaded: ${Boolean(config.tavilyApiKey)})`
  ); // never print the keys themselves
  console.log(`Rate limit: ${config.rateLimitPerMinute || "off"} requests/min per IP | request timeout: ${config.requestTimeoutMs} ms`);
});

// Graceful shutdown: stop accepting new connections, let in-flight requests finish.
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    console.log(`${signal} received, shutting down...`);
    server.close(() => process.exit(0));
  });
}
