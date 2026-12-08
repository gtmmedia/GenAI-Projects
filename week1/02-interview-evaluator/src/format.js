// format.js - cleans and sanity-checks the model's text before we return it. Pure functions.
//
// We asked for "Score: N/10" on the first line. Models usually obey, but "usually" is not "always",
// so we check instead of trusting.

// Models sometimes bold labels like **Score:** even when told not to. Remove the bold markers.
export function cleanModelText(text) {
  return text.replace(/\*\*/g, "").replace(/\r\n/g, "\n").trim();
}

// Returns the numeric score if a valid "Score: N/10" line (N between 0 and 10) exists, else null.
export function extractScore(text) {
  const match = text.match(/^\s*Score:\s*(\d+(?:\.\d+)?)\s*\/\s*10\b/im);
  if (!match) return null;
  const score = Number(match[1]);
  return score >= 0 && score <= 10 ? score : null;
}
