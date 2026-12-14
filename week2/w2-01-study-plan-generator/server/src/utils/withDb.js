// withDb - run ONE database operation and translate unexpected failures into HTTP 500.
// AppErrors (our own 400/404/409...) pass through untouched. So do Mongoose ValidationErrors, which the
// error handler turns into a 400. Everything else (connection lost, timeout, ...) is a database problem,
// logged for the developer and reported to the client with a generic message.
import { AppError } from "./AppError.js";

export async function withDb(operation) {
  try {
    return await operation();
  } catch (err) {
    if (err instanceof AppError || err?.name === "ValidationError") throw err;
    console.error("[db] operation failed:", err?.message ?? err);
    throw new AppError(500, "A database error occurred. Please try again.");
  }
}
