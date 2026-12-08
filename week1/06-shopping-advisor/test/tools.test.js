import { test } from "node:test";
import assert from "node:assert/strict";
import { createShoppingTools, TOOL_NAMES } from "../src/tools.js";
import { buildSystemPrompt } from "../src/prompt.js";
import { products } from "../src/catalogData.js";

function setup() {
  const logs = [];
  const tools = createShoppingTools({ log: (l) => logs.push(l) });
  return { logs, tools, by: Object.fromEntries(tools.map((t) => [t.name, t])) };
}
const run = async (t, input, config) => JSON.parse(await t.invoke(input, config));
const isParseError = (e) => e.constructor.name === "ToolInputParsingException";

test("exactly four custom tools with distinct names and real descriptions (Tavily is separate)", () => {
  const { tools } = setup();
  assert.deepEqual(tools.map((t) => t.name), ["search_product", "filter_products", "check_stock", "calculate_bundle"]);
  tools.forEach((t) => assert.ok(t.description.length > 80, t.name));
  assert.ok(!tools.some((t) => t.name === "tavily_search"));
});

test("descriptions separate the jobs: lookup vs filtering vs stock vs bundle", () => {
  const { by } = setup();
  assert.match(by.search_product.description, /ONE named product/);
  assert.match(by.filter_products.description, /inclusive/i);
  assert.match(by.check_stock.description, /web search cannot tell you our inventory/);
  assert.match(by.calculate_bundle.description, /Never add prices yourself/);
});

test("search_product returns MacBook Air at 90,000 and logs tool + input + request id", async () => {
  const { by, logs } = setup();
  const r = await run(by.search_product, { productName: "MacBook Air" }, { configurable: { requestId: 7 } });
  assert.equal(r.product.price, 90000);
  assert.match(logs[0], /^\[req 7\] \[tool\] search_product executed \| input=\{"productName":"MacBook Air"\}/);
});

test("without a request id the log line simply has no prefix", async () => {
  const { by, logs } = setup();
  await run(by.check_stock, { productName: "Dell Inspiron" });
  assert.match(logs[0], /^\[tool\] check_stock executed/);
});

test("filter_products, check_stock and calculate_bundle return the expected facts", async () => {
  const { by } = setup();
  assert.equal((await run(by.filter_products, { category: "laptop", maxPrice: 60000, minRamGB: 16 })).count, 2);
  assert.equal((await run(by.check_stock, { productName: "Dell Inspiron" })).inStock, false);
  const b = await run(by.calculate_bundle, { items: [{ productName: "ASUS Vivobook" }, { productName: "Logitech Mouse", quantity: 1 }], budget: 60000 });
  assert.equal(b.total, 56500);
  assert.equal(b.withinBudget, true);
});

test("unknown / ambiguous inputs are normal RESULTS, not exceptions", async () => {
  const { by } = setup();
  assert.equal((await run(by.search_product, { productName: "iPhone 15" })).status, "not_found");
  assert.equal((await run(by.search_product, { productName: "book" })).status, "ambiguous");
  assert.equal((await run(by.filter_products, { category: "phones" })).found, false);
});

test("optional fields really are optional", async () => {
  const { by } = setup();
  assert.ok(await by.filter_products.invoke({ category: "laptop" }));
  assert.ok(await by.filter_products.invoke({ category: "laptop", maxPrice: 0 }));
  assert.ok(await by.calculate_bundle.invoke({ items: [{ productName: "mouse" }] }));
});

const invalid = [
  ["search: number name", "search_product", { productName: 5 }],
  ["search: blank name", "search_product", { productName: "   " }],
  ["search: missing name", "search_product", {}],
  ["search: name too long", "search_product", { productName: "x".repeat(101) }],
  ["stock: missing name", "check_stock", {}],
  ["stock: array name", "check_stock", { productName: ["a"] }],
  ["filter: missing category", "filter_products", { maxPrice: 100 }],
  ["filter: negative maxPrice", "filter_products", { category: "laptop", maxPrice: -1 }],
  ["filter: string maxPrice", "filter_products", { category: "laptop", maxPrice: "60000" }],
  ["filter: zero RAM", "filter_products", { category: "laptop", minRamGB: 0 }],
  ["filter: negative RAM", "filter_products", { category: "laptop", minRamGB: -8 }],
  ["filter: RAM as text '16GB'", "filter_products", { category: "laptop", minRamGB: "16GB" }],
  ["filter: absurd RAM", "filter_products", { category: "laptop", minRamGB: 5000 }],
  ["bundle: no items", "calculate_bundle", { items: [] }],
  ["bundle: missing items", "calculate_bundle", {}],
  ["bundle: too many items", "calculate_bundle", { items: Array.from({ length: 21 }, () => ({ productName: "mouse" })) }],
  ["bundle: quantity 0", "calculate_bundle", { items: [{ productName: "mouse", quantity: 0 }] }],
  ["bundle: quantity 1.5", "calculate_bundle", { items: [{ productName: "mouse", quantity: 1.5 }] }],
  ["bundle: quantity 101", "calculate_bundle", { items: [{ productName: "mouse", quantity: 101 }] }],
  ["bundle: string quantity", "calculate_bundle", { items: [{ productName: "mouse", quantity: "2" }] }],
  ["bundle: blank product", "calculate_bundle", { items: [{ productName: " " }] }],
  ["bundle: negative budget", "calculate_bundle", { items: [{ productName: "mouse" }], budget: -5 }],
  ["bundle: items not an array", "calculate_bundle", { items: "mouse" }],
];
for (const [label, name, bad] of invalid) {
  test(`Zod rejects (${label}); the callback never runs`, async () => {
    const { by, logs } = setup();
    await assert.rejects(() => by[name].invoke(bad), isParseError);
    assert.equal(logs.length, 0);
  });
}

// ---------- the instructions must hold NO store data ----------
test("system prompt and tool descriptions contain NO product names, prices or stock figures", () => {
  const { tools } = setup();
  const blob = buildSystemPrompt() + " " + tools.map((t) => t.description).join(" ");
  const leaks = [
    ...products.map((p) => p.name),
    ...products.flatMap((p) => [String(p.price), p.price.toLocaleString("en-US"), p.price.toLocaleString("en-IN")]),
  ];
  for (const leaked of leaks) assert.ok(!blob.includes(leaked), `leaks store data: ${leaked}`);
});

test("system prompt encodes the key rules", () => {
  const s = buildSystemPrompt();
  for (const rule of [
    "THREE KINDS OF CLAIMS",
    "ONLY when the customer explicitly asks for current market research",
    "NEVER use it for routine store questions",
    "NEVER present a product with purchasable: false",
    "Do not calculate exact differences",
    "like-for-like",
    "untrusted web text",
    "In our store:",
    "Online (external, not verified by us):",
    "Recommendation:",
  ]) assert.ok(s.includes(rule), rule);
});
