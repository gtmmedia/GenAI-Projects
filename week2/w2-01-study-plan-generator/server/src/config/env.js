// env.js - the ONLY place that reads environment variables.
import "dotenv/config";

export const env = {
  geminiApiKey: process.env.GEMINI_API_KEY,
  geminiModel: process.env.GEMINI_MODEL,
  mongoUri: process.env.MONGODB_URI,
  port: Number(process.env.PORT) || 5000,
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
};

// Fail fast at startup. We print the NAME of a missing variable, never a value.
export function assertEnv() {
  const missing = [];
  if (!env.geminiApiKey) missing.push("GEMINI_API_KEY");
  if (!env.geminiModel) missing.push("GEMINI_MODEL");
  if (!env.mongoUri) missing.push("MONGODB_URI");
  if (missing.length > 0) throw new Error(`Missing environment variable(s): ${missing.join(", ")}. See .env.example`);
}
