// grounding.js - server-side honesty checks applied AFTER the model answers.
// We do not rely on the model alone to follow "never invent links": we verify.
//
//   1. Every URL in the answer must be a URL that Tavily actually returned in THIS request.
//      Any other URL (invented, remembered from training, or from the store catalogue) is removed.
//   2. If the model TRIED external research but no search succeeded, a notice is added at the top
//      (by us, not the model) so the customer knows no external prices are backed by evidence.
//      Internal-only questions never get a notice: they did not need web research.

const URL_REGEX = /https?:\/\/[^\s<>"')\]]+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?]+$/;

// Make two spellings of the same URL compare equal: ignore protocol, "www.", #fragment, trailing "/".
export function normalizeUrl(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    return `${host}${u.pathname.replace(/\/+$/, "")}${u.search}`;
  } catch {
    return url.trim().toLowerCase().replace(/\/+$/, "");
  }
}

/**
 * @param {string} text - the model's final answer
 * @param {{ external: {requested:number, executed:number, successful:number}, retrievedUrls: Set<string> }} trace
 * @returns {{ text: string, removedUrls: string[], disclosure: string|null }}
 */
export function groundResponse(text, trace) {
  const allowed = new Set([...trace.retrievedUrls].map(normalizeUrl));
  const removedUrls = [];

  let grounded = text.replace(URL_REGEX, (match) => {
    const trailing = (match.match(TRAILING_PUNCTUATION) ?? [""])[0]; // keep sentence punctuation
    const url = trailing ? match.slice(0, -trailing.length) : match;
    if (allowed.has(normalizeUrl(url))) return match;
    removedUrls.push(url);
    return `[link removed: not found in search results]${trailing}`;
  });

  if (removedUrls.length > 0) {
    grounded += `\n\nNote: ${removedUrls.length} link(s) were removed from this answer because they did not appear in the web search results.`;
  }

  // "Attempted" = the model asked for a web search (or one ran). "Failed" = none produced usable results.
  const attempted = trace.external.requested > 0 || trace.external.executed > 0;
  let disclosure = null;
  if (attempted && trace.external.successful === 0) {
    disclosure =
      "NOTICE: The external web search failed or returned no usable results, so this answer contains NO verified external prices. Only store information below is reliable.";
    grounded = `${disclosure}\n\n${grounded}`;
  }

  return { text: grounded, removedUrls, disclosure };
}
