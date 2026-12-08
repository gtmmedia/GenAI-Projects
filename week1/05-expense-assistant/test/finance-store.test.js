import { test } from "node:test";
import assert from "node:assert/strict";
import { starterExpenses, MONTHLY_BUDGET } from "../src/expenseData.js";
import { getTotalExpenses, getCategoryExpenses, getExpenseBreakdown, getBudgetStatus, normalizeCategory } from "../src/finance.js";
import { createExpenseStore } from "../src/store.js";

const deepFreeze = (a) => { a.forEach((e) => Object.freeze(e)); return Object.freeze(a); };

// ---------- reference table from the assignment ----------
test("reference: total is 13,500", () => {
  assert.deepEqual(getTotalExpenses(starterExpenses), { currency: "INR", totalSpent: 13500, expenseCount: 10 });
});

for (const [category, amount, count] of [["food", 2200, 3], ["travel", 1800, 2], ["shopping", 5500, 2], ["entertainment", 2200, 2], ["utilities", 1800, 1]]) {
  test(`reference: ${category} = ${amount}`, () => {
    const r = getCategoryExpenses(starterExpenses, category);
    assert.equal(r.found, true);
    assert.equal(r.totalSpent, amount);
    assert.equal(r.expenseCount, count);
  });
}

test("category lookup ignores case and spaces", () => {
  assert.equal(getCategoryExpenses(starterExpenses, "  FOOD ").totalSpent, 2200);
  assert.equal(normalizeCategory("  Home   Rent "), "home rent");
});

test("unknown category -> found:false (NOT a silent zero) listing known categories", () => {
  const r = getCategoryExpenses(starterExpenses, "rent");
  assert.equal(r.found, false);
  assert.match(r.message, /no recorded expenses/);
  assert.deepEqual(r.knownCategories, ["food", "travel", "shopping", "entertainment", "utilities"]);
  assert.equal("totalSpent" in r, false);
});

test("breakdown: grouped by SUMMING amounts, highest first, shopping on top", () => {
  const b = getExpenseBreakdown(starterExpenses);
  assert.deepEqual(b.categories.map((c) => [c.category, c.totalSpent]), [
    ["shopping", 5500], ["entertainment", 2200], ["food", 2200], ["travel", 1800], ["utilities", 1800],
  ]); // ties broken alphabetically: the order is always the same
  assert.deepEqual(b.highestCategory, { category: "shopping", totalSpent: 5500 });
  assert.equal(b.highestIsTie, false);
  assert.equal(b.totalSpent, 13500);
  assert.equal(b.categories[0].percentOfTotal, 40.7);
  assert.equal(b.categories.find((c) => c.category === "food").expenseCount, 3); // count != amount
});

test("breakdown: category totals add up to the grand total", () => {
  const b = getExpenseBreakdown(starterExpenses);
  assert.equal(b.categories.reduce((s, c) => s + c.totalSpent, 0), b.totalSpent);
});

test("breakdown: a tie for highest is reported", () => {
  const b = getExpenseBreakdown([{ id: 1, category: "a", amount: 10 }, { id: 2, category: "b", amount: 10 }]);
  assert.equal(b.highestIsTie, true);
});

test("reference: budget status = 20,000 budget, 13,500 spent, 6,500 remaining", () => {
  const s = getBudgetStatus(starterExpenses, MONTHLY_BUDGET);
  assert.equal(s.monthlyBudget, 20000);
  assert.equal(s.totalSpent, 13500);
  assert.equal(s.remaining, 6500);
  assert.equal(s.isOverBudget, false);
  assert.equal(s.percentBudgetUsed, 67.5);
  assert.equal("proposedPurchase" in s, false);
});

test("can I spend another 8,000? -> exceeds the budget by 1,500", () => {
  const p = getBudgetStatus(starterExpenses, MONTHLY_BUDGET, 8000).proposedPurchase;
  assert.deepEqual(p, { amount: 8000, remainingAfterPurchase: -1500, withinBudget: false, exceedsBudgetBy: 1500 });
});

test("proposed amount that exactly fits (6,500) is within budget; 6,500.01 is not", () => {
  assert.equal(getBudgetStatus(starterExpenses, MONTHLY_BUDGET, 6500).proposedPurchase.withinBudget, true);
  const over = getBudgetStatus(starterExpenses, MONTHLY_BUDGET, 6500.01).proposedPurchase;
  assert.equal(over.withinBudget, false);
  assert.equal(over.exceedsBudgetBy, 0.01);
});

test("already over budget is reported", () => {
  const s = getBudgetStatus([{ id: 1, category: "x", amount: 25000 }], 20000);
  assert.equal(s.remaining, -5000);
  assert.equal(s.isOverBudget, true);
  assert.equal(s.overBudgetBy, 5000);
});

test("empty data: total 0, empty breakdown, no highest, full budget remaining", () => {
  assert.equal(getTotalExpenses([]).totalSpent, 0);
  const b = getExpenseBreakdown([]);
  assert.deepEqual([b.categories, b.highestCategory, b.highestIsTie], [[], null, false]);
  assert.equal(getBudgetStatus([], 20000).remaining, 20000);
});

test("money rounding: 0.1 + 0.2 is 0.3, not 0.30000000000000004", () => {
  assert.equal(getTotalExpenses([{ id: 1, category: "a", amount: 0.1 }, { id: 2, category: "a", amount: 0.2 }]).totalSpent, 0.3);
});

test("functions are pure: frozen input is accepted and never changed", () => {
  const frozen = deepFreeze(starterExpenses.map((e) => ({ ...e })));
  assert.doesNotThrow(() => {
    getTotalExpenses(frozen); getCategoryExpenses(frozen, "food"); getExpenseBreakdown(frozen); getBudgetStatus(frozen, 20000, 100);
  });
  assert.equal(frozen.length, 10);
});

// ---------- store ----------
test("store: adding an expense NEVER mutates the starter array", () => {
  const store = createExpenseStore();
  const before = JSON.stringify(starterExpenses);
  assert.equal(store.addExpense({ category: "food", amount: 100 }).ok, true);
  assert.equal(JSON.stringify(starterExpenses), before);
  assert.equal(starterExpenses.length, 10);
});

test("store: getExpenses returns copies; editing them cannot change the store", () => {
  const store = createExpenseStore();
  const copy = store.getExpenses();
  copy[0].amount = 999999;
  copy.push({ id: 99, category: "x", amount: 1 });
  assert.equal(getTotalExpenses(store.getExpenses()).totalSpent, 13500);
});

test("store: valid add gets the next id, normalises category, and changes the totals", () => {
  const store = createExpenseStore();
  const r = store.addExpense({ category: "  FOOD ", amount: 500 });
  assert.deepEqual(r.expense, { id: 11, category: "food", amount: 500 });
  assert.equal(r.isNewCategory, false);
  assert.equal(getTotalExpenses(store.getExpenses()).totalSpent, 14000);
  assert.equal(store.addExpense({ category: "rent", amount: 100 }).isNewCategory, true);
});

for (const [label, input] of [
  ["zero amount", { category: "food", amount: 0 }],
  ["negative amount", { category: "food", amount: -50 }],
  ["NaN", { category: "food", amount: NaN }],
  ["Infinity", { category: "food", amount: Infinity }],
  ["string amount", { category: "food", amount: "500" }],
  ["missing amount", { category: "food" }],
  ["huge amount", { category: "food", amount: 1e8 }],
  ["3 decimal places", { category: "food", amount: 10.123 }],
  ["blank category", { category: "   ", amount: 10 }],
  ["numeric category", { category: 5, amount: 10 }],
  ["very long category", { category: "x".repeat(31), amount: 10 }],
]) {
  test(`store rejects ${label} and changes nothing`, () => {
    const store = createExpenseStore();
    const r = store.addExpense(input);
    assert.equal(r.ok, false);
    assert.ok(r.error);
    assert.equal(store.getExpenses().length, 10);
  });
}

test("a NEW store starts from the starter data again (this is what a server restart does)", () => {
  const a = createExpenseStore();
  a.addExpense({ category: "food", amount: 1000 });
  assert.equal(getTotalExpenses(a.getExpenses()).totalSpent, 14500);
  const b = createExpenseStore();
  assert.equal(getTotalExpenses(b.getExpenses()).totalSpent, 13500);
});
