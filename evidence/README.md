# Evidence — UIT S3T Lab 5 (#JusticeForHimassTanVuu)

Every image here is the output of a real run: a Playwright capture of the running app, or a report page
rendered from data measured in that same run (Lighthouse CLI, curl, MongoDB, Pusher frames).
Each report shows when it ran, the browser and the target, and a PASS/FAIL verdict per check.
Secrets, Pusher app keys and JWTs are masked.

```
evidence/
  README.md          ← this index
  exercises/ex0.1 … ex3.2
  sprints/
  homework-1/  homework-2/  homework-3/
  reports/           ← Lighthouse HTML/JSON reports
```

Regenerate everything with `npm run verify:evidence` (`-- --local` skips the production checks).
Folder layout and file names come from one table: `scripts/verify/lib/kit.mjs` → `EVIDENCE`.
Write-ups per part: [`docs/verification/`](../docs/verification/).

| Part | Requirement | Image | Re-verify |
|------|-------------|-------|-----------|
| Ex 0.1 | Split context: tab switch never re-renders `App` / `ThemeToggle` | [01-profiler-tabs](exercises/ex0.1/01-profiler-tabs.png) | `npm run verify:ex0` |
| Ex 0.1 | Clicking the active tab 3× → 0 commits | [02-profiler-same-tab](exercises/ex0.1/02-profiler-same-tab.png) | `npm run verify:ex0` |
| Ex 0.2 | Evidence grid: filter + pagination derived in render, no secondary effect (desktop) | [01-evidence-desktop](exercises/ex0.2/01-evidence-desktop.png) | `npm run verify:ex0` |
| Ex 0.2 | Container queries at 375 px | [02-evidence-mobile](exercises/ex0.2/02-evidence-mobile.png) | `npm run verify:ex0` |
| Ex 0.2 | Page change: render commits recorded | [03-profiler-page-change](exercises/ex0.2/03-profiler-page-change.png) | `npm run verify:ex0` |
| Ex 0.2 | Leaving the tab aborts the fetch (AbortController) | [04-network-abort](exercises/ex0.2/04-network-abort.png) | `npm run verify:ex0` |
| Ex 1.1 | Rapid scroll: exactly one reel plays | [01-rapid-scroll-single-playback](exercises/ex1.1/01-rapid-scroll-single-playback.png) | `node scripts/verify/evidence.mjs 1.1` |
| Ex 1.1 | Feed scroll frame rate (60 fps) | [02-performance-fps](exercises/ex1.1/02-performance-fps.png) | `node scripts/verify/evidence.mjs 1.1` |
| Ex 1.1 | Cumulative Layout Shift 0 | [03-layout-shift-cls](exercises/ex1.1/03-layout-shift-cls.png) | `node scripts/verify/evidence.mjs 1.1` |
| Ex 1.2 | 100 parallel `PATCH /endorse`, atomic `$inc`, zero lost updates | [01-stress-100-parallel-inc](exercises/ex1.2/01-stress-100-parallel-inc.png) | `node scripts/verify/evidence.mjs 1.2` |
| Ex 1.2 | Stored document after the stress run | [02-compass-document](exercises/ex1.2/02-compass-document.png) | `node scripts/verify/evidence.mjs 1.2` |
| Ex 2.1 | One WebSocket across a 25-message burst; clean room switch | [01-single-websocket](exercises/ex2.1/01-single-websocket.png) | `node scripts/verify/evidence.mjs 2.1` |
| Ex 2.2 | Change Stream → Pusher on insert | [01-change-stream](exercises/ex2.2/01-change-stream.png) | `node scripts/verify/evidence.mjs 2.2` |
| Ex 2.2 | Two clients, end to end | [02-end-to-end-two-clients](exercises/ex2.2/02-end-to-end-two-clients.png) | `node scripts/verify/evidence.mjs 2.2` |
| Ex 3.1 | `searchEvidenceClips` read-only WebMCP tool | [01-search-evidence-clips](exercises/ex3.1/01-search-evidence-clips.png) | `node scripts/verify/evidence.mjs 3.1` |
| Ex 3.2 | `sendSupportMessage` asks for consent before posting | [01-send-support-message-consent](exercises/ex3.2/01-send-support-message-consent.png) | `node scripts/verify/evidence.mjs 3.2` |
| Sprint 2 | N clicks → +N in DB, UI count = DB | [01-sprint2-endorse](sprints/01-sprint2-endorse.png) | `node scripts/verify/evidence.mjs sprint2` |
| Sprint 2 | UI matches DB after a 100-request parallel stress run | [02-sprint2-stress](sprints/02-sprint2-stress.png) | `node scripts/verify/evidence.mjs sprint2` |
| HW 1 | HUD: NOMINAL ≥ 59.4 / MARGINAL ≥ 55 / DESYNC < 55, labelled synthetic | [01-hud-three-badges](homework-1/01-hud-three-badges.png) | `node scripts/verify/hw1.mjs hud` |
| HW 1 | Sign appeal: 201, then 409 with the counter unchanged; unique `{reelId, voterHash}` | [02-sign-appeal-201-then-409](homework-1/02-sign-appeal-201-then-409.png) | `node scripts/verify/hw1.mjs sign` |
| HW 1 | Player / stage filters derived in render; AbortController | [03-player-stage-filters](homework-1/03-player-stage-filters.png) | `node scripts/verify/hw1.mjs filters` |
| HW 1 | Case timeline, every event sourced | [04-case-timeline-sourced](homework-1/04-case-timeline-sourced.png) | `node scripts/verify/hw1.mjs timeline` |
| HW 2 | 4 read-only tools, `readOnlyHint`, strict input | [01-four-read-only-tools](homework-2/01-four-read-only-tools.png) | `node scripts/verify/hw2.mjs tools` |
| HW 2 | `draftCommunityAppeal`: consent (fail closed) → staged draft | [02-draft-appeal-consent-and-staged](homework-2/02-draft-appeal-consent-and-staged.png) | `node scripts/verify/hw2.mjs consent` |
| HW 2 | Prompt injection refused on write, flagged on read | [03-injection-refused-and-flagged](homework-2/03-injection-refused-and-flagged.png) | `node scripts/verify/hw2.mjs injection` |
| HW 2 | 100 GET/min → 429 + `Retry-After` | [04-rate-limit-429](homework-2/04-rate-limit-429.png) | `node scripts/verify/hw2.mjs ratelimit` |
| HW 2 | Telemetry endpoint, `llms.txt`, `robots.txt`, register/unregister, guard | [05-telemetry-endpoint-llms-robots](homework-2/05-telemetry-endpoint-llms-robots.png) | `node scripts/verify/hw2.mjs discovery` |
| HW 3 | App live: Vercel → Railway → Atlas | [01-app-on-production](homework-3/01-app-on-production.png) | `node scripts/verify/hw3.mjs app` · https://lab05-pi.vercel.app |
| HW 3 | `@container` drawer at 600 px + `aria-expanded`; 44 px targets; contrast ≥ 4.5:1 (both themes) | [02-chat-workspace-drawer-wcag](homework-3/02-chat-workspace-drawer-wcag.png) | `node scripts/verify/hw3.mjs workspace` |
| HW 3 | Exactly 1 WebSocket across 20 messages (production) | [03-single-websocket-20-messages](homework-3/03-single-websocket-20-messages.png) | `node scripts/verify/hw3.mjs websocket` |
| HW 3 | 401 Missing Bearer token / Invalid token (Railway) | [04-token-guard-401](homework-3/04-token-guard-401.png) | `node scripts/verify/hw3.mjs token` |
| HW 3 | CORS allowlist | [05-cors-allowlist](homework-3/05-cors-allowlist.png) | `node scripts/verify/hw3.mjs cors` |
| HW 3 | Zero hardcoded secrets (HEAD + history) | [06-no-hardcoded-secrets](homework-3/06-no-hardcoded-secrets.png) | `node scripts/verify/hw3.mjs secrets` |
| HW 3 | Lighthouse Accessibility ≥ 95 (mobile) | [07-lighthouse-accessibility](homework-3/07-lighthouse-accessibility.png) · [report](reports/hw3-lighthouse-a11y.report.html) | `node scripts/verify/hw3.mjs lighthouse` |
| HW 3 | Contrast fix verified locally before deploy (AF-009) | [08-contrast-fix-local](homework-3/08-contrast-fix-local.png) | `$env:HW3_WEB_URL='http://localhost:5173/'; node scripts/verify/hw3.mjs workspace` |
