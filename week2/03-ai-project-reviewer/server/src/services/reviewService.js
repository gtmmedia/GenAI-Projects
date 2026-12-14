import { reviewerMessages } from '../prompts/reviewer.js';
import { HttpError } from '../utils/errors.js';
import { LIMITS } from '../utils/validation.js';
export function createReviewService(invokeAI) {
  return async function generateDraft(rubric, submission) {
    const { system, input } = reviewerMessages(rubric, submission);
    const result = await invokeAI(system, input);
    if (typeof result !== 'string' || !result.trim() || result.length > LIMITS.feedback) throw new HttpError(502, 'AI returned empty or oversized feedback. Please retry.');
    return result.trim();
  };
}
