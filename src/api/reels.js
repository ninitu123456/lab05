import { apiUrl } from '../config/api.js';

/** Error carrying the HTTP status + the server's JSON { error } message */
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request(path, init) {
  const res = await fetch(apiUrl(path), {
    headers: { Accept: 'application/json' },
    ...init,
  });
  // Backend always answers JSON (central errorHandler); tolerate empty/HTML bodies anyway
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`);
  return body;
}

/** PATCH /api/v2/reels/:id/endorse → updated reel (server-side atomic $inc) */
export function endorseReel(id, { signal } = {}) {
  return request(`/api/v2/reels/${encodeURIComponent(id)}/endorse`, { method: 'PATCH', signal });
}