# Exercise 3 — WebMCP Agentic Web Verification

**Re-run:** `npm run verify:evidence` ([`scripts/verify/evidence.mjs`](../../scripts/verify/evidence.mjs)) — real app
in headless Microsoft Edge via Playwright 1.65.1. Last run: 2026-11-30.

## 3.1 `searchEvidenceClips` (read-only)
No browser ships `navigator.modelContext` yet, so an init script installs a **recording** stub before the app
loads; it logs the app's real `registerTool` / `unregisterTool` calls.

| Check | Measured | Result |
|-------|----------|--------|
| `readOnlyHint: true` (top level + `annotations`) | true / true | ✅ PASS |
| `unregisterTool('searchEvidenceClips')` on effect cleanup | called (StrictMode mount → cleanup → mount) | ✅ PASS |
| Non-GET requests / consent prompts during a call | 0 / 0 | ✅ PASS |
| `execute({ player: 'Himass' })` | 7 evidence items + 2 reels | ✅ PASS |

![WebMCP read-only tool](../../evidence/exercises/ex3.1/01-search-evidence-clips.png)

## 3.2 `sendSupportMessage` (mutating, consent-gated) + `llms.txt`
Missing before 2026-11-30 (AI_FAILURE_AUDIT AF-004). Dev fallback `window.__webmcp.call()` →
`client.requestUserInteraction({ reason })` → native `window.confirm`, answered by `page.on('dialog')`.

| Case | Confirm dialogs | POST /api/v2/chat | Result |
|------|-----------------|-------------------|--------|
| Not signed in | 0 | 0 (throws) | ✅ PASS |
| Invalid input (empty text) | 0 | 0 (throws) | ✅ PASS |
| User clicks **Cancel** | 1 | 0 → `{ status: 'cancelled' }` | ✅ PASS |
| User clicks **OK** | 1 | 1 × HTTP 201; message arrives via Change Stream → Pusher | ✅ PASS |
| `GET /llms.txt` | — | 200 `text/plain`, documents both tools | ✅ PASS |

![Consent gate](../../evidence/exercises/ex3.2/01-send-support-message-consent.png)
