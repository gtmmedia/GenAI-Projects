import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startTestEnv, deadlineIn } from "../helpers/testEnv.js";

let env;
before(async () => { env = await startTestEnv(); });
after(async () => { await env.close(); });
beforeEach(() => env.reset());

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const valid = { title: "React Fundamentals", topics: ["Hooks", "Routing", "Redux"], deadline: "2026-12-17", hoursPerDay: 1.5, proficiency: "Beginner" };

// ---------- goals API ----------
test("GOALS: create -> 201, then read back from the real database", async () => {
  const r = await env.api("POST", "/api/goals", valid);
  assert.equal(r.status, 201);
  assert.deepEqual(r.json.topics, ["Hooks", "Routing", "Redux"]);
  const got = await env.api("GET", `/api/goals/${r.json._id}`);
  assert.equal(got.status, 200);
  assert.equal(got.json.hoursPerDay, 1.5);
  assert.ok(got.json.updatedAt);
});

test("GOALS: list returns newest first", async () => {
  const a = await env.makeGoal({ title: "A" });
  await sleep(5);
  const b = await env.makeGoal({ title: "B" });
  const r = await env.api("GET", "/api/goals");
  assert.deepEqual(r.json.map((g) => g._id), [String(b._id), String(a._id)]);
});

for (const [label, patch] of [
  ["empty title", { title: "" }], ["no topics", { topics: [] }], ["bad deadline", { deadline: "someday" }],
  ["zero hours", { hoursPerDay: 0 }], ["25 hours", { hoursPerDay: 25 }], ["bad level", { proficiency: "Wizard" }],
]) {
  test(`GOALS create invalid (${label}) -> 400, nothing stored`, async () => {
    assert.equal((await env.api("POST", "/api/goals", { ...valid, ...patch })).status, 400);
    assert.equal((await env.api("GET", "/api/goals")).json.length, 0);
  });
}

test("GOALS: PATCH updates only the fields sent and bumps updatedAt", async () => {
  const goal = await env.makeGoal();
  await sleep(5);
  const r = await env.api("PATCH", `/api/goals/${goal._id}`, { hoursPerDay: 2 });
  assert.equal(r.status, 200);
  assert.equal(r.json.hoursPerDay, 2);
  assert.equal(r.json.title, goal.title);
  assert.ok(new Date(r.json.updatedAt) > goal.updatedAt);
});

test("GOALS: PATCH invalid -> 400 and the goal is unchanged; bad id -> 400; unknown id -> 404", async () => {
  const goal = await env.makeGoal();
  assert.equal((await env.api("PATCH", `/api/goals/${goal._id}`, { hoursPerDay: -3 })).status, 400);
  assert.equal((await env.api("PATCH", `/api/goals/${goal._id}`, {})).status, 400);
  assert.equal((await env.api("GET", `/api/goals/${goal._id}`)).json.hoursPerDay, 1.5);
  assert.equal((await env.api("PATCH", "/api/goals/xyz", { hoursPerDay: 2 })).status, 400);
  assert.equal((await env.api("GET", "/api/goals/abcdefghijkl")).status, 400);
  assert.equal((await env.api("PATCH", "/api/goals/6b1e4415d57fef21f0cde4b5", { hoursPerDay: 2 })).status, 404);
});

// ---------- plans list ----------
test("PLANS list: returns saved plans, newest first, filterable by goal; bad filter -> 400", async () => {
  const g1 = await env.makeGoal({ title: "One" });
  const g2 = await env.makeGoal({ title: "Two" });
  for (const g of [g1, g2, g1]) {
    const p = (await env.api("POST", "/api/plans/preview", { goalId: String(g._id) })).json;
    await env.api("POST", "/api/plans/confirm", { goalId: p.goalId, goalVersion: p.goalVersion, generatedPlan: `${p.generatedPlan}\n${Math.random()}` });
    await sleep(3);
  }
  assert.equal((await env.api("GET", "/api/plans")).json.length, 3);
  const only1 = await env.api("GET", `/api/plans?goalId=${g1._id}`);
  assert.equal(only1.json.length, 2);
  assert.ok(only1.json.every((p) => p.goalId === String(g1._id)));
  assert.ok(new Date(only1.json[0].createdAt) >= new Date(only1.json[1].createdAt));
  assert.equal((await env.api("GET", "/api/plans?goalId=nope")).status, 400);
});

// ---------- general HTTP behaviour ----------
test("unknown route -> 404 JSON; wrong method on a known route -> 404 (not a crash)", async () => {
  const r = await env.api("GET", "/api/nothing");
  assert.equal(r.status, 404);
  assert.equal((await env.api("GET", "/api/plans/preview")).status, 404);
});

test("an oversized body is rejected with 400, not a crash", async () => {
  const huge = { goalId: "6b1e4415d57fef21f0cde4b5", goalVersion: "2026-12-13T10:00:00Z", generatedPlan: "a".repeat(400_000) };
  assert.equal((await env.api("POST", "/api/plans/confirm", huge)).status, 400);
});

test("CORS: the configured client origin is allowed; the preflight succeeds", async () => {
  const { createApp } = await import("../../src/app.js");
  const app = createApp({ invokeModel: async () => "x", clientOrigin: "http://localhost:5173" }).listen(0);
  try {
    const res = await fetch(`http://localhost:${app.address().port}/api/plans`, { method: "OPTIONS", headers: { Origin: "http://localhost:5173", "Access-Control-Request-Method": "POST" } });
    assert.ok(res.status < 300);
    assert.equal(res.headers.get("access-control-allow-origin"), "http://localhost:5173");
  } finally { app.close(); }
});

test("errors never contain stack traces or file paths", async () => {
  const r = await env.api("POST", "/api/plans/preview", { goalId: "6b1e4415d57fef21f0cde4b5" });
  assert.ok(!/\bat \S+ \(|node_modules|\/home\//.test(JSON.stringify(r.json)));
});
