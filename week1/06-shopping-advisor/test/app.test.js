// App-level tests with a FAKE agent runner that returns hand-built message lists.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { createApp } from "../src/app.js";

const ask = (...calls) => new AIMessage({ content: "", tool_calls: calls.map(([name, args], i) => ({ name, args, id: `c${i}` })) });
const res = (name, id, obj) => new ToolMessage({ content: JSON.stringify(obj), name, tool_call_id: id });

let server, baseUrl, calls, behaviour, logs;
before(() => {
  const fake = async (prompt, options) => { calls.push({ prompt, options }); return behaviour(); };
  server = createApp(fake, { log: (l) => logs.push(l) }).listen(0);
  baseUrl = `http://localhost:${server.address().port}`;
});
after(() => server.close());
const reset = (b) => { calls = []; logs = []; behaviour = b; };
async function post(body, raw = false) {
  const r = await fetch(`${baseUrl}/shopping/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: raw ? body : JSON.stringify(body) });
  return { status: r.status, json: await r.json() };
}

test("200: only { response } with the FINAL text, no raw tool JSON", async () => {
  reset(async () => [new HumanMessage("q"), ask(["check_stock", { productName: "Dell" }]), res("check_stock", "c0", { status: "found", name: "SECRET-TOOL-JSON" }), new AIMessage("The Dell Inspiron is out of stock.")]);
  const { status, json } = await post({ prompt: "Is Dell Inspiron available?" });
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(json), ["response"]);
  assert.equal(json.response, "The Dell Inspiron is out of stock.");
  assert.ok(!JSON.stringify(json).includes("SECRET-TOOL-JSON"));
  assert.equal(calls[0].prompt, "Is Dell Inspiron available?");
});

test("each request gets its own id; trace log lines carry it", async () => {
  reset(async () => [new HumanMessage("q"), new AIMessage("hello")]);
  await post({ prompt: "a" });
  await post({ prompt: "b" });
  const ids = calls.map((c) => c.options.requestId);
  assert.equal(ids[1], ids[0] + 1);
  assert.ok(logs[0].startsWith(`[req ${ids[0]}] [trace]`));
  assert.ok(logs.some((l) => l.startsWith(`[req ${ids[1]}] `)));
});

test("an invented link is removed from the response; a retrieved one stays", async () => {
  reset(async () => [
    ask(["tavily_search", { query: "q" }]),
    res("tavily_search", "c0", { query: "q", results: [{ title: "T", url: "https://shop.example/a", content: "x" }] }),
    new AIMessage("Real https://shop.example/a  Fake https://invented.example/x"),
  ]);
  const { json } = await post({ prompt: "compare online" });
  assert.ok(json.response.includes("https://shop.example/a"));
  assert.ok(!json.response.includes("invented.example"));
});

test("failed external search -> NOTICE prepended; raw upstream error not leaked", async () => {
  reset(async () => [ask(["tavily_search", { query: "q" }]), res("tavily_search", "c0", { error: "Tavily 401 SECRET" }), new AIMessage("Online price INR 50,000")]);
  const { json } = await post({ prompt: "compare online" });
  assert.match(json.response, /^NOTICE:/);
  assert.ok(!json.response.includes("SECRET"));
});

test("internal-only answer: no notice added", async () => {
  reset(async () => [ask(["search_product", { productName: "MacBook Air" }]), res("search_product", "c0", { status: "found" }), new AIMessage("MacBook Air is INR 90,000.")]);
  assert.equal((await post({ prompt: "Price of MacBook Air?" })).json.response, "MacBook Air is INR 90,000.");
});

for (const [name, body] of [["missing prompt", {}], ["empty prompt", { prompt: "" }], ["numeric prompt", { prompt: 7 }], ["array body", ["hi"]]]) {
  test(`invalid: ${name} -> 400, agent NEVER invoked`, async () => {
    reset(async () => [new AIMessage("x")]);
    const { status, json } = await post(body);
    assert.equal(status, 400);
    assert.ok(json.details.length > 0);
    assert.equal(calls.length, 0);
  });
}

test("malformed JSON -> 400, agent not invoked", async () => {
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

test("rate limit through the app: request over the limit -> 429 and the agent is NOT invoked", async () => {
  const seen = [];
  const limited = createApp(async (p) => { seen.push(p); return [new AIMessage("ok")]; }, { rateLimit: { limit: 2 }, log: () => {} }).listen(0);
  try {
    const url = `http://localhost:${limited.address().port}/shopping/chat`;
    const send = () => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: "hi" }) });
    assert.equal((await send()).status, 200);
    assert.equal((await send()).status, 200);
    const third = await send();
    assert.equal(third.status, 429);
    assert.ok(third.headers.get("retry-after"));
    assert.equal(seen.length, 2);
  } finally { limited.close(); }
});
