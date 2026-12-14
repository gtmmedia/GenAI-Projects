export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const asyncRoute = handler => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);
export function errorHandler(error, req, res, next) {
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  if (error.type === 'entity.too.large') return res.status(400).json({ error: 'Request body too large' });
  // Do not leak database errors, request content or credentials.
  console.error('[server error]', error.name);
  return res.status(500).json({ error: 'Internal server error' });
}
