import { test } from "node:test";
import assert from "node:assert/strict";
import { validateAnalyzeRequest } from "../src/validate.js";

const ok = { targetRole: "Backend Developer", currentSkills: ["JavaScript", "Node.js"], experienceLevel: "Fresher", location: "India" };

test("valid body passes and is normalised", () => {
  const r = validateAnalyzeRequest({ ...ok, targetRole: "  Backend Developer ", currentSkills: [" Node.js", "node.js", "SQL"] });
  assert.equal(r.ok, true);
  assert.equal(r.value.targetRole, "Backend Developer");
  assert.deepEqual(r.value.currentSkills, ["Node.js", "SQL"]); // trimmed + case-insensitive de-dupe
  assert.equal("weeksAvailable" in r.value, false);
});

test("EMPTY skills array is valid (a beginner)", () => {
  assert.equal(validateAnalyzeRequest({ ...ok, currentSkills: [] }).ok, true);
});

const bad = [
  ["missing targetRole", { ...ok, targetRole: undefined }],
  ["blank targetRole", { ...ok, targetRole: "   " }],
  ["numeric targetRole", { ...ok, targetRole: 5 }],
  ["missing location", { ...ok, location: undefined }],
  ["missing experienceLevel", { ...ok, experienceLevel: "" }],
  ["currentSkills missing", { ...ok, currentSkills: undefined }],
  ["currentSkills is a string", { ...ok, currentSkills: "JavaScript, Node" }],
  ["currentSkills has a number", { ...ok, currentSkills: ["JS", 3] }],
  ["currentSkills has a blank", { ...ok, currentSkills: ["JS", "  "] }],
  ["currentSkills has an object", { ...ok, currentSkills: [{ a: 1 }] }],
  ["too many skills", { ...ok, currentSkills: Array.from({ length: 51 }, (_, i) => `s${i}`) }],
  ["skill too long", { ...ok, currentSkills: ["x".repeat(51)] }],
  ["role too long", { ...ok, targetRole: "x".repeat(101) }],
  ["weeksAvailable is a string", { ...ok, weeksAvailable: "4" }],
  ["weeksAvailable is 0", { ...ok, weeksAvailable: 0 }],
  ["weeksAvailable is 13", { ...ok, weeksAvailable: 13 }],
  ["weeksAvailable is 2.5", { ...ok, weeksAvailable: 2.5 }],
  ["array body", [ok]],
  ["null body", null],
];
for (const [name, body] of bad) {
  test(`invalid: ${name}`, () => {
    const r = validateAnalyzeRequest(body);
    assert.equal(r.ok, false);
    assert.ok(r.errors.length > 0);
  });
}

test("bonus: weeksAvailable 1..12 accepted; null/undefined means not provided", () => {
  assert.equal(validateAnalyzeRequest({ ...ok, weeksAvailable: 1 }).value.weeksAvailable, 1);
  assert.equal(validateAnalyzeRequest({ ...ok, weeksAvailable: 12 }).value.weeksAvailable, 12);
  assert.equal("weeksAvailable" in validateAnalyzeRequest({ ...ok, weeksAvailable: null }).value, false);
});
