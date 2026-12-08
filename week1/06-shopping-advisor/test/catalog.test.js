import { test } from "node:test";
import assert from "node:assert/strict";
import { products } from "../src/catalogData.js";
import { normalizeName, categoryKey, parseRamGB, searchProduct, filterProducts, checkStock, calculateBundle } from "../src/catalog.js";

const names = (r) => r.products.map((p) => p.name);

// ---------- helpers ----------
test("normalizeName: case, punctuation and spacing", () => {
  assert.equal(normalizeName("  MacBook-Air "), "macbook air");
  assert.equal(normalizeName("ASUS   Vivobook!"), "asus vivobook");
});

test("categoryKey: plural / singular / synonyms compare equal", () => {
  assert.equal(categoryKey("Laptops"), categoryKey("laptop"));
  assert.equal(categoryKey("accessories"), categoryKey("Accessory"));
  assert.notEqual(categoryKey("laptop"), categoryKey("accessories"));
});

test("parseRamGB turns text into a NUMBER; unreadable or missing -> null", () => {
  assert.equal(parseRamGB("16GB"), 16);
  assert.equal(parseRamGB("8 gb"), 8);
  assert.equal(parseRamGB(" 32G "), 32);
  assert.equal(parseRamGB("16"), 16);
  assert.equal(parseRamGB(undefined), null);
  assert.equal(parseRamGB("fast"), null);
  assert.equal(parseRamGB(null), null);
});

// ---------- search_product ----------
test("exact lookup returns the catalogue price: MacBook Air = 90,000", () => {
  const r = searchProduct("MacBook Air");
  assert.equal(r.status, "found");
  assert.equal(r.matchType, "exact");
  assert.equal(r.product.price, 90000);
});

for (const input of ["macbook air", "  MACBOOK   air ", "macbook-air", "MacBook Air!"]) {
  test(`name matching ignores case/spacing/punctuation: "${input}"`, () => {
    assert.equal(searchProduct(input).product.name, "MacBook Air");
  });
}

test("partial single match: 'ideapad', 'vivobook', 'dell', 'mouse'", () => {
  assert.equal(searchProduct("ideapad").product.name, "Lenovo IdeaPad");
  assert.equal(searchProduct("vivobook").product.name, "ASUS Vivobook");
  assert.equal(searchProduct("dell").product.name, "Dell Inspiron");
  assert.equal(searchProduct("mouse").product.name, "Logitech Mouse");
  assert.equal(searchProduct("dell").matchType, "partial");
});

test("a more specific query that CONTAINS a product name matches by name only, with a warning note", () => {
  const r = searchProduct("MacBook Air M2 13 inch");
  assert.equal(r.status, "found");
  assert.equal(r.matchType, "name_within_query");
  assert.match(r.note, /may be a more specific variant/);
});

test("AMBIGUOUS: 'book' matches MacBook Air AND ASUS Vivobook -> never silently picks one", () => {
  const r = searchProduct("book");
  assert.equal(r.status, "ambiguous");
  assert.deepEqual(r.candidates.map((c) => c.name).sort(), ["ASUS Vivobook", "MacBook Air"]);
  assert.equal("product" in r, false);
});

test("unknown product -> not_found with hints (not an exception)", () => {
  const r = searchProduct("iPhone 15");
  assert.equal(r.status, "not_found");
  assert.match(r.hint, /filter_products/);
  assert.deepEqual(r.knownCategories, ["laptop", "accessories"]);
});

test("a category word is not a product name; tiny or empty input matches nothing", () => {
  assert.equal(searchProduct("laptop").status, "not_found");
  assert.equal(searchProduct("ab").status, "not_found");
  assert.equal(searchProduct("").status, "not_found");
  assert.equal(searchProduct("   ").status, "not_found");
});

test("product view always carries availability and purchasable", () => {
  const dell = searchProduct("Dell Inspiron").product;
  assert.deepEqual([dell.stock, dell.availability, dell.purchasable], [0, "out_of_stock", false]);
  assert.equal(searchProduct("MacBook Air").product.availability, "low_stock");
  assert.equal(searchProduct("Logitech Mouse").product.availability, "in_stock");
  assert.equal("ram" in searchProduct("Logitech Mouse").product, false); // accessories have no RAM
});

// ---------- filter_products ----------
test("laptops <= 60,000 -> Lenovo, ASUS and Dell (cheapest first); Dell flagged out of stock", () => {
  const r = filterProducts({ category: "laptop", maxPrice: 60000 });
  assert.deepEqual(names(r), ["Lenovo IdeaPad", "ASUS Vivobook", "Dell Inspiron"]);
  assert.equal(r.count, 3);
  assert.equal(r.inStockCount, 2);
  assert.equal(r.products[2].purchasable, false);
  assert.ok(r.notes.some((n) => /OUT OF STOCK/.test(n)));
});

test("maxPrice is INCLUSIVE: Dell at exactly 60,000 is included; at 59,999 it is not", () => {
  assert.ok(names(filterProducts({ category: "laptop", maxPrice: 60000 })).includes("Dell Inspiron"));
  assert.ok(!names(filterProducts({ category: "laptop", maxPrice: 59999 })).includes("Dell Inspiron"));
});

test("16GB laptops within 60,000 -> ASUS (in stock) and Dell (out of stock)", () => {
  const r = filterProducts({ category: "laptop", maxPrice: 60000, minRamGB: 16 });
  assert.deepEqual(names(r), ["ASUS Vivobook", "Dell Inspiron"]);
  assert.deepEqual(r.products.map((p) => p.purchasable), [true, false]);
  assert.deepEqual(r.appliedFilters, { maxPriceInclusive: 60000, minRamGB: 16 });
});

test("RAM is compared as a NUMBER: minRam 9 excludes 8GB and keeps 16GB (as text '8GB' > '16GB'!)", () => {
  assert.ok(!names(filterProducts({ category: "laptop", minRamGB: 9 })).includes("Lenovo IdeaPad"));
  assert.equal(filterProducts({ category: "laptop", minRamGB: 8 }).count, 4);  // 8 >= 8 is inclusive
  assert.equal(filterProducts({ category: "laptop", minRamGB: 17 }).count, 0);
});

test("unavailable RAM requirement -> empty list with an explanatory note", () => {
  const r = filterProducts({ category: "laptop", minRamGB: 32 });
  assert.equal(r.count, 0);
  assert.ok(r.notes.some((n) => /No products match/.test(n)));
});

test("accessories have no RAM info: excluded by a RAM filter, with a note", () => {
  const r = filterProducts({ category: "accessories", minRamGB: 8 });
  assert.equal(r.count, 0);
  assert.ok(r.notes.some((n) => /no RAM information/.test(n)));
  assert.equal(filterProducts({ category: "accessories" }).count, 2); // without a RAM filter they are all there
});

test("category synonyms and unknown category", () => {
  assert.equal(filterProducts({ category: "Laptops" }).count, 4);
  assert.equal(filterProducts({ category: "accessory" }).count, 2);
  const r = filterProducts({ category: "phones" });
  assert.equal(r.found, false);
  assert.deepEqual(r.knownCategories, ["laptop", "accessories"]);
});

test("edge budgets: 0 -> nothing; no filters -> whole category; accessories <= 2,000 -> mouse only", () => {
  assert.equal(filterProducts({ category: "laptop", maxPrice: 0 }).count, 0);
  assert.equal(filterProducts({ category: "laptop" }).count, 4);
  assert.deepEqual(names(filterProducts({ category: "accessories", maxPrice: 2000 })), ["Logitech Mouse"]);
});

// ---------- check_stock ----------
test("check_stock: Dell out of stock, MacBook low stock, mouse in stock", () => {
  const dell = checkStock("Dell Inspiron");
  assert.deepEqual([dell.inStock, dell.availability, dell.stock], [false, "out_of_stock", 0]);
  const mac = checkStock("MacBook Air");
  assert.deepEqual([mac.inStock, mac.lowStock, mac.stock], [true, true, 3]);
  assert.equal(checkStock("Logitech Mouse").lowStock, false);
});

test("check_stock passes ambiguous and not_found through", () => {
  assert.equal(checkStock("book").status, "ambiguous");
  assert.equal(checkStock("iPhone 15").status, "not_found");
});

// ---------- calculate_bundle (bonus) ----------
test("ASUS + mouse + keyboard = EXACTLY 60,000 and fits a 60,000 budget (inclusive)", () => {
  const r = calculateBundle({ items: [{ productName: "ASUS Vivobook" }, { productName: "Logitech Mouse" }, { productName: "Mechanical Keyboard" }], budget: 60000 });
  assert.equal(r.total, 60000);
  assert.equal(r.withinBudget, true);
  assert.equal(r.remainingBudget, 0);
  assert.equal(r.exceedsBudgetBy, 0);
  assert.equal(r.complete, true);
  assert.equal(r.allAvailable, true);
});

test("over budget is reported with the exact overshoot", () => {
  const r = calculateBundle({ items: [{ productName: "MacBook Air" }, { productName: "Logitech Mouse" }], budget: 60000 });
  assert.equal(r.total, 91500);
  assert.equal(r.withinBudget, false);
  assert.equal(r.exceedsBudgetBy, 31500);
});

test("quantities multiply; quantity above stock is flagged", () => {
  const r = calculateBundle({ items: [{ productName: "MacBook Air", quantity: 4 }, { productName: "Logitech Mouse", quantity: 2 }] });
  assert.equal(r.total, 363000);
  assert.equal(r.allAvailable, false);
  assert.equal(r.lines.find((l) => l.name === "MacBook Air").availableInRequestedQuantity, false); // only 3 in stock
  assert.equal(r.lines.find((l) => l.name === "Logitech Mouse").availableInRequestedQuantity, true);
  assert.equal("budget" in r, false);
});

test("an out-of-stock item in a bundle makes allAvailable false", () => {
  const r = calculateBundle({ items: [{ productName: "Dell Inspiron" }, { productName: "Logitech Mouse" }] });
  assert.equal(r.allAvailable, false);
  assert.equal(r.total, 61500); // priced, but not buyable
});

test("duplicate products are merged; quantity defaults to 1", () => {
  const r = calculateBundle({ items: [{ productName: "Logitech Mouse" }, { productName: "mouse", quantity: 2 }] });
  assert.equal(r.lines.length, 1);
  assert.equal(r.lines[0].quantity, 3);
  assert.equal(r.total, 4500);
});

test("unresolved items are listed and the bundle is marked INCOMPLETE (a partial total is never presented as full)", () => {
  const r = calculateBundle({ items: [{ productName: "Logitech Mouse" }, { productName: "iPhone 15" }, { productName: "book" }] });
  assert.equal(r.complete, false);
  assert.deepEqual(r.unresolved.map((u) => [u.requested, u.reason]), [["iPhone 15", "not_found"], ["book", "ambiguous"]]);
  assert.deepEqual(r.unresolved[1].candidates.sort(), ["ASUS Vivobook", "MacBook Air"]);
  assert.equal(r.total, 1500);
});

test("empty bundle is incomplete with total 0", () => {
  const r = calculateBundle({ items: [] });
  assert.deepEqual([r.complete, r.total, r.allAvailable], [false, 0, false]);
});

// ---------- purity ----------
test("functions are pure: a frozen catalogue works and is unchanged", () => {
  const frozen = Object.freeze(products.map((p) => Object.freeze({ ...p })));
  assert.doesNotThrow(() => {
    searchProduct("macbook air", frozen);
    filterProducts({ category: "laptop", maxPrice: 60000, minRamGB: 16 }, frozen);
    checkStock("dell", frozen);
    calculateBundle({ items: [{ productName: "mouse" }], budget: 5000 }, frozen);
  });
  assert.equal(frozen.length, 6);
});

test("custom catalogue is honoured (facts live in data, not in code)", () => {
  const custom = [{ id: 1, name: "Test Laptop", category: "laptop", price: 10, stock: 1, ram: "4GB" }];
  assert.equal(searchProduct("test laptop", custom).product.price, 10);
  assert.equal(filterProducts({ category: "laptop", maxPrice: 10 }, custom).count, 1);
});
