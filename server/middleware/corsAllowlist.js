/**
 * Homework 3 — strict CORS allowlist (no `*`, no extra package).
 * Only origins listed in CORS_ORIGINS get Access-Control-* headers; others are refused by the browser.
 * Preflight (OPTIONS) from an unknown origin → 403.
 */
export function corsAllowlist(origins = []) {
  const allowed = new Set(origins.map((o) => o.trim().replace(/\/$/, '')).filter(Boolean));

  return function corsMiddleware(req, res, next) {
    const origin = req.get('origin');
    if (origin && allowed.has(origin)) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Vary', 'Origin');
      res.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
      res.set('Access-Control-Expose-Headers', 'RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset, Retry-After');
      res.set('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') {
      return res.status(origin && allowed.has(origin) ? 204 : 403).end();
    }
    next();
  };
}