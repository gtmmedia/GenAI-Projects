// trace.js - reads the agent's message list and reports what each tool call did. Pure functions.
//
//   human -> the question
//   ai    -> tool_calls: [ search_product({...}), tavily_search({query}) ]   <- model ASKS
//   tool  -> JSON result of each call                                        <- runtime RUNS
//   ai    -> final answer text (no tool_calls)
import { TOOL_NAMES, EXTERNAL_TOOL_NAME } from "./tools.js";

const CUSTOM = new Set(Object.values(TOOL_NAMES));
const ALL = new Set([...CUSTOM, EXTERNAL_TOOL_NAME]);

function contentToString(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((b) => (typeof b === "string" ? b : b?.text ?? "")).join("");
  return "";
}

// Tavily does NOT throw on failure: it returns {"error": "..."} as normal output with status "success".
// So we look INSIDE the content to decide whether the search worked.
function parseSearch(raw) {
  try {
    const data = JSON.parse(raw);
    if (data && typeof data.error === "string") return { ok: false, urls: [], detail: data.error };
    if (data && Array.isArray(data.results) && data.results.length > 0) {
      const urls = data.results.map((r) => r?.url).filter((u) => typeof u === "string" && u.length > 0);
      return { ok: true, urls, detail: `${data.results.length} results` };
    }
    return { ok: false, urls: [], detail: "search returned no results" };
  } catch {
    return { ok: false, urls: [], detail: "unreadable search output" };
  }
}

// Outcome of one CUSTOM tool call, from its JSON result.
function parseCustom(name, raw) {
  const data = JSON.parse(raw);
  if (name === TOOL_NAMES.search || name === TOOL_NAMES.stock) {
    return { outcome: data.status === "found" ? "ok" : data.status === "ambiguous" ? "ambiguous" : "not_found", detail: data.status };
  }
  if (name === TOOL_NAMES.filter) {
    return data.found === false
      ? { outcome: "not_found", detail: "unknown category" }
      : { outcome: "ok", detail: `${data.count} product(s), ${data.inStockCount} in stock` };
  }
  // bundle
  return data.complete === false
    ? { outcome: "issues", detail: "incomplete bundle" }
    : { outcome: "ok", detail: `total ${data.total}` };
}

/**
 * @returns {{ calls: Array<{ tool: string, input: object, outcome: string, detail: string, external: boolean }>,
 *             requested: number,
 *             external: { requested: number, executed: number, successful: number },
 *             retrievedUrls: Set<string> }}
 */
export function summarizeTrace(messages) {
  const inputById = new Map();
  let requested = 0;
  let externalRequested = 0;
  for (const m of messages) {
    if (m.type === "ai" && Array.isArray(m.tool_calls)) {
      for (const call of m.tool_calls) {
        if (!ALL.has(call.name)) continue;
        requested += 1;
        if (call.name === EXTERNAL_TOOL_NAME) externalRequested += 1;
        inputById.set(call.id, call.args ?? {});
      }
    }
  }

  const calls = [];
  const retrievedUrls = new Set();
  let externalExecuted = 0;
  let externalSuccessful = 0;

  for (const m of messages) {
    if (m.type !== "tool" || !ALL.has(m.name)) continue;
    const input = inputById.get(m.tool_call_id) ?? {};
    const external = m.name === EXTERNAL_TOOL_NAME;
    if (external) externalExecuted += 1;

    if (m.status === "error") {
      calls.push({ tool: m.name, input, outcome: "error", detail: "tool error (invalid arguments)", external });
      continue;
    }
    const raw = contentToString(m.content);
    try {
      if (external) {
        const s = parseSearch(raw);
        s.urls.forEach((u) => retrievedUrls.add(u));
        if (s.ok) externalSuccessful += 1;
        calls.push({ tool: m.name, input, outcome: s.ok ? "ok" : "failed", detail: s.detail, external });
      } else {
        calls.push({ tool: m.name, input, ...parseCustom(m.name, raw), external });
      }
    } catch {
      calls.push({ tool: m.name, input, outcome: "error", detail: "unreadable tool output", external });
    }
  }

  return {
    calls,
    requested,
    external: { requested: externalRequested, executed: externalExecuted, successful: externalSuccessful },
    retrievedUrls,
  };
}

/** The FINAL answer = last AI message with text that is not asking for a tool. Never the raw messages. */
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

/** Terminal log lines for the request. Pass a prefix such as "[req 3] " to correlate lines. */
export function formatTrace(trace, prefix = "") {
  if (trace.calls.length === 0) return [`${prefix}[trace] no tools used (direct answer)`];
  const internal = trace.calls.filter((c) => !c.external).length;
  const lines = [
    `${prefix}[trace] tool calls: ${trace.calls.length} | internal: ${internal} | external web searches: ${trace.external.executed} (successful: ${trace.external.successful})`,
  ];
  trace.calls.forEach((c, i) => {
    lines.push(`${prefix}[trace]   #${i + 1} ${c.tool}(${JSON.stringify(c.input)}) -> ${c.outcome} (${c.detail})`);
  });
  if (trace.external.executed === 0) lines.push(`${prefix}[trace] no external search was used`);
  return lines;
}
