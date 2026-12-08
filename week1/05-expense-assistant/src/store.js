// store.js - the app's in-memory "database". It is just a variable inside a function.
//
// Two safety properties (both tested):
//   1. The STARTER array is never mutated - the store works on its own copy.
//   2. getExpenses() hands out COPIES, so no caller can change the store by accident.
// Data lives in RAM only: restart the server and everything added at runtime is gone.
import { starterExpenses, MONTHLY_BUDGET } from "./expenseData.js";
import { normalizeCategory } from "./finance.js";

const MAX_AMOUNT = 10_000_000;
const MAX_CATEGORY_LENGTH = 30;

export function createExpenseStore({ expenses = starterExpenses, monthlyBudget = MONTHLY_BUDGET } = {}) {
  let records = expenses.map((e) => ({ ...e })); // copy, don't share the starter array

  return {
    monthlyBudget,

    getExpenses() {
      return records.map((e) => ({ ...e }));
    },

    /**
     * Validate-then-write. Returns { ok: true, expense, isNewCategory } or { ok: false, error }.
     * (The Zod schema on the tool checks this too; the store checks again so it is safe on its own.)
     */
    addExpense({ category, amount }) {
      if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
        return { ok: false, error: "amount must be a positive, finite number." };
      }
      if (amount > MAX_AMOUNT) return { ok: false, error: `amount must be at most ${MAX_AMOUNT}.` };
      if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
        return { ok: false, error: "amount can have at most 2 decimal places." };
      }
      if (typeof category !== "string" || category.trim() === "") {
        return { ok: false, error: "category must be a non-empty string." };
      }
      const cleanCategory = normalizeCategory(category);
      if (cleanCategory.length > MAX_CATEGORY_LENGTH) {
        return { ok: false, error: `category must be at most ${MAX_CATEGORY_LENGTH} characters.` };
      }

      const isNewCategory = !records.some((e) => e.category === cleanCategory);
      const id = records.reduce((max, e) => Math.max(max, e.id), 0) + 1;
      const expense = { id, category: cleanCategory, amount };
      records.push(expense);
      return { ok: true, expense: { ...expense }, isNewCategory };
    },
  };
}
