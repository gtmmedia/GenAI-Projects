// INTEGRATION: REAL createAgent + REAL custom tool (real Zod validation, real callback, real lookup),
// driven by a scripted fake model. Proves the loop: model asks -> runtime runs our callback ->
// result goes back to the model -> final answer reaches the client.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { createHelpdeskAgent, runAgent } from "../src/agent.js";
import { createUniversityTool } from "../src/tools.js";
import { ScriptedModel, callTool, say, answerFromTools } from "./helpers/scriptedModel.js";

const servers = [];
after(() => servers.forEach((s) => s.close()));

function start(steps, data) {
  const logs = [];
  const model = new ScriptedModel(steps);
  const tool = createUniversityTool({ data, log: (l) => logs.push(l) });
  const agent = createHelpdeskAgent({ model, tools: [tool], data });
  const server = createApp((p) => runAgent(agent, p)).listen(0);
  servers.push(server);
  const ask = async (prompt) => {
    const res = await fetch(`http://localhost:${server.address().port}/helpdesk/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt }) });
    return { status: res.status, json: await res.json() };
  };
  return { model, logs, ask };
}

test("library question: tool executed with topic 'library'; answer contains the retrieved hours", async () => {
  const { logs, ask, model } = start([callTool({ topic: "library" }), answerFromTools]);
  const { status, json } = await ask("Can I enter the library at 9 PM?");
  assert.equal(status, 200);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /requested topic="library"/);
  assert.match(json.response, /8 AM to 10 PM/);
  assert.equal(model.calls, 2); // ask, then answer
});

test("different wording, same tool topic: both reach the same fact", async () => {
  for (const q of ["When does the library close?", "Is the library open at 9 PM?"]) {
    const { logs, ask } = start([callTool({ topic: "library" }), answerFromTools]);
    const { json } = await ask(q);
    assert.match(json.response, /10 PM/);
    assert.match(logs[0], /FOUND "library"/);
  }
});

test("two topics in one question -> two tool executions, both facts in the answer", async () => {
  const { logs, ask } = start([callTool({ topic: "examination" }, { topic: "fees" }), answerFromTools]);
  const { json } = await ask("When are exams and fees due?");
  assert.equal(logs.length, 2);
  assert.match(logs[0], /examination/);
  assert.match(logs[1], /fees/);
  assert.match(json.response, /December 15/);
  assert.match(json.response, /December 5/);
});

test("unknown topic -> tool returns not-found, and the model is told the topic list so it can say 'unavailable'", async () => {
  const { logs, ask, model } = start([callTool({ topic: "hostel wifi password" }), answerFromTools]);
  const { status, json } = await ask("What is the hostel Wi-Fi password?");
  assert.equal(status, 200);
  assert.match(logs[0], /NOT FOUND/);
  assert.match(json.response, /UNAVAILABLE/);
  const secondTurn = model.seenInputs[1].map((m) => JSON.stringify(m.content)).join("\n");
  assert.match(secondTurn, /availableTopics/);
});

test("invalid tool arguments (Zod) -> callback never runs, agent does NOT crash, request still succeeds", async () => {
  const { logs, ask } = start([callTool({ topic: 123 }), answerFromTools]);
  const { status, json } = await ask("anything");
  assert.equal(status, 200);
  assert.equal(logs.length, 0);              // callback never executed
  assert.match(json.response, /TOOL_ERROR/); // model was told the call failed
});

test("CHANGING THE DATA changes the answer - no retraining, no prompt change", async () => {
  const custom = [{ topic: "fees", information: "The semester fee payment deadline is December 9." }];
  const { ask } = start([callTool({ topic: "fees" }), answerFromTools], custom);
  const { json } = await ask("When must I pay fees?");
  assert.match(json.response, /December 9/);
  assert.ok(!json.response.includes("December 5"));
});

test("the model gets topic NAMES in its instructions, never the policies", async () => {
  const { ask, model } = start([say("Hello")]);
  await ask("hi");
  const first = model.seenInputs[0].map((m) => JSON.stringify(m.content)).join("\n");
  assert.match(first, /get_university_information/);
  assert.match(first, /scholarship/);
  for (const leaked of ["75%", "December 15", "8 AM"]) assert.ok(!first.includes(leaked), leaked);
});

test("model answers WITHOUT calling the tool -> request still returns, but nothing executed", async () => {
  const { logs, ask } = start([say("I can only help with university questions.")]);
  const { status } = await ask("What is the capital of France?");
  assert.equal(status, 200);
  assert.equal(logs.length, 0);
});

test("endless tool loop is stopped by the recursion limit -> 502", async () => {
  const { logs, ask } = start([callTool({ topic: "library" })]); // last step repeats forever
  const { status } = await ask("loop");
  assert.equal(status, 502);
  assert.ok(logs.length < 10);
});
