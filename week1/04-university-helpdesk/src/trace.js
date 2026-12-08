// trace.js - reads the agent's message list and reports what the tool REALLY did. Pure functions.
//
// agent.invoke() returns { messages: [...] }. For "When are exams and fees due?" it looks like:
//   human -> the question
//   ai    -> tool_calls: [ get_university_information({topic:"examination"}),
//                          get_university_information({topic:"fees"}) ]      <- model ASKS (2 calls at once)
//   tool  -> {"found":true,"topic":"examination",...}                         <- runtime RUNS call 1
//   tool  -> {"found":true,"topic":"fees",...}                                <- runtime RUNS call 2
//   ai    -> final answer text (no tool_calls)
import { TOOL_NAME } from "./tools.js";

function contentToString(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((b) => (typeof b === "string" ? b : b?.text ?? "")).join("");
  return "";
}

/**
 * @returns {{ calls: Array<{ topic: string, outcome: "found"|"not_found"|"error", matchedTopic: string|null }>,
 *             requested: number }}
 */
export function summarizeTrace(messages) {
  // 1) tool_call_id -> the topic the model asked for (lives on the AI message).
  const topicByCallId = new Map();
  let requested = 0;
  for (const m of messages) {
    if (m.type === "ai" && Array.isArray(m.tool_calls)) {
      for (const call of m.tool_calls) {
        if (call.name === TOOL_NAME) {
          requested += 1;
          topicByCallId.set(call.id, call.args?.topic);
        }
      }
    }
  }

  // 2) Each tool message is one EXECUTED call.
  const calls = [];
  for (const m of messages) {
    if (m.type === "tool" && m.name === TOOL_NAME) {
      const asked = topicByCallId.get(m.tool_call_id);
      const topic = typeof asked === "string" ? asked : JSON.stringify(asked);

      // Invalid arguments (Zod) never reach our callback. The runtime turns the failure into a
      // tool message with status "error" and the agent keeps going (so the model can retry).
      if (m.status === "error") {
        calls.push({ topic, outcome: "error", matchedTopic: null });
        continue;
      }
      try {
        const data = JSON.parse(contentToString(m.content));
        calls.push(
          data.found === true
            ? { topic, outcome: "found", matchedTopic: data.topic }
            : { topic, outcome: "not_found", matchedTopic: null }
        );
      } catch {
        calls.push({ topic, outcome: "error", matchedTopic: null });
      }
    }
  }
  return { calls, requested };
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
  const count = (o) => trace.calls.filter((c) => c.outcome === o).length;
  if (trace.calls.length === 0) {
    return ["[trace] WARNING: the agent answered WITHOUT calling the tool (fine for off-topic questions; suspicious for university questions)"];
  }
  const lines = [
    `[trace] tool calls requested: ${trace.requested}, executed: ${trace.calls.length} ` +
      `(found: ${count("found")}, not found: ${count("not_found")}, errors: ${count("error")})`,
  ];
  trace.calls.forEach((c, i) => {
    lines.push(`[trace]   #${i + 1} topic="${c.topic}" -> ${c.outcome}${c.matchedTopic ? ` (${c.matchedTopic})` : ""}`);
  });
  return lines;
}
