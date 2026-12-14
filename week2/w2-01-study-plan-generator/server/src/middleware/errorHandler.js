// errorHandler.js - the ONE place that turns errors into HTTP responses.
//   AppError                  -> its own status (400, 404, 409, 502, 500 ...)
//   malformed / oversized JSON -> 400
//   Mongoose ValidationError  -> 400 (the model rejected the data)
//   anything else             -> 500 with a generic message (details stay in the server log)
import { AppError } from "../utils/AppError.js";

export function notFound(_req, res) {
  res.status(404).json({ error: "Route not found." });
}

// An error handler has FOUR parameters: that is how Express recognises it.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message, ...(err.details ? { details: err.details } : {}) });
  }
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid request.", details: ["Body is not valid JSON."] });
  }
  if (err?.type === "entity.too.large") {
    return res.status(400).json({ error: "Invalid request.", details: ["Body is too large."] });
  }
  if (err?.name === "ValidationError") {
    return res.status(400).json({ error: "Invalid request.", details: Object.values(err.errors ?? {}).map((e) => e.message) });
  }
  console.error("[unexpected]", err);
  return res.status(500).json({ error: "Internal server error." });
}
