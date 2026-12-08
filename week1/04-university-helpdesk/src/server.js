// server.js - entry point. Wires the REAL agent (Gemini + custom tool) into the app.
import { config } from "./config.js";
import { runHelpdeskAgent } from "./runtime.js"; // also validates env vars at import time
import { createApp } from "./app.js";

const app = createApp(runHelpdeskAgent);

app.listen(config.port, () => {
  console.log(`University helpdesk API listening on http://localhost:${config.port}`);
  console.log(`Model: ${config.model} (API key loaded: ${Boolean(config.apiKey)})`); // never print the key
});
