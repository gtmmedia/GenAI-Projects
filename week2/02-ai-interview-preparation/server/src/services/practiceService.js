import { INTERVIEWER_SYSTEM, interviewerInput } from '../prompts/interviewer.js';
import { EVALUATOR_SYSTEM, evaluatorInput } from '../prompts/evaluator.js';
import { HttpError } from '../utils/errors.js';
export function requireText(value) {
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(502, 'AI returned no usable text');
  return value.trim();
}
export function validateQuestionText(text, count) {
  const lines = requireText(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length !== count || lines.some((line, i) => !new RegExp(`^${i + 1}\\.\\s+\\S`).test(line))) {
    throw new HttpError(502, 'AI returned an invalid question count or format. Please retry.');
  }
  const questions = lines.map(l => l.replace(/^\d+\.\s+/, '').trim().toLowerCase());
  if (new Set(questions).size !== count) throw new HttpError(502, 'AI returned duplicate questions. Please retry.');
  return lines.join('\n');
}
export function createPracticeService(invokeAI) {
  return {
    async generate(profile, count) { return validateQuestionText(await invokeAI(INTERVIEWER_SYSTEM, interviewerInput(profile, count)), count); },
    async review(profile, question, answer, rubric) { return requireText(await invokeAI(EVALUATOR_SYSTEM, evaluatorInput(profile, question, answer, rubric))); }
  };
}
