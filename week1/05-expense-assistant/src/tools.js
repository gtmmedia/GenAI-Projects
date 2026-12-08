// tools.js - wraps each finance function as an independent LangChain tool.
//
// What the MODEL sees:       name + description + input schema (metadata only)
// What runs on OUR server:   the callbacks below, executed by the agent runtime
// Every callback calls a pure JavaScript function from finance.js / store.js: the numbers are
// computed by code, never by the model.
import { tool } from "langchain";
import { z } from "zod";
import {
  getTotalExpenses,
  getCategoryExpenses,
  getExpenseBreakdown,
  getBudgetStatus,
} from "./finance.js";

export const TOOL_NAMES = {
  total: "get_total_expenses",
  category: "get_category_expenses",
  breakdown: "get_expense_breakdown",
  budget: "get_budget_status",
  add: "add_expense",
};

// For tools that need no arguments. If Gemini ever rejects an empty-properties schema,
// change ONLY this line (for example add an optional dummy field) and all three tools follow.
const EMPTY_INPUT = z.object({});

// Shared wrapper: runs the work, prints one log line (tool name + input + result), returns JSON text.
// Tools return STRINGS, so we serialise the result object.
function logged(log, name, work) {
  return async (input, config) => {
    const result = work(input, config);
    log(`[tool] ${name} executed | input=${JSON.stringify(input)} | result=${JSON.stringify(result).slice(0, 180)}`);
    return JSON.stringify(result);
  };
}

/**
 * @param {{ store: object, log?: (line: string) => void, includeAddExpense?: boolean }} options
 * @returns {Array} the four required tools (+ the optional add_expense bonus tool)
 */
export function createExpenseTools({ store, log = console.log, includeAddExpense = true }) {
  const knownCategories = [...new Set(store.getExpenses().map((e) => e.category))].join(", ");

  // Each tool reads FRESH data from the store on every call (so a later add_expense is visible).
  const totalTool = tool(
    logged(log, TOOL_NAMES.total, () => getTotalExpenses(store.getExpenses())),
    {
      name: TOOL_NAMES.total,
      description: "Returns the TOTAL amount spent across all expenses this month, in INR. Use for 'how much have I spent overall'.",
      schema: EMPTY_INPUT,
    }
  );

  const categoryTool = tool(
    logged(log, TOOL_NAMES.category, ({ category }) => getCategoryExpenses(store.getExpenses(), category)),
    {
      name: TOOL_NAMES.category,
      description:
        "Returns the total spent in ONE category, or a not-found result if that category has no recorded expenses. " +
        `Known categories: ${knownCategories}. Use for 'how much did I spend on food/travel/...'.`,
      schema: z.object({
        category: z.string().trim().min(1).describe(`One category name, for example one of: ${knownCategories}.`),
      }),
    }
  );

  const breakdownTool = tool(
    logged(log, TOOL_NAMES.breakdown, () => getExpenseBreakdown(store.getExpenses())),
    {
      name: TOOL_NAMES.breakdown,
      description:
        "Returns spending grouped by category (highest first) with each category's total and percent of the total, " +
        "plus the highest category. Use for 'where am I spending the most', comparisons across categories, and as the basis for budgeting suggestions.",
      schema: EMPTY_INPUT,
    }
  );

  const budgetTool = tool(
    logged(log, TOOL_NAMES.budget, ({ proposedAmount }) =>
      getBudgetStatus(store.getExpenses(), store.monthlyBudget, proposedAmount)
    ),
    {
      name: TOOL_NAMES.budget,
      description:
        "Returns the monthly budget, total spent and remaining balance, in INR. " +
        "If the user asks whether they can afford an extra spend (for example 'can I spend another 8000?'), pass that amount as proposedAmount: " +
        "the result then says whether it fits and by how much it would exceed the budget.",
      schema: z.object({
        proposedAmount: z
          .number()
          .positive()
          .optional()
          .describe("Optional extra amount in INR the user is considering spending. Omit if not asked."),
      }),
    }
  );

  const tools = [totalTool, categoryTool, breakdownTool, budgetTool];

  if (includeAddExpense) {
    const addTool = tool(
      (input, config) => {
        // PERMISSION CHECK IN APPLICATION CODE.
        // `writesAuthorized` is set by the SERVER from the HTTP request (see app.js). It is NOT part of
        // this tool's schema, so the model cannot set it. Telling the model "only add when allowed"
        // in a prompt is a request, not a lock; this line is the lock.
        const authorized = config?.configurable?.writesAuthorized === true;
        if (!authorized) {
          const refusal = {
            ok: false,
            reason: "NOT_AUTHORIZED",
            message: "Adding expenses needs the user's explicit authorization in the request. Nothing was changed.",
          };
          log(`[tool] ${TOOL_NAMES.add} REFUSED (not authorized) | input=${JSON.stringify(input)}`);
          return Promise.resolve(JSON.stringify(refusal));
        }

        const outcome = store.addExpense(input);
        const result = outcome.ok
          ? { ...outcome, note: "Stored in memory only: this change is lost when the server restarts." }
          : outcome;
        log(`[tool] ${TOOL_NAMES.add} executed | input=${JSON.stringify(input)} | result=${JSON.stringify(result).slice(0, 180)}`);
        return Promise.resolve(JSON.stringify(result));
      },
      {
        name: TOOL_NAMES.add,
        description:
          "Adds ONE new expense (category + positive amount in INR) to the in-memory data. " +
          "Call it ONLY when the user explicitly asks to add or record an expense. Never use it to answer questions.",
        schema: z.object({
          category: z.string().trim().min(1).describe("Category of the new expense, for example food or travel."),
          amount: z.number().positive().max(10_000_000).describe("Amount in INR. Must be positive."),
        }),
      }
    );
    tools.push(addTool);
  }

  return tools;
}
