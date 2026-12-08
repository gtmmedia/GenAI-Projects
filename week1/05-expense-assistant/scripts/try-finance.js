// try-finance.js - Steps 2 and 3 of the guide: test the calculations WITHOUT any AI.
// No API key and no network needed:   npm run try:finance
import { starterExpenses, MONTHLY_BUDGET } from "../src/expenseData.js";
import { getTotalExpenses, getCategoryExpenses, getExpenseBreakdown, getBudgetStatus } from "../src/finance.js";

console.log("total        ->", getTotalExpenses(starterExpenses));
console.log("food         ->", getCategoryExpenses(starterExpenses, "food"));
console.log("rent         ->", getCategoryExpenses(starterExpenses, "rent"));
console.log("breakdown    ->", JSON.stringify(getExpenseBreakdown(starterExpenses), null, 1));
console.log("budget       ->", getBudgetStatus(starterExpenses, MONTHLY_BUDGET));
console.log("spend +8000  ->", getBudgetStatus(starterExpenses, MONTHLY_BUDGET, 8000).proposedPurchase);
console.log("empty data   ->", getTotalExpenses([]), getExpenseBreakdown([]).highestCategory);
