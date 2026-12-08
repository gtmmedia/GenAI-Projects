// llm.js - ONE reusable LangChain chat model for the whole process.
//
// Native SDK (Assignment 01): you call provider-specific methods and read provider-specific objects.
// LangChain (this one): every chat model has the SAME interface - llm.invoke(messages) -> AIMessage.
// Swap ChatGoogle for another provider's class and the rest of the app would not change.
import { ChatGoogle } from "@langchain/google";
import { SystemMessage, HumanMessage } from "@langchain/core/messages";
import { config, assertConfig } from "./config.js";

assertConfig();

// Created ONCE at module level, outside any request handler.
const llm = new ChatGoogle({
  model: config.model,
  apiKey: config.apiKey,
  // Low temperature = more consistent grading. It reduces variation; it does NOT guarantee
  // identical scores for identical answers, and it does not make the grading "correct".
  temperature: 0.2,
});

/**
 * @param {{ systemPrompt: string, userPrompt: string }} input
 * @returns {Promise<string>} the model's text only
 */
export async function invokeModel({ systemPrompt, userPrompt }) {
  // invoke() is async (a network call). It takes a list of messages and resolves to an AIMessage.
  const aiMessage = await llm.invoke([
    new SystemMessage(systemPrompt), // standing instructions: the evaluator's role + rubric
    new HumanMessage(userPrompt),    // this request's data
  ]);

  if (config.debugLlm) {
    // An AIMessage is an OBJECT (content, metadata, usage...), not a string.
    // `content` can be a string OR an array of blocks, which is why we don't use it directly.
    console.log("[debug] content is", Array.isArray(aiMessage.content) ? "an array of blocks" : typeof aiMessage.content);
    console.log("[debug] extracted text:", JSON.stringify(aiMessage.text).slice(0, 200));
  }

  // `.text` safely joins all text blocks into one string, whichever shape `content` has.
  return aiMessage.text;
}
