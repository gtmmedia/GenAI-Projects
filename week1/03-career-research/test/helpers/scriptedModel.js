// A fake chat model that plays back a fixed script of AIMessages. No API key, no network.
// It is a real LangChain chat model (extends BaseChatModel), so createAgent accepts it.
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { AIMessage } from "@langchain/core/messages";

export class ScriptedModel extends BaseChatModel {
  constructor(script) {
    super({});
    this.script = script; // array of AIMessage, played in order (the last one repeats)
    this.calls = 0;
    this.seenInputs = []; // what the agent sent us on each turn
  }
  _llmType() { return "scripted"; }
  bindTools() { return this; } // createAgent calls this; we ignore the tool schemas
  async _generate(messages) {
    this.seenInputs.push(messages);
    const msg = this.script[Math.min(this.calls++, this.script.length - 1)];
    return { generations: [{ message: msg, text: typeof msg.content === "string" ? msg.content : "" }] };
  }
}

// Helpers to build the two kinds of scripted turns.
export const askToSearch = (query, id = "call_1") =>
  new AIMessage({ content: "", tool_calls: [{ name: "tavily_search", args: { query }, id }] });
export const answer = (text) => new AIMessage(text);
