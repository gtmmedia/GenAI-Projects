import { HttpError } from './errors.js';

export function validateId(id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(id) || /[\r\n]/.test(id)) {
    throw new HttpError(400, 'conversationId must contain 1–100 letters, digits, hyphens or underscores.');
  }
  return id;
}

export function validateChat(body) {
  const conversationId = validateId(body?.conversationId);
  const prompt = body?.prompt;
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 4000) {
    throw new HttpError(400, 'prompt must be nonempty text of at most 4000 characters.');
  }
  return { conversationId, prompt }; // Preserve the original question verbatim.
}
