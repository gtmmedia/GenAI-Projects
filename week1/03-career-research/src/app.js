// app.js - Express app. createApp receives `runResearchAgent` so tests can inject a fake.
import express from "express";
import { validateAnalyzeRequest } from "./validate.js";
import { buildUserMessage } from "./prompt.js";
import { summarizeTrace, getFinalText, formatTrace } from "./trace.js";
import { groundResponse } from "./grounding.js";

export function createApp(runResearchAgent) {
  const app = express();
  app.use(express.json({ limit: "20kb" }));

  app.post("/career/analyze", async (req, res) => {
    // STEP 1: validate. Invalid input never reaches the model or the search API.
    const result = validateAnalyzeRequest(req.body);
    if (!result.ok) {
      return res.status(400).json({ error: "Invalid request.", details: result.errors });
    }

    // STEP 2: run the agent. Any upstream failure (model, network, recursion limit) -> 502.
    let messages;
    try {
      messages = await runResearchAgent(buildUserMessage(result.value));
    } catch (err) {
      console.error("[career/analyze] agent run failed:", err?.message ?? err);
      return res.status(502).json({ error: "The AI service is unavailable. Please try again later." });
    }

    // STEP 3: inspect what the agent actually did, and log it (screenshot this for your submission).
    const trace = summarizeTrace(messages);
    formatTrace(trace).forEach((line) => console.log(line));

    // STEP 4: extract the final answer text only. Raw tool messages are never returned.
    const finalText = getFinalText(messages);
    if (finalText === null) {
      console.error("[career/analyze] agent produced no final text.");
      return res.status(502).json({ error: "The AI service returned an empty answer." });
    }

    // STEP 5: verify links and add a disclosure if there was no evidence.
    const grounded = groundResponse(finalText, trace);
    if (grounded.removedUrls.length > 0) {
      console.log(`[trace] removed ${grounded.removedUrls.length} URL(s) not found in search results`);
    }
    if (grounded.disclosure) console.log("[trace] disclosure added: no successful search");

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
