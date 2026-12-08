// A fake chat model that plays back a script. No API key, no network.
// It extends BaseChatModel, so the REAL createAgent accepts it.
// A script step is an AIMessage, or a function (messages) => AIMessage ("reactive" step that can
// read the tool results the agent just sent back).
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { AIMessage } from "@langchain/core/messages";

export class ScriptedModel extends BaseChatModel {
  constructor(steps, { delayMs = 0 } = {}) {
    super({});
    this.steps = steps;
    this.delayMs = delayMs;
    this.calls = 0;
    this.seenInputs = [];  // what the agent sent on each turn
    this.boundTools = [];  // names of the tools the agent offered to the model
  }
  _llmType() { return "scripted"; }
  bindTools(tools) { this.boundTools = tools.map((t) => t.name); return this; }
  async _generate(messages) {
    this.seenInputs.push(messages);
    if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
    const step = this.steps[Math.min(this.calls++, this.steps.length - 1)];
    const msg = typeof step === "function" ? step(messages) : step;
    return { generations: [{ message: msg, text: typeof msg.content === "string" ? msg.content : "" }] };
  }
}

let counter = 0;
// One AI message asking for one or MORE tool calls at once: callTools(["search_product", {...}], [...])
export const callTools = (...calls) =>
  new AIMessage({
    content: "",
    tool_calls: calls.map(([name, args]) => ({ name, args, id: `call_${++counter}` })),
  });

export const say = (text) => new AIMessage(text);

// Reactive answer: echoes each tool result (compact JSON) so tests can see exactly what the model was given.
export const answerFromTools = (messages) => {
  const parts = messages.filter((m) => m.type === "tool").map((m) => (m.status === "error" ? "TOOL_ERROR" : String(m.content)));
  return new AIMessage(`Answer: ${parts.join(" || ")}`);
};
