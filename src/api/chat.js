import { apiUrl } from '../config/api.js';
import { ApiError } from './reels.js';

async function parse(res) {
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body?.error ?? `HTTP ${res.status}`);
  return body;
}

/** GET /api/v2/chat/:roomId/messages — public history, oldest → newest */
export async function fetchRoomHistory(roomId, { signal, limit = 50 } = {}) {
  const res = await fetch(apiUrl(`/api/v2/chat/${encodeURIComponent(roomId)}/messages?limit=${limit}`), {
    headers: { Accept: 'application/json' },
    signal,
  });
  return parse(res);
}

/** POST with Firebase ID token. The message itself comes back through the Change Stream → Pusher. */
export async function sendChatMessage(roomId, text, idToken) {
  const res = await fetch(apiUrl(`/api/v2/chat/${encodeURIComponent(roomId)}/messages`), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ text }),
  });
  return parse(res);
}