import { test } from "node:test";
import assert from "node:assert/strict";
import { withTimeout } from "../src/agent.js";

const later = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));

test("withTimeout: resolves with the value when the work finishes in time", async () => {
  assert.equal(await withTimeout(later(10, "done"), 500), "done");
});

test("withTimeout: rejects at the deadline when the work is too slow (does not wait for it)", async () => {
  const started = Date.now();
  await assert.rejects(() => withTimeout(later(600, "late"), 40), /timed out after 40 ms/);
  assert.ok(Date.now() - started < 300);
});

test("withTimeout: a falsy timeout means no limit (returns the original promise)", async () => {
  assert.equal(await withTimeout(later(10, "ok"), 0), "ok");
  assert.equal(await withTimeout(later(10, "ok"), undefined), "ok");
});

test("withTimeout: a rejection from the work itself passes through unchanged", async () => {
  await assert.rejects(() => withTimeout(Promise.reject(new Error("boom")), 500), /boom/);
});
