import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
export function createModel() {
  const apiKey = process.env.GOOGLE_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  if (!apiKey) throw new Error('GOOGLE_API_KEY is required');
  return new ChatGoogleGenerativeAI({ apiKey, model, temperature: 0.2, maxOutputTokens: 4096, maxRetries: 0 });
}
