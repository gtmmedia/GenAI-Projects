// testEnv.js - starts the REAL Express app against a REAL (throwaway) MongoDB database.
// Only the AI model is fake, so we can count exactly how many times it was called.
//
// Needs a running MongoDB. By default mongodb://127.0.0.1:27017 ; override with MONGODB_URI_TEST.
// Each test FILE gets its own uniquely named database, which is dropped when the file finishes.
import crypto from "node:crypto";
import mongoose from "mongoose";
import { connectDb, disconnectDb } from "../../src/config/db.js";
import { createApp } from "../../src/app.js";
import { StudyGoal } from "../../src/models/StudyGoal.js";
import { StudyPlan } from "../../src/models/StudyPlan.js";

export const NOW = new Date("2026-12-13T10:00:00Z"); // the pretend "today" for every test

// UTC midnight, `daysAhead` days after NOW.
export const deadlineIn = (daysAhead) => new Date(Date.UTC(2026, 11, 13 + daysAhead));

const DEFAULT_PLAN = (n = 5) =>
  Array.from({ length: n }, (_, i) => `Day ${i + 1} (2026-12-${13 + i}) - topic\n- practice (45 min)\n- revision (15 min)`).join("\n");
export const planWithDays = DEFAULT_PLAN;

/** A fake model. `behaviour` may return text, or throw. `.calls` records every prompt it received. */
export function makeFakeModel(behaviour = async () => DEFAULT_PLAN(5)) {
  const fake = async (args) => { fake.calls.push(args); return behaviour(args); };
  fake.calls = [];
  return fake;
}

export async function startTestEnv({ model = makeFakeModel(), now = () => NOW } = {}) {
  const base = process.env.MONGODB_URI_TEST || "mongodb://127.0.0.1:27017";
  const dbName = `studypilot_test_${crypto.randomBytes(4).toString("hex")}`;
  try {
    await connectDb(`${base}/${dbName}`);
  } catch (err) {
    throw new Error(
      `Cannot reach MongoDB at ${base} (${err.message}).\n` +
      "Start MongoDB (for example `mongod`, or `docker run -p 27017:27017 mongo`) or set MONGODB_URI_TEST. " +
      "To run only the tests that need no database: npm run test:unit"
    );
  }

  const state = { model, now: now };
  const app = createApp({ invokeModel: (args) => state.model(args), now: () => state.now() });
  const server = app.listen(0);
  const baseUrl = `http://localhost:${server.address().port}`;

  const api = async (method, path, body, { raw = false } = {}) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: raw ? body : JSON.stringify(body) }),
    });
    return { status: res.status, json: await res.json() };
  };

  return {
    api, state,
    /** swap the model for the current test, and get it back */
    useModel(m) { state.model = m; return m; },
    setNow(fn) { state.now = fn; },
    async reset() {
      await Promise.all([StudyGoal.deleteMany({}), StudyPlan.deleteMany({})]);
      state.model = makeFakeModel();
      state.now = () => NOW;
    },
    async makeGoal(overrides = {}) {
      return StudyGoal.create({
        title: "React Fundamentals", topics: ["Hooks", "Routing", "Redux"], deadline: deadlineIn(4),
        hoursPerDay: 1.5, proficiency: "Beginner", ...overrides,
      });
    },
    countPlans: (filter = {}) => StudyPlan.countDocuments(filter),
    async close() {
      server.close();
      await mongoose.connection.dropDatabase();
      await disconnectDb();
    },
  };
}
