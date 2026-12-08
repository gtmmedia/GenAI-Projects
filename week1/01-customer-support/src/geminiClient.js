// geminiClient.js - ONE reusable Gemini client for the whole process.
//
// The client is created at module level (outside any request handler), so it is
// built once when the server starts and reused by every request.
import { GoogleGenAI } from "@google/genai";
import { config, assertConfig } from "./config.js";

assertConfig();
const ai = new GoogleGenAI({ apiKey: config.apiKey });

/**
 * Send one prompt to Gemini and return the answer as a plain string.
 *
 * @param {{ systemInstruction: string, prompt: string }} input
 *   systemInstruction = standing rules (role + policy), prompt = this request's data.
 * @returns {Promise<string|undefined>} the model's text (may be empty/undefined if blocked)
 */
export async function generateText({ systemInstruction, prompt }) {
  // generateContent is an HTTP call under the hood -> it is async, so we await it.
  const response = await ai.models.generateContent({
    model: config.model,
    contents: prompt,
    config: {
      systemInstruction,
      // Lower temperature = less random wording. It does NOT make facts correct;
      // the policy text in the prompt is what keeps the facts correct.
      temperature: 0.4,
    },
  });

  // response is a big SDK object (candidates, usage metadata, ...).
  // response.text is a convenience getter that joins the text parts of the first candidate.
  // We return ONLY the string - never the whole SDK object.
  return response.text;
}
