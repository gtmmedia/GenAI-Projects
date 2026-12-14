import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { startTestEnv, makeFakeModel, deadlineIn, planWithDays, NOW } from "../helpers/testEnv.js";
import { StudyPlan } from "../../src/models/StudyPlan.js";
import { StudyGoal } from "../../src/models/StudyGoal.js";

let env;
before(async () => { env = await startTestEnv(); });
after(async () => { await env.close(); });
beforeEach(() => env.reset());

const preview = (goalId) => env.api("POST", "/api/plans/preview", { goalId: String(goalId) });
const confirm = (body) => env.api("POST", "/api/plans/confirm", body);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Preview, then return the exact body a student would send to confirm.
async function approved(goal) {
  const p = (await preview(goal._id)).json;
  return { goalId: p.goalId, goalVersion: p.goalVersion, generatedPlan: p.generatedPlan };
}

test("CONFIRM: approved preview -> 201 and exactly ONE saved plan with the right goalId, text and source 'ai'", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  const { status, json } = await confirm(body);
  assert.equal(status, 201);
  assert.equal(json.goalId, String(goal._id));
  assert.equal(json.generatedPlan, body.generatedPlan);
  assert.equal(json.source, "ai");
  assert.ok(json._id && json.createdAt);
  assert.ok(!("idempotencyKey" in json) && !("__v" in json)); // internal fields never leave the server

  // verify against the DATABASE, not just the response
  assert.equal(await env.countPlans(), 1);
  const saved = await StudyPlan.findById(json._id).lean();
  assert.equal(String(saved.goalId), String(goal._id));
  assert.equal(saved.generatedPlan, body.generatedPlan);
  assert.equal(saved.source, "ai");
});

test("CONFIRM never calls the model (saving an approved draft costs no AI call)", async () => {
  const model = env.useModel(makeFakeModel());
  const goal = await env.makeGoal();
  const body = await approved(goal);
  assert.equal(model.calls.length, 1); // the preview
  await confirm(body);
  assert.equal(model.calls.length, 1); // still 1: confirm did not call Gemini
});

test("CONFIRM stores an EDITED draft exactly as submitted (the student may change the text)", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  const edited = `${body.generatedPlan}\nMy own note: skip Redux if tired.`;
  const { json } = await confirm({ ...body, generatedPlan: edited });
  assert.equal(json.generatedPlan, edited);
});

test("CONFIRM: the client cannot choose the 'source' or inject other fields", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  const { json } = await confirm({ ...body, source: "manual", idempotencyKey: "hack", _id: "6b1e4415d57fef21f0cde4b5", createdAt: "2000-01-01" });
  assert.equal(json.source, "ai");
  assert.notEqual(json._id, "6b1e4415d57fef21f0cde4b5");
  assert.ok(new Date(json.createdAt).getFullYear() >= 2026);
});

test("STALE: goal edited after preview -> 409, nothing saved; a NEW preview then confirms fine", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  await sleep(5);
  assert.equal((await env.api("PATCH", `/api/goals/${goal._id}`, { hoursPerDay: 3 })).status, 200);

  const stale = await confirm(body);
  assert.equal(stale.status, 409);
  assert.match(stale.json.error, /new preview/i);
  assert.equal(await env.countPlans(), 0);

  const fresh = await approved(goal);
  assert.equal((await confirm(fresh)).status, 201);
  assert.equal(await env.countPlans(), 1);
});

test("STALE: ANY edit counts - even one made straight in the database, not through the API", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  await sleep(5);
  await StudyGoal.findByIdAndUpdate(goal._id, { title: "Renamed" });
  assert.equal((await confirm(body)).status, 409);
  assert.equal(await env.countPlans(), 0);
});

test("NOT stale: a 'save' that changes nothing does not bump the version, so the preview stays valid", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  await sleep(5);
  await env.api("PATCH", `/api/goals/${goal._id}`, { hoursPerDay: 1.5 }); // same value as before
  assert.equal((await confirm(body)).status, 201);
});

test("goalVersion is compared as an INSTANT: the same moment written with a +00:00 offset is accepted", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  const otherSpelling = body.goalVersion.replace("Z", "+00:00"); // same instant, different text
  assert.notEqual(otherSpelling, body.goalVersion);
  assert.equal((await confirm({ ...body, goalVersion: otherSpelling })).status, 201);
});

test("goalVersion one millisecond off is STALE (the comparison is exact, not approximate)", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  const off = new Date(new Date(body.goalVersion).getTime() + 1).toISOString();
  assert.equal((await confirm({ ...body, goalVersion: off })).status, 409);
  assert.equal(await env.countPlans(), 0);
});

test("REVALIDATION: the deadline passes between preview and confirm -> 400, nothing saved", async () => {
  const goal = await env.makeGoal({ deadline: deadlineIn(1) });
  const body = await approved(goal);
  env.setNow(() => new Date(NOW.getTime() + 3 * 86_400_000)); // three days later: the deadline is behind us
  const r = await confirm(body);
  assert.equal(r.status, 400);
  assert.match(r.json.error, /already passed/);
  assert.equal(await env.countPlans(), 0);
});

test("CONFIRM: goal deleted after preview -> 404", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  await StudyGoal.deleteOne({ _id: goal._id });
  assert.equal((await confirm(body)).status, 404);
  assert.equal(await env.countPlans(), 0);
});

const base = { goalVersion: "2026-12-13T10:00:00.000Z", generatedPlan: "Day 1 ..." };
const invalid = [
  ["blank text", { generatedPlan: "" }],
  ["whitespace-only text", { generatedPlan: "   \n  " }],
  ["text over 50,000 characters", { generatedPlan: "a".repeat(50_001) }],
  ["non-string text", { generatedPlan: ["Day 1"] }],
  ["missing text", { generatedPlan: undefined }],
  ["invalid goal id", { goalId: "not-an-id" }],
  ["missing goal id", { goalId: undefined }],
  ["goalVersion missing", { goalVersion: undefined }],
  ["goalVersion not a date", { goalVersion: "soon" }],
];
for (const [label, patch] of invalid) {
  test(`CONFIRM invalid (${label}) -> 400 and nothing is saved`, async () => {
    const goal = await env.makeGoal();
    const r = await confirm({ goalId: String(goal._id), ...base, ...patch });
    assert.equal(r.status, 400);
    assert.ok(r.json.details.length > 0);
    assert.equal(await env.countPlans(), 0);
  });
}

test("CONFIRM: unknown goal id -> 404", async () => {
  assert.equal((await confirm({ goalId: "6b1e4415d57fef21f0cde4b5", ...base })).status, 404);
});

test("CONFIRM: exactly 50,000 characters is accepted (the limit is inclusive)", async () => {
  const goal = await env.makeGoal();
  const p = (await preview(goal._id)).json;
  const r = await confirm({ goalId: p.goalId, goalVersion: p.goalVersion, generatedPlan: "a".repeat(50_000) });
  assert.equal(r.status, 201);
  assert.equal((await StudyPlan.findById(r.json._id).lean()).generatedPlan.length, 50_000);
});

test("the MODEL enforces the 50,000 cap too (second line of defence, bypassing the controller)", async () => {
  const goal = await env.makeGoal();
  await assert.rejects(() => StudyPlan.create({ goalId: goal._id, generatedPlan: "a".repeat(50_001) }), /maximum allowed length/);
});

// ---------- bonus: duplicate confirmations ----------
test("DUPLICATE: confirming the same approved draft twice -> 201 then 200, same plan, ONE document", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  const first = await confirm(body);
  const second = await confirm(body);
  assert.equal(first.status, 201);
  assert.equal(second.status, 200);
  assert.equal(second.json._id, first.json._id);
  assert.equal(await env.countPlans(), 1);
});

// A barrier: every caller waits here until `n` callers have arrived (or 3 s pass, so a bug cannot hang the test).
function barrier(n) {
  let arrived = 0;
  let open;
  const gate = new Promise((resolve) => { open = resolve; });
  return async () => { if (++arrived >= n) open(); await Promise.race([gate, sleep(3000)]); };
}

test("DUPLICATE RACE: five identical confirmations AT THE SAME TIME -> still exactly one document", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);

  // Make the race REAL. After each request has done its "was this draft already saved?" lookup (and found
  // nothing), it must WAIT until all five have looked. So all five go on to INSERT, and only the database's
  // UNIQUE INDEX can stop the extra four. (A plain delay is not enough: requests are staggered by a few
  // milliseconds, so the first would finish inserting before the last even looked.)
  const realFindOne = StudyPlan.findOne.bind(StudyPlan);
  const allHaveLooked = barrier(5);
  StudyPlan.findOne = async (...args) => { const found = await realFindOne(...args); await allHaveLooked(); return found; };
  let results;
  try {
    results = await Promise.all(Array.from({ length: 5 }, () => confirm(body)));
  } finally {
    delete StudyPlan.findOne;
  }

  assert.equal(await env.countPlans(), 1);
  assert.equal(results.filter((r) => r.status === 201).length, 1);
  assert.equal(results.filter((r) => r.status === 200).length, 4);
  assert.equal(new Set(results.map((r) => r.json._id)).size, 1);
});

test("a DIFFERENT approved text for the same goal is a different plan (not blocked as a duplicate)", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  assert.equal((await confirm(body)).status, 201);
  assert.equal((await confirm({ ...body, generatedPlan: `${body.generatedPlan}\nextra` })).status, 201);
  assert.equal(await env.countPlans(), 2);
});

test("after a plan is deleted, the same draft can be saved again", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  const first = await confirm(body);
  await StudyPlan.deleteOne({ _id: first.json._id });
  assert.equal((await confirm(body)).status, 201);
});

// ---------- database failures -> 500 ----------
// Temporarily make one Mongoose method throw, as if the database connection dropped.
// Assigning creates an OWN property that shadows the inherited method; deleting it restores the original.
async function withBroken(model, method, fn) {
  model[method] = () => { throw new Error("connection to 127.0.0.1:27017 lost SECRET-DETAIL"); };
  try { return await fn(); } finally { delete model[method]; }
}

test("DB ERROR while reading the goal (preview) -> 500, generic message, model not called", async () => {
  const model = env.useModel(makeFakeModel());
  const goal = await env.makeGoal();
  const r = await withBroken(StudyGoal, "findById", () => preview(goal._id));
  assert.equal(r.status, 500);
  assert.match(r.json.error, /database error/i);
  assert.ok(!JSON.stringify(r.json).includes("SECRET"));
  assert.equal(model.calls.length, 0);
});

test("DB ERROR while saving (confirm) -> 500, and no plan exists afterwards", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  const r = await withBroken(StudyPlan, "create", () => confirm(body));
  assert.equal(r.status, 500);
  assert.ok(!JSON.stringify(r.json).includes("SECRET"));
  assert.equal(await env.countPlans(), 0);
});

test("after the database recovers, the same confirmation works", async () => {
  const goal = await env.makeGoal();
  const body = await approved(goal);
  await withBroken(StudyPlan, "create", () => confirm(body));
  assert.equal((await confirm(body)).status, 201);
});
