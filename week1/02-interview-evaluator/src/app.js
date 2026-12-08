// app.js - Express app. createApp receives `invokeModel` so tests can pass a fake one.
import express from "express";
import { validateEvaluateRequest } from "./validate.js";
import { buildSystemPrompt, buildUserPrompt } from "./prompt.js";
import { cleanModelText, extractScore } from "./format.js";

export function createApp(invokeModel) {
  const app = express();
  app.use(express.json({ limit: "50kb" }));

  app.post("/interview/evaluate", async (req, res) => {
    // STEP 1: validate. Invalid input never reaches the model.
    const result = validateEvaluateRequest(req.body);
    if (!result.ok) {
      return res.status(400).json({ error: "Invalid request.", details: result.errors });
    }

    // STEP 2: call the model through LangChain. Upstream failure -> 502.
    let raw;
    try {
      raw = await invokeModel({
        systemPrompt: buildSystemPrompt(),
        userPrompt: buildUserPrompt(result.value),
      });
    } catch (err) {
      console.error("[interview/evaluate] model call failed:", err?.message ?? err);
      return res.status(502).json({ error: "The AI service is unavailable. Please try again later." });
    }

    // STEP 3: empty answer -> 502.
    if (typeof raw !== "string" || raw.trim() === "") {
      console.error("[interview/evaluate] model returned an empty answer.");
      return res.status(502).json({ error: "The AI service returned an empty answer." });
    }

    // STEP 4: the answer must contain a valid score line, otherwise the feedback is unusable.
    const text = cleanModelText(raw);
    if (extractScore(text) === null) {
      console.error("[interview/evaluate] model answer had no valid 'Score: N/10' line.");
      return res.status(502).json({ error: "The AI service returned a malformed evaluation." });
    }

    // STEP 5: success -> only { response: "<text>" }.
    return res.status(200).json({ response: text });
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
