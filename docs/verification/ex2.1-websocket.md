# Exercise 2.1 — Leak-Free WebSocket & Firebase v10+ Verification

| Requirement | Implementation | Result |
|-------------|----------------|--------|
| Deps strictly `[roomId, dispatch]` (no `messages`) | `src/hooks/useRealtimeRoom.js` | ✅ |
| Teardown `unbind_all` → `unsubscribe` → `disconnect` | effect cleanup | ✅ |
| No hardcoded Pusher key | `import.meta.env.VITE_PUSHER_KEY` / `VITE_PUSHER_CLUSTER`; secret only in `server/.env` | ✅ |
| Firebase v10+ modular | `initializeApp`, `getAuth`, `signInWithPopup`, `signInAnonymously` in `src/lib/firebase.js` | ✅ |
| Stable React keys | `key={message._id}`; duplicate `_id` frames dropped in reducer | ✅ |

## Exactly 1 WebSocket across 25 messages
`npm run burst` (server) → 25 `chat-message` frames on **one** open `ws-ap1.pusher.com` connection.
(In dev, StrictMode's mount→unmount→mount shows one extra socket closed immediately — proof that teardown runs.)

![Single WebSocket](./ex2.1-single-websocket.png)

## Room switch
Appeal → Telemetry: old socket closed, one new socket opened, message list reset; events for `room-appeal` no longer received.