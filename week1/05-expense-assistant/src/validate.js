// validate.js - checks the request BEFORE any model call. Pure function.
const MAX_PROMPT_LENGTH = 1000;

export function validateChatRequest(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, errors: ["Request body must be a JSON object."] };
  }
  const errors = [];
  const { prompt, authorizeAddExpense } = body;

  if (typeof prompt !== "string" || prompt.trim().length === 0) {
    errors.push("prompt is required and must be a non-empty string.");
  } else if (prompt.trim().length > MAX_PROMPT_LENGTH) {
    errors.push(`prompt must be at most ${MAX_PROMPT_LENGTH} characters.`);
  }

  // BONUS: authorizeAddExpense is OPTIONAL and must be a real boolean when present.
  // The string "true" is rejected on purpose: a permission flag must be unambiguous.
  if (authorizeAddExpense !== undefined && typeof authorizeAddExpense !== "boolean") {
    errors.push("authorizeAddExpense, if provided, must be a boolean (true or false).");
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { prompt: prompt.trim(), authorizeAddExpense: authorizeAddExpense === true } };
}
