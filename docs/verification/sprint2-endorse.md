# Sprint 2 — Atomic Petition Counter Verification

**Re-run:** `npm run verify:evidence` ([`scripts/verify/evidence.mjs`](../../scripts/verify/evidence.mjs)) — real app
(Vite dev + Express 5 + MongoDB `rs0`) in headless Microsoft Edge via Playwright 1.65.1. Last run: 2026-11-30.

## A. N clicks → +N in DB
10 rapid clicks on ✊ (first reel) in the real UI; DB read via `GET /api/v2/reels/:id` before/after.

| Check | Measured | Result |
|-------|----------|--------|
| `PATCH /api/v2/reels/:id/endorse` responses | 10 × HTTP 200 | ✅ PASS |
| DB count | 622 → 632 (+10) | ✅ PASS |
| UI count | 622 → 632 (= DB) | ✅ PASS |
| Displayed values (MutationObserver) | 623 → 624 → … → 632, never decreasing | ✅ PASS |

![Endorse button](../../evidence/sprints/01-sprint2-endorse.png)

## B. UI matches DB after a parallel stress run
`npm run stress -- <id> 100` from outside the browser, then one click in the UI.

| Check | Measured | Result |
|-------|----------|--------|
| Stress script | 100/100, zero lost updates | ✅ PASS |
| DB after stress + 1 click | 733 (= 632 + 101) | ✅ PASS |
| UI after 1 click | 733 (= DB) | ✅ PASS |

![UI = DB after stress](../../evidence/sprints/02-sprint2-stress.png)
