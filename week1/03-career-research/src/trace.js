// trace.js - reads the agent's message list and answers: "did research REALLY happen?"
//
// agent.invoke() returns { messages: [...] }. A typical run looks like:
//   human  -> the user message
//   ai     -> (tool_calls: [{ name: "tavily_search", args: { query }, id }])   <- model ASKS for a search
//   tool   -> content = JSON string of the search result, tool_call_id = id    <- runtime RUNS it
//   ai     -> final answer text (no tool_calls)
// All functions here are pure (no network), so they are easy to test.

// Tool output can be a string, or an array of content blocks. Normalise to one string.
function contentToString(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((b) => (typeof b === "string" ? b : b?.text ?? "")).join("");
  }
  return "";
}

/**
 * Parse ONE tool message from tavily_search.
 * IMPORTANT: Tavily does not throw on failure. It returns {"error": "..."} as normal output,
 * and LangChain still marks the message status "success". So we must look INSIDE the content.
 */
export function parseSearchResult(toolMessage) {
  const raw = contentToString(toolMessage.content);
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, urls: [], resultCount: 0, error: "unreadable search output" };
  }
  if (data && typeof data === "object" && typeof data.error === "string") {
    return { ok: false, urls: [], resultCount: 0, error: data.error };
  }
  if (data && Array.isArray(data.results) && data.results.length > 0) {
    const urls = data.results.map((r) => r?.url).filter((u) => typeof u === "string" && u.length > 0);
    return { ok: true, urls, resultCount: data.results.length, error: null };
  }
  return { ok: false, urls: [], resultCount: 0, error: "search returned no results" };
}

/**
 * Walk the messages and build a summary of every search that was requested and executed.
 * @returns {{ searches: Array<{query:string, ok:boolean, resultCount:number, error:string|null}>,
 *            retrievedUrls: Set<string>, searchesRequested: number }}
 */
export function summarizeTrace(messages) {
  // 1) Map tool_call_id -> the query the model asked for (found on AI messages).
  const queryByCallId = new Map();
  let searchesRequested = 0;
  for (const m of messages) {
    if (m.type === "ai" && Array.isArray(m.tool_calls)) {
      for (const call of m.tool_calls) {
        if (call.name === "tavily_search") {
          searchesRequested += 1;
          queryByCallId.set(call.id, call.args?.query ?? "(no query)");
        }
      }
    }
  }

  // 2) Each tool message is one EXECUTED search. Parse its content.
  const searches = [];
  const retrievedUrls = new Set();
  for (const m of messages) {
    if (m.type === "tool" && m.name === "tavily_search") {
      const parsed = parseSearchResult(m);
      parsed.urls.forEach((u) => retrievedUrls.add(u));
      searches.push({
        query: queryByCallId.get(m.tool_call_id) ?? "(unknown query)",
        ok: parsed.ok,
        resultCount: parsed.resultCount,
        error: parsed.error,
      });
    }
  }
  return { searches, retrievedUrls, searchesRequested };
}

/**
 * The FINAL answer = the last AI message that has text and is NOT asking for a tool.
 * We return a string, never the messages array (which contains raw tool output).
 */
export function getFinalText(messages) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.type === "ai" && !(m.tool_calls && m.tool_calls.length > 0)) {
      const text = typeof m.text === "string" ? m.text : contentToString(m.content);
      if (text.trim() !== "") return text.trim();
    }
  }
  return null;
}

/** Human-readable lines for the terminal log (this is your "proof of tool execution"). */
export function formatTrace(trace) {
  const okCount = trace.searches.filter((s) => s.ok).length;
  const lines = [
    `[trace] searches requested by model: ${trace.searchesRequested}, executed: ${trace.searches.length}, successful: ${okCount}`,
  ];
  trace.searches.forEach((s, i) => {
    lines.push(
      s.ok
        ? `[trace]   #${i + 1} query="${s.query}" -> ${s.resultCount} results`
        : `[trace]   #${i + 1} query="${s.query}" -> FAILED (${s.error})`
    );
  });
  lines.push(`[trace] distinct URLs retrieved: ${trace.retrievedUrls.size}`);
  return lines;
}
