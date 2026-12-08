// try-catalog.js - Steps 2 and 3 of the guide: test the business rules WITHOUT any AI.
// No API key and no network needed:   npm run try:catalog
import { searchProduct, filterProducts, checkStock, calculateBundle } from "../src/catalog.js";

const show = (label, value) => console.log(`\n${label}\n`, JSON.stringify(value, null, 1));

show("search 'MacBook Air' (exact)", searchProduct("MacBook Air"));
show("search 'book' (AMBIGUOUS: matches two products)", searchProduct("book"));
show("search 'iPhone 15' (not stocked)", searchProduct("iPhone 15"));
show("laptops <= 60000 (inclusive: Dell at exactly 60000 is IN, and flagged out of stock)", filterProducts({ category: "laptop", maxPrice: 60000 }));
show("16GB laptops <= 60000", filterProducts({ category: "laptop", maxPrice: 60000, minRamGB: 16 }));
show("accessories with a RAM filter (no RAM data -> excluded, with a note)", filterProducts({ category: "accessories", minRamGB: 8 }));
show("stock: Dell Inspiron", checkStock("Dell Inspiron"));
show("bundle: ASUS + mouse + keyboard within 60000 (fits EXACTLY)", calculateBundle({
  items: [{ productName: "ASUS Vivobook" }, { productName: "Logitech Mouse" }, { productName: "Mechanical Keyboard" }],
  budget: 60000,
}));
