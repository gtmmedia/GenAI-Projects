// app.js - Express app. createApp receives `runShoppingAgent` so tests can inject a fake.
import express from "express";
import { validateChatRequest } from "./validate.js";
import { summarizeTrace, getFinalText, formatTrace } from "./trace.js";
import { groundResponse } from "./grounding.js";
import { createRateLimiter } from "./rateLimit.js";

/**
 * @param {(prompt: string, options: { requestId: number }) => Promise<Array>} runShoppingAgent
 * @param {{ rateLimit?: { limit: number, windowMs?: number, now?: () => number }, log?: (line: string) => void }} [options]
 */
export function createApp(runShoppingAgent, { rateLimit = { limit: 0 }, log = console.log } = {}) {
  const app = express();
  let requestCounter = 0; // gives each request an id so log lines from one request can be matched up

  // The limiter runs FIRST, before parsing or any paid call.
  app.use("/shopping/chat", createRateLimiter(rateLimit));
  app.use(express.json({ limit: "10kb" }));

  app.post("/shopping/chat", async (req, res) => {
    const requestId = ++requestCounter;
    const prefix = `[req ${requestId}] `;

    // STEP 1: validate. Invalid input never reaches the model or the search API.
    const result = validateChatRequest(req.body);
    if (!result.ok) {
      return res.status(400).json({ error: "Invalid request.", details: result.errors });
    }

    // STEP 2: run the agent. Any upstream failure (model, search, network, step limit, timeout) -> 502.
    let messages;
    try {
      messages = await runShoppingAgent(result.value.prompt, { requestId });
    } catch (err) {
      console.error(`${prefix}agent run failed:`, err?.message ?? err);
      return res.status(502).json({ error: "The AI service is unavailable. Please try again later." });
    }

    // STEP 3: log what the agent actually did (intermediate messages stay on the server).
    const trace = summarizeTrace(messages);
    formatTrace(trace, prefix).forEach((line) => log(line));

    // STEP 4: extract ONLY the final answer text.
    const finalText = getFinalText(messages);
    if (finalText === null) {
      console.error(`${prefix}agent produced no final text.`);
      return res.status(502).json({ error: "The AI service returned an empty answer." });
    }

    // STEP 5: verify links against what search really returned; disclose a failed external search.
    const grounded = groundResponse(finalText, trace);
    if (grounded.removedUrls.length > 0) log(`${prefix}[trace] removed ${grounded.removedUrls.length} URL(s) not found in search results`);
    if (grounded.disclosure) log(`${prefix}[trace] disclosure added: external search failed`);

    return res.status(200).json({ response: grounded.text });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err?.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Invalid request.", details: ["Body is not valid JSON."] });
    }
    if (err?.type === "entity.too.large") {
      return res.status(400).json({ error: "Invalid request.", details: ["Body is too large."] });
    }
    console.error("[unexpected]", err);
    return res.status(500).json({ error: "Internal server error." });
  });

  return app;
}
