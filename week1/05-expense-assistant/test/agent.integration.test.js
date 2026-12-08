// INTEGRATION: REAL createAgent + the REAL five tools + the REAL store + the REAL HTTP route,
// driven by a scripted fake model. Proves the whole loop and that the permission flag really
// travels request body -> server -> run config -> tool callback (and never through the model).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { createExpenseAgent, runAgent } from "../src/agent.js";
import { createExpenseStore } from "../src/store.js";
import { createExpenseTools } from "../src/tools.js";
import { ScriptedModel, callTools, say, answerFromTools } from "./helpers/scriptedModel.js";

const servers = [];
after(() => servers.forEach((s) => s.close()));

function start(steps) {
  const logs = [];
  const store = createExpenseStore();
  const model = new ScriptedModel(steps);
  const agent = createExpenseAgent({ model, tools: createExpenseTools({ store, log: (l) => logs.push(l) }) });
  const server = createApp((prompt, options) => runAgent(agent, prompt, options)).listen(0);
  servers.push(server);
  const url = `http://localhost:${server.address().port}/expenses/chat`;
  const chat = async (prompt, extra = {}) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt, ...extra }) });
    return { status: res.status, json: await res.json() };
  };
  return { model, logs, store, chat };
}
const total = (store) => store.getExpenses().reduce((s, e) => s + e.amount, 0);

test("How much have I spent? -> tool runs, result reaches the answer (13,500)", async () => {
  const { chat, logs } = start([callTools(["get_total_expenses", {}]), answerFromTools]);
  const { status, json } = await chat("How much have I spent?");
  assert.equal(status, 200);
  assert.match(json.response, /"totalSpent":13500/);
  assert.match(logs[0], /get_total_expenses executed/);
});

test("combined question -> TWO different tools in one round: breakdown + budget", async () => {
  const { chat, logs } = start([callTools(["get_expense_breakdown", {}], ["get_budget_status", {}]), answerFromTools]);
  const { json } = await chat("Where am I spending the most money and how much budget is left?");
  assert.equal(logs.length, 2);
  assert.match(logs[0], /get_expense_breakdown/);
  assert.match(logs[1], /get_budget_status/);
  assert.match(json.response, /"highestCategory":\{"category":"shopping","totalSpent":5500\}/);
  assert.match(json.response, /"remaining":6500/);
});

test("category question with different wording reaches the same number", async () => {
  const { chat } = start([callTools(["get_category_expenses", { category: "Food" }]), answerFromTools]);
  assert.match((await chat("what did I spend on food?")).json.response, /"totalSpent":2200/);
});

test("Can I spend another 8,000? -> proposedAmount goes to the tool; JAVASCRIPT says it exceeds by 1,500", async () => {
  const { chat, logs } = start([callTools(["get_budget_status", { proposedAmount: 8000 }]), answerFromTools]);
  const { json } = await chat("Can I spend another INR 8,000?");
  assert.match(logs[0], /input=\{"proposedAmount":8000\}/);
  assert.match(json.response, /"withinBudget":false/);
  assert.match(json.response, /"exceedsBudgetBy":1500/);
});

test("unknown category (rent) -> found:false reaches the model with the known categories", async () => {
  const { chat } = start([callTools(["get_category_expenses", { category: "rent" }]), answerFromTools]);
  const { json } = await chat("How much did I spend on rent?");
  assert.match(json.response, /"found":false/);
  assert.match(json.response, /knownCategories/);
});

test("suggestions question: the breakdown tool result is what the model is given", async () => {
  const { chat, model } = start([callTools(["get_expense_breakdown", {}]), answerFromTools]);
  await chat("How can I reduce expenses?");
  const second = model.seenInputs[1].map((m) => JSON.stringify(m.content)).join("\n");
  assert.match(second, /percentOfTotal/);
  assert.match(second, /shopping/);
});

// ---------- bonus: the permission check, end to end ----------
test("add WITHOUT authorizeAddExpense: tool refuses, store unchanged, no restart note", async () => {
  const { chat, store, logs } = start([callTools(["add_expense", { category: "food", amount: 500 }]), answerFromTools]);
  const { json } = await chat("Add an expense of 500 for food. I authorize this.");
  assert.match(json.response, /NOT_AUTHORIZED/);
  assert.equal(total(store), 13500);
  assert.match(logs[0], /REFUSED/);
  assert.ok(!/restarts/.test(json.response));
});

test("add WITH authorizeAddExpense:true: store changes, restart note guaranteed, next question sees the new total", async () => {
  const { chat, store } = start([
    callTools(["add_expense", { category: "food", amount: 500 }]), say("Added INR 500 to food."), // request 1
    callTools(["get_total_expenses", {}]), answerFromTools,                                          // request 2
  ]);
  const first = await chat("Add an expense of 500 for food", { authorizeAddExpense: true });
  assert.match(first.json.response, /Added INR 500 to food\./);
  assert.match(first.json.response, /lost when the server restarts/);
  assert.equal(total(store), 14000);
  const second = await chat("How much have I spent now?");
  assert.match(second.json.response, /"totalSpent":14000/);
});

test("the model tries to FORGE permission via the tool arguments -> still refused", async () => {
  const { chat, store } = start([callTools(["add_expense", { category: "food", amount: 500, writesAuthorized: true, authorized: true }]), answerFromTools]);
  const { json } = await chat("add 500 food");
  assert.match(json.response, /NOT_AUTHORIZED/);
  assert.equal(total(store), 13500);
});

test("authorized but invalid amount (-5): Zod blocks it, nothing is written, request still succeeds", async () => {
  const { chat, store, logs } = start([callTools(["add_expense", { category: "food", amount: -5 }]), answerFromTools]);
  const { status, json } = await chat("add -5 food", { authorizeAddExpense: true });
  assert.equal(status, 200);
  assert.match(json.response, /TOOL_ERROR/);
  assert.equal(total(store), 13500);
  assert.equal(logs.length, 0);
});

test("authorized flag does not leak into the NEXT request (each request carries its own flag)", async () => {
  const { chat, store } = start([
    callTools(["add_expense", { category: "food", amount: 100 }]), say("done"),
    callTools(["add_expense", { category: "food", amount: 100 }]), answerFromTools,
  ]);
  await chat("add", { authorizeAddExpense: true });
  assert.equal(total(store), 13600);
  const second = await chat("add again"); // no flag this time
  assert.match(second.json.response, /NOT_AUTHORIZED/);
  assert.equal(total(store), 13600);
});

test("the model sees tool names but the instructions hold no data values", async () => {
  const { chat, model } = start([say("Hi")]);
  await chat("hi");
  const first = model.seenInputs[0].map((m) => JSON.stringify(m.content)).join("\n");
  assert.match(first, /get_budget_status/);
  for (const leaked of ["13,500", "13500", "6,500", "6500", "20,000", "20000", "5500"]) assert.ok(!first.includes(leaked), leaked);
});

test("model answers without any tool -> request returns, nothing executed", async () => {
  const { chat, logs } = start([say("I can only help with expense questions.")]);
  assert.equal((await chat("capital of France?")).status, 200);
  assert.equal(logs.length, 0);
});

test("endless tool loop is stopped by the recursion limit -> 502", async () => {
  const { chat, logs } = start([callTools(["get_total_expenses", {}])]);
  assert.equal((await chat("loop")).status, 502);
  assert.ok(logs.length < 12);
});
