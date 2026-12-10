# Homework 3 — Multi-Room Real-Time Chat & Production Deploy

Live: frontend https://lab05-pi.vercel.app · backend https://lab05-production.up.railway.app/api/health
Measured 2026-12-09/10 with `node scripts/verify/hw3.mjs` (Playwright + Lighthouse CLI + curl.exe) against production
unless the row says otherwise.

| Requirement | Implementation | Result (measured) |
|-------------|----------------|-------------------|
| App live | Vercel → Railway → Atlas | ✅ `/api/health` → `{"status":"ok","db":"up"}`; guest sign-in, 4 reels, Evidence and Chat (Live) render — [01-app-on-production.png](../../evidence/homework-3/01-app-on-production.png) |
| Dual rooms `appeal` / `henho` | `CHAT_ROOMS` in `src/context/appReducer.js` and `server/models/Message.js`; `chatRouter.param('roomId')` → 404 for anything else | ✅ Production: `GET /api/v2/chat/appeal/messages` 200, `/henho/messages` 200, `/telemetry/messages` 404 `Unknown room: telemetry`. `public/llms.txt` lists the same two rooms (fixed in AF-011) |
| Scoped Change Stream | `server/changeStream.js`: `$match { operationType: 'insert', 'fullDocument.roomId': { $in: CHAT_ROOMS } }` | ✅ Code + local boot log `[stream] watching messages in rooms: appeal, henho` (Railway logs are not readable from outside) |
| 1 WebSocket / 20 messages | `useRealtimeRoom(roomId)`: deps `[roomId, dispatch]`, `unbind_all → unsubscribe → disconnect` | ✅ 1 open `wss://ws-ap1.pusher.com` socket (1 seen in total), 20/20 `chat-message` frames, 20 messages rendered — [hw3-single-websocket-prod.png](../../evidence/homework-3/03-single-websocket-20-messages.png) |
| 401 guard | `server/middleware/verifyFirebaseToken.js` on `POST /api/v2/chat/:roomId/messages` | ✅ No header → `401 {"error":"Missing Bearer token"}`; `Bearer fake.token.value` → `401 {"error":"Invalid token"}` — [hw3-token-401.png](../../evidence/homework-3/04-token-guard-401.png) |
| Zero hardcoded secrets | `.env` / `server/.env` ignored (`.gitignore:28`); values injected from Vercel / Railway env | ✅ 0 `.env` files tracked; server secrets (`PUSHER_SECRET`, `SIGNATURE_SALT`) found in 0 files at HEAD and 0 commits; 7 public bundle values (`VITE_*`, and the same Firebase project id / Pusher key on the server) hardcoded in 0 source files; 3 credential-free URLs (localhost proxy target, public API URL, local Mongo) appear only in `.env.example` / README / `vite.config.js` — [hw3-no-secrets.png](../../evidence/homework-3/06-no-hardcoded-secrets.png) |
| `@container` drawer at 600px + `aria-expanded` | `src/styles/ChatWorkspace.css` container query; `ChatPanel.jsx` toggle with `aria-expanded` / `aria-controls` | ✅ 1280px: container 1134px, sidebar shown, toggle hidden. 375px: container 293px, drawer hidden, `aria-expanded` `false → true → false` (toggle, then pick a room) — [hw3-chat-workspace-prod.png](../../evidence/homework-3/02-chat-workspace-drawer-wcag.png) |
| WCAG 44px targets | `min-block-size: 44px` on toggle, rooms, send, tabs | ✅ 7/7 targets ≥ 44×44 px (smallest: Send 77×44, tabs 73–104×44) |
| WCAG contrast ≥ 4.5:1 | Fixed bubble colours in `ChatWorkspace.css`, text colour pinned on `.chat-msg__text` | ✅ Production after commit `eb57a4e`: nothing below 4.5:1 in the dark or light theme, minimum 6.39:1 — [hw3-chat-workspace-prod.png](../../evidence/homework-3/02-chat-workspace-drawer-wcag.png). Before the fix the light theme measured 2.58:1 (bubble) / 1.80:1 (own bubble) (AF-009) |
| Lighthouse Accessibility ≥ 95 | — | ✅ **100** (mobile, Lighthouse 13.7.0): 24/24 weighted audits pass, 10 manual checks — [hw3-lighthouse-a11y.png](../../evidence/homework-3/07-lighthouse-accessibility.png), report [hw3-lighthouse-a11y.report.html](../../evidence/reports/hw3-lighthouse-a11y.report.html) |
| CORS allowlist | `server/middleware/corsAllowlist.js` from `CORS_ORIGINS` (no `*`) | ✅ Preflight from `https://lab05-pi.vercel.app` → 204 + `Access-Control-Allow-Origin` echoed; from `https://evil.example` → 403, no ACAO; `GET /api/health` from the unknown origin → no ACAO — [hw3-cors-prod.png](../../evidence/homework-3/05-cors-allowlist.png) |
| Trust proxy | `server/app.js`: `if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)` so the rate limiter keys on the client IP behind Railway's proxy | ⚠️ Code verified. Whether `TRUST_PROXY=1` is set on Railway cannot be observed from outside: check it under Railway → service → Variables |

## Re-run

```powershell
node scripts/verify/hw3.mjs                     # all checks against production (sends 20 Pusher events to room appeal)
node scripts/verify/hw3.mjs app lighthouse token cors secrets   # read-only subset
$env:HW3_WEB_URL='http://localhost:5173/'; node scripts/verify/hw3.mjs workspace   # local → homework-3/08-contrast-fix-local.png
```

## Evidence
![App on production (Vercel + Railway + Atlas)](../../evidence/homework-3/01-app-on-production.png)
![ChatWorkspace on production: drawer, targets, contrast](../../evidence/homework-3/02-chat-workspace-drawer-wcag.png)
![Exactly one WebSocket across 20 messages (production)](../../evidence/homework-3/03-single-websocket-20-messages.png)
![401 Missing Bearer token / Invalid token](../../evidence/homework-3/04-token-guard-401.png)
![CORS allowlist](../../evidence/homework-3/05-cors-allowlist.png)
![No secrets in git](../../evidence/homework-3/06-no-hardcoded-secrets.png)
![Lighthouse accessibility 100 (mobile)](../../evidence/homework-3/07-lighthouse-accessibility.png)
![Contrast fix verified locally before deploy (AF-009)](../../evidence/homework-3/08-contrast-fix-local.png)
