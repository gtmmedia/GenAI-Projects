import { test } from "node:test";
import assert from "node:assert/strict";
import { createExpenseStore } from "../src/store.js";
import { createExpenseTools, TOOL_NAMES } from "../src/tools.js";
import { buildSystemPrompt } from "../src/prompt.js";

function setup(options = {}) {
  const logs = [];
  const store = createExpenseStore();
  const tools = createExpenseTools({ store, log: (l) => logs.push(l), ...options });
  const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
  return { logs, store, tools, byName };
}
const run = async (t, input, config) => JSON.parse(await t.invoke(input, config));
const isParseError = (e) => e.constructor.name === "ToolInputParsingException";

test("four required tools plus the bonus add_expense, each with a distinct name and a description", () => {
  const { tools } = setup();
  assert.deepEqual(tools.map((t) => t.name), ["get_total_expenses", "get_category_expenses", "get_expense_breakdown", "get_budget_status", "add_expense"]);
  assert.equal(new Set(tools.map((t) => t.name)).size, 5);
  tools.forEach((t) => assert.ok(t.description.length > 40, t.name));
  assert.equal(setup({ includeAddExpense: false }).tools.length, 4);
});

test("get_total_expenses returns 13,500 and logs its name and input", async () => {
  const { byName, logs } = setup();
  assert.equal((await run(byName[TOOL_NAMES.total], {})).totalSpent, 13500);
  assert.match(logs[0], /\[tool\] get_total_expenses executed \| input=\{\}/);
});

test("get_category_expenses: food = 2,200; logs the category", async () => {
  const { byName, logs } = setup();
  assert.equal((await run(byName[TOOL_NAMES.category], { category: "food" })).totalSpent, 2200);
  assert.match(logs[0], /get_category_expenses executed \| input=\{"category":"food"\}/);
});

test("get_category_expenses: unknown category is a normal not-found result, not an exception", async () => {
  const { byName } = setup();
  const r = await run(byName[TOOL_NAMES.category], { category: "rent" });
  assert.equal(r.found, false);
});

test("get_expense_breakdown: shopping highest at 5,500", async () => {
  const { byName } = setup();
  const r = await run(byName[TOOL_NAMES.breakdown], {});
  assert.deepEqual(r.highestCategory, { category: "shopping", totalSpent: 5500 });
});

test("get_budget_status: 6,500 remaining; with proposedAmount 8000 -> exceeds by 1,500", async () => {
  const { byName } = setup();
  assert.equal((await run(byName[TOOL_NAMES.budget], {})).remaining, 6500);
  const r = await run(byName[TOOL_NAMES.budget], { proposedAmount: 8000 });
  assert.equal(r.proposedPurchase.exceedsBudgetBy, 1500);
});

for (const [label, name, bad] of [
  ["category: number", TOOL_NAMES.category, { category: 5 }],
  ["category: missing", TOOL_NAMES.category, {}],
  ["category: blank", TOOL_NAMES.category, { category: "  " }],
  ["budget: negative proposedAmount", TOOL_NAMES.budget, { proposedAmount: -5 }],
  ["budget: zero proposedAmount", TOOL_NAMES.budget, { proposedAmount: 0 }],
  ["budget: string proposedAmount", TOOL_NAMES.budget, { proposedAmount: "8000" }],
  ["add: negative amount", TOOL_NAMES.add, { category: "food", amount: -1 }],
  ["add: zero amount", TOOL_NAMES.add, { category: "food", amount: 0 }],
  ["add: string amount", TOOL_NAMES.add, { category: "food", amount: "5" }],
  ["add: missing category", TOOL_NAMES.add, { amount: 5 }],
]) {
  test(`Zod rejects invalid input (${label}); the callback never runs`, async () => {
    const { byName, logs } = setup();
    await assert.rejects(() => byName[name].invoke(bad, { configurable: { writesAuthorized: true } }), isParseError);
    assert.equal(logs.length, 0);
  });
}

test("empty-object tools accept {} and the optional-argument tool accepts {}", async () => {
  const { byName } = setup();
  for (const n of [TOOL_NAMES.total, TOOL_NAMES.breakdown, TOOL_NAMES.budget]) assert.ok(await byName[n].invoke({}));
});

// ---------- the permission check (bonus) ----------
test("add_expense WITHOUT authorization is refused and the store is unchanged", async () => {
  const { byName, store, logs } = setup();
  const r = await run(byName[TOOL_NAMES.add], { category: "food", amount: 500 }); // no config at all
  assert.deepEqual([r.ok, r.reason], [false, "NOT_AUTHORIZED"]);
  assert.equal(store.getExpenses().length, 10);
  assert.match(logs[0], /REFUSED/);
});

for (const [label, flag] of [["false", false], ["string 'true'", "true"], ["1", 1], ["undefined", undefined]]) {
  test(`add_expense: writesAuthorized = ${label} is NOT authorization (only boolean true is)`, async () => {
    const { byName, store } = setup();
    const r = await run(byName[TOOL_NAMES.add], { category: "food", amount: 500 }, { configurable: { writesAuthorized: flag } });
    assert.equal(r.ok, false);
    assert.equal(store.getExpenses().length, 10);
  });
}

test("add_expense WITH authorization writes, returns the restart note, and the new total is visible to other tools", async () => {
  const { byName, store } = setup();
  const r = await run(byName[TOOL_NAMES.add], { category: "food", amount: 500 }, { configurable: { writesAuthorized: true } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.expense, { id: 11, category: "food", amount: 500 });
  assert.match(r.note, /lost when the server restarts/);
  assert.equal(store.getExpenses().length, 11);
  assert.equal((await run(byName[TOOL_NAMES.total], {})).totalSpent, 14000);
  assert.equal((await run(byName[TOOL_NAMES.category], { category: "food" })).totalSpent, 2700);
});

test("the model cannot grant itself permission: an extra 'writesAuthorized' argument is stripped and ignored", async () => {
  const { byName, store } = setup();
  const r = await run(byName[TOOL_NAMES.add], { category: "food", amount: 500, writesAuthorized: true });
  assert.equal(r.ok, false);
  assert.equal(store.getExpenses().length, 10);
  assert.equal("writesAuthorized" in (byName[TOOL_NAMES.add].schema.shape ?? {}), false);
});

// ---------- no data leaks into instructions ----------
test("system prompt and tool descriptions contain NO data values (numbers must come from tools)", () => {
  const { tools } = setup();
  const blob = buildSystemPrompt() + tools.map((t) => t.description).join(" ");
  for (const leaked of ["13500", "13,500", "6500", "6,500", "5500", "5,500", "2200", "2,200", "20000", "20,000", "1800", "1,800"]) {
    assert.ok(!blob.includes(leaked), `leaks a data value: ${leaked}`);
  }
});

test("system prompt: tools first, no model arithmetic, grounded suggestions, permission wording", () => {
  const s = buildSystemPrompt();
  for (const k of ["call the right tool", "Never do arithmetic yourself", "Ground every suggestion", "NOT_AUTHORIZED", "lost when the server restarts"]) {
    assert.ok(s.includes(k), k);
  }
});
