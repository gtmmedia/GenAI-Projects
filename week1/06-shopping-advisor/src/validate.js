// validate.js - checks the request BEFORE any model or search call (both cost money). Pure function.
const MAX_PROMPT_LENGTH = 1500;

export function validateChatRequest(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, errors: ["Request body must be a JSON object."] };
  }
  const { prompt } = body;
  if (typeof prompt !== "string" || prompt.trim().length === 0) {
    return { ok: false, errors: ["prompt is required and must be a non-empty string."] };
  }
  if (prompt.trim().length > MAX_PROMPT_LENGTH) {
    return { ok: false, errors: [`prompt must be at most ${MAX_PROMPT_LENGTH} characters.`] };
  }
  return { ok: true, value: { prompt: prompt.trim() } };
}
