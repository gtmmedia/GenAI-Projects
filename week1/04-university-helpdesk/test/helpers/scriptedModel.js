// A fake chat model that plays back a script. No API key, no network.
// It extends BaseChatModel, so the REAL createAgent accepts it.
// Each script step is either an AIMessage, or a function (messages) => AIMessage
// (a "reactive" step that can read the tool results the agent just sent back).
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { AIMessage } from "@langchain/core/messages";

export class ScriptedModel extends BaseChatModel {
  constructor(steps) {
    super({});
    this.steps = steps;
    this.calls = 0;
    this.seenInputs = []; // what the agent sent on each turn
  }
  _llmType() { return "scripted"; }
  bindTools() { return this; }
  async _generate(messages) {
    this.seenInputs.push(messages);
    const step = this.steps[Math.min(this.calls++, this.steps.length - 1)];
    const msg = typeof step === "function" ? step(messages) : step;
    return { generations: [{ message: msg, text: typeof msg.content === "string" ? msg.content : "" }] };
  }
}

let counter = 0;
// One AI message that asks for one or MORE tool calls at once.
export const callTool = (...argsList) =>
  new AIMessage({
    content: "",
    tool_calls: argsList.map((args) => ({ name: "get_university_information", args, id: `call_${++counter}` })),
  });

export const say = (text) => new AIMessage(text);

// Reactive answer: builds the reply FROM the tool results it was sent.
export const answerFromTools = (messages) => {
  const facts = messages
    .filter((m) => m.type === "tool")
    .map((m) => {
      if (m.status === "error") return "TOOL_ERROR";
      try {
        const d = JSON.parse(m.content);
        return d.found ? d.information : `UNAVAILABLE(${d.requestedTopic})`;
      } catch { return "UNREADABLE"; }
    });
  return new AIMessage(`Answer: ${facts.join(" | ")}`);
};
