// seed.js - creates the synthetic goal from the assignment: React, topics Hooks / Routing / Redux,
// deadline FOUR calendar days after today (UTC), 1.5 hours per day, Beginner.
// Safe to run again: it updates the same goal (found by title) so you never collect duplicates.
//   npm run seed
import { env } from "../src/config/env.js";
import { connectDb, disconnectDb } from "../src/config/db.js";
import { StudyGoal } from "../src/models/StudyGoal.js";
import { SEED_TITLE } from "./seedConfig.js";

if (!env.mongoUri) throw new Error("Missing MONGODB_URI. See .env.example");
await connectDb(env.mongoUri);

const now = new Date();
const deadline = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 4)); // today + 4 days, 00:00 UTC

const goal = await StudyGoal.findOneAndUpdate(
  { title: SEED_TITLE },
  { title: SEED_TITLE, topics: ["Hooks", "Routing", "Redux"], deadline, hoursPerDay: 1.5, proficiency: "Beginner" },
  { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
);

console.log("Seeded goal (synthetic data):");
console.log(`  id          ${goal._id}`);
console.log(`  title       ${goal.title}`);
console.log(`  topics      ${goal.topics.join(", ")}`);
console.log(`  deadline    ${goal.deadline.toISOString().slice(0, 10)}  (today + 4 days -> 5 inclusive days)`);
console.log(`  hoursPerDay ${goal.hoursPerDay}   proficiency ${goal.proficiency}`);
await disconnectDb();
