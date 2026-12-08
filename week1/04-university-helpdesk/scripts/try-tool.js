// try-tool.js - Steps 2 and 4 of the guide: test the lookup and the tool WITHOUT any AI.
// No API key and no network needed:   npm run try:tool
import { lookupUniversityInformation } from "../src/lookup.js";
import { createUniversityTool } from "../src/tools.js";

console.log("=== Step 2: the plain JavaScript lookup ===");
for (const topic of ["library", "  FEES ", "library hours", "hostel wifi"]) {
  console.log(`lookup(${JSON.stringify(topic)}) ->`, lookupUniversityInformation(topic));
}

console.log("\n=== Step 4: the tool, called directly with invoke() ===");
const tool = createUniversityTool();
console.log("name:", tool.name);
console.log("description:", tool.description, "\n");

console.log("valid topic   ->", await tool.invoke({ topic: "attendance" }));
console.log("unknown topic ->", await tool.invoke({ topic: "parking" }));

for (const bad of [{ topic: 123 }, {}, { topic: "   " }]) {
  try {
    await tool.invoke(bad);
  } catch (err) {
    console.log(`invalid ${JSON.stringify(bad)} -> ${err.constructor.name} (callback never ran)`);
  }
}
