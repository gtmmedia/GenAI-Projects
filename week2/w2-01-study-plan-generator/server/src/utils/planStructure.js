// planStructure.js - a SMALL deterministic check on the model's text.
// A prompt can ask for "exactly N days", but it cannot FORCE it. This is the part of that promise
// the server can actually verify: do the day headings match the schedule we computed?
// It never blocks a preview; it only produces warnings the student can see.

export function checkPlanStructure(text, days) {
  const found = new Set();
  for (const match of text.matchAll(/^\s*(?:[#*\-\s]*)Day\s+(\d{1,2})\b/gim)) found.add(Number(match[1]));

  const missing = [];
  for (let d = 1; d <= days; d++) if (!found.has(d)) missing.push(d);
  const extra = [...found].filter((d) => d < 1 || d > days);

  const warnings = [];
  if (missing.length > 0) {
    warnings.push(`The plan does not have a heading for day(s) ${missing.join(", ")} of the ${days}-day schedule. Check it before saving.`);
  }
  if (extra.length > 0) {
    warnings.push(`The plan mentions day(s) ${extra.join(", ")}, which are outside the ${days}-day schedule.`);
  }
  return warnings;
}
