// validate.js - checks the request BEFORE any model or search call (both cost money).
// Pure function: easy to unit test.

const LIMITS = { targetRole: 100, experienceLevel: 50, location: 100, skillLength: 50, maxSkills: 50 };
const MIN_WEEKS = 1;
const MAX_WEEKS = 12;

const isNonBlankString = (v) => typeof v === "string" && v.trim().length > 0;

/**
 * @param {unknown} body
 * @returns {{ ok: true, value: object } | { ok: false, errors: string[] }}
 */
export function validateAnalyzeRequest(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, errors: ["Request body must be a JSON object."] };
  }

  const errors = [];

  // Three required string fields share one rule, so we loop.
  for (const field of ["targetRole", "experienceLevel", "location"]) {
    if (!isNonBlankString(body[field])) {
      errors.push(`${field} is required and must be a non-empty string.`);
    } else if (body[field].trim().length > LIMITS[field]) {
      errors.push(`${field} must be at most ${LIMITS[field]} characters.`);
    }
  }

  // currentSkills: must be an ARRAY of non-blank strings. An EMPTY array is valid (= a beginner).
  // Note the difference: a missing/undefined currentSkills is NOT the same as an empty array.
  let skills = [];
  if (!Array.isArray(body.currentSkills)) {
    errors.push("currentSkills is required and must be an array of strings (use [] if you have none).");
  } else if (body.currentSkills.length > LIMITS.maxSkills) {
    errors.push(`currentSkills can contain at most ${LIMITS.maxSkills} items.`);
  } else if (!body.currentSkills.every(isNonBlankString)) {
    errors.push("currentSkills must contain only non-empty strings.");
  } else if (body.currentSkills.some((s) => s.trim().length > LIMITS.skillLength)) {
    errors.push(`each skill must be at most ${LIMITS.skillLength} characters.`);
  } else {
    // Trim, then remove duplicates ignoring case ("node.js" and "Node.js" are one skill).
    const seen = new Set();
    for (const s of body.currentSkills) {
      const clean = s.trim();
      if (!seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        skills.push(clean);
      }
    }
  }

  // BONUS: weeksAvailable is OPTIONAL. If present it must be a whole NUMBER (not "4") between 1 and 12.
  const weeks = body.weeksAvailable;
  const hasWeeks = weeks !== undefined && weeks !== null;
  if (hasWeeks && !(Number.isInteger(weeks) && weeks >= MIN_WEEKS && weeks <= MAX_WEEKS)) {
    errors.push(`weeksAvailable, if provided, must be a whole number between ${MIN_WEEKS} and ${MAX_WEEKS}.`);
  }

  if (errors.length > 0) return { ok: false, errors };

  const value = {
    targetRole: body.targetRole.trim(),
    currentSkills: skills,
    experienceLevel: body.experienceLevel.trim(),
    location: body.location.trim(),
  };
  if (hasWeeks) value.weeksAvailable = weeks;
  return { ok: true, value };
}
