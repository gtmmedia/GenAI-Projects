// trace.js - reads the agent's message list and reports what each tool call did. Pure functions.
//
//   human -> the question
//   ai    -> tool_calls: [ get_expense_breakdown({}), get_budget_status({}) ]   <- model ASKS (2 at once)
//   tool  -> JSON result of call 1                                              <- runtime RUNS
//   tool  -> JSON result of call 2
//   ai    -> final answer text (no tool_calls)
import { TOOL_NAMES } from "./tools.js";

const OUR_TOOLS = new Set(Object.values(TOOL_NAMES));

function contentToString(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((b) => (typeof b === "string" ? b : b?.text ?? "")).join("");
  return "";
}

/**
 * @returns {{ calls: Array<{ tool: string, input: object, outcome: "ok"|"not_found"|"refused"|"error" }>,
 *             requested: number, addSucceeded: boolean }}
 */
export function summarizeTrace(messages) {
  // 1) tool_call_id -> the arguments the model sent (they live on the AI message).
  const inputById = new Map();
  let requested = 0;
  for (const m of messages) {
    if (m.type === "ai" && Array.isArray(m.tool_calls)) {
      for (const call of m.tool_calls) {
        if (OUR_TOOLS.has(call.name)) {
          requested += 1;
          inputById.set(call.id, call.args ?? {});
        }
      }
    }
  }

  // 2) Each tool message is one EXECUTED call (or a failed attempt).
  const calls = [];
  let addSucceeded = false;
  for (const m of messages) {
    if (m.type !== "tool" || !OUR_TOOLS.has(m.name)) continue;
    const input = inputById.get(m.tool_call_id) ?? {};

    // Invalid arguments (Zod) never reach our callback: the runtime makes a tool message with status "error".
    if (m.status === "error") {
      calls.push({ tool: m.name, input, outcome: "error" });
      continue;
    }
    let outcome = "error";
    try {
      const data = JSON.parse(contentToString(m.content));
      if (data.found === false) outcome = "not_found";
      else if (data.ok === false) outcome = data.reason === "NOT_AUTHORIZED" ? "refused" : "error";
      else outcome = "ok";
      if (m.name === TOOL_NAMES.add && data.ok === true) addSucceeded = true;
    } catch {
      outcome = "error";
    }
    calls.push({ tool: m.name, input, outcome });
  }
  return { calls, requested, addSucceeded };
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

/** Terminal log lines for the request (screenshot these for your submission). */
export function formatTrace(trace) {
  if (trace.calls.length === 0) {
    return ["[trace] WARNING: the agent answered WITHOUT calling any tool (fine for off-topic questions; suspicious for expense questions)"];
  }
  const count = (o) => trace.calls.filter((c) => c.outcome === o).length;
  const lines = [
    `[trace] tool calls requested: ${trace.requested}, executed: ${trace.calls.length} ` +
      `(ok: ${count("ok")}, not found: ${count("not_found")}, refused: ${count("refused")}, errors: ${count("error")})`,
  ];
  trace.calls.forEach((c, i) => {
    lines.push(`[trace]   #${i + 1} ${c.tool}(${JSON.stringify(c.input)}) -> ${c.outcome}`);
  });
  return lines;
}
