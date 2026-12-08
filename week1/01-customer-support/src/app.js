// app.js - the Express app: routes + the order of checks.
//
// createApp receives `generateText` as an argument ("dependency injection").
//   - In production, server.js passes the REAL Gemini function.
//   - In tests, we pass a FAKE function, so tests are free, fast and need no API key.
import express from "express";
import { validateSupportRequest } from "./validate.js";
import { buildSystemInstruction, buildUserPrompt } from "./prompt.js";

export function createApp(generateText) {
  const app = express();

  // Parses JSON bodies into req.body. Malformed JSON throws -> handled by the error middleware below.
  app.use(express.json({ limit: "20kb" }));

  app.post("/support/reply", async (req, res) => {
    // STEP 1: validate. An invalid request must never reach the (paid) model.
    const result = validateSupportRequest(req.body);
    if (!result.ok) {
      return res.status(400).json({ error: "Invalid request.", details: result.errors });
    }

    // STEP 2: call the model. Only upstream failures are caught here -> 502.
    let text;
    try {
      text = await generateText({
        systemInstruction: buildSystemInstruction(),
        prompt: buildUserPrompt(result.value),
      });
    } catch (err) {
      // Log the real reason for developers, but send a generic message to the client
      // (raw SDK errors can leak internal details).
      console.error("[support/reply] Gemini call failed:", err?.message ?? err);
      return res.status(502).json({ error: "The AI service is unavailable. Please try again later." });
    }

    // STEP 3: the call "succeeded" but the answer may be empty (e.g. blocked by safety filters).
    if (typeof text !== "string" || text.trim() === "") {
      console.error("[support/reply] Gemini returned an empty answer.");
      return res.status(502).json({ error: "The AI service returned an empty answer." });
    }

    // STEP 4: success -> only { response: "<text>" }, never the raw SDK object.
    return res.status(200).json({ response: text.trim() });
  });

  // Error middleware: express.json() sends malformed JSON here.
  // 4 parameters (err, req, res, next) is how Express recognises an error handler.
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
