// catalog.js - ALL store business rules, as plain JavaScript. No AI, no LangChain.
// Every function is PURE: it reads the catalogue it is given and never changes it.
// The model never filters, compares prices or adds up totals: these functions do.
import { products as defaultCatalog, CURRENCY } from "./catalogData.js";

export const LOW_STOCK_THRESHOLD = 3; // 1..3 units left counts as "low stock"

// ---------- small helpers ----------

// "  MacBook-Air " -> "macbook air": lowercase, punctuation becomes a space, spaces collapse.
export function normalizeName(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// Make "laptops", "Laptop", "accessory" and "accessories" comparable:
//   lowercase -> "...ies" becomes "...y" -> drop one trailing "s"
export function categoryKey(text) {
  const t = normalizeName(text);
  if (t.endsWith("ies")) return `${t.slice(0, -3)}y`;
  return t.endsWith("s") ? t.slice(0, -1) : t;
}

/**
 * RAM is stored as a STRING ("16GB"). To compare capacities we need a NUMBER.
 * "16GB" / "16 gb" / "16" -> 16. Anything we cannot read (or a missing field) -> null.
 * Never compare the strings directly: as text "8GB" > "16GB" (because "8" > "1").
 */
export function parseRamGB(ram) {
  if (typeof ram !== "string" && typeof ram !== "number") return null;
  const match = String(ram).trim().match(/^(\d+(?:\.\d+)?)\s*(?:gb|g)?$/i);
  return match ? Number(match[1]) : null;
}

// How a product is shown to the model. `availability` and `purchasable` make stock impossible to miss.
export function toProductView(p) {
  const availability = p.stock <= 0 ? "out_of_stock" : p.stock <= LOW_STOCK_THRESHOLD ? "low_stock" : "in_stock";
  const view = {
    id: p.id,
    name: p.name,
    category: p.category,
    price: p.price,
    currency: CURRENCY,
    stock: p.stock,
    availability,
    purchasable: p.stock > 0, // false => must NOT be offered as immediately purchasable
  };
  if (p.ram !== undefined) view.ram = p.ram;
  return view;
}

const knownCategories = (catalog) => [...new Set(catalog.map((p) => p.category))];

// ---------- 1) search_product ----------

/**
 * Find ONE product by name.
 *   exact              "macbook air"                    -> that product
 *   name_within_query  "macbook air m2 13 inch"         -> MacBook Air (we matched the NAME only!)
 *   partial            "ideapad" / "vivobook"           -> the one product whose name contains every word
 * If several products match ("book" matches MacBook Air AND ASUS Vivobook) the result is
 * "ambiguous" - we never silently pick one.
 */
export function searchProduct(productName, catalog = defaultCatalog) {
  const wanted = normalizeName(productName);

  const exact = catalog.find((p) => normalizeName(p.name) === wanted);
  if (exact) return { status: "found", matchType: "exact", product: toProductView(exact) };

  // Longer, more specific query that CONTAINS a full product name (as whole words).
  const within = catalog.filter((p) => ` ${wanted} `.includes(` ${normalizeName(p.name)} `));
  if (within.length === 1) {
    return {
      status: "found",
      matchType: "name_within_query",
      product: toProductView(within[0]),
      note: `Matched by product name only. The catalogue has no model/configuration details beyond what is shown, so "${String(productName).trim()}" may be a more specific variant than the store item.`,
    };
  }

  // Every meaningful word (3+ letters) of the query must appear inside the product name.
  const words = wanted.split(" ").filter((w) => w.length >= 3);
  if (words.length > 0) {
    const partial = catalog.filter((p) => words.every((w) => normalizeName(p.name).includes(w)));
    if (partial.length === 1) return { status: "found", matchType: "partial", product: toProductView(partial[0]) };
    if (partial.length > 1) {
      return {
        status: "ambiguous",
        requestedName: wanted,
        message: `"${wanted}" matches more than one product. Ask the user which one they mean.`,
        candidates: partial.map((p) => ({ id: p.id, name: p.name, category: p.category, price: p.price })),
      };
    }
  }

  return {
    status: "not_found",
    requestedName: wanted,
    message: `No product named "${wanted}" exists in the store catalogue.`,
    hint: "To browse by category, budget or RAM use filter_products.",
    knownCategories: knownCategories(catalog),
    catalogueProductNames: catalog.slice(0, 20).map((p) => p.name),
  };
}

// ---------- 2) filter_products ----------

/**
 * Category + optional maximum price (INCLUSIVE: price <= maxPrice) + optional minimum RAM (>=).
 * Returns EVERY matching product with its stock, including out-of-stock ones, cheapest first.
 * A product with no RAM information never satisfies a RAM filter.
 */
export function filterProducts({ category, maxPrice, minRamGB } = {}, catalog = defaultCatalog) {
  const wantedKey = categoryKey(category);
  const inCategory = catalog.filter((p) => categoryKey(p.category) === wantedKey);

  if (inCategory.length === 0) {
    return {
      found: false,
      requestedCategory: normalizeName(category),
      message: `There is no product category "${normalizeName(category)}" in the store.`,
      knownCategories: knownCategories(catalog),
    };
  }

  const hasMax = typeof maxPrice === "number";
  const hasRam = typeof minRamGB === "number";
  const notes = [];

  let matches = inCategory;
  if (hasMax) matches = matches.filter((p) => p.price <= maxPrice); // inclusive
  if (hasRam) {
    const withoutRamData = matches.filter((p) => parseRamGB(p.ram) === null).length;
    if (withoutRamData > 0) {
      notes.push(`${withoutRamData} product(s) in this category have no RAM information and were excluded by the RAM filter.`);
    }
    matches = matches.filter((p) => {
      const ram = parseRamGB(p.ram);
      return ram !== null && ram >= minRamGB;
    });
  }

  const products = matches
    .map(toProductView)
    .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name)); // deterministic order

  if (products.length === 0) notes.push("No products match all of the requested filters.");
  const outOfStock = products.filter((p) => !p.purchasable).length;
  if (outOfStock > 0) notes.push(`${outOfStock} matching product(s) are OUT OF STOCK and must not be offered as purchasable now.`);

  return {
    found: true,
    category: inCategory[0].category,
    appliedFilters: { ...(hasMax ? { maxPriceInclusive: maxPrice } : {}), ...(hasRam ? { minRamGB } : {}) },
    count: products.length,
    inStockCount: products.filter((p) => p.purchasable).length,
    products,
    notes,
  };
}

// ---------- 3) check_stock ----------

export function checkStock(productName, catalog = defaultCatalog) {
  const found = searchProduct(productName, catalog);
  if (found.status !== "found") return found; // ambiguous / not_found pass straight through

  const p = found.product;
  return {
    status: "found",
    matchType: found.matchType,
    ...(found.note ? { note: found.note } : {}),
    name: p.name,
    stock: p.stock,
    availability: p.availability,
    inStock: p.purchasable,
    lowStock: p.availability === "low_stock",
    price: p.price,
    currency: CURRENCY,
  };
}

// ---------- 4) calculate_bundle (bonus) ----------

/**
 * Combined price of several products (with quantities) and, optionally, a budget check.
 * Exact integer arithmetic in JavaScript. Lines that cannot be resolved are reported,
 * and the result says `complete: false` so a partial total is never mistaken for a full one.
 */
export function calculateBundle({ items, budget } = {}, catalog = defaultCatalog) {
  const byId = new Map(); // merge duplicates: "mouse" listed twice -> one line with summed quantity
  const unresolved = [];

  for (const item of items ?? []) {
    const quantity = item.quantity ?? 1;
    const found = searchProduct(item.productName, catalog);
    if (found.status !== "found") {
      unresolved.push({
        requested: item.productName,
        reason: found.status,
        ...(found.status === "ambiguous" ? { candidates: found.candidates.map((c) => c.name) } : {}),
      });
      continue;
    }
    const existing = byId.get(found.product.id);
    if (existing) existing.quantity += quantity;
    else byId.set(found.product.id, { product: found.product, quantity });
  }

  const lines = [...byId.values()].map(({ product, quantity }) => ({
    name: product.name,
    quantity,
    unitPrice: product.price,
    lineTotal: product.price * quantity,
    stock: product.stock,
    availableInRequestedQuantity: quantity <= product.stock,
  }));

  const total = lines.reduce((sum, l) => sum + l.lineTotal, 0);
  const allAvailable = lines.length > 0 && lines.every((l) => l.availableInRequestedQuantity);
  const complete = unresolved.length === 0 && lines.length > 0;

  const result = { currency: CURRENCY, complete, lines, unresolved, total, allAvailable };
  if (typeof budget === "number") {
    result.budget = budget;
    result.withinBudget = total <= budget; // inclusive: a total exactly equal to the budget fits
    result.remainingBudget = budget - total;
    result.exceedsBudgetBy = total > budget ? total - budget : 0;
  }
  return result;
}
