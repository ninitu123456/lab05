import Pusher from 'pusher';

// Server-side Pusher client: the ONLY place the secret is used (process.env, never the browser)
const { PUSHER_APP_ID, PUSHER_KEY, PUSHER_SECRET, PUSHER_CLUSTER } = process.env;
const missing = Object.entries({ PUSHER_APP_ID, PUSHER_KEY, PUSHER_SECRET, PUSHER_CLUSTER })
  .filter(([, v]) => !v)
  .map(([k]) => k);

if (missing.length) {
  console.error(`[pusher] missing ${missing.join(', ')} in server/.env → real-time broadcast disabled`);
}

export const pusher = missing.length
  ? null
  : new Pusher({
      appId: PUSHER_APP_ID,
      key: PUSHER_KEY,
      secret: PUSHER_SECRET,
      cluster: PUSHER_CLUSTER,
      useTLS: true,
    });