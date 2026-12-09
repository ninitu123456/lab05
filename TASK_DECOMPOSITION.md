# Task Decomposition — Lab 5

Status: ⬜ todo · 🟨 in progress · ✅ done

## Exercise 0.1 — Pure useReducer & Split Context
| # | Task | Acceptance Criteria | Status |
|---|------|---------------------|--------|
| 1 | Scaffold Vite + React 19, gitignore `.env` | `npm run dev` works; `.env` ignored | ✅ |
| 2 | Governance docs | rules, decomposition, AI audit committed | ✅ |
| 3 | Pure `appReducer` | No side effects; returns new state; unknown action throws | ✅ |
| 4 | `AppProvider` split context | State & dispatch in separate providers; `dataset.theme` synced in `useEffect([state.theme])` | ✅ |
| 5 | `ThemeToggle` | Dispatch-only consumer; `className` used; theme toggles correctly dark ⇄ light | ✅ |
| 6 | `TabBar` + read-only consumers | `activeTab` switches `reels`/`evidence`/`chat` | ✅ |
| 7 | Profiler verification | ThemeToggle does not re-render on tab change | ✅ |

**Exercise 0.1 result:** ✅ Done — 7/12 commits. Verification: `docs/verification/ex0.1-profiler.md`

## Exercise 0.2 — Zero-Effect Pagination & Container Queries
| # | Task | Acceptance Criteria | Status |
|---|------|---------------------|--------|
| 1 | Extend `appReducer` with evidence state | `evidenceList` starts as `[]`; filter/page-size change resets page to 1 inside reducer | ✅ |
| 2 | Mock data + `useEvidenceLoader` | Fetch uses `AbortController`; aborted on unmount; no state update after unmount | ✅ |
| 3 | `EvidenceCard` + `EvidenceGrid` | Filter + slice derived via `useMemo` in render; zero secondary `useEffect`; `key={item._id}` | ✅ |
| 4 | `FilterBar` + `Pagination` | Tags & `totalPages` derived; out-of-range page clamped at render; 44px targets | ✅ |
| 5 | Responsive layout | `@container` queries, `100dvh`, `clamp()`; no fixed 800px container | ✅ |
| 6 | Integration + verification | Evidence tab works; Challenge B criteria met; zero console key warnings | ✅ |

**Exercise 0.2 result:** ✅ Done — 6/12 commits. Verification: `docs/verification/ex0.2-derived-pagination.md`

## Exercise 1.1 — 60fps Vertical Reels & IntersectionObserver
| # | Task | Acceptance Criteria | Status |
|---|------|---------------------|--------|
| 1 | Sample videos + `reels.json` | 4 MP4 (H.264, faststart) ≤ 5MB; `endorsements` numeric (ready for Ex 1.2) | ✅ |
| 2 | Reels state + generic `useJsonLoader` | Evidence & reels share one AbortController-guarded loader | ✅ |
| 3 | `ReelCard` auto-play lifecycle | `IntersectionObserver({ threshold: 0.75 })`; `play().catch()`; pause offscreen; `observer.disconnect()` teardown; `aria-pressed` toggle | ✅ |
| 4 | `ReelFeed` + `reels.css` | `100dvh`; `scroll-snap-type: y mandatory`; `object-fit: cover`; CLS = 0 | ✅ |
| 5 | `TelemetryTicker` | Native `@keyframes marquee` + `translate3d`; no `react-ticker`/MUI; stops under `prefers-reduced-motion` | ✅ |
| 6 | Integration + verification | Rapid scroll pauses offscreen video; ~60fps in Performance panel | ✅ |

**Exercise 1.1 result:** ✅ Done — 6/12 commits. Verification: `docs/verification/ex1.1-reels.md`

## Exercise 1.2 — Express 5 & Mongoose 8 Atomic $inc
| # | Task | Acceptance Criteria | Status |
|---|------|---------------------|--------|
| 1 | Scaffold `server/` | Express 5 + Mongoose 8 pinned; no `useNewUrlParser`/`useUnifiedTopology`; `/api/health` reports DB state; `.env` ignored | ✅ |
| 2 | `Reel` model | `endorsements: { type: Number, default: 0, min: 0 }` replaces legacy `likes: String` | ✅ |
| 3 | Seed script | Imports `reels.json` with fixed `_id`s; idempotent re-run | ✅ |
| 4 | Reels routes | `GET /api/v2/reels`; `PATCH /api/v2/reels/:id/endorse` via `findByIdAndUpdate` + `$inc`, `{ new: true, runValidators: true }`, 404 if missing | ✅ |
| 5 | Error pipeline | Express 5 async errors → central handler; invalid id → 400; unknown route → 404; no stack leak | ✅ |
| 6 | Concurrency stress test | 100 parallel PATCH → `endorsements === 100` | ✅ |

**Exercise 1.2 result:** ✅ Done — 6/12 commits. Verification: `docs/verification/ex1.2-atomic-inc.md`

## Sprint 2 — Handcam POV 60fps Reels & Atomic Petition Counter
| # | Task | Acceptance Criteria | Status |
|---|------|---------------------|--------|
| 1 | Vite proxy + API-backed feed | `/api` proxied to Express; feed loads from `GET /api/v2/reels`; no CORS; no secrets in client | ✅ |
| 2 | `endorseReel()` + `REEL_ENDORSED` | Server count is source of truth; out-of-order responses never lower the count | ✅ |
| 3 | `EndorseButton` | Wired to `PATCH /api/v2/reels/:id/endorse`; rapid clicks allowed; pending + error states; 44px target | ✅ |
| 4 | Verification | Rapid scroll auto-pause; N clicks → +N in DB; UI matches DB after parallel stress | ✅ |
**Sprint 2 result:** ✅ Done — 3 commits. Verification: `docs/verification/sprint2-endorse.md` (images in `evidence/`)


## Exercise 2.1 — Leak-Free WebSocket & Firebase v10+
| # | Task | Acceptance Criteria | Status |
|---|------|---------------------|--------|
| 1 | Firebase modular auth + chat state | `initializeApp`/`getAuth`/`signInWithPopup`; keys via `VITE_*`; no v8 namespace | ✅ |
| 2 | `useRealtimeRoom` hook | Deps `[roomId, dispatch]` only; `unbind_all` + `unsubscribe` + `disconnect` teardown; no hardcoded key | ✅ |
| 3 | `ChatPanel` + verification | Exactly 1 WebSocket across 20+ messages; `key={msg._id}`; room switch = clean reconnect | ✅ |

**Exercise 2.1 result:** ✅ Done — 3 commits. Verification: `docs/verification/ex2.1-websocket.md`


## Exercise 2.2 — Change Streams & Token-Verified API
| # | Task | Acceptance Criteria | Status |
|---|------|---------------------|--------|
| 1 | Replica set + `Message` model + `verifyFirebaseToken` | `rs0` PRIMARY; roomId/senderUid/senderName/role + timestamps; invalid/missing token → 401 | ✅ |
| 2 | `changeStream.js` → Pusher | `watch([{ $match: { operationType: 'insert' } }])`; broadcasts `_id` string; resume on error | ✅ |
| 3 | Frontend send + E2E verification | POST with Bearer token; message appears via Change Stream → Pusher on all tabs | ✅ |

**Exercise 2.2 result:** ✅ Done — 3 commits. Verification: `docs/verification/ex2.2-change-stream.md`


## Exercise 3 — WebMCP Agentic Web
| # | Task | Acceptance Criteria | Status |
|---|------|---------------------|--------|
| 1 | `searchEvidenceClips` | `readOnlyHint: true`; `unregisterTool` on unmount | ✅ |
| 2 | `sendSupportMessage` + `llms.txt` | `requestUserInteraction` before mutation; cancel = no request; input validated; `/llms.txt` published | ✅ |

Note: project never used `styled-components` / `phosphor-react` (native CSS + text glyphs), so the "React 9 package refactor" has nothing to replace.


## Homework 1 — Telemetry Reels Platform & Idempotent Signatures
| # | Task | Acceptance Criteria | Status |
|---|------|---------------------|--------|
| 1 | `AppealSignature` + `POST /api/v2/reels/:id/signatures` | Compound unique `{ reelId, voterHash }`; insert + `$inc` in one transaction; duplicate → 409, counter unchanged; no token → 401 | ✅ |
| 2 | `RecoilTelemetryHud` + sign button | fps / verticalRecoilDeg / syncOffsetMs; NOMINAL ≥59.4, MARGINAL ≥55, DESYNC <55; `aria-pressed`; data labelled synthetic | ✅ |
| 3 | Player/stage filters + case timeline + verification | Derived filtering (no extra effect); AbortController; sourced Sept 23, 2026 ban timeline | ✅ |


## Homework 2 — Agentic WebMCP Evidence & Chat Copilot
| # | Task | Acceptance Criteria | Status |
|---|------|---------------------|--------|
| 1 | `GET /api/v2/reels/:id/telemetry` | Sub-second recoil / desync / frame-delta series; 400 bad id; 404 missing; flagged `synthetic` | ✅ |
| 2 | Rate limiting | 100 req/min per client on `/api/v2`; 429 + `Retry-After` | ✅ |
| 3 | Zod schemas + `queryEvidenceTelemetry` | Strict Zod → JSON Schema `inputSchema`; `readOnlyHint: true`; fps stability, recoil, desync | ✅ |
| 4 | `compareBanTimeline` | `readOnlyHint: true`; sourced ban timestamps vs handcam timestamps | ✅ |
| 5 | `draftCommunityAppeal` + draft panel | `readOnlyHint: false`; Zod validation then `requestUserInteraction` before staging | ✅ |
| 6 | Injection defense + `robots.txt` + `llms.txt` + verification | Untrusted text wrapped as data; crawler rules; endpoints & policies listed; evidence | ✅ |


## Homework 3 — Multi-Room Real-Time Chat & Production Deploy
| # | Task | Acceptance Criteria | Status |
|---|------|---------------------|--------|
| 1 | Dual rooms + scoped Change Stream | Rooms `appeal` & `henho` (client + server enum); `watch` `$match` on `fullDocument.roomId` | ✅ |
| 2 | `ChatWorkspace` adaptive drawer | `@container` switch at 600px; `aria-expanded` toggle; bubble contrast ≥ 4.5:1; 44×44px targets | ✅ |
| 3 | Production hardening | CORS allowlist via env; `.env.example` documented; no secret in git history | ✅ |
| 4 | Live deployment | Atlas (replica set) + backend + frontend URLs live; Firebase authorized domain | ✅ |
| 5 | Live verification + AI audit | Lighthouse a11y ≥ 95; 1 WebSocket / 20 msgs; 401 on invalid token; `AI_FAILURE_AUDIT.md` complete | ✅ |

**Homework 3 result:** ✅ Done — 5/5 commits. Verification: `docs/verification/hw3-deploy.md`