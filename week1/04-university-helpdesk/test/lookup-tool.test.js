import { test } from "node:test";
import assert from "node:assert/strict";
import { lookupUniversityInformation, normalizeTopic } from "../src/lookup.js";
import { createUniversityTool, TOOL_NAME } from "../src/tools.js";
import { buildSystemPrompt } from "../src/prompt.js";
import { universityInformation } from "../src/universityData.js";

// ---------- Step 2: the plain function, before any AI ----------
test("normalizeTopic: lowercases, trims, collapses spaces", () => {
  assert.equal(normalizeTopic("  LIBRARY   Hours "), "library hours");
});

test("exact topic is found", () => {
  const r = lookupUniversityInformation("library");
  assert.equal(r.found, true);
  assert.equal(r.information, "The library is open from 8 AM to 10 PM.");
});

for (const input of ["Library", "  FEES ", "Attendance", "scholarship", "EXAMINATION"]) {
  test(`case/space-insensitive: "${input}" is found`, () => {
    assert.equal(lookupUniversityInformation(input).found, true);
  });
}

test("tolerant match: 'library hours' -> library, 'fee' -> fees, 'exam' -> examination", () => {
  assert.equal(lookupUniversityInformation("library hours").topic, "library");
  assert.equal(lookupUniversityInformation("fee").topic, "fees");
  assert.equal(lookupUniversityInformation("exam").topic, "examination");
});

test("unknown topic -> found:false with a message and the list of valid topics (NOT an exception)", () => {
  const r = lookupUniversityInformation("hostel wifi password");
  assert.equal(r.found, false);
  assert.match(r.message, /No university information/);
  assert.deepEqual(r.availableTopics, universityInformation.map((e) => e.topic));
});

test("very short or empty input never matches everything", () => {
  assert.equal(lookupUniversityInformation("a").found, false);
  assert.equal(lookupUniversityInformation("").found, false);
  assert.equal(lookupUniversityInformation("   ").found, false);
});

test("non-string input does not crash the lookup", () => {
  assert.equal(lookupUniversityInformation(123).found, false);
  assert.equal(lookupUniversityInformation(undefined).found, false);
});

test("lookup uses the dataset passed in (facts live in data, not in code)", () => {
  const r = lookupUniversityInformation("fees", [{ topic: "fees", information: "Due December 9." }]);
  assert.equal(r.information, "Due December 9.");
});

// ---------- Step 3/4: the tool wrapper ----------
test("tool has the LLM-facing name, a description listing topics, and a schema", () => {
  const t = createUniversityTool({ log: () => {} });
  assert.equal(t.name, TOOL_NAME);
  assert.equal(TOOL_NAME, "get_university_information");
  for (const topic of ["attendance", "examination", "fees", "library", "assignments", "scholarship"]) {
    assert.ok(t.description.includes(topic), topic);
  }
  assert.ok(t.schema); // Zod schema present
});

test("tool.invoke with a valid topic returns the stored policy as JSON and logs the execution", async () => {
  const logs = [];
  const t = createUniversityTool({ log: (l) => logs.push(l) });
  const out = JSON.parse(await t.invoke({ topic: "fees" }));
  assert.equal(out.found, true);
  assert.equal(out.information, "The semester fee payment deadline is December 5.");
  assert.equal(logs.length, 1);
  assert.match(logs[0], /executed/);
  assert.match(logs[0], /requested topic="fees"/);
  assert.match(logs[0], /FOUND "fees"/);
});

test("tool.invoke with an UNKNOWN topic returns not-found (does not throw) and logs NOT FOUND", async () => {
  const logs = [];
  const t = createUniversityTool({ log: (l) => logs.push(l) });
  const out = JSON.parse(await t.invoke({ topic: "hostel wifi" }));
  assert.equal(out.found, false);
  assert.match(logs[0], /NOT FOUND/);
});

for (const [label, bad] of [["number topic", { topic: 123 }], ["missing topic", {}], ["blank topic", { topic: "   " }], ["array topic", { topic: ["library"] }], ["not an object", "library"]]) {
  test(`Zod rejects invalid tool input (${label}); the callback never runs`, async () => {
    const logs = [];
    const t = createUniversityTool({ log: (l) => logs.push(l) });
    await assert.rejects(() => t.invoke(bad), (e) => e.constructor.name === "ToolInputParsingException");
    assert.equal(logs.length, 0); // no execution, so no log line
  });
}

// ---------- Step 5: the prompt must NOT contain the policies ----------
test("system prompt lists topic names but NOT the policy text (otherwise the tool could be bypassed)", () => {
  const s = buildSystemPrompt();
  for (const topic of ["attendance", "examination", "fees", "library", "assignments", "scholarship"]) assert.ok(s.includes(topic));
  for (const leaked of ["75%", "December", "8 AM", "10 PM", "10% per day", "CGPA above 9"]) {
    assert.ok(!s.includes(leaked), `system prompt leaks policy text: ${leaked}`);
  }
  assert.match(s, /MUST come from the tool/);
});

test("tool description and schema also do not leak policy text", () => {
  const t = createUniversityTool({ log: () => {} });
  const blob = t.description + JSON.stringify(t.schema?._zod?.def ?? t.schema?.shape ?? "");
  for (const leaked of ["75%", "December", "8 AM", "10 PM"]) assert.ok(!blob.includes(leaked));
});
