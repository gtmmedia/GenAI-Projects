// AppError - an error that carries the HTTP status we want to send.
// Anything that is NOT an AppError is treated as an unexpected failure (HTTP 500).
export class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = "AppError";
    this.status = status;
    if (details) this.details = details;
  }
}
