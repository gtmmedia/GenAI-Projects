import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { summarizeTrace, getFinalText, formatTrace } from "../src/trace.js";
import { createApp } from "../src/app.js";
import { validateChatRequest } from "../src/validate.js";

const ask = (...topics) =>
  new AIMessage({ content: "", tool_calls: topics.map((t, i) => ({ name: "get_university_information", args: { topic: t }, id: `c${i}` })) });
const result = (id, obj, status) =>
  new ToolMessage({ content: JSON.stringify(obj), name: "get_university_information", tool_call_id: id, ...(status ? { status } : {}) });

test("summarizeTrace: two parallel calls, one found and one not found", () => {
  const t = summarizeTrace([
    new HumanMessage("q"),
    ask("examination", "wifi"),
    result("c0", { found: true, topic: "examination", information: "x" }),
    result("c1", { found: false, requestedTopic: "wifi" }),
    new AIMessage("done"),
  ]);
  assert.equal(t.requested, 2);
  assert.deepEqual(t.calls.map((c) => c.outcome), ["found", "not_found"]);
  assert.equal(t.calls[0].matchedTopic, "examination");
  assert.equal(t.calls[1].topic, "wifi");
});

test("summarizeTrace: a tool message with status 'error' (Zod failure) is an error", () => {
  const bad = new ToolMessage({ content: "Error invoking tool ...", name: "get_university_information", tool_call_id: "c0", status: "error" });
  const t = summarizeTrace([new HumanMessage("q"), ask("x"), bad, new AIMessage("done")]);
  assert.equal(t.calls[0].outcome, "error");
});

test("summarizeTrace: no tool calls -> empty, and the log shows a WARNING", () => {
  const t = summarizeTrace([new HumanMessage("q"), new AIMessage("answer from memory")]);
  assert.equal(t.calls.length, 0);
  assert.match(formatTrace(t)[0], /WARNING/);
});

test("formatTrace: summary line plus one line per call", () => {
  const lines = formatTrace(summarizeTrace([ask("fees"), result("c0", { found: true, topic: "fees", information: "x" }), new AIMessage("ok")]));
  assert.match(lines[0], /executed: 1 \(found: 1, not found: 0, errors: 0\)/);
  assert.match(lines[1], /topic="fees" -> found \(fees\)/);
});

test("getFinalText: last AI message without tool calls; null if none", () => {
  assert.equal(getFinalText([new HumanMessage("h"), ask("fees"), result("c0", { found: true, topic: "fees" }), new AIMessage(" FINAL ")]), "FINAL");
  assert.equal(getFinalText([new HumanMessage("h"), ask("fees")]), null);
  assert.equal(getFinalText([new AIMessage("  ")]), null);
});

test("validateChatRequest", () => {
  assert.equal(validateChatRequest({ prompt: "  hi " }).value.prompt, "hi");
  for (const bad of [{}, { prompt: "" }, { prompt: "   " }, { prompt: 5 }, { prompt: ["a"] }, { prompt: "x".repeat(1001) }, [], null]) {
    assert.equal(validateChatRequest(bad).ok, false);
  }
});

// ---------- App with a FAKE agent ----------
let server, baseUrl, calls, behaviour;
before(() => {
  const fake = async (prompt) => { calls.push(prompt); return behaviour(prompt); };
  server = createApp(fake).listen(0);
  baseUrl = `http://localhost:${server.address().port}`;
});
after(() => server.close());
const reset = (b) => { calls = []; behaviour = b; };
async function post(body, raw = false) {
  const res = await fetch(`${baseUrl}/helpdesk/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: raw ? body : JSON.stringify(body) });
  return { status: res.status, json: await res.json() };
}

test("200: only { response } with the FINAL text, no raw tool JSON", async () => {
  reset(async () => [new HumanMessage("q"), ask("fees"), result("c0", { found: true, topic: "fees", information: "SECRET-TOOL-JSON" }), new AIMessage("Fees are due December 5.")]);
  const { status, json } = await post({ prompt: "When must I pay fees?" });
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(json), ["response"]);
  assert.equal(json.response, "Fees are due December 5.");
  assert.ok(!JSON.stringify(json).includes("SECRET-TOOL-JSON"));
  assert.equal(calls[0], "When must I pay fees?");
});

for (const [name, body] of [["missing prompt", {}], ["empty prompt", { prompt: "" }], ["whitespace prompt", { prompt: "   " }], ["numeric prompt", { prompt: 42 }], ["array body", ["hi"]]]) {
  test(`invalid: ${name} -> 400, agent NEVER invoked`, async () => {
    reset(async () => [new AIMessage("x")]);
    const { status, json } = await post(body);
    assert.equal(status, 400);
    assert.ok(json.details.length > 0);
    assert.equal(calls.length, 0);
  });
}

test("malformed JSON -> 400", async () => {
  reset(async () => [new AIMessage("x")]);
  assert.equal((await post("{ nope", true)).status, 400);
  assert.equal(calls.length, 0);
});

test("agent throws -> 502 with a generic message", async () => {
  reset(async () => { throw new Error("SECRET internal detail"); });
  const { status, json } = await post({ prompt: "hi" });
  assert.equal(status, 502);
  assert.ok(!JSON.stringify(json).includes("SECRET"));
});

test("agent returns no final text -> 502", async () => {
  reset(async () => [new HumanMessage("q"), new AIMessage("   ")]);
  assert.equal((await post({ prompt: "hi" })).status, 502);
});
