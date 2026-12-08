// server.js - entry point. Wires the REAL agent (Gemini + expense tools) into the app.
import { config } from "./config.js";
import { runExpenseAgent } from "./runtime.js"; // also validates env vars at import time
import { createApp } from "./app.js";

const app = createApp(runExpenseAgent);

app.listen(config.port, () => {
  console.log(`Expense assistant API listening on http://localhost:${config.port}`);
  console.log(`Model: ${config.model} (API key loaded: ${Boolean(config.apiKey)})`); // never print the key
});
