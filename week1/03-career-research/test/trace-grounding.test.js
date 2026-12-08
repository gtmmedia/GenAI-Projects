import { test } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { parseSearchResult, summarizeTrace, getFinalText } from "../src/trace.js";
import { groundResponse, normalizeUrl } from "../src/grounding.js";

const toolMsg = (obj, id = "c1") =>
  new ToolMessage({ content: typeof obj === "string" ? obj : JSON.stringify(obj), name: "tavily_search", tool_call_id: id });
const askMsg = (query, id = "c1") =>
  new AIMessage({ content: "", tool_calls: [{ name: "tavily_search", args: { query }, id }] });

const goodResult = { query: "q", results: [{ title: "A", url: "https://a.com/jobs", content: "x" }, { title: "B", url: "https://b.com/", content: "y" }] };

test("parseSearchResult: success -> urls and count", () => {
  const r = parseSearchResult(toolMsg(goodResult));
  assert.equal(r.ok, true);
  assert.equal(r.resultCount, 2);
  assert.deepEqual(r.urls, ["https://a.com/jobs", "https://b.com/"]);
});

test("parseSearchResult: Tavily error object is a FAILURE even though status says success", () => {
  const m = toolMsg({ error: "401 invalid key" });
  assert.equal(m.status ?? "success", "success");
  const r = parseSearchResult(m);
  assert.equal(r.ok, false);
  assert.match(r.error, /401/);
});

test("parseSearchResult: empty results, non-JSON, and block-array content are handled", () => {
  assert.equal(parseSearchResult(toolMsg({ query: "q", results: [] })).ok, false);
  assert.equal(parseSearchResult(toolMsg("not json at all")).ok, false);
  const blocks = new ToolMessage({ content: [{ type: "text", text: JSON.stringify(goodResult) }], name: "tavily_search", tool_call_id: "c1" });
  assert.equal(parseSearchResult(blocks).ok, true);
});

test("summarizeTrace: links each query to its result and collects URLs", () => {
  const t = summarizeTrace([
    new HumanMessage("hi"),
    askMsg("backend india", "c1"), toolMsg(goodResult, "c1"),
    askMsg("node skills", "c2"), toolMsg({ error: "boom" }, "c2"),
    new AIMessage("final"),
  ]);
  assert.equal(t.searchesRequested, 2);
  assert.equal(t.searches.length, 2);
  assert.equal(t.searches[0].query, "backend india");
  assert.equal(t.searches[0].ok, true);
  assert.equal(t.searches[1].ok, false);
  assert.equal(t.retrievedUrls.size, 2);
});

test("summarizeTrace: model that never searched -> zero searches", () => {
  const t = summarizeTrace([new HumanMessage("hi"), new AIMessage("just an answer")]);
  assert.equal(t.searches.length, 0);
  assert.equal(t.searchesRequested, 0);
});

test("getFinalText: last AI message without tool calls; ignores tool output", () => {
  assert.equal(getFinalText([new HumanMessage("h"), askMsg("q"), toolMsg(goodResult), new AIMessage("  FINAL  ")]), "FINAL");
  assert.equal(getFinalText([new HumanMessage("h"), askMsg("q")]), null); // only a tool request, no answer
  assert.equal(getFinalText([new HumanMessage("h"), new AIMessage("   ")]), null);
});

test("normalizeUrl: protocol, www, fragment and trailing slash do not matter", () => {
  assert.equal(normalizeUrl("https://www.A.com/jobs/#top"), normalizeUrl("http://a.com/jobs"));
  assert.notEqual(normalizeUrl("https://a.com/jobs"), normalizeUrl("https://a.com/other"));
});

const traceWith = (urls, okSearches = 1) => ({
  searches: Array.from({ length: okSearches }, () => ({ ok: true })),
  retrievedUrls: new Set(urls),
});

test("groundResponse: keeps retrieved URLs (incl. trailing punctuation), removes invented ones", () => {
  const text = "See https://a.com/jobs. Also https://fake.example/made-up and (https://b.com) too.";
  const g = groundResponse(text, traceWith(["https://a.com/jobs", "https://b.com/"]));
  assert.ok(g.text.includes("See https://a.com/jobs."));
  assert.ok(g.text.includes("(https://b.com)"));
  assert.ok(!g.text.includes("fake.example"));
  assert.deepEqual(g.removedUrls, ["https://fake.example/made-up"]);
  assert.match(g.text, /1 link\(s\) were removed/);
});

test("groundResponse: no successful search -> disclosure prepended (search failed)", () => {
  const trace = { searches: [{ ok: false }], retrievedUrls: new Set() };
  const g = groundResponse("Some advice", trace);
  assert.match(g.text, /^NOTICE: The live job-market search failed/);
  assert.ok(g.disclosure);
});

test("groundResponse: no search at all -> different disclosure; all URLs removed", () => {
  const g = groundResponse("Check https://x.com", { searches: [], retrievedUrls: new Set() });
  assert.match(g.text, /^NOTICE: No live job-market search was performed/);
  assert.ok(!g.text.includes("https://x.com"));
});

test("groundResponse: healthy run has no disclosure and text unchanged", () => {
  const g = groundResponse("All good https://a.com/jobs", traceWith(["https://a.com/jobs"]));
  assert.equal(g.text, "All good https://a.com/jobs");
  assert.equal(g.disclosure, null);
});
