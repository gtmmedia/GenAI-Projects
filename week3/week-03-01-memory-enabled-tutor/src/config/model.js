import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

export function createModel() {
  if (!process.env.GOOGLE_API_KEY) throw new Error('GOOGLE_API_KEY is required.');
  return new ChatGoogleGenerativeAI({
    apiKey: process.env.GOOGLE_API_KEY,
    model: process.env.GEMINI_MODEL || 'gemini-flash-latest',
    temperature: 0.2,
    maxRetries: 0,
    maxOutputTokens: 2048
  });
}
