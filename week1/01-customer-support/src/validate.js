// validate.js - checks the request body BEFORE any paid model call is made.
// Pure function: input in, result out. No Express, no network -> easy to unit test.

export const ALLOWED_TONES = ["professional", "friendly", "apologetic"];

const MAX_NAME_LENGTH = 100;
const MAX_COMPLAINT_LENGTH = 2000;

// "Non-empty string" = typeof is string AND something remains after trim().
// So "" and "     " are both rejected, and so are numbers, null, arrays, objects.
function isNonBlankString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * @param {unknown} body - whatever came in as req.body
 * @returns {{ ok: true, value: {customerName:string, complaint:string, tone:string} }
 *          | { ok: false, errors: string[] }}
 */
export function validateSupportRequest(body) {
  // If the client sent no JSON, Express 5 leaves req.body undefined.
  // Arrays and strings are valid JSON but not the object we need.
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, errors: ["Request body must be a JSON object."] };
  }

  const errors = [];
  const { customerName, complaint, tone } = body;

  if (!isNonBlankString(customerName)) {
    errors.push("customerName is required and must be a non-empty string.");
  } else if (customerName.trim().length > MAX_NAME_LENGTH) {
    errors.push(`customerName must be at most ${MAX_NAME_LENGTH} characters.`);
  }

  if (!isNonBlankString(complaint)) {
    errors.push("complaint is required and must be a non-empty string.");
  } else if (complaint.trim().length > MAX_COMPLAINT_LENGTH) {
    errors.push(`complaint must be at most ${MAX_COMPLAINT_LENGTH} characters.`);
  }

  // We lowercase before checking so "Professional" is accepted, but we never
  // accept a tone that is not on the list (that would let users steer the prompt).
  const normalizedTone = typeof tone === "string" ? tone.trim().toLowerCase() : "";
  if (!ALLOWED_TONES.includes(normalizedTone)) {
    errors.push(`tone is required and must be one of: ${ALLOWED_TONES.join(", ")}.`);
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      customerName: customerName.trim(),
      complaint: complaint.trim(),
      tone: normalizedTone,
    },
  };
}
