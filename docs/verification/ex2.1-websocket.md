# Exercise 2.1 — Leak-Free WebSocket & Firebase v10+ Verification

| Requirement | Implementation | Result |
|-------------|----------------|--------|
| Deps strictly `[roomId, dispatch]` (no `messages`) | `src/hooks/useRealtimeRoom.js` | ✅ |
| Teardown `unbind_all` → `unsubscribe` → `disconnect` | effect cleanup | ✅ |
| No hardcoded Pusher key | `import.meta.env.VITE_PUSHER_KEY` / `VITE_PUSHER_CLUSTER`; secret only in `server/.env` | ✅ |
| Firebase v10+ modular | `initializeApp`, `getAuth`, `signInWithPopup`, `signInAnonymously` in `src/lib/firebase.js` | ✅ |
| Stable React keys | `key={message._id}`; duplicate `_id` frames dropped in reducer | ✅ |

**Re-run:** `npm run verify:evidence` ([`scripts/verify/evidence.mjs`](../../scripts/verify/evidence.mjs)) — real app in headless Microsoft Edge (H.264) via Playwright 1.65.1. Last run: 2026-11-30, all checks PASS.

## Exactly 1 WebSocket across 25 messages
`npm run burst` (server) → 25 `chat-message` frames on **one** open `ws-ap1.pusher.com` connection.
Measured with `page.on('websocket')` + `framereceived` (app key masked in the report):

| Check | Measured | Result |
|-------|----------|--------|
| Open Pusher sockets during the burst | 1 | ✅ PASS |
| `chat-message` frames on that socket | 25/25 | ✅ PASS |
| Messages rendered | 25/25 | ✅ PASS |

(In dev, StrictMode's mount→unmount→mount opens one extra socket that closes after ~8 ms — proof that teardown runs.)

![Single WebSocket](../../evidence/exercises/ex2.1/01-single-websocket.png)

## Room switch
Appeal → Hẹn Hò Nhưng Không Yêu (`henho`, replaced the old Telemetry room in HW3): old socket closed, exactly one new socket open, message list reset → ✅ PASS (same report).