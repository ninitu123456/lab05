# Exercise 1.1 — 60fps Vertical Reels & IntersectionObserver Verification

**Build:** `npm run dev` (React 19.3, Vite 8) · Data: `GET /api/v2/reels` (4 reels seeded from `public/data/reels.json`, H.264 540×960)
**Re-run:** `npm run verify:evidence` ([`scripts/verify/evidence.mjs`](../../scripts/verify/evidence.mjs)) — real app in headless Microsoft Edge (H.264) via Playwright 1.65.1. Last run: 2026-11-30, all checks PASS.

## Contract checklist (Slide 24)
| Requirement | Implementation | Result |
|-------------|----------------|--------|
| `100dvh` viewport container | `.reel-feed`, `.reel-card { block-size: 100dvh }` | ✅ |
| `scroll-snap-type: y mandatory` | `.reel-feed` + `scroll-snap-stop: always` | ✅ |
| `object-fit: cover`, 100%/100% | `.reel-card__video` absolutely positioned | ✅ |
| `IntersectionObserver({ root: feed, threshold: 0.75 })` | `ReelCard.jsx` (root fixed, AF-005) | ✅ |
| `video.play().catch()` + muted fallback | `ReelCard.jsx` | ✅ |
| Pause offscreen | `video.pause()` when `!isIntersecting` | ✅ |
| `observer.disconnect()` teardown | effect cleanup | ✅ |
| `aria-pressed` playback toggle | "Toggle reel playback" button | ✅ |
| GPU ticker via `translate3d` | `@keyframes marquee` in `ticker.css` | ✅ |
| `prefers-reduced-motion` stops ticker | `animation: none; transform: none` | ✅ |
| No dead deps (`react-ticker`, MUI v4) | not in `package.json` / lockfile (runtime deps: react, react-dom, firebase, pusher-js) | ✅ |

> **Fixed (AF-005):** the observer used the viewport as root. The header pushes the 100dvh feed down, so a card
> was at most 55–59% inside the viewport and **no reel ever autoplayed**. Root is now the `.reel-feed` scroller.

## A. Rapid scroll — exactly one playing video
Mouse-wheel burst (8 wheels, 60 ms apart) over the feed, 30 ms sampler during the burst.

| Check | Measured | Result |
|-------|----------|--------|
| Video states after the burst | `paused, paused, paused, PLAYING` (the PLAYING one is the fully visible reel) | ✅ PASS |
| Max videos playing at the same time | 1 | ✅ PASS |
![Rapid scroll](../../evidence/exercises/ex1.1/01-rapid-scroll-single-playback.png)

## B. Frame rate
rAF frame-time sampling + `PerformanceObserver('longtask')` (the DevTools Performance panel cannot be automated)
while smooth-scrolling 0→3→0: **60.0 fps average, p95 16.9 ms, 0/324 frames > 25 ms, 0 long tasks** → ✅ PASS.

![Performance](../../evidence/exercises/ex1.1/02-performance-fps.png)

## C. Cumulative Layout Shift
`PerformanceObserver({ type: 'layout-shift', buffered: true })` at 412×823 (Lighthouse mobile size; Lighthouse
itself is not run): **CLS = 0.0000 after load and after scrolling all reels, 0 shift entries** → ✅ PASS.

![Lighthouse CLS](../../evidence/exercises/ex1.1/03-layout-shift-cls.png)

## D. Teardown
Switching Reels → Evidence: `document.querySelectorAll('video').length === 0` (measured 0, shown in the rapid-scroll report) → ✅ PASS.