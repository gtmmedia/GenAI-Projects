// config.js - the ONLY place that reads environment variables.
// "dotenv/config" loads the .env file into process.env as a side effect.
import "dotenv/config";

export const config = {
  apiKey: process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL,
  port: Number(process.env.PORT) || 3000,
};

// Fail fast at startup with a clear message, instead of failing on the first
// customer request. Note: we print the NAME of the missing variable, never its value.
export function assertConfig() {
  const missing = [];
  if (!config.apiKey) missing.push("GEMINI_API_KEY");
  if (!config.model) missing.push("GEMINI_MODEL");
  if (missing.length > 0) {
    throw new Error(`Missing environment variable(s): ${missing.join(", ")}. See .env.example`);
  }
}
