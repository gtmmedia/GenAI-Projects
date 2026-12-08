import { test } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { summarizeTrace, getFinalText, formatTrace } from "../src/trace.js";
import { groundResponse, normalizeUrl } from "../src/grounding.js";
import { createRateLimiter } from "../src/rateLimit.js";
import { validateChatRequest } from "../src/validate.js";

const ask = (...calls) => new AIMessage({ content: "", tool_calls: calls.map(([name, args], i) => ({ name, args, id: `c${i}` })) });
const res = (name, id, obj, status) => new ToolMessage({ content: typeof obj === "string" ? obj : JSON.stringify(obj), name, tool_call_id: id, ...(status ? { status } : {}) });
const goodSearch = { query: "q", results: [{ title: "A", url: "https://shop.example/a", content: "x" }, { title: "B", url: "https://b.example/", content: "y" }] };

test("trace: internal + external calls, inputs, outcomes and retrieved URLs", () => {
  const t = summarizeTrace([
    new HumanMessage("q"),
    ask(["search_product", { productName: "ASUS Vivobook" }], ["tavily_search", { query: "asus vivobook price india" }]),
    res("search_product", "c0", { status: "found", product: { name: "ASUS Vivobook" } }),
    res("tavily_search", "c1", goodSearch),
    new AIMessage("done"),
  ]);
  assert.equal(t.requested, 2);
  assert.deepEqual(t.calls.map((c) => [c.tool, c.outcome, c.external]), [["search_product", "ok", false], ["tavily_search", "ok", true]]);
  assert.deepEqual(t.calls[0].input, { productName: "ASUS Vivobook" });
  assert.deepEqual(t.external, { requested: 1, executed: 1, successful: 1 });
  assert.deepEqual([...t.retrievedUrls], ["https://shop.example/a", "https://b.example/"]);
});

test("trace: outcome mapping for every custom tool", () => {
  const t = summarizeTrace([
    ask(["search_product", {}], ["check_stock", {}], ["filter_products", {}], ["filter_products", {}], ["calculate_bundle", {}], ["calculate_bundle", {}]),
    res("search_product", "c0", { status: "ambiguous" }),
    res("check_stock", "c1", { status: "not_found" }),
    res("filter_products", "c2", { found: false }),
    res("filter_products", "c3", { found: true, count: 2, inStockCount: 1 }),
    res("calculate_bundle", "c4", { complete: false }),
    res("calculate_bundle", "c5", { complete: true, total: 60000 }),
    new AIMessage("x"),
  ]);
  assert.deepEqual(t.calls.map((c) => c.outcome), ["ambiguous", "not_found", "not_found", "ok", "issues", "ok"]);
  assert.match(t.calls[3].detail, /2 product\(s\), 1 in stock/);
});

test("trace: Tavily error OBJECT (status 'success') and empty results both count as FAILED searches", () => {
  const err = summarizeTrace([ask(["tavily_search", { query: "q" }]), res("tavily_search", "c0", { error: "401 invalid key" }), new AIMessage("x")]);
  assert.equal(err.calls[0].outcome, "failed");
  assert.match(err.calls[0].detail, /401 invalid key/); // the REASON must reach the log, not just "failed"
  assert.deepEqual(err.external, { requested: 1, executed: 1, successful: 0 });
  const empty = summarizeTrace([ask(["tavily_search", { query: "q" }]), res("tavily_search", "c0", { query: "q", results: [] }), new AIMessage("x")]);
  assert.equal(empty.calls[0].outcome, "failed");
  const junk = summarizeTrace([ask(["tavily_search", { query: "q" }]), res("tavily_search", "c0", "not json"), new AIMessage("x")]);
  assert.equal(junk.calls[0].outcome, "failed");
});

test("trace: a Zod failure (status 'error') is an error outcome", () => {
  const bad = new ToolMessage({ content: "Error invoking tool", name: "filter_products", tool_call_id: "c0", status: "error" });
  assert.equal(summarizeTrace([ask(["filter_products", { maxPrice: -1 }]), bad, new AIMessage("x")]).calls[0].outcome, "error");
});

test("formatTrace: prefix, counts, and the 'no external search' line; direct answers say so", () => {
  const lines = formatTrace(summarizeTrace([ask(["check_stock", { productName: "dell" }]), res("check_stock", "c0", { status: "found" }), new AIMessage("x")]), "[req 4] ");
  assert.match(lines[0], /^\[req 4\] \[trace\] tool calls: 1 \| internal: 1 \| external web searches: 0 \(successful: 0\)/);
  assert.match(lines[1], /check_stock\(\{"productName":"dell"\}\) -> ok/);
  assert.ok(lines.at(-1).includes("no external search was used"));
  assert.match(formatTrace(summarizeTrace([new HumanMessage("q"), new AIMessage("a")]))[0], /no tools used \(direct answer\)/);
});

test("getFinalText: last AI message without tool calls; null if none", () => {
  assert.equal(getFinalText([new HumanMessage("h"), ask(["check_stock", {}]), res("check_stock", "c0", {}), new AIMessage(" FINAL ")]), "FINAL");
  assert.equal(getFinalText([new HumanMessage("h"), ask(["check_stock", {}])]), null);
  assert.equal(getFinalText([new AIMessage("  ")]), null);
});

// ---------- grounding ----------
const trace = (ext, urls = []) => ({ external: ext, retrievedUrls: new Set(urls) });

test("normalizeUrl ignores protocol, www, fragment and trailing slash", () => {
  assert.equal(normalizeUrl("https://www.A.com/p/#x"), normalizeUrl("http://a.com/p"));
  assert.notEqual(normalizeUrl("https://a.com/p"), normalizeUrl("https://a.com/q"));
});

test("grounding keeps retrieved URLs (even before a full stop) and removes invented ones", () => {
  const g = groundResponse("See https://shop.example/a. Also https://fake.example/x and (https://b.example) too.", trace({ requested: 1, executed: 1, successful: 1 }, ["https://shop.example/a", "https://b.example/"]));
  assert.ok(g.text.includes("See https://shop.example/a."));
  assert.ok(g.text.includes("(https://b.example)"));
  assert.ok(!g.text.includes("fake.example"));
  assert.deepEqual(g.removedUrls, ["https://fake.example/x"]);
  assert.match(g.text, /1 link\(s\) were removed/);
  assert.equal(g.disclosure, null);
});

test("external search ATTEMPTED but failed -> NOTICE at the top, links removed", () => {
  const g = groundResponse("Online it is INR 50,000: https://made.up/p", trace({ requested: 1, executed: 1, successful: 0 }));
  assert.match(g.text, /^NOTICE: The external web search failed/);
  assert.ok(!g.text.includes("made.up"));
  assert.ok(g.disclosure);
});

test("model requested a search that never executed -> still a NOTICE", () => {
  assert.ok(groundResponse("x", trace({ requested: 2, executed: 0, successful: 0 })).disclosure);
});

test("INTERNAL-ONLY answers get NO notice (no web research was needed), but invented links are still removed", () => {
  const g = groundResponse("Dell is out of stock. More: https://invented.example/dell", trace({ requested: 0, executed: 0, successful: 0 }));
  assert.equal(g.disclosure, null);
  assert.ok(!g.text.startsWith("NOTICE"));
  assert.ok(!g.text.includes("invented.example"));
});

test("healthy external research: text unchanged, no notice", () => {
  const g = groundResponse("Listed at https://shop.example/a", trace({ requested: 1, executed: 1, successful: 1 }, ["https://shop.example/a"]));
  assert.equal(g.text, "Listed at https://shop.example/a");
  assert.equal(g.disclosure, null);
});

// ---------- rate limiter ----------
function fakeRes() {
  const r = { headers: {}, statusCode: 200, body: null };
  r.set = (k, v) => { r.headers[k] = v; return r; };
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  return r;
}
const hit = (limiter, ip) => { const r = fakeRes(); let passed = false; limiter({ ip }, r, () => { passed = true; }); return { passed, res: r }; };

test("rate limiter: allows `limit` requests, then 429 with Retry-After", () => {
  let t = 0;
  const lim = createRateLimiter({ limit: 3, windowMs: 60000, now: () => t });
  for (let i = 0; i < 3; i++) assert.equal(hit(lim, "1.1.1.1").passed, true);
  const blocked = hit(lim, "1.1.1.1");
  assert.equal(blocked.passed, false);
  assert.equal(blocked.res.statusCode, 429);
  assert.equal(blocked.res.headers["Retry-After"], "60");
});

test("rate limiter: each IP has its own budget; the window resets with time", () => {
  let t = 0;
  const lim = createRateLimiter({ limit: 1, windowMs: 1000, now: () => t });
  assert.equal(hit(lim, "a").passed, true);
  assert.equal(hit(lim, "a").passed, false);
  assert.equal(hit(lim, "b").passed, true);   // another client is unaffected
  t = 1000;
  assert.equal(hit(lim, "a").passed, true);   // new window
});

test("rate limiter: limit 0 (or missing) disables it", () => {
  for (const limit of [0, undefined]) {
    const lim = createRateLimiter({ limit });
    for (let i = 0; i < 50; i++) assert.equal(hit(lim, "x").passed, true);
  }
});

// ---------- validate ----------
test("validateChatRequest", () => {
  assert.equal(validateChatRequest({ prompt: "  hi " }).value.prompt, "hi");
  for (const bad of [{}, { prompt: "" }, { prompt: "   " }, { prompt: 5 }, { prompt: ["a"] }, { prompt: "x".repeat(1501) }, [], null]) {
    assert.equal(validateChatRequest(bad).ok, false, JSON.stringify(bad));
  }
});
