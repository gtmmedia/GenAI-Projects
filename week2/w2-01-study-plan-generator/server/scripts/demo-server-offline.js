// demo-server-offline.js - runs the REAL API with a CANNED planner instead of Gemini, so you can try the
// React UI and the preview/confirm flow with no API key.
//   npm run start:offline        (needs MongoDB; does NOT need GEMINI_* variables)
// The text it returns is NOT written by an AI, and says so on its first line.
import { env } from "../src/config/env.js";
import { connectDb } from "../src/config/db.js";
import { createApp } from "../src/app.js";

// Reads the facts out of the prompt that goalPrompt.js builds and writes a tidy fake plan.
async function cannedModel({ userPrompt }) {
  const days = [...userPrompt.matchAll(/^Day (\d+) = (\d{4}-\d{2}-\d{2})$/gm)].map((m) => ({ n: Number(m[1]), date: m[2] }));
  const hours = Number(userPrompt.match(/Study time per day: ([\d.]+) hours/)?.[1] ?? 1);
  const topics = [...userPrompt.matchAll(/^- (.+)$/gm)].map((m) => m[1]);
  const minutes = Math.round(hours * 60);
  const learn = Math.round(minutes * 0.4);
  const revise = Math.round(minutes * 0.2);
  const practice = minutes - learn - revise;

  const lines = ["[OFFLINE DEMO PLAN - not written by an AI]"];
  for (const { n, date } of days) {
    const last = n === days.length;
    const topic = topics[(n - 1) % Math.max(topics.length, 1)] ?? "your topics";
    lines.push(`Day ${n} (${date}) - ${last ? "Final revision" : topic}`);
    lines.push(last ? `- Revise every topic and redo your weakest exercises (${minutes} min)` : `- Learn the core ideas of ${topic} (${learn} min)`);
    if (!last) {
      lines.push(`- Practice: build a small exercise using ${topic} (${practice} min)`);
      lines.push(`- Revision: quickly review what you learned yesterday (${revise} min)`);
    }
  }
  lines.push("Keep going, one day at a time!");
  return lines.join("\n");
}

if (!env.mongoUri) throw new Error("Missing MONGODB_URI. See .env.example");
await connectDb(env.mongoUri);
createApp({ invokeModel: cannedModel, clientOrigin: env.clientOrigin }).listen(env.port, () => {
  console.log("=".repeat(70));
  console.log(" OFFLINE DEMO MODE: plans come from a canned template, NOT from Gemini.");
  console.log("=".repeat(70));
  console.log(`StudyPilot API listening on http://localhost:${env.port}`);
});
