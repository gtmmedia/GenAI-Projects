// evidence.js - produces the "evidence of model invocation and MongoDB persistence" for your submission.
// It calls your RUNNING server and prints how many StudyPlan documents exist before and after each step.
//   Terminal 1: npm start      Terminal 2: npm run seed && npm run evidence
import { env } from "../src/config/env.js";
import { connectDb, disconnectDb } from "../src/config/db.js";
import { StudyGoal } from "../src/models/StudyGoal.js";
import { StudyPlan } from "../src/models/StudyPlan.js";
import { SEED_TITLE } from "./seedConfig.js";

const base = process.env.API_URL || `http://localhost:${env.port}`;
if (!env.mongoUri) throw new Error("Missing MONGODB_URI. See .env.example");
await connectDb(env.mongoUri);

const goal = process.env.GOAL_ID ? await StudyGoal.findById(process.env.GOAL_ID) : await StudyGoal.findOne({ title: SEED_TITLE });
if (!goal) throw new Error("No goal found. Run `npm run seed` first (or set GOAL_ID).");

const goalId = goal._id.toString();
const count = () => StudyPlan.countDocuments({ goalId });
const post = async (path, body) => {
  const res = await fetch(`${base}/api/plans/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, json: await res.json() };
};
const line = (label, value) => console.log(`${label.padEnd(46)} ${value}`);

console.log(`Goal ${goalId}\n`);
line("StudyPlan documents BEFORE", await count());

const first = await post("preview", { goalId });
line("POST /preview -> HTTP", `${first.status}  (days=${first.json.days}, availableHours=${first.json.availableHours})`);
line("StudyPlan documents after preview", `${await count()}   <- must be unchanged`);

const second = await post("preview", { goalId });
line("POST /preview again (regenerate) -> HTTP", second.status);
line("StudyPlan documents after regenerate", `${await count()}   <- must be unchanged`);

if (first.status !== 200) { console.log("\nPreview failed:", first.json); await disconnectDb(); process.exit(1); }

const confirm = await post("confirm", { goalId, goalVersion: first.json.goalVersion, generatedPlan: first.json.generatedPlan });
line("POST /confirm -> HTTP", `${confirm.status}  (201 = created)`);
line("StudyPlan documents after confirm", `${await count()}   <- exactly one more`);

const again = await post("confirm", { goalId, goalVersion: first.json.goalVersion, generatedPlan: first.json.generatedPlan });
line("POST /confirm AGAIN (double click) -> HTTP", `${again.status}  (200 = already saved)`);
line("StudyPlan documents after duplicate", `${await count()}   <- still the same`);

const saved = await StudyPlan.findById(confirm.json._id).lean();
console.log("\nSaved document read straight from MongoDB:");
console.log(`  _id ${saved._id}  goalId ${saved.goalId}  source "${saved.source}"  length ${saved.generatedPlan.length}`);
console.log(`  first line: ${saved.generatedPlan.split("\n")[0]}`);
await disconnectDb();
