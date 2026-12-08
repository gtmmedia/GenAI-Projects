// finance.js - ALL the arithmetic lives here, in plain JavaScript. No AI, no LangChain.
// Every function is PURE: it reads the data it is given and never changes it.
// Same data in -> same numbers out, every time. The LLM never calculates anything.
import { CURRENCY } from "./expenseData.js";

// Money can pick up float noise (0.1 + 0.2 = 0.30000000000000004). Round to 2 decimals.
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const round1 = (n) => Math.round((n + Number.EPSILON) * 10) / 10;

// "  Food " -> "food". Used so "FOOD", "food" and " food " are the same category.
export const normalizeCategory = (text) => String(text).toLowerCase().trim().replace(/\s+/g, " ");

const sum = (expenses) => round2(expenses.reduce((total, e) => total + e.amount, 0));

/** Total of every expense. */
export function getTotalExpenses(expenses) {
  return { currency: CURRENCY, totalSpent: sum(expenses), expenseCount: expenses.length };
}

/** Total for ONE category, or a not-found result (never a silent zero). */
export function getCategoryExpenses(expenses, category) {
  const wanted = normalizeCategory(category);
  const matching = expenses.filter((e) => e.category === wanted);

  if (matching.length === 0) {
    return {
      found: false,
      requestedCategory: wanted,
      message: `There are no recorded expenses for the category "${wanted}".`,
      knownCategories: [...new Set(expenses.map((e) => e.category))],
    };
  }
  return { found: true, currency: CURRENCY, category: wanted, totalSpent: sum(matching), expenseCount: matching.length };
}

/**
 * Spending grouped by category, highest first.
 * "Grouping" means ADDING UP AMOUNTS per category (not counting records).
 */
export function getExpenseBreakdown(expenses) {
  const byCategory = new Map(); // category -> { total, count }
  for (const e of expenses) {
    const entry = byCategory.get(e.category) ?? { total: 0, count: 0 };
    entry.total += e.amount;
    entry.count += 1;
    byCategory.set(e.category, entry);
  }

  const totalSpent = sum(expenses);
  const categories = [...byCategory.entries()]
    .map(([category, { total, count }]) => ({
      category,
      totalSpent: round2(total),
      expenseCount: count,
      percentOfTotal: totalSpent > 0 ? round1((total / totalSpent) * 100) : 0,
    }))
    // highest first; ties broken alphabetically so the order is always the same
    .sort((a, b) => b.totalSpent - a.totalSpent || a.category.localeCompare(b.category));

  const top = categories[0] ?? null;
  return {
    currency: CURRENCY,
    totalSpent,
    categories,
    highestCategory: top ? { category: top.category, totalSpent: top.totalSpent } : null,
    highestIsTie: categories.length > 1 && categories[1].totalSpent === top.totalSpent,
  };
}

/**
 * Budget, total spent and remaining balance. Optionally checks a PROPOSED purchase,
 * so questions like "can I spend another 8000?" are answered by JavaScript, not by the model.
 */
export function getBudgetStatus(expenses, monthlyBudget, proposedAmount) {
  const totalSpent = sum(expenses);
  const remaining = round2(monthlyBudget - totalSpent); // negative when over budget

  const status = {
    currency: CURRENCY,
    monthlyBudget,
    totalSpent,
    remaining,
    isOverBudget: remaining < 0,
    overBudgetBy: remaining < 0 ? round2(-remaining) : 0,
    percentBudgetUsed: monthlyBudget > 0 ? round1((totalSpent / monthlyBudget) * 100) : 0,
  };

  if (typeof proposedAmount === "number" && Number.isFinite(proposedAmount) && proposedAmount > 0) {
    const remainingAfter = round2(remaining - proposedAmount);
    status.proposedPurchase = {
      amount: proposedAmount,
      remainingAfterPurchase: remainingAfter,
      withinBudget: remainingAfter >= 0,
      exceedsBudgetBy: remainingAfter < 0 ? round2(-remainingAfter) : 0,
    };
  }
  return status;
}
