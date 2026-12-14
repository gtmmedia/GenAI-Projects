// planValidators.js - checks the SHAPE of request bodies before anything touches the database or the model.
// Pure functions. They throw AppError(400) with a list of problems.
import { AppError } from "../utils/AppError.js";
import { isObjectIdString } from "../utils/objectId.js";

export const MAX_PLAN_LENGTH = 50_000; // the existing StudyPlan model limit

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const fail = (errors) => { throw new AppError(400, "Invalid request.", errors); };

export function validatePreviewBody(body) {
  if (!isPlainObject(body)) fail(["Request body must be a JSON object."]);
  if (!isObjectIdString(body.goalId)) fail(["goalId is required and must be a valid MongoDB ObjectId (24 hex characters)."]);
  return { goalId: body.goalId };
}

export function validateConfirmBody(body) {
  if (!isPlainObject(body)) fail(["Request body must be a JSON object."]);
  const errors = [];

  if (!isObjectIdString(body.goalId)) errors.push("goalId is required and must be a valid MongoDB ObjectId (24 hex characters).");

  // goalVersion is the goal's updatedAt as an ISO string. We check it parses to a real date.
  let goalVersionMs = null;
  if (typeof body.goalVersion !== "string" || body.goalVersion.trim() === "") {
    errors.push("goalVersion is required and must be the ISO date string returned by the preview.");
  } else {
    goalVersionMs = new Date(body.goalVersion).getTime();
    if (Number.isNaN(goalVersionMs)) errors.push("goalVersion must be a valid ISO date string.");
  }

  if (typeof body.generatedPlan !== "string" || body.generatedPlan.trim() === "") {
    errors.push("generatedPlan is required and must not be blank.");
  } else if (body.generatedPlan.length > MAX_PLAN_LENGTH) {
    errors.push(`generatedPlan must be at most ${MAX_PLAN_LENGTH} characters.`);
  }

  if (errors.length > 0) fail(errors);
  // The text is stored EXACTLY as submitted (we only checked that it is not blank).
  return { goalId: body.goalId, goalVersionMs, generatedPlan: body.generatedPlan };
}

const PROFICIENCIES = ["Beginner", "Intermediate", "Advanced"];

// Used by the goals API (create + partial update). `partial: true` means every field is optional.
export function validateGoalBody(body, { partial }) {
  if (!isPlainObject(body)) fail(["Request body must be a JSON object."]);
  const errors = [];
  const out = {};
  const present = (k) => body[k] !== undefined;

  if (!partial || present("title")) {
    if (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 120) errors.push("title must be a non-empty string of at most 120 characters.");
    else out.title = body.title.trim();
  }
  if (!partial || present("topics")) {
    if (!Array.isArray(body.topics) || body.topics.length === 0 || body.topics.length > 30 ||
        !body.topics.every((t) => typeof t === "string" && t.trim() && t.trim().length <= 80)) {
      errors.push("topics must be a non-empty array (max 30) of non-empty strings (max 80 characters each).");
    } else out.topics = body.topics.map((t) => t.trim());
  }
  if (!partial || present("deadline")) {
    const d = typeof body.deadline === "string" ? new Date(body.deadline) : null;
    if (!d || Number.isNaN(d.getTime())) errors.push("deadline must be a valid ISO date string, for example 2026-12-20.");
    else out.deadline = d;
  }
  if (!partial || present("hoursPerDay")) {
    if (typeof body.hoursPerDay !== "number" || !Number.isFinite(body.hoursPerDay) || body.hoursPerDay < 0.25 || body.hoursPerDay > 24) {
      errors.push("hoursPerDay must be a number between 0.25 and 24.");
    } else out.hoursPerDay = body.hoursPerDay;
  }
  if (!partial || present("proficiency")) {
    if (!PROFICIENCIES.includes(body.proficiency)) errors.push(`proficiency must be one of: ${PROFICIENCIES.join(", ")}.`);
    else out.proficiency = body.proficiency;
  }

  if (partial && errors.length === 0 && Object.keys(out).length === 0) errors.push("Provide at least one field to update.");
  if (errors.length > 0) fail(errors);
  return out;
}
