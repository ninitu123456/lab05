const WINDOW_MS = 60_000;

/**
 * Homework 2 — fixed-window rate limiter (in-memory, per client IP).
 * Default: 100 READ requests / minute (llms.txt policy for autonomous read-only agent tools).
 * Writes are NOT counted here: they are already guarded by auth, consent and idempotency
 * (and the Exercise 1.2 stress test fires 100 parallel PATCHes on purpose).
 * Sends standard RateLimit-* headers; over the limit → 429 + Retry-After.
 */
export function rateLimit({ max = 100, windowMs = WINDOW_MS, methods = ['GET', 'HEAD'] } = {}) {
  const hits = new Map();

  // Drop expired windows so the Map can't grow forever; unref() → never blocks shutdown
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
  }, windowMs);
  sweep.unref();

  return function rateLimitMiddleware(req, res, next) {
    if (!methods.includes(req.method)) return next();

    const now = Date.now();
    const key = req.ip ?? 'unknown';
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;

    const remaining = Math.max(0, max - entry.count);
    const resetSec = Math.ceil((entry.resetAt - now) / 1000);
    res.set('RateLimit-Limit', String(max));
    res.set('RateLimit-Remaining', String(remaining));
    res.set('RateLimit-Reset', String(resetSec));

    if (entry.count > max) {
      res.set('Retry-After', String(resetSec));
      return res.status(429).json({ error: 'Too many requests', retryAfterSec: resetSec });
    }
    next();
  };
}