import { HttpError } from '../utils/errors.js';
// The factory is injectable so tests can exercise failure paths without API credits.
export function extractText(content) {
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) return content.filter(b => b?.type === 'text' && typeof b.text === 'string').map(b => b.text).join('\n').trim();
  return '';
}
export function createAIService(modelFactory) {
  return async function invokeAI(system, input) {
    try {
      const model = modelFactory();
      const response = await model.invoke([['system', system], ['human', input]], { signal: AbortSignal.timeout(45000) });
      const text = extractText(response.content);
      if (!text) throw new Error('Empty AI response');
      console.info('[ai] successful invocation');
      return text;
    } catch (error) {
      console.warn('[ai] invocation failed:', error.name);
      throw new HttpError(502, 'AI provider unavailable or returned an empty response. Please retry.');
    }
  };
}
