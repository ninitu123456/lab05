# Exercise 2.2 — Change Streams & Token-Verified API Verification

**Pipeline:** `POST /api/v2/chat/:roomId/messages` (Bearer Firebase ID token) → MongoDB insert →
`Message.watch([{ $match: { operationType: 'insert' } }])` → `pusher.trigger('room-<id>', 'chat-message')` → `useRealtimeRoom` → reducer.

| Requirement | Implementation | Result |
|-------------|----------------|--------|
| Replica set for Change Streams | local `rs0` PRIMARY, `MONGODB_URI=…?replicaSet=rs0` | ✅ |
| Schema normalization | `roomId`, `senderUid`, `senderName`, `role`, `timestamps: true` (`models/Message.js`) | ✅ |
| Insert-only change stream | `changeStream.js`; resumes with `resumeAfter` on error | ✅ |
| `_id` broadcast as string | `toChatEvent()` → stable React keys | ✅ |
| Keys via `process.env` | Pusher secret + `FIREBASE_PROJECT_ID` only in `server/.env` | ✅ |
| Firebase ID token guard | `verifyFirebaseToken` → 401 on missing/invalid/expired | ✅ |

## Evidence
**Re-run:** `npm run verify:evidence` ([`scripts/verify/evidence.mjs`](../../scripts/verify/evidence.mjs)) — real app in headless Microsoft Edge (H.264) via Playwright 1.65.1. Last run: 2026-11-30, all checks PASS.

| Check | Measured | Result |
|-------|----------|--------|
| Raw `insertOne` through the MongoDB driver (Compass-equivalent, no API) appears in the UI | after 235 ms | ✅ PASS |
| Browser A POST with `Bearer <Firebase ID token>` | 201 | ✅ PASS |
| Same message rendered in browser A and browser B | 247 ms / 247 ms | ✅ PASS |
| POST without token / with forged token | 401 / 401 | ✅ PASS |

Both browsers sign in with "Continue as guest" (two different anonymous users); the Google popup is not automated.

![Change stream](../../evidence/exercises/ex2.2/01-change-stream.png)
![End-to-end](../../evidence/exercises/ex2.2/02-end-to-end-two-clients.png)