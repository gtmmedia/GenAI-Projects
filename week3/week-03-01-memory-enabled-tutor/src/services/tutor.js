import { TUTOR_SYSTEM } from '../prompts/tutor.js';
import { HttpError } from '../utils/errors.js';

export function buildMessages(history, prompt) {
  return [
    { role: 'system', content: TUTOR_SYSTEM },
    ...history,
    { role: 'user', content: prompt }
  ];
}

export function createTutorService(memory, invoke, { shared = false } = {}) {
  const busy = new Set();
  const key = id => shared ? 'shared-array' : id;
  function assertIdle(id) {
    if (busy.has(key(id))) throw new HttpError(409, 'A turn is already running. Retry after it finishes.');
  }
  return {
    async chat(id, prompt) {
      // Guard one in-flight request per history. Different Map IDs can run in parallel.
      assertIdle(id);
      busy.add(key(id));
      try {
        const messages = buildMessages(memory.get(id), prompt);
        const response = await invoke(messages);
        if (typeof response !== 'string' || !response.trim()) {
          throw new HttpError(502, 'AI returned empty text.');
        }
        memory.appendTurn(id, prompt, response);
        return { conversationId: id, response };
      } finally {
        busy.delete(key(id)); // Also release the guard after a failed provider call.
      }
    },
    clear(id) {
      assertIdle(id); // Prevent an in-flight answer from restoring a cleared chat.
      memory.clear(id);
    }
  };
}
