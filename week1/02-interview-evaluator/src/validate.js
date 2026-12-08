// validate.js - checks the request BEFORE any paid model call. Pure function, easy to test.

const LIMITS = { topic: 100, difficulty: 30, question: 1000, candidateAnswer: 4000, referenceAnswer: 4000 };

// Non-empty string = a string with at least one non-whitespace character.
// So a whitespace-only answer ("    ") is rejected, as are numbers, null, arrays, objects.
const isNonBlankString = (v) => typeof v === "string" && v.trim().length > 0;

/**
 * @param {unknown} body
 * @returns {{ ok: true, value: object } | { ok: false, errors: string[] }}
 */
export function validateEvaluateRequest(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, errors: ["Request body must be a JSON object."] };
  }

  const errors = [];

  // The four REQUIRED fields all follow the same rule, so we loop instead of copy-pasting.
  for (const field of ["topic", "difficulty", "question", "candidateAnswer"]) {
    if (!isNonBlankString(body[field])) {
      errors.push(`${field} is required and must be a non-empty string.`);
    } else if (body[field].trim().length > LIMITS[field]) {
      errors.push(`${field} must be at most ${LIMITS[field]} characters.`);
    }
  }

  // BONUS: referenceAnswer is OPTIONAL. Absent (or null) is fine; if present it must be a real string.
  const ref = body.referenceAnswer;
  const hasReference = ref !== undefined && ref !== null;
  if (hasReference) {
    if (!isNonBlankString(ref)) {
      errors.push("referenceAnswer, if provided, must be a non-empty string.");
    } else if (ref.trim().length > LIMITS.referenceAnswer) {
      errors.push(`referenceAnswer must be at most ${LIMITS.referenceAnswer} characters.`);
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  const value = {
    topic: body.topic.trim(),
    difficulty: body.difficulty.trim(),
    question: body.question.trim(),
    candidateAnswer: body.candidateAnswer.trim(),
  };
  if (hasReference) value.referenceAnswer = ref.trim();
  return { ok: true, value };
}
