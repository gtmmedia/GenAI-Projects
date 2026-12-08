// server.js - entry point. Wires the REAL Gemini client into the app and starts listening.
import { config } from "./config.js";
import { generateText } from "./geminiClient.js"; // also validates env vars at import time
import { createApp } from "./app.js";

const app = createApp(generateText);

app.listen(config.port, () => {
  console.log(`Customer support API listening on http://localhost:${config.port}`);
  console.log(`Model: ${config.model} (API key loaded: ${Boolean(config.apiKey)})`); // never print the key
});
