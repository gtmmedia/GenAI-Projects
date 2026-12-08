// INTEGRATION: the REAL createAgent loop + the REAL TavilySearch class,
// with a scripted fake model and the Tavily network call mocked.
// This proves the agent actually executes the tool and that our trace/grounding work on
// the genuine LangChain message objects (not just hand-built ones).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { TavilySearch } from "@langchain/tavily";
import { createApp } from "../src/app.js";
import { createResearchAgent, runAgent } from "../src/agent.js";
import { ScriptedModel, askToSearch, answer } from "./helpers/scriptedModel.js";

function makeSearch(mode) {
  const search = new TavilySearch({ maxResults: 3, tavilyApiKey: "fake-key" });
  search.calls = [];
  search.apiWrapper.rawResults = async (params) => {
    search.calls.push(params.query);
    if (mode === "error") throw new Error("Tavily 401 invalid key");
    return { query: params.query, results: [{ title: "Job", url: "https://jobs.example/backend", content: "Node.js, SQL, Docker" }] };
  };
  return search;
}

let servers = [];
function startApp(model, search) {
  const agent = createResearchAgent({ model, tools: [search] });
  const server = createApp((msg) => runAgent(agent, msg)).listen(0);
  servers.push(server);
  return `http://localhost:${server.address().port}`;
}
after(() => servers.forEach((s) => s.close()));

const profile = { targetRole: "Backend Developer", currentSkills: ["Node.js"], experienceLevel: "Fresher", location: "India" };
const call = async (base, body = profile) => {
  const res = await fetch(`${base}/career/analyze`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, json: await res.json() };
};

test("real agent loop: tool is executed, answer returned, fabricated link removed", async () => {
  const search = makeSearch("ok");
  const model = new ScriptedModel([
    askToSearch("backend developer requirements India"),
    answer("Needs Node.js and SQL.\nSources: https://jobs.example/backend and https://invented.example/fake"),
  ]);
  const { status, json } = await call(startApp(model, search));
  assert.equal(status, 200);
  assert.deepEqual(search.calls, ["backend developer requirements India"]); // the search REALLY ran
  assert.equal(model.calls, 2);                                              // ask, then answer
  assert.ok(json.response.includes("https://jobs.example/backend"));
  assert.ok(!json.response.includes("invented.example"));
  assert.ok(!json.response.startsWith("NOTICE"));
});

test("the user's profile and the system prompt actually reach the model", async () => {
  const model = new ScriptedModel([askToSearch("q"), answer("done https://jobs.example/backend")]);
  await call(startApp(model, makeSearch("ok")), { ...profile, location: "Germany" });
  const firstTurn = model.seenInputs[0].map((m) => JSON.stringify(m.content)).join("\n");
  assert.match(firstTurn, /MUST call tavily_search/); // system prompt
  assert.match(firstTurn, /Germany/);                 // profile
  const secondTurn = model.seenInputs[1].map((m) => JSON.stringify(m.content)).join("\n");
  assert.match(secondTurn, /jobs\.example\/backend/);  // the search result was fed BACK to the model
});

test("real Tavily failure object -> disclosure, no leaked error text", async () => {
  const search = makeSearch("error");
  const model = new ScriptedModel([askToSearch("q"), answer("General advice https://made.up/x")]);
  const { status, json } = await call(startApp(model, search));
  assert.equal(status, 200);
  assert.match(json.response, /^NOTICE: The live job-market search failed/);
  assert.ok(!json.response.includes("401"));
  assert.ok(!json.response.includes("made.up"));
});

test("model never searches -> disclosure", async () => {
  const search = makeSearch("ok");
  const model = new ScriptedModel([answer("From memory only.")]);
  const { json } = await call(startApp(model, search));
  assert.equal(search.calls.length, 0);
  assert.match(json.response, /No live job-market search was performed/);
});

test("endless tool loop is stopped by the recursion limit -> 502", async () => {
  const search = makeSearch("ok");
  const model = new ScriptedModel([askToSearch("again")]); // last script item repeats forever
  const { status } = await call(startApp(model, search));
  assert.equal(status, 502);
  assert.ok(search.calls.length < 15); // it stopped; it did not run forever
});
