# Homework 1 — Telemetry Reels, Idempotent Appeal Signatures & Sourced Case Timeline

Measured 2026-12-10 with `node scripts/verify/hw1.mjs` on the local stack (Vite dev + Express + MongoDB
replica set). Each run signs in a new "Continue as guest" user, so the first signature is always new.

| Requirement | Implementation | Result |
|-------------|----------------|--------|
| `AppealSignature` unique `{ reelId, voterHash }` | `server/models/AppealSignature.js`; `voterHash` = SHA-256(salt + uid) | ✅ MongoDB index `reelId_1_voterHash_1` with `unique: true`; 1 signature stored per guest per reel |
| POST `/api/v2/reels/:id/signatures` in a transaction + `$inc` | `server/routes/signatures.js`: `session.withTransaction` → insert + `$inc` | ✅ 1st click → 201, counter 733 → 734 |
| Duplicate → 409, counter unchanged | E11000 → 409 `{ error: "Already signed", endorsements }` | ✅ Same guest after reload → 409, counter stays 734, UI shows "Appeal signed" with no error |
| `RecoilTelemetryHud`: NOMINAL ≥ 59.4, MARGINAL ≥ 55, DESYNC < 55 | `src/utils/telemetry.js` `badgeFor()`; `src/components/RecoilTelemetryHud.jsx` | ✅ Reels render 60 → NOMINAL, 59.6 → NOMINAL, 57.2 → MARGINAL, 54.1 → DESYNC; boundaries 59.4 / 59.39 / 55 / 54.99 as specified |
| Player / stage filter derived in render | `src/utils/evidence.js` `filterEvidence()` + `useMemo` in `EvidenceGrid.jsx` (no `useEffect`) | ✅ All / Himass / TanVuu + Semifinals / Himass + Finals show exactly the matching cards; options come from the data |
| AbortController | `src/hooks/useJsonLoader.js` | ✅ Slow `/api/v2/reels` + leaving the tab → `net::ERR_ABORTED` |
| Case timeline with sources | `src/constants/caseTimeline.js`, `CaseTimeline.jsx` | ✅ 3 events, 4 https sources, links open with `rel="noopener noreferrer"` |
| Demo data labelled synthetic | HUD note + `aria-label`, timeline disclaimer, telemetry endpoint `synthetic: true` | ✅ Every HUD says "synthetic demo data"; Evidence tab shows the disclaimer |

## Re-run

```powershell
node scripts/verify/hw1.mjs                 # all checks
node scripts/verify/hw1.mjs hud timeline    # a subset
```

## Evidence
![HUD: three badge states](../../evidence/homework-1/01-hud-three-badges.png)
![Sign appeal: 201 then 409](../../evidence/homework-1/02-sign-appeal-201-then-409.png)
![Player / stage filters](../../evidence/homework-1/03-player-stage-filters.png)
![Case timeline with sources](../../evidence/homework-1/04-case-timeline-sourced.png)
