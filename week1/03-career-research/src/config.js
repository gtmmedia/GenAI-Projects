// config.js - the ONLY place that reads environment variables.
import "dotenv/config";

export const config = {
  geminiApiKey: process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL,
  tavilyApiKey: process.env.TAVILY_API_KEY,
  port: Number(process.env.PORT) || 3000,
};

// Fail fast at startup. We print the NAME of a missing variable, never a value.
export function assertConfig() {
  const missing = [];
  if (!config.geminiApiKey) missing.push("GEMINI_API_KEY");
  if (!config.model) missing.push("GEMINI_MODEL");
  if (!config.tavilyApiKey) missing.push("TAVILY_API_KEY");
  if (missing.length > 0) {
    throw new Error(`Missing environment variable(s): ${missing.join(", ")}. See .env.example`);
  }
}
