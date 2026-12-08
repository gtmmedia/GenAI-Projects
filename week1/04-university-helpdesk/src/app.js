// app.js - Express app. createApp receives `runHelpdeskAgent` so tests can inject a fake.
import express from "express";
import { validateChatRequest } from "./validate.js";
import { summarizeTrace, getFinalText, formatTrace } from "./trace.js";

export function createApp(runHelpdeskAgent) {
  const app = express();
  app.use(express.json({ limit: "10kb" }));

  app.post("/helpdesk/chat", async (req, res) => {
    // STEP 1: validate. Invalid input never reaches the model.
    const result = validateChatRequest(req.body);
    if (!result.ok) {
      return res.status(400).json({ error: "Invalid request.", details: result.errors });
    }

    // STEP 2: run the agent. Any upstream failure (model, network, step limit) -> 502.
    let messages;
    try {
      messages = await runHelpdeskAgent(result.value.prompt);
    } catch (err) {
      console.error("[helpdesk/chat] agent run failed:", err?.message ?? err);
      return res.status(502).json({ error: "The AI service is unavailable. Please try again later." });
    }

    // STEP 3: log what the agent actually did (intermediate messages stay on the server).
    formatTrace(summarizeTrace(messages)).forEach((line) => console.log(line));

    // STEP 4: return ONLY the final answer text.
    const finalText = getFinalText(messages);
    if (finalText === null) {
      console.error("[helpdesk/chat] agent produced no final text.");
      return res.status(502).json({ error: "The AI service returned an empty answer." });
    }
    return res.status(200).json({ response: finalText });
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
