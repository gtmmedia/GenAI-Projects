import { test } from "node:test";
import assert from "node:assert/strict";
import { validatePreviewBody, validateConfirmBody, validateGoalBody, MAX_PLAN_LENGTH } from "../../src/validators/planValidators.js";
import { isObjectIdString } from "../../src/utils/objectId.js";
import { AppError } from "../../src/utils/AppError.js";

const ID = "6b1e4415d57fef21f0cde4b5";
const VERSION = "2026-12-13T10:00:00.000Z";
const isBad = (e) => e instanceof AppError && e.status === 400 && Array.isArray(e.details) && e.details.length > 0;

test("isObjectIdString: 24 hex only. A 12-character string (which mongoose.isValidObjectId accepts!) is rejected", () => {
  assert.equal(isObjectIdString(ID), true);
  assert.equal(isObjectIdString(ID.toUpperCase()), true);
  for (const v of ["abcdefghijkl", "123", "", ID + "0", "zzzzzzzzzzzzzzzzzzzzzzzz", 123, null, undefined, {}, [ID]]) assert.equal(isObjectIdString(v), false, String(v));
});

test("preview body: needs a valid goalId, nothing else; extra fields are ignored", () => {
  assert.deepEqual(validatePreviewBody({ goalId: ID, hoursPerDay: 99, deadline: "2099-01-01" }), { goalId: ID });
  for (const body of [{}, { goalId: "abc" }, { goalId: 5 }, null, [], "x"]) assert.throws(() => validatePreviewBody(body), isBad);
});

test("confirm body: valid input is returned unchanged (the text is stored exactly as submitted)", () => {
  const text = "  Day 1: ...\n";
  const v = validateConfirmBody({ goalId: ID, goalVersion: VERSION, generatedPlan: text });
  assert.equal(v.generatedPlan, text);
  assert.equal(v.goalVersionMs, new Date(VERSION).getTime());
});

const confirmBad = [
  ["blank text", { generatedPlan: "" }],
  ["whitespace-only text", { generatedPlan: " \n\t " }],
  ["numeric text", { generatedPlan: 42 }],
  ["missing text", { generatedPlan: undefined }],
  ["text over 50,000 characters", { generatedPlan: "a".repeat(MAX_PLAN_LENGTH + 1) }],
  ["bad goalId", { goalId: "nope" }],
  ["missing goalVersion", { goalVersion: undefined }],
  ["goalVersion not a date", { goalVersion: "yesterday-ish" }],
  ["goalVersion a number", { goalVersion: 1765620000000 }],
];
for (const [label, patch] of confirmBad) {
  test(`confirm body invalid: ${label}`, () => assert.throws(() => validateConfirmBody({ goalId: ID, goalVersion: VERSION, generatedPlan: "Day 1", ...patch }), isBad));
}

test("confirm body: exactly 50,000 characters is allowed", () => {
  assert.equal(validateConfirmBody({ goalId: ID, goalVersion: VERSION, generatedPlan: "a".repeat(MAX_PLAN_LENGTH) }).generatedPlan.length, MAX_PLAN_LENGTH);
});

test("goal body (create): all fields required and typed", () => {
  const ok = { title: " React ", topics: [" Hooks ", "Routing"], deadline: "2026-12-20", hoursPerDay: 1.5, proficiency: "Beginner" };
  const v = validateGoalBody(ok, { partial: false });
  assert.equal(v.title, "React");
  assert.deepEqual(v.topics, ["Hooks", "Routing"]);
  assert.ok(v.deadline instanceof Date);
  for (const patch of [{ title: "" }, { topics: [] }, { topics: ["ok", ""] }, { topics: "Hooks" }, { deadline: "not a date" }, { hoursPerDay: 0 }, { hoursPerDay: 25 }, { hoursPerDay: "2" }, { proficiency: "Expert" }]) {
    assert.throws(() => validateGoalBody({ ...ok, ...patch }, { partial: false }), isBad, JSON.stringify(patch));
  }
});

test("goal body (partial update): only the fields sent are validated; empty update is rejected", () => {
  assert.deepEqual(validateGoalBody({ hoursPerDay: 2 }, { partial: true }), { hoursPerDay: 2 });
  assert.throws(() => validateGoalBody({}, { partial: true }), isBad);
  assert.throws(() => validateGoalBody({ hoursPerDay: -1 }, { partial: true }), isBad);
  assert.throws(() => validateGoalBody({ unknownField: 1 }, { partial: true }), isBad);
});
