# Homework 2 — Agentic WebMCP Evidence & Chat Copilot

Measured 2026-12-10 with `node scripts/verify/hw2.mjs` on the local stack (Vite dev + Express + MongoDB).
A test double of `navigator.modelContext` makes the app take its real WebMCP branch, so every registered
tool object can be inspected and executed like an agent would.

| Requirement | Implementation | Result |
|-------------|----------------|--------|
| `queryEvidenceTelemetry` read-only | `src/agent/telemetryTools.js`, `readOnlyHint: true` | ✅ Returns fps / recoil / desync for reel `…0003` without a consent prompt |
| `compareBanTimeline` read-only | `src/agent/banTimelineTool.js` (sourced timeline + caveats) | ✅ Returns the sourced timeline vs the reel's clip timestamps, no prompt |
| `readChatRoom` read-only | `src/agent/chatReadTool.js` | ✅ `{ roomId: "henho", limit: 3 }` answers; every body wrapped as `untrusted_user_content` |
| `searchEvidenceClips` read-only | `src/hooks/useEvidenceMcp.js` | ✅ `{ player: "TanVuu" }` answers, no prompt |
| `draftCommunityAppeal` mutating | Zod strict → `requestUserInteraction` → stage only (`src/agent/webmcpRegistry.js`, `src/agent/consent.js`) | ✅ Answers `false`, `undefined`, `null`, `"yes"` and a client without `requestUserInteraction` → `Action canceled by user`, nothing staged. `true` → one prompt, draft staged in `AppealDraftPanel`, nothing posted. Before AF-010 the gate accepted anything except `false` |
| Zod / JSON Schema validation | `src/agent/schemas.js` → `z.toJSONSchema()`; `.strict()` | ✅ `{ reelId, admin: true }` and `{ reelId: "abc" }` rejected before any request |
| Lifecycle & fallback guard | `useEffect` register, cleanup unregisters; `'modelContext' in navigator` (`src/lib/webmcp.js`) | ✅ Dev load (StrictMode): 12 register / 6 unregister → 6 tools live, no ghosts. Production build in a browser without WebMCP: nothing registered, no `window.__webmcp`, 0 page errors |
| Injection defense | `src/agent/untrusted.js` (sanitize, flag, wrap as data); server `cleanText` setter | ✅ 3/3 injection-looking summaries rejected before the human is asked; zero-width / bidi characters stripped; an injection-looking chat message is read back with `flaggedAsInjection: true` |
| Rate limit | 100 GET/min per client, 429 + `Retry-After` (`server/middleware/rateLimit.js`) | ✅ Fresh window: requests 1–100 → 200, #101 → 429 `Retry-After: 60`; a POST right after → 401, so writes are not counted |
| Telemetry endpoint | `GET /api/v2/reels/:id/telemetry` | ✅ 200 `synthetic: true`, 20 samples, `stepMs: 100`; `abc` → 400; Railway → 200 |
| Agent discovery | `public/llms.txt`, `public/robots.txt` | ✅ Both served by Vercel (200); robots disallows `/api/` and AI-training crawlers. llms.txt now lists rooms `"appeal" \| "henho"` and `sendSupportMessage({ text })` (AF-011) |

## Re-run

```powershell
node scripts/verify/hw2.mjs                       # all checks (ratelimit last: it spends the local read budget)
node scripts/verify/hw2.mjs tools consent         # a subset
```

## Evidence
![Four read-only tools](../../evidence/homework-2/01-four-read-only-tools.png)
![draftCommunityAppeal: consent and staged draft](../../evidence/homework-2/02-draft-appeal-consent-and-staged.png)
![Injection refused and flagged](../../evidence/homework-2/03-injection-refused-and-flagged.png)
![Rate limit 429](../../evidence/homework-2/04-rate-limit-429.png)
![Telemetry endpoint, llms.txt, robots.txt, lifecycle](../../evidence/homework-2/05-telemetry-endpoint-llms-robots.png)
