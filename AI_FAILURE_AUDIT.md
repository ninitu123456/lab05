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
  (`evidence/ex0.1-profiler-same-tab.png`). Lint + build clean.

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
  EvidencePanel=0 → PASS (`evidence/ex0.2-profiler-page.png`). Lint + build clean.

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
- **Verification:** `npm run verify:evidence` → `evidence/ex3.2-consent.png`: dismissed confirm → 0 POST
  requests; accepted confirm → 1 POST (201) and the message arrives via Change Stream; invalid input →
  no dialog, no POST; `GET /llms.txt` → 200. Lint + build clean.
