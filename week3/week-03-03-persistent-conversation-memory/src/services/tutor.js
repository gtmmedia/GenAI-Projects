import { TUTOR_SYSTEM } from '../prompts/tutor.js';
import { HttpError } from '../utils/errors.js';
export function buildMessages(history, prompt) {
  return [
    { role: 'system', content: TUTOR_SYSTEM },
    ...history,
    { role: 'user', content: prompt }
  ];
}
export function createTutorService(memory, invoke) {
  const busy = new Set(); // Single-process guard; not a distributed lock.
  return {
    async chat(id, prompt) {
      if (busy.has(id)) throw new HttpError(409, 'A turn is already running. Retry after it finishes.');
      busy.add(id);
      try {
        const history = await memory.get(id); // database errors propagate as 500
        let response;
        try {
          response = await invoke(buildMessages(history, prompt));
          if (typeof response !== 'string' || !response.trim()) throw new Error('Empty response');
        } catch {
          throw new HttpError(502, 'AI provider failed or returned empty text. Please retry.');
        }
        await memory.appendTurn(id, prompt, response); // database errors are NOT 502
        return { conversationId: id, response };
      } finally {
        busy.delete(id);
      }
    }
  };
}
