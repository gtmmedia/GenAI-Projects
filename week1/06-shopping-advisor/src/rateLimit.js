// rateLimit.js - a tiny fixed-window limiter, per client IP. Every request can trigger paid Gemini and
// Tavily calls, so an unprotected endpoint is a way to burn your credits. limit = 0 disables it.
// `now` is injectable so tests can move the clock without waiting.

export function createRateLimiter({ limit, windowMs = 60_000, now = Date.now } = {}) {
  if (!limit || limit <= 0) return (req, res, next) => next();

  const windows = new Map(); // ip -> { count, resetAt }

  return (req, res, next) => {
    const t = now();
    const key = req.ip ?? "unknown";

    // Housekeeping: drop expired windows so the Map cannot grow forever.
    if (windows.size > 1000) {
      for (const [k, w] of windows) if (t >= w.resetAt) windows.delete(k);
    }

    let w = windows.get(key);
    if (!w || t >= w.resetAt) {
      w = { count: 0, resetAt: t + windowMs };
      windows.set(key, w);
    }
    w.count += 1;

    if (w.count > limit) {
      res.set("Retry-After", String(Math.max(1, Math.ceil((w.resetAt - t) / 1000))));
      return res.status(429).json({ error: "Too many requests. Please slow down and try again shortly." });
    }
    return next();
  };
}
