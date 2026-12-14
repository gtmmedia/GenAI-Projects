// model.js - the ONE reusable LangChain Gemini model (the "existing" model of StudyPilot).
// Created once at import time; the planner service receives `invokeModel` as a function,
// so tests can pass a fake and never need an API key.
import { ChatGoogle } from "@langchain/google";
import { SystemMessage, HumanMessage } from "@langchain/core/messages";
import { env, assertEnv } from "./env.js";

assertEnv();

const llm = new ChatGoogle({
  model: env.geminiModel,
  apiKey: env.geminiApiKey,
  // Some variety is useful here: "Regenerate" should be able to give the student a different plan.
  temperature: 0.6,
});

/** @returns {Promise<string>} the model's text only (never the AIMessage object) */
export async function invokeModel({ systemPrompt, userPrompt }) {
  const aiMessage = await llm.invoke([new SystemMessage(systemPrompt), new HumanMessage(userPrompt)]);
  return aiMessage.text;
}
