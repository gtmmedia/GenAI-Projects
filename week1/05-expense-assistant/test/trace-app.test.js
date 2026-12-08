import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { summarizeTrace, getFinalText, formatTrace } from "../src/trace.js";
import { validateChatRequest } from "../src/validate.js";
import { createApp } from "../src/app.js";

const ask = (...calls) => new AIMessage({ content: "", tool_calls: calls.map(([name, args], i) => ({ name, args, id: `c${i}` })) });
const result = (name, id, obj, status) => new ToolMessage({ content: JSON.stringify(obj), name, tool_call_id: id, ...(status ? { status } : {}) });

test("summarizeTrace: two calls in one AI message, with their inputs and outcomes", () => {
  const t = summarizeTrace([
    new HumanMessage("q"),
    ask(["get_expense_breakdown", {}], ["get_category_expenses", { category: "rent" }]),
    result("get_expense_breakdown", "c0", { totalSpent: 1 }),
    result("get_category_expenses", "c1", { found: false }),
    new AIMessage("done"),
  ]);
  assert.equal(t.requested, 2);
  assert.deepEqual(t.calls.map((c) => [c.tool, c.outcome]), [["get_expense_breakdown", "ok"], ["get_category_expenses", "not_found"]]);
  assert.deepEqual(t.calls[1].input, { category: "rent" });
  assert.equal(t.addSucceeded, false);
});

test("summarizeTrace: add_expense outcomes - ok, refused, Zod error", () => {
  const ok = summarizeTrace([ask(["add_expense", { category: "food", amount: 5 }]), result("add_expense", "c0", { ok: true }), new AIMessage("x")]);
  assert.equal(ok.addSucceeded, true);
  const refused = summarizeTrace([ask(["add_expense", {}]), result("add_expense", "c0", { ok: false, reason: "NOT_AUTHORIZED" }), new AIMessage("x")]);
  assert.equal(refused.calls[0].outcome, "refused");
  assert.equal(refused.addSucceeded, false);
  const bad = new ToolMessage({ content: "Error invoking tool", name: "add_expense", tool_call_id: "c0", status: "error" });
  const err = summarizeTrace([ask(["add_expense", { amount: -1 }]), bad, new AIMessage("x")]);
  assert.equal(err.calls[0].outcome, "error");
  assert.equal(err.addSucceeded, false);
});

test("no tool calls -> empty trace and a WARNING line", () => {
  const t = summarizeTrace([new HumanMessage("q"), new AIMessage("answer")]);
  assert.equal(t.calls.length, 0);
  assert.match(formatTrace(t)[0], /WARNING/);
});

test("formatTrace: summary line plus one line per call with tool name and input", () => {
  const lines = formatTrace(summarizeTrace([ask(["get_budget_status", { proposedAmount: 8000 }]), result("get_budget_status", "c0", { remaining: 1 }), new AIMessage("x")]));
  assert.match(lines[0], /executed: 1 \(ok: 1, not found: 0, refused: 0, errors: 0\)/);
  assert.match(lines[1], /get_budget_status\(\{"proposedAmount":8000\}\) -> ok/);
});

test("getFinalText: last AI message without tool calls; null if none", () => {
  assert.equal(getFinalText([new HumanMessage("h"), ask(["get_total_expenses", {}]), result("get_total_expenses", "c0", {}), new AIMessage(" FINAL ")]), "FINAL");
  assert.equal(getFinalText([new HumanMessage("h"), ask(["get_total_expenses", {}])]), null);
  assert.equal(getFinalText([new AIMessage("  ")]), null);
});

test("validateChatRequest: prompt rules and the strict boolean authorization flag", () => {
  assert.deepEqual(validateChatRequest({ prompt: " hi " }).value, { prompt: "hi", authorizeAddExpense: false });
  assert.equal(validateChatRequest({ prompt: "hi", authorizeAddExpense: true }).value.authorizeAddExpense, true);
  for (const bad of [{}, { prompt: "" }, { prompt: "  " }, { prompt: 5 }, { prompt: "x".repeat(1001) }, [], null,
    { prompt: "hi", authorizeAddExpense: "true" }, { prompt: "hi", authorizeAddExpense: 1 }, { prompt: "hi", authorizeAddExpense: null }]) {
    assert.equal(validateChatRequest(bad).ok, false, JSON.stringify(bad));
  }
});

// ---------- App with a FAKE agent ----------
let server, baseUrl, calls, behaviour;
before(() => {
  const fake = async (prompt, options) => { calls.push({ prompt, options }); return behaviour(); };
  server = createApp(fake).listen(0);
  baseUrl = `http://localhost:${server.address().port}`;
});
after(() => server.close());
const reset = (b) => { calls = []; behaviour = b; };
async function post(body, raw = false) {
  const res = await fetch(`${baseUrl}/expenses/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: raw ? body : JSON.stringify(body) });
  return { status: res.status, json: await res.json() };
}

test("200: only { response } with the FINAL text, no raw tool JSON; flag defaults to false", async () => {
  reset(async () => [new HumanMessage("q"), ask(["get_total_expenses", {}]), result("get_total_expenses", "c0", { totalSpent: "SECRET-TOOL-JSON" }), new AIMessage("You spent INR 13,500.")]);
  const { status, json } = await post({ prompt: "How much have I spent?" });
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(json), ["response"]);
  assert.equal(json.response, "You spent INR 13,500.");
  assert.ok(!JSON.stringify(json).includes("SECRET-TOOL-JSON"));
  assert.deepEqual(calls[0], { prompt: "How much have I spent?", options: { writesAuthorized: false } });
});

test("authorizeAddExpense:true is passed to the agent as writesAuthorized:true", async () => {
  reset(async () => [new AIMessage("ok")]);
  await post({ prompt: "add 500 food", authorizeAddExpense: true });
  assert.equal(calls[0].options.writesAuthorized, true);
});

test("after a SUCCESSFUL add the restart note is appended if the model forgot it", async () => {
  reset(async () => [ask(["add_expense", { category: "food", amount: 5 }]), result("add_expense", "c0", { ok: true }), new AIMessage("Added INR 5 to food.")]);
  const { json } = await post({ prompt: "add", authorizeAddExpense: true });
  assert.match(json.response, /Added INR 5 to food\./);
  assert.match(json.response, /lost when the server restarts/);
});

test("the restart note is NOT duplicated when the model already said it", async () => {
  reset(async () => [ask(["add_expense", {}]), result("add_expense", "c0", { ok: true }), new AIMessage("Added. This resets on restart.")]);
  const { json } = await post({ prompt: "add", authorizeAddExpense: true });
  assert.equal(json.response, "Added. This resets on restart.");
});

test("no restart note when nothing was added (refused add or a read-only question)", async () => {
  reset(async () => [ask(["add_expense", {}]), result("add_expense", "c0", { ok: false, reason: "NOT_AUTHORIZED" }), new AIMessage("I could not add it.")]);
  assert.equal((await post({ prompt: "add" })).json.response, "I could not add it.");
});

for (const [name, body] of [["missing prompt", {}], ["empty prompt", { prompt: "" }], ["numeric prompt", { prompt: 7 }], ["string flag", { prompt: "hi", authorizeAddExpense: "true" }], ["array body", ["hi"]]]) {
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

test("agent throws -> 502 with a generic message; no final text -> 502", async () => {
  reset(async () => { throw new Error("SECRET internal detail"); });
  const a = await post({ prompt: "hi" });
  assert.equal(a.status, 502);
  assert.ok(!JSON.stringify(a.json).includes("SECRET"));
  reset(async () => [new HumanMessage("q"), new AIMessage("   ")]);
  assert.equal((await post({ prompt: "hi" })).status, 502);
});
