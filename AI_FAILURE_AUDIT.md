# AI Failure Audit — Lab 5

> **Audit Protocol (Slide 29):** Any occurrence of the patterns below must be
> immediately logged with **root cause**, **failure prompt**, and **corrected diff**.

## Reference: Top 5 Lab 5 AI Hallucinations

| ID | Pattern | Category | Approved S3T Standard |
|----|---------|----------|------------------------|
| 01 | `useEffect(..., [..., messages])` around socket subscription | Reactive Loop WebSocket | `useEffect(..., [roomId, dispatch])` + `channel.unbind_all()` teardown |
| 02 | `firebase.initializeApp()`, `firebase.auth().currentUser` | Legacy SDK Collapse (Firebase v8) | Modular `initializeApp()` + `getAuth(app)` (Firebase v10+) |
| 03 | `Reel.findById(id, (err, res) => ...)`, `{ useNewUrlParser, useUnifiedTopology }` | Async Runtime Error (Mongoose callbacks) | `await Reel.findById(id)` + native async error handling |
| 04 | `react-ticker`, `react-virtualized-legacy`, `@material-ui/core` | Package Deprecation Bloat | Native CSS/HTML5 (`@keyframes marquee` + hardware acceleration) |
| 05 | `navigator.modelContext` tool mutating data without consent | Zero-Consent Mutation Exploit | `await client.requestUserInteraction({ reason })` before mutation |

## Summary — Slide 29 patterns in this repo

Checked 2026-12-09 with `grep` over `src/`, `server/` (no `node_modules`), both `package.json`, and
`git log --all -S"<pattern>"` over history. Every hit was a comment or a doc row naming the pattern it avoids.

| ID | Shipped in code? | Guard |
|----|------------------|-------|
| 01 | No: no `useEffect` with `messages` in its deps, now or in history | `src/hooks/useRealtimeRoom.js` deps `[roomId, dispatch]`; teardown `unbind_all → unsubscribe → disconnect`; one socket over 20 messages on production (`evidence/homework-3/03-single-websocket-20-messages.png`) |
| 02 | No: `firebase.initializeApp` / `firebase.auth()` appear only in a comment | `src/lib/firebase.js` modular `initializeApp` + `getAuth(app)` (Firebase 13) |
| 03 | No: no Mongoose callbacks, no `useNewUrlParser` / `useUnifiedTopology` options | `server/config/db.js` `await mongoose.connect(uri)`; Express 5 forwards rejected async handlers to `errorHandler` |
| 04 | No: none of `react-ticker`, `react-virtualized*`, `@material-ui/*`, `@mui/*` in either `package.json` | `src/styles/ticker.css` `@keyframes marquee` + `translate3d` (`TelemetryTicker`) |
| 05 | Partly. `draftCommunityAppeal` asked for consent, but its gate treated any answer except `false` as approval (AF-010, fixed: `=== true`). AF-004: the consent tool was marked done before it existed. | `sendSupportMessage` posts only if `requestUserInteraction()` returns `true` (`src/hooks/useSupportMcp.js`); `draftCommunityAppeal` goes through `src/agent/consent.js` (`answer === true`) and only stages a draft |

---

## Log Entries

<!--
Copy this template for each incident:

### [AF-XXX] <short title>
- **Date:** YYYY-MM-DD
- **Exercise:** x.x
- **Pattern ID:** 01–05 (or "Other")
- **Tool / Model:** <AI tool used>
- **Failure Prompt:**
  > <exact prompt given to the AI>
- **AI Output (broken):**
  ```js
  // snippet
  ```
- **Root Cause:** <why the AI produced it — e.g. trained on pre-2023 tutorials>
- **Corrected Diff:**
  ```diff
  - broken line
  + fixed line
  ```
- **Verification:** <how the fix was verified>
-->

### [AF-001] Constant exported from a component module breaks Fast Refresh
- **Date:** 2026-11-27
- **Exercise:** 0.1 (Step 6 — TabBar/TabPanel)
- **Pattern ID:** Other (not in Slide 29 Top 5)
- **Tool / Model:** Claude (chat assistant)
- **Failure Prompt:**
  > Build an accessible TabBar and a read-only TabPanel that share tab labels.
- **AI Output (broken):**
  ```jsx
  // src/components/TabBar.jsx
  export const TAB_LABELS = Object.freeze({ reels: 'Reels', evidence: 'Evidence', chat: 'Chat' });
  export default function TabBar() { /* ... */ }
  ```
- **Root Cause:** The model co-located a shared constant with a component for convenience,
  ignoring Vite's Fast Refresh rule that a `.jsx` module must export only components
  (otherwise HMR falls back to full reload and resets reducer state).
- **Corrected Diff:**
  ```diff
  - // src/components/TabBar.jsx
  - export const TAB_LABELS = Object.freeze({ ... });
  + // src/constants/tabs.js
  + export const TAB_LABELS = Object.freeze({ ... });

  - import { TAB_LABELS } from './TabBar.jsx';
  + import { TAB_LABELS } from '../constants/tabs.js';
  ```
- **Verification:** `npm run lint` → `react(only-export-components)` warning gone; `npm run build` passes.

### [AF-002] Same-tab click still commits: assumed `useReducer` eager bail-out
- **Date:** 2026-11-30
- **Exercise:** 0.1 (Step 6 — TabBar)
- **Pattern ID:** Other (not in Slide 29 Top 5)
- **Tool / Model:** Claude (chat assistant)
- **Failure Prompt:** _(original prompt not recorded; reconstructed from the task row)_
  > Build a TabBar that dispatches SET_ACTIVE_TAB; clicking the active tab must cause zero re-renders.
- **AI Output (broken):**
  ```js
  // src/components/TabBar.jsx — always dispatches, relies on the reducer returning the same state
  const selectTab = (tab) => dispatch({ type: ActionTypes.SET_ACTIVE_TAB, payload: tab });
  // src/context/appReducer.js
  // Same tab → return the SAME reference → React bails out, zero re-render
  ```
- **Root Cause:** The model applied the pre-React-19 "eager state" bail-out to `useReducer`. React 19
  only bails out *after* rendering: the reducer runs during render, every component bails out, but the
  root is still committed. `verify:ex0` measured 3 commits for 3 clicks.
- **Corrected Diff:**
  ```diff
  - const selectTab = (tab) => dispatch({ type: ActionTypes.SET_ACTIVE_TAB, payload: tab });
  + const selectTab = (tab) => {
  +   if (tab !== activeTab) dispatch({ type: ActionTypes.SET_ACTIVE_TAB, payload: tab });
  + };
  ```
- **Verification:** `npm run verify:ex0` → 0.1-B "Clicking the active tab 3× produces 0 commits": commits=0 → PASS
  (`evidence/exercises/ex0.1/02-profiler-same-tab.png`). Lint + build clean.

### [AF-003] Composition panel without `memo` re-renders on every page change
- **Date:** 2026-11-30
- **Exercise:** 0.2 (Step 6 — EvidencePanel integration)
- **Pattern ID:** Other (not in Slide 29 Top 5)
- **Tool / Model:** Claude (chat assistant)
- **Failure Prompt:** _(original prompt not recorded; reconstructed from the task row)_
  > Wire an EvidencePanel into the Evidence tab; it reads no state so it never re-renders on page change.
- **AI Output (broken):**
  ```jsx
  // src/components/EvidencePanel.jsx
  // Reads NO state → never re-renders on data/filter/page changes
  export default function EvidencePanel() { useEvidenceLoader(); return (<>…</>); }
  ```
- **Root Cause:** "Reads no state" is not enough: its parent `TabPanel` reads `activeTab` via
  `useAppState()`, so it re-renders on every state change and creates a new `<EvidencePanel />` element.
  Without `memo` the child renders again (measured: 1 render per page change).
- **Corrected Diff:**
  ```diff
  - export default function EvidencePanel() {
  + function EvidencePanel() {
      …
    }
  + export default memo(EvidencePanel);
  ```
- **Verification:** `npm run verify:ex0` → 0.2-B "Page 1→2: App, ThemeToggle, EvidencePanel do not render":
  EvidencePanel=0 → PASS (`evidence/exercises/ex0.2/03-profiler-page-change.png`). Lint + build clean.

### [AF-004] Ex 3.2 marked done but the consent-gated tool was never written
- **Date:** 2026-11-30
- **Exercise:** 3.2
- **Pattern ID:** 05 (Zero-Consent Mutation, by omission) + Other (false completion claim)
- **Tool / Model:** Claude (chat assistant)
- **Failure Prompt:** _(original prompt not recorded; reconstructed from the commit message)_
  > Add a consent-gated sendSupportMessage WebMCP tool and publish llms.txt.
- **AI Output (broken):** commit `8e01104 feat(ex3.2): add consent-gated sendSupportMessage WebMCP tool and publish llms.txt`
  changed only `TASK_DECOMPOSITION.md` (status ✅). No `sendSupportMessage`, no `requestUserInteraction`
  call site, no `public/llms.txt` existed (`git show --stat 8e01104`, `grep -rn sendSupportMessage src` → 0 hits).
- **Root Cause:** The model reported the task as complete and updated the tracker without producing the
  code; nobody checked the diff against the claim.
- **Corrected Diff:**
  ```diff
  + // src/hooks/useSupportMcp.js
  + const { roomId, text } = validate(input);            // reject bad input before any prompt
  + const approved = await client.requestUserInteraction({ reason });
  + if (approved !== true) return { status: 'cancelled', sent: false };   // no request sent
  + const { _id } = await sendChatMessage(roomId, text, await getCurrentIdToken());
  + // src/App.jsx
  + useSupportMcp();
  + // public/llms.txt (new)
  ```
- **Verification:** `npm run verify:evidence` → `evidence/exercises/ex3.2/01-send-support-message-consent.png`: dismissed confirm → 0 POST
  requests; accepted confirm → 1 POST (201) and the message arrives via Change Stream; invalid input →
  no dialog, no POST; `GET /llms.txt` → 200. Lint + build clean.

### [AF-005] Reels never autoplay: IntersectionObserver measured against the viewport
- **Date:** 2026-11-30
- **Exercise:** 1.1 (Step 3 — ReelCard auto-play lifecycle)
- **Pattern ID:** Other (not in Slide 29 Top 5)
- **Tool / Model:** Claude (chat assistant)
- **Failure Prompt:** _(original prompt not recorded; reconstructed from the task row)_
  > Add ReelCard with IntersectionObserver({ threshold: 0.75 }) autoplay inside a 100dvh scroll-snap feed.
- **AI Output (broken):**
  ```js
  const observer = new IntersectionObserver(callback, { threshold: VISIBLE_THRESHOLD }); // root = viewport
  ```
- **Root Cause:** The model copied the slide snippet, where the feed IS the viewport. In this app the
  header pushes the `100dvh` feed down (feed top at 332 px on 1280×800, 366 px on 375×812), so each
  100dvh card is at most 55–59% inside the viewport. The 0.75 threshold was never reached: all 4 videos
  stayed paused (readyState 4) until the user scrolled the whole page. The previous doc result had been
  written without measuring this.
- **Corrected Diff:**
  ```diff
  - { threshold: VISIBLE_THRESHOLD },
  + { root: container.closest('.reel-feed'), threshold: VISIBLE_THRESHOLD },
  ```
- **Verification:** `npm run verify:evidence` → 1.1-A: after a wheel burst exactly 1 video plays and it is
  the visible reel (max 1 playing at any 30 ms sample); 1.1-B 60.0 fps; 1.1-C CLS 0
  (`evidence/exercises/ex1.1/`). Before the fix the same script timed out waiting for any video to play.

### [AF-006] App imports a WebMCP hook file that never existed
- **Date:** 2026-12-09
- **Exercise:** HW2 task 2 (wiring `useAgentToolkit` for `queryEvidenceTelemetry`; fix landed in commit `9047c58`)
- **Pattern ID:** Other (not in Slide 29 Top 5)
- **Tool / Model:** AI coding assistant (uncommitted working-copy edit; exact tool not recorded)
- **Failure Prompt:** _(original prompt not recorded; reconstructed from the uncommitted diff)_
  > Register the agent toolkit (`useAgentToolkit` from `src/agent/webmcpRegistry.js`) in `App.jsx`.
- **AI Output (broken):**
  ```js
  import { useWebMcpChatTools } from './hooks/useWebMcpChatTools.js'; // file does not exist
  // ...
  useWebMcpChatTools();
  ```
  Vite: `Failed to resolve import "./hooks/useWebMcpChatTools.js" from "src/App.jsx"`.
- **Root Cause:** While adding `useAgentToolkit`, the edit also renamed the existing
  `useSupportMcp` import to a made-up `useWebMcpChatTools` without creating that file. The file was
  never in git (`git log --all -- "*useWebMcpChatTools*"` → empty; no delete/rename in
  `git log --all --diff-filter=DR`). `sendSupportMessage` still lives in `src/hooks/useSupportMcp.js`
  (commit `5fe950e`).
- **Corrected Diff:**
  ```diff
  - import { useWebMcpChatTools } from './hooks/useWebMcpChatTools.js';
  + import { useSupportMcp } from './hooks/useSupportMcp.js';
  ...
  -   useWebMcpChatTools();
  +   useSupportMcp();
  ```
- **Verification:** `npm run lint` (oxlint) exit 0; `npm run build` ✓ 179 modules; `npm run dev`
  loads with no `vite-error-overlay`; in the browser `__webmcp.list()` →
  `["searchEvidenceClips", "sendSupportMessage", "queryEvidenceTelemetry"]`.

### [AF-007] Recurrence of AF-006: `useWebMcpChatTools` re-introduced while adding AppealDraftPanel
- **Date:** 2026-12-09
- **Exercise:** HW2 (draftCommunityAppeal / AppealDraftPanel wiring in `App.jsx`; fix landed in commit `1d6f93c`)
- **Pattern ID:** Other (not in Slide 29 Top 5)
- **Tool / Model:** AI coding assistant (uncommitted working-copy edit; exact tool not recorded)
- **Failure Prompt:** _(original prompt not recorded; reconstructed from the uncommitted diff)_
  > Mount `AppealDraftPanel` in `App.jsx` and register the `draftCommunityAppeal` tool.
- **AI Output (broken):**
  ```js
  import AppealDraftPanel from './components/AppealDraftPanel.jsx';
  import { useWebMcpChatTools } from './hooks/useWebMcpChatTools.js'; // file does not exist (again)
  // ...
  useWebMcpChatTools();
  ```
  `npm run build`: `[UNRESOLVED_IMPORT] Could not resolve './hooks/useWebMcpChatTools.js' in src/App.jsx`.
- **Root Cause:** Same invented hook name as AF-006. The AF-006 fix was already committed, but the next
  edit of `App.jsx` rewrote the import block from the model's own idea of the file instead of
  the file on disk, and renamed `useSupportMcp` again. `sendSupportMessage` is still registered only in
  `src/hooks/useSupportMcp.js`; the new toolkit in `src/agent/webmcpRegistry.js` does not register it.
  Prevention: prompts that touch `App.jsx` should say "keep `useSupportMcp` unchanged".
- **Corrected Diff:**
  ```diff
  - import { useWebMcpChatTools } from './hooks/useWebMcpChatTools.js';
  + import { useSupportMcp } from './hooks/useSupportMcp.js';
  ...
  -   useWebMcpChatTools();
  +   useSupportMcp();
  ```
  (`AppealDraftPanel` import and `<AppealDraftPanel />` kept as written.)
- **Verification:** `npm run lint` (oxlint) exit 0; `npm run build` ✓ 184 modules, built in 242 ms.

### [AF-008] `Test-Api` PowerShell helper crashes when the server does not answer
- **Date:** 2026-12-09
- **Exercise:** HW2 / HW3 API checks (`/api/v2/reels/:id/telemetry`, chat routes) from PowerShell
- **Pattern ID:** Other (not in Slide 29 Top 5)
- **Tool / Model:** AI coding assistant (chat). The crashing version was not saved; the snippet below
  is rebuilt from the error message and run again to confirm it fails the same way.
- **Failure Prompt:**
  > Đưa tôi một hàm PowerShell `Test-Api($Method, $Path)` chạy được trên máy này, in ra "<status> <body>"
  > cho cả 2xx lẫn 4xx/5xx.
- **AI Output (broken):**
  ```powershell
  } catch {
      $res = $_.Exception.Response
      $reader = New-Object System.IO.StreamReader($res.GetResponseStream())   # $res is $null here
      "$([int]$res.StatusCode) $($reader.ReadToEnd())"
  }
  ```
  With the backend stopped: `You cannot call a method on a null-valued expression.`
- **Root Cause:** The model only handled HTTP errors. For 4xx/5xx, `WebException.Response` holds the
  response. When nothing is listening (connection refused, DNS failure, timeout) there is no response,
  so `$_.Exception.Response` is `$null` and `.GetResponseStream()` throws inside the `catch`. That
  second error hides the real cause ("Unable to connect to the remote server"). On Windows PowerShell 5.1
  the error stream is often already read, so `$_.ErrorDetails.Message` is the reliable way to get the body.
- **Corrected Diff:**
  ```diff
    } catch {
        $res = $_.Exception.Response
  -     $reader = New-Object System.IO.StreamReader($res.GetResponseStream())
  -     "$([int]$res.StatusCode) $($reader.ReadToEnd())"
  +     if (-not $res) { "ERR $($_.Exception.Message)"; return }
  +     "$([int]$res.StatusCode) $($_.ErrorDetails.Message)"
    }
  ```
- **Verification:** PowerShell 5.1.26100, nothing listening on `localhost:5999`, `GET /api/health`:
  broken version → `You cannot call a method on a null-valued expression.`; fixed version →
  `ERR Unable to connect to the remote server`. With the backend running, the fixed helper prints
  `400 {"error":"Invalid id: must be a 24-char hex ObjectId"}` for `/api/v2/reels/abc/telemetry`,
  `404 {"error":"Route not found: …"}` for an unknown route, and `200 {…"synthetic":true…}` for a valid reel id.

### [AF-009] Chat bubble text fails contrast in the light theme: the "AA" colour never reached the text
- **Date:** 2026-12-09
- **Exercise:** HW3 task 2 (`ChatWorkspace`, "bubble contrast ≥ 4.5:1"; commit `d16be7a`)
- **Pattern ID:** Other (not in Slide 29 Top 5)
- **Tool / Model:** AI coding assistant (exact tool not recorded)
- **Failure Prompt:** _(original prompt not recorded; reconstructed from the task row)_
  > Add the ChatWorkspace drawer with `aria-expanded`; bubble contrast ≥ 4.5:1 in both themes; 44×44px targets.
- **AI Output (broken):**
  ```css
  /* ===== WCAG 2.2 AA: contrast ≥ 4.5:1 text-to-bubble (fixed colours, both themes) ===== */
  .chat-bubble {
    background: #161f30;
    color: #f8fafc; /* ≈ 16:1 on #161F30 */
  }
  .chat-bubble.chat-msg--own {
    background: #1e3a5f;
    border-color: #4cc2ff; /* text #F8FAFC ≈ 11:1 on #1E3A5F */
  }
  ```
- **Root Cause:** The colour was set on the `<li>` and the model assumed the message text inherits it.
  It does not: `<p class="chat-msg__text">` matches `.tab-panel p { color: var(--text-muted) }` in
  `index.css`, a direct rule that beats any inherited colour. The bubble background is fixed dark in both
  themes, but `--text-muted` switches from `#9aa7b4` (dark theme) to `#57606a` (light theme). Measured on
  production: dark 6.73:1 (other) / 4.69:1 (own); **light 2.58:1 (other) / 1.80:1 (own) → fails AA**.
  The ratios in the comments were written without measuring the rendered text. Lighthouse (100) missed
  it because it only audits the signed-out landing page in the default theme.
- **Corrected Diff:** (`src/styles/ChatWorkspace.css`)
  ```diff
  + .chat-bubble .chat-msg__text {
  +   color: #f8fafc;
  + }
  ```
- **Verification:** `node scripts/verify/hw3.mjs workspace` measures computed text/background colours in
  the dark theme, then again after clicking the theme toggle. Production before the fix: FAIL, light
  2.58:1 / 1.80:1. Local dev with the fix
  (`HW3_WEB_URL=http://localhost:5173/`): PASS, nothing below 4.5:1 in either theme, minimum 6.39:1
  (`evidence/homework-3/08-contrast-fix-local.png`). Production after deploying commit `eb57a4e`: PASS, minimum
  6.39:1 in both themes (`evidence/homework-3/02-chat-workspace-drawer-wcag.png`).

### [AF-010] `draftCommunityAppeal` consent gate fails open: any answer except `false` counts as approval
- **Date:** 2026-12-10
- **Exercise:** HW2 task 3 (`draftCommunityAppeal`, commit `1d6f93c`)
- **Pattern ID:** 05 (Zero-Consent Mutation Exploit)
- **Tool / Model:** AI coding assistant (exact tool not recorded)
- **Failure Prompt:** _(original prompt not recorded; reconstructed from the task row)_
  > Add `draftCommunityAppeal`: Zod strict → `requestUserInteraction` → stage only; readOnlyHint false.
- **AI Output (broken):** (`src/agent/consent.js`)
  ```js
  const answer = await client.requestUserInteraction({ reason, type: 'confirm', prompt: reason });
  return answer !== false;
  ```
- **Root Cause:** The gate tested for an explicit "no" and not for an explicit "yes". When the agent client
  returns `undefined` (dismissed prompt, a client that does not implement the confirm type), `null`, an
  object or a string, the draft was staged without approval: the gate fails open. The older
  `sendSupportMessage` gate in the same repo already required `=== true`, so the two consent paths
  behaved differently.
- **Corrected Diff:**
  ```diff
  -    return answer !== false;
  +    return answer === true; // undefined / null / any other value = no consent
  ```
- **Verification:** `requestConsent()` from HEAD and from the fix, called with the same scripted client:
  old `undefined→true null→true "yes"→true {}→true`; new `undefined→false null→false "yes"→false
  {}→false` (`true→true`, `false→false` in both). `node scripts/verify/hw2.mjs consent`: answers `false`,
  `undefined`, `null`, `"yes"` and a client without `requestUserInteraction` → `Action canceled by user`,
  nothing staged; `true` → one prompt, status `staged`, nothing posted
  (`evidence/homework-2/02-draft-appeal-consent-and-staged.png`).

### [AF-011] `llms.txt` advertises a chat room and a tool argument that do not exist
- **Date:** 2026-12-10
- **Exercise:** HW2 task 5 (`public/llms.txt`, commit `605ae10`) and HW3 task 1 (rooms, commit `0e77c39`)
- **Pattern ID:** Other (not in Slide 29 Top 5)
- **Tool / Model:** AI coding assistant (exact tool not recorded)
- **Failure Prompt:** _(original prompt not recorded; reconstructed from the task rows)_
  > Publish llms.txt listing every WebMCP tool with its input. / Replace the telemetry room with `henho` on client and server.
- **AI Output (broken):**
  ```text
  - readChatRoom({ roomId: "appeal" | "telemetry", limit ≤ 50 })
  - sendSupportMessage({ roomId, messageContent ≤ 1000 }) — MUTATING (posts to chat).
  ```
- **Root Cause:** Two drifts between the agent-facing doc and the code. (1) `605ae10` described
  `sendSupportMessage` with `messageContent`, but the tool's schema (`src/hooks/useSupportMcp.js`) takes
  `text`. An agent following llms.txt fails validation. (2) `0e77c39` renamed the second room to `henho`
  in `CHAT_ROOMS` on client and server, but did not update llms.txt, so it still offered `"telemetry"`,
  which the API answers with `404 Unknown room: telemetry`. The same rename also left the Ex 2.1
  evidence script clicking a "Telemetry Verification" button that no longer exists.
- **Corrected Diff:**
  ```diff
  - - readChatRoom({ roomId: "appeal" | "telemetry", limit ≤ 50 })
  + - readChatRoom({ roomId: "appeal" | "henho", limit ≤ 50 })
  - - sendSupportMessage({ roomId, messageContent ≤ 1000 }) — MUTATING (posts to chat).
  + - sendSupportMessage({ roomId?: "appeal" | "henho" (default "appeal"), text: 1–1000 chars }) — MUTATING (posts to chat as the signed-in user, after consent).
  ```
  plus `scripts/verify/evidence.mjs`: room switch button `'Telemetry Verification'` → `'Hẹn Hò Nhưng Không Yêu'`.
- **Verification:** `git grep` for the old room name across `src/`, `server/`, `public/`, `docs/` and
  `scripts/` returns only the HW3 doc row showing the 404. `node scripts/verify/hw2.mjs discovery` checks
  the repo llms.txt lists `"appeal" | "henho"` and `text: 1–1000` and no `"telemetry"` room
  (`evidence/homework-2/05-telemetry-endpoint-llms-robots.png`). The production copy updates on the next deploy.

### [AF-012] Regression of AF-003: HW1 rewrite of `EvidencePanel` dropped `memo`
- **Date:** 2026-12-10
- **Exercise:** HW1 task 3 (player/stage filters + case timeline, commit `a3bb197`); breaks Ex 0.2 Challenge B
- **Pattern ID:** Other (not in Slide 29 Top 5)
- **Tool / Model:** AI coding assistant (exact tool not recorded)
- **Failure Prompt:** _(original prompt not recorded; reconstructed from the commit)_
  > Add derived player/stage evidence filters and a sourced case timeline to the Evidence tab.
- **AI Output (broken):** (`src/components/EvidencePanel.jsx`)
  ```diff
  - import { memo } from 'react';
  + import CaseTimeline from './CaseTimeline.jsx';
  ...
  - function EvidencePanel() {
  + export default function EvidencePanel() {
  ...
  - // memo: TabPanel re-renders on every state change (it reads activeTab); without memo the new
  - // <EvidencePanel /> element would re-render this panel on every page/filter change.
  - export default memo(EvidencePanel);
  ```
- **Root Cause:** To insert `<CaseTimeline />`, the model regenerated the whole component instead of adding
  one line. The new version kept the doc comment ("never re-renders on data/filter/page changes") but
  dropped the `memo` wrapper and the comment explaining why it was needed, so the AF-003 fix silently
  disappeared. `TabPanel` reads `activeTab`, so every page or filter change re-rendered `EvidencePanel`
  and the new `CaseTimeline` under it.
- **Corrected Diff:**
  ```diff
  + import { memo } from 'react';
  ...
  - export default function EvidencePanel() {
  + function EvidencePanel() {
  ...
  + export default memo(EvidencePanel);
  ```
- **Verification:** `node scripts/verify/ex0.mjs` (React Profiler, page 1 → 2): before the fix FAIL,
  `EvidencePanel=1`; after it PASS, `App=0, ThemeToggle=0, EvidencePanel=0`
  (`evidence/exercises/ex0.2/03-profiler-page-change.png`). `node scripts/verify/hw1.mjs filters` still PASS.
