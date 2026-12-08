// grounding.js - server-side honesty checks applied AFTER the model answers.
// We do not rely on the model alone to follow "don't invent links" - we verify.
//
// Two checks:
//   1. Every URL in the answer must be a URL that Tavily actually returned. Others are removed.
//   2. If no search succeeded, the answer gets a disclosure at the top (added by us, not the model).

// Matches http(s) URLs. Stops at whitespace, quotes, angle brackets, ")" and "]" (markdown links).
const URL_REGEX = /https?:\/\/[^\s<>"')\]]+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?]+$/;

// Make two spellings of the same URL compare equal: ignore protocol, "www.", #fragment, trailing "/".
export function normalizeUrl(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const path = u.pathname.replace(/\/+$/, "");
    return `${host}${path}${u.search}`;
  } catch {
    return url.trim().toLowerCase().replace(/\/+$/, "");
  }
}

/**
 * @param {string} text - the model's final answer
 * @param {{ searches: Array, retrievedUrls: Set<string> }} trace
 * @returns {{ text: string, removedUrls: string[], disclosure: string|null }}
 */
export function groundResponse(text, trace) {
  const allowed = new Set([...trace.retrievedUrls].map(normalizeUrl));
  const removedUrls = [];

  // CHECK 1: replace every URL that was not retrieved.
  let grounded = text.replace(URL_REGEX, (match) => {
    const trailing = (match.match(TRAILING_PUNCTUATION) ?? [""])[0]; // keep sentence punctuation
    const url = trailing ? match.slice(0, -trailing.length) : match;
    if (allowed.has(normalizeUrl(url))) return match;
    removedUrls.push(url);
    return `[link removed: not found in search results]${trailing}`;
  });

  if (removedUrls.length > 0) {
    grounded += `\n\nNote: ${removedUrls.length} link(s) were removed from this answer because they did not appear in the search results.`;
  }

  // CHECK 2: no successful search -> the market claims have no live evidence behind them.
  const successful = trace.searches.filter((s) => s.ok).length;
  let disclosure = null;
  if (successful === 0) {
    disclosure =
      trace.searches.length > 0
        ? "NOTICE: The live job-market search failed or returned no usable results for this request, so the market information below is NOT verified by current sources. Treat it as general guidance only."
        : "NOTICE: No live job-market search was performed for this request, so the market information below is NOT verified by current sources. Treat it as general guidance only.";
    grounded = `${disclosure}\n\n${grounded}`;
  }

  return { text: grounded, removedUrls, disclosure };
}
