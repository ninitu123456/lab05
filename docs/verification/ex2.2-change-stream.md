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
- Insert from Compass (no API) appears live in the UI → `ex2.2-change-stream.png`
- Two browsers (Google user + guest) receive the same message → `ex2.2-e2e.png`

![Change stream](./ex2.2-change-stream.png)
![End-to-end](./ex2.2-e2e.png)