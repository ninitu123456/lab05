import { apiUrl } from '../config/api.js';

/** Error carrying the HTTP status + the server's JSON body */
export class ApiError extends Error {
  constructor(status, message, body) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

async function request(path, init) {
  const res = await fetch(apiUrl(path), { headers: { Accept: 'application/json' }, ...init });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`, body);
  return body;
}

/** PATCH /api/v2/reels/:id/endorse → anonymous atomic $inc (Exercise 1.2) */
export function endorseReel(id, { signal } = {}) {
  return request(`/api/v2/reels/${encodeURIComponent(id)}/endorse`, { method: 'PATCH', signal });
}

/** POST /api/v2/reels/:id/signatures → idempotent signed appeal (Homework 1); 409 if already signed */
export function signAppeal(id, idToken) {
  return request(`/api/v2/reels/${encodeURIComponent(id)}/signatures`, {
    method: 'POST',
    headers: { Accept: 'application/json', Authorization: `Bearer ${idToken}` },
  });
}