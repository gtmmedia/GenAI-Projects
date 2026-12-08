// tools.js - wraps the catalogue functions as FOUR independent custom LangChain tools.
// (Tavily, the external search tool, is created separately in runtime.js.)
//
// What the MODEL sees:      name + description + input schema (metadata only)
// What runs on OUR server:  the callbacks below, executed by the agent runtime
// Zod validates the ARGUMENTS. It cannot know whether a product exists: an unknown name is a valid
// argument that returns "not_found".
import { tool } from "langchain";
import { z } from "zod";
import { products as defaultCatalog } from "./catalogData.js";
import { searchProduct, filterProducts, checkStock, calculateBundle } from "./catalog.js";

export const TOOL_NAMES = {
  search: "search_product",
  filter: "filter_products",
  stock: "check_stock",
  bundle: "calculate_bundle",
};
export const EXTERNAL_TOOL_NAME = "tavily_search"; // the name TavilySearch registers itself with

// Shared wrapper: run the work, print ONE log line (request id + tool + input + result), return JSON text.
// The request id comes from the run's `configurable` settings, set by the server (see app.js).
function logged(log, name, work) {
  return async (input, config) => {
    const result = work(input);
    const rid = config?.configurable?.requestId;
    log(`${rid ? `[req ${rid}] ` : ""}[tool] ${name} executed | input=${JSON.stringify(input)} | result=${JSON.stringify(result).slice(0, 200)}`);
    return JSON.stringify(result);
  };
}

const productName = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .describe("The product name as the customer wrote it, for example a brand and model.");

/**
 * @param {{ catalog?: Array, log?: (line: string) => void }} [options]
 * @returns {Array} the four custom tools
 */
export function createShoppingTools({ catalog = defaultCatalog, log = console.log } = {}) {
  const searchTool = tool(
    logged(log, TOOL_NAMES.search, ({ productName: name }) => searchProduct(name, catalog)),
    {
      name: TOOL_NAMES.search,
      description:
        "Looks up ONE named product in the STORE catalogue and returns its price (INR), stock, RAM and availability. " +
        "Use when the customer names a specific product. Returns status found, ambiguous (several products match: ask the customer) or not_found. " +
        "Do not use it to browse by category or budget (use filter_products) or for online prices.",
      schema: z.object({ productName }),
    }
  );

  const filterTool = tool(
    logged(log, TOOL_NAMES.filter, (args) => filterProducts(args, catalog)),
    {
      name: TOOL_NAMES.filter,
      description:
        "Lists STORE products in a category, optionally limited by a maximum price (inclusive) and a minimum RAM in GB. " +
        "Returns every match WITH its stock, including out-of-stock products (flagged purchasable: false), cheapest first. " +
        "Use to browse, shortlist or recommend within a budget or RAM requirement. The filtering is done by code: do not filter yourself.",
      schema: z.object({
        category: z.string().trim().min(1).max(50).describe("Product category, for example laptop or accessories."),
        maxPrice: z.number().min(0).optional().describe("Optional maximum price in INR. A product priced exactly at this value is included."),
        minRamGB: z.number().min(1).max(1024).optional().describe("Optional minimum RAM in GB, as a number (for example 16, not '16GB')."),
      }),
    }
  );

  const stockTool = tool(
    logged(log, TOOL_NAMES.stock, ({ productName: name }) => checkStock(name, catalog)),
    {
      name: TOOL_NAMES.stock,
      description:
        "Checks whether ONE named STORE product is available and how many units are in stock. " +
        "Use for 'is X available / in stock?'. Only the store catalogue knows stock: web search cannot tell you our inventory.",
      schema: z.object({ productName }),
    }
  );

  const bundleTool = tool(
    logged(log, TOOL_NAMES.bundle, (args) => calculateBundle(args, catalog)),
    {
      name: TOOL_NAMES.bundle,
      description:
        "Calculates the COMBINED price of several STORE products (with quantities) and, if a budget is given, checks whether the total fits it " +
        "(a total equal to the budget fits). Also checks that each quantity is in stock. " +
        "Use whenever the customer wants several items together or asks if a set of items fits a budget. Never add prices yourself.",
      schema: z.object({
        items: z
          .array(
            z.object({
              productName,
              quantity: z.number().int().min(1).max(100).optional().describe("How many units. Defaults to 1."),
            })
          )
          .min(1)
          .max(20)
          .describe("The selected products with quantities."),
        budget: z.number().min(0).optional().describe("Optional total budget in INR."),
      }),
    }
  );

  return [searchTool, filterTool, stockTool, bundleTool];
}
