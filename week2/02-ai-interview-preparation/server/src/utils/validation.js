import { HttpError } from './errors.js';
export const levels = ['Beginner', 'Intermediate', 'Advanced'];
export const rubrics = ['conceptual', 'coding'];
function requiredText(value, field, max) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    throw new HttpError(400, `${field} must be nonempty text (max ${max} characters)`);
  }
  return value.trim();
}
export function validateId(id) {
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id)) throw new HttpError(400, 'Invalid profileId');
  return id;
}
export function validateProfile(body = {}) {
  const { role, experienceLevel, topics } = body ?? {};
  if (!levels.includes(experienceLevel)) throw new HttpError(400, 'Invalid experienceLevel');
  if (!Array.isArray(topics) || topics.length < 1 || topics.length > 20) throw new HttpError(400, 'Provide 1–20 topics');
  return { role: requiredText(role, 'role', 120), experienceLevel, topics: [...new Set(topics.map(t => requiredText(t, 'topic', 100)))] };
}
export function validateGenerate(body = {}) {
  const { profileId, questionCount } = body ?? {};
  if (!Number.isInteger(questionCount) || questionCount < 1 || questionCount > 10) throw new HttpError(400, 'questionCount must be an integer from 1 to 10');
  return { profileId: validateId(profileId), questionCount };
}
export function validateReview(body = {}) {
  const { profileId, question, answer, rubric = 'conceptual' } = body ?? {};
  if (!rubrics.includes(rubric)) throw new HttpError(400, 'Invalid rubric');
  return { profileId: validateId(profileId), question: requiredText(question, 'question', 2000), answer: requiredText(answer, 'answer', 12000), rubric };
}
