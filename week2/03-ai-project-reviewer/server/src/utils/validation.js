import { HttpError } from './errors.js';
export const LIMITS = Object.freeze({ title: 120, name: 120, description: 1000, instructions: 6000, projectName: 120, summary: 8000, codeExcerpt: 16000, feedback: 20000, criteria: 12 });
const bad = message => { throw new HttpError(400, message); };
export function object(value, label = 'body') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) bad(`${label} must be an object`);
  return value;
}
export function text(value, label, max, optional = false) {
  if (optional && value === undefined) return '';
  if (typeof value !== 'string' || value.length > max || (!optional && !value.trim())) bad(`${label} must be ${optional ? 'a string' : 'nonempty text'} (max ${max} characters)`);
  return value.trim();
}
export function id(value, label = 'id') {
  if (typeof value !== 'string' || !/^[a-fA-F0-9]{24}$/.test(value)) bad(`${label} must be a valid MongoDB ObjectId`);
  return value;
}
export function validateRubric(raw) {
  const b = object(raw);
  if (!Array.isArray(b.criteria) || b.criteria.length < 1 || b.criteria.length > LIMITS.criteria) bad('criteria must contain 1–12 entries');
  const criteria = b.criteria.map((raw, i) => {
    const c = object(raw, `criteria[${i}]`);
    return { name: text(c.name, 'criterion name', LIMITS.name), description: text(c.description, 'criterion description', LIMITS.description) };
  });
  if (new Set(criteria.map(c => c.name.toLowerCase())).size !== criteria.length) bad('criterion names must be unique');
  return { title: text(b.title, 'title', LIMITS.title), criteria, assignmentInstructions: text(b.assignmentInstructions, 'assignmentInstructions', LIMITS.instructions) };
}
export function validateSubmission(raw) {
  const b = object(raw);
  return { rubricId: id(b.rubricId, 'rubricId'), projectName: text(b.projectName, 'projectName', LIMITS.projectName), summary: text(b.summary, 'summary', LIMITS.summary), codeExcerpt: text(b.codeExcerpt, 'codeExcerpt', LIMITS.codeExcerpt, true) };
}
export function validateApproval(raw) {
  return { finalFeedback: text(object(raw).finalFeedback, 'finalFeedback', LIMITS.feedback) };
}
