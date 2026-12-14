// studyApi.js - the ONLY file that talks to the server. Components never call fetch directly.
// Every function either returns parsed JSON or throws an ApiError that carries the HTTP status.

export class ApiError extends Error {
  constructor(status, message, details = []) {
    super(message);
    this.name = "ApiError";
    this.status = status; // 0 means "the request never reached the server"
    this.details = details;
  }
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Check that it is running.");
  }

  let data = null;
  try { data = await res.json(); } catch { /* an empty or non-JSON body is handled below */ }

  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status}).`, data?.details ?? []);
  return data;
}

export const listGoals = () => request("GET", "/api/goals");
export const updateGoal = (goalId, fields) => request("PATCH", `/api/goals/${goalId}`, fields);
export const listPlans = (goalId) => request("GET", `/api/plans?goalId=${encodeURIComponent(goalId)}`);

// Note what we send for a preview: ONLY the goal id. Hours and deadline are read from the database
// by the server. The client cannot (and does not try to) supply them.
export const previewPlan = (goalId) => request("POST", "/api/plans/preview", { goalId });

export const confirmPlan = ({ goalId, goalVersion, generatedPlan }) =>
  request("POST", "/api/plans/confirm", { goalId, goalVersion, generatedPlan });
