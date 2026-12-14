import { HttpError } from '../utils/errors.js';

export function extractText(content) {
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content.filter(b => b?.type === 'text' && typeof b.text === 'string')
      .map(b => b.text).join('\n').trim();
  }
  return '';
}

export function createAIService(model) {
  return async function invoke(messages) {
    try {
      // LangChain accepts [role, content] tuples. Map our storage roles explicitly.
      const tuples = messages.map(({ role, content }) => [
        { system: 'system', user: 'human', assistant: 'ai' }[role], content
      ]);
      const result = await model.invoke(tuples, { signal: AbortSignal.timeout(45000) });
      const text = extractText(result?.content);
      if (!text) throw new Error('Empty model response');
      return text;
    } catch {
      // Do not log raw provider errors: they may include request data or keys.
      throw new HttpError(502, 'AI provider failed or returned empty text. Please retry.');
    }
  };
}
