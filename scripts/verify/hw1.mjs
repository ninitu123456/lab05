// Homework 1 — Telemetry reels, idempotent appeal signatures, derived filters, sourced case timeline.
//
//   node scripts/verify/hw1.mjs [hud] [sign] [filters] [timeline]      (also run by npm run verify:evidence)
//
// Runs on the LOCAL stack (backend + Vite dev are started if not already up) so signing writes only to the
// local database. A new "Continue as guest" user is created per run, so the first signature is always new.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ROOT, SERVER_DIR, serverEnv, sleep, json, table, pre, code, img, ok,
  createReporter, launchBrowser, ensureLocalServers, signInAsGuest, LOCAL_WEB, LOCAL_API,
} from './lib/kit.mjs';

let browser;
let browserLabel = 'unknown';
const R = createReporter({
  scriptName: 'scripts/verify/hw1.mjs',
  meta: () => [['Browser', browserLabel], ['App', `${LOCAL_WEB} (Vite dev) → API ${LOCAL_API}`]],
});
const { record } = R;
const shootReport = (file, spec) => R.shootReport(browser, file, spec);
const scenario = (file, id, label, fn) => R.scenario(browser, file, id, label, fn);

const api = async (p, init) => {
  const res = await fetch(`${LOCAL_API}${p}`, init);
  return { status: res.status, body: await res.json().catch(() => null) };
};

// The SAME pure functions the UI imports (no copy of the thresholds in this script)
const { badgeFor } = await import(pathToFileURL(path.join(ROOT, 'src/utils/telemetry.js')).href);
const { filterEvidence } = await import(pathToFileURL(path.join(ROOT, 'src/utils/evidence.js')).href);

// MongoDB through the server's own mongoose (indexes + signature documents)
const mongoose = createRequire(path.join(SERVER_DIR, 'package.json'))('mongoose');
async function withDb(fn) {
  const conn = await mongoose.createConnection(serverEnv.MONGODB_URI, { serverSelectionTimeoutMS: 5000 }).asPromise();
  try { return await fn(conn.db); } finally { await conn.close(); }
}

async function openApp(viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await page.goto(LOCAL_WEB, { waitUntil: 'load' });
  await page.locator('[role="tablist"]').waitFor();
  return { context, page };
}

// ===========================================================================
// 1. RecoilTelemetryHud — NOMINAL ≥ 59.4, MARGINAL ≥ 55, DESYNC < 55
// ===========================================================================
async function hud() {
  await scenario('hw1-hud-badges.png', 'HW1-1', 'HW1 — RecoilTelemetryHud badges', async () => {
    const { context, page } = await openApp({ width: 1100, height: 900 });
    try {
      await page.locator('.reel-card').first().waitFor({ timeout: 20_000 });
      const cards = page.locator('.reel-card');
      const n = await cards.count();
      const rows = [];
      const shots = [];
      for (let i = 0; i < n; i += 1) {
        const card = cards.nth(i);
        await card.scrollIntoViewIfNeeded();
        const hudEl = card.locator('.hud-overlay-canvas');
        const data = await hudEl.evaluate((el) => ({
          badge: el.querySelector('.hud__badge')?.textContent.trim(),
          fps: Number(el.querySelector('.hud__metrics dd')?.textContent),
          note: el.querySelector('.hud__note')?.textContent.trim(),
          aria: el.getAttribute('aria-label'),
          cls: el.className,
        }));
        const title = await card.getAttribute('aria-label');
        rows.push({ title, ...data, expected: badgeFor(data.fps) });
        shots.push([await hudEl.screenshot(), `${title}: ${data.badge} @ ${data.fps} fps`]);
      }
      const boundaries = [60, 59.4, 59.39, 57.2, 55, 54.99, 54.1].map((fps) => [fps, badgeFor(fps)]);
      const expectedBoundaries = { 60: 'NOMINAL', 59.4: 'NOMINAL', 59.39: 'MARGINAL', 57.2: 'MARGINAL', 55: 'MARGINAL', 54.99: 'DESYNC', 54.1: 'DESYNC' };
      const boundaryOk = boundaries.every(([f, b]) => expectedBoundaries[f] === b);
      const rendersOk = rows.every((r) => r.badge === r.expected);
      const states = new Set(rows.map((r) => r.badge));
      const allThree = ['NOMINAL', 'MARGINAL', 'DESYNC'].every((s) => states.has(s));
      const synthetic = rows.every((r) => /synthetic/i.test(r.note ?? '') && /synthetic/i.test(r.aria ?? ''));
      const pass = boundaryOk && rendersOk && allThree && synthetic;
      record('HW1-1', 'HUD shows NOMINAL / MARGINAL / DESYNC by the 59.4 / 55 thresholds; labelled synthetic', pass,
        rows.map((r) => `${r.fps}→${r.badge}`).join(', '));
      await shootReport('hw1-hud-badges.png', {
        title: 'Homework 1 — RecoilTelemetryHud: three badge states',
        subtitle: 'Badges read from the rendered reels; thresholds checked by calling src/utils/telemetry.js badgeFor() directly',
        sections: [
          {
            heading: 'Rendered HUD per reel',
            html: table(['Reel', 'fps', 'Badge shown', 'badgeFor(fps)', 'Match', 'Synthetic label'], rows.map((r) => [
              r.title, String(r.fps), `<b>${r.badge}</b>`, r.expected, ok(r.badge === r.expected), r.note,
            ])),
          },
          { heading: 'HUD overlays (cropped from each reel)', html: shots.map(([b, c]) => img(b, c)).join('') },
          {
            heading: 'Threshold boundaries — badgeFor()',
            html: table(['fps', 'Result', 'Expected'], boundaries.map(([f, b]) => [String(f), b, `${expectedBoundaries[f]} ${ok(expectedBoundaries[f] === b)}`])),
          },
        ],
        verdicts: [
          { text: `All three states on screen: ${[...states].join(', ')}`, pass: allThree },
          { text: 'Every badge matches badgeFor(fps)', pass: rendersOk },
          { text: 'Boundaries: 59.4 → NOMINAL, 59.39 → MARGINAL, 55 → MARGINAL, 54.99 → DESYNC', pass: boundaryOk },
          { text: 'Every HUD says "synthetic demo data" (visible note + aria-label)', pass: synthetic },
        ],
      });
    } finally {
      await context.close();
    }
  });
}

// ===========================================================================
// 2. Sign appeal: 201 then 409, counter unchanged, unique index in MongoDB
// ===========================================================================
async function sign() {
  await scenario('hw1-sign-appeal.png', 'HW1-2', 'HW1 — idempotent appeal signature', async () => {
    const { context, page } = await openApp();
    try {
      const who = await signInAsGuest(page);
      const card = page.locator('.reel-card').first();
      await card.waitFor({ timeout: 20_000 });
      const reelTitle = await card.getAttribute('aria-label');
      const reels = (await api('/api/v2/reels')).body;
      const reel = reels.find((r) => r.title === reelTitle);
      const before = reel.endorsements;

      const firstResp = page.waitForResponse((r) => r.url().includes(`/reels/${reel._id}/signatures`) && r.request().method() === 'POST');
      await card.getByRole('button', { name: 'Sign the appeal for this reel' }).click();
      const r1 = await firstResp;
      const body1 = await r1.json();
      await card.getByRole('button', { name: 'Appeal signed' }).waitFor({ timeout: 10_000 });
      const afterFirst = (await api('/api/v2/reels')).body.find((r) => r._id === reel._id).endorsements;
      const shotSigned = await card.locator('.reel-card__actions').screenshot();

      // Same guest (Firebase persistence), fresh page state → the button allows a second attempt
      await page.reload({ waitUntil: 'load' });
      await page.locator('.auth-bar__user').waitFor({ timeout: 30_000 });
      const card2 = page.locator('.reel-card').first();
      const secondResp = page.waitForResponse((r) => r.url().includes(`/reels/${reel._id}/signatures`) && r.request().method() === 'POST');
      await card2.getByRole('button', { name: 'Sign the appeal for this reel' }).click();
      const r2 = await secondResp;
      const body2 = await r2.json();
      await card2.getByRole('button', { name: 'Appeal signed' }).waitFor({ timeout: 10_000 });
      const afterSecond = (await api('/api/v2/reels')).body.find((r) => r._id === reel._id).endorsements;
      const errorShown = await card2.locator('[role="alert"]').count();
      const shotAgain = await card2.locator('.reel-card__actions').screenshot();

      const db = await withDb(async (d) => {
        const idx = (await d.collection('appealsignatures').indexes()).find((i) => i.key.reelId === 1 && i.key.voterHash === 1);
        const docs = await d.collection('appealsignatures').countDocuments({ reelId: new mongoose.Types.ObjectId(reel._id) });
        return { idx, docs };
      });

      const pass = r1.status() === 201 && afterFirst === before + 1 && r2.status() === 409 && afterSecond === afterFirst
        && body2.endorsements === afterFirst && errorShown === 0 && db.idx?.unique === true;
      record('HW1-2', '201 → +1, second sign 409 with counter unchanged; unique {reelId, voterHash}', pass,
        `before=${before}, 1st=${r1.status()} → ${afterFirst}, 2nd=${r2.status()} → ${afterSecond}, unique index=${db.idx?.unique}`);
      await shootReport('hw1-sign-appeal.png', {
        title: 'Homework 1 — Sign appeal: 201, then 409 with the counter unchanged',
        subtitle: 'Real clicks on SignAppealButton; responses captured with page.waitForResponse; counters read from GET /api/v2/reels',
        steps: [
          `"Continue as guest" (${who}). Reel: "${reelTitle}" (${code(reel._id)}), endorsements before = ${before}.`,
          'Click "Sign the appeal" → POST /api/v2/reels/:id/signatures (transaction: insert AppealSignature + $inc).',
          'Reload the page (same guest), click again → MongoDB unique index rejects the duplicate → 409.',
        ],
        sections: [
          {
            heading: 'Responses and counter',
            html: table(['Attempt', 'HTTP', 'Body', 'endorsements after (GET /api/v2/reels)'], [
              ['1st sign', `<b>${r1.status()}</b>`, code(JSON.stringify({ _id: body1._id, endorsements: body1.endorsements })), `${afterFirst} (before ${before})`],
              ['2nd sign (same guest)', `<b>${r2.status()}</b>`, code(JSON.stringify(body2)), String(afterSecond)],
            ]),
          },
          {
            heading: 'MongoDB (local) — appealsignatures',
            html: pre(`index: ${json(db.idx)}\nsignatures stored for this reel: ${db.docs}`),
          },
          {
            heading: 'Button after each attempt',
            html: `<div class="row">${img(shotSigned, 'After 1st click: "Appeal signed" (aria-pressed=true)')}${img(shotAgain, `After 2nd click: still "Appeal signed", error alerts: ${errorShown}`)}</div>`,
          },
        ],
        verdicts: [
          { text: `1st sign → ${r1.status()} and counter ${before} → ${afterFirst}`, pass: r1.status() === 201 && afterFirst === before + 1 },
          { text: `2nd sign → ${r2.status()}, counter stays ${afterSecond}, body reports ${body2.endorsements}`, pass: r2.status() === 409 && afterSecond === afterFirst && body2.endorsements === afterFirst },
          { text: 'UI treats 409 as "already signed" (no error alert)', pass: errorShown === 0 },
          { text: `Unique index { reelId: 1, voterHash: 1 }: unique=${db.idx?.unique}`, pass: db.idx?.unique === true },
        ],
        notes: ['voterHash = SHA-256(salt + uid), so the raw Firebase uid is never stored.'],
      });
    } finally {
      await context.close();
    }
  });
}

// ===========================================================================
// 3. Player / stage filters derived during render + AbortController on tab leave
// ===========================================================================
async function filters() {
  await scenario('hw1-filters.png', 'HW1-3', 'HW1 — player/stage filters', async () => {
    const data = JSON.parse(readFileSync(path.join(ROOT, 'public/data/evidence.json'), 'utf8'));
    const { context, page } = await openApp();
    try {
      // AbortController: slow the reels request, leave the tab before it answers → request aborted
      const aborted = [];
      page.on('requestfailed', (r) => { if (/\/api\/v2\/reels/.test(r.url())) aborted.push(r.failure()?.errorText); });
      await page.route('**/api/v2/reels', async (route) => { await sleep(1500); await route.continue().catch(() => {}); });
      await page.reload({ waitUntil: 'load' });
      await page.locator('[role="tablist"]').waitFor();
      await page.click('#tab-evidence');
      await sleep(2000);
      await page.unroute('**/api/v2/reels');

      await page.locator('.evidence-card').first().waitFor({ timeout: 15_000 });
      const selects = page.locator('.filter-bar__selects select');
      await selects.nth(2).selectOption('12');
      const combos = [['', ''], ['Himass', ''], ['TanVuu', 'Semifinals'], ['Himass', 'Finals']];
      const rows = [];
      let shot;
      for (const [player, stage] of combos) {
        await selects.nth(0).selectOption(player);
        await selects.nth(1).selectOption(stage);
        await sleep(200);
        const shown = (await page.locator('.evidence-card__title').allInnerTexts()).sort();
        const expected = filterEvidence(data, { tag: '', player, stage }).map((e) => e.title).sort();
        // Page size 12: the first page shows min(12, matches) cards, all of them from the expected set
        const same = shown.length === Math.min(12, expected.length) && shown.every((t) => expected.includes(t));
        rows.push({ player: player || 'All', stage: stage || 'All', shown: shown.length, expected: expected.length, same });
        if (player === 'TanVuu') shot = await page.locator('.evidence-panel, .tab-panel').first().screenshot();
      }
      const gridSrc = readFileSync(path.join(ROOT, 'src/components/EvidenceGrid.jsx'), 'utf8');
      // a call or an import, not the word inside a comment
      const noEffect = !/\buseEffect\s*\(|import\s*\{[^}]*\buseEffect\b/.test(gridSrc);
      const options = await page.evaluate(() => [...document.querySelectorAll('.filter-bar__selects select')].slice(0, 2)
        .map((s) => [...s.options].map((o) => o.value || 'All').join(' | ')));
      const pass = rows.every((r) => r.same) && noEffect && aborted.length > 0;
      record('HW1-3', 'Filters match the data; filtering derived in render (no effect); request aborted on tab leave', pass,
        rows.map((r) => `${r.player}/${r.stage}=${r.shown}`).join(', ') + `; aborted=${aborted.join(',') || 'none'}`);
      await shootReport('hw1-filters.png', {
        title: 'Homework 1 — Player / stage filters (derived during render)',
        subtitle: 'Cards on screen compared with filterEvidence() over public/data/evidence.json; page size 12',
        sections: [
          {
            heading: 'Filter combinations',
            html: table(['Player', 'Stage', 'Cards on page 1', 'Matches in data', 'Right cards (page size 12)'], rows.map((r) => [
              r.player, r.stage, String(r.shown), String(r.expected), ok(r.same),
            ])),
          },
          { heading: 'Options are derived from the data', html: pre(`Player: ${options[0]}\nStage:  ${options[1]}`) },
          { heading: 'Evidence tab: Player = TanVuu, Stage = Semifinals', html: img(shot, 'Filtered grid') },
          {
            heading: 'Derived state, no secondary effect',
            html: `<p>${code('src/components/EvidenceGrid.jsx')} ${noEffect ? 'neither imports nor calls' : 'imports or calls'} ${code('useEffect')}: filtering and pagination are ${code('useMemo')} values computed during render.</p>`,
          },
          {
            heading: 'AbortController on tab leave',
            html: `<p>GET ${code('/api/v2/reels')} delayed 1.5 s, user switches to Evidence before it answers → requestfailed: ${code(aborted.join(', ') || 'none')}</p>`,
          },
        ],
        verdicts: [
          { text: 'Every combination shows exactly the expected cards', pass: rows.every((r) => r.same) },
          { text: 'EvidenceGrid has no useEffect (filtering derived in render)', pass: noEffect },
          { text: `Reels request aborted when leaving the tab (${aborted.join(', ') || 'none'})`, pass: aborted.length > 0 },
        ],
      });
    } finally {
      await context.close();
    }
  });
}

// ===========================================================================
// 4. Case timeline with sources
// ===========================================================================
async function timeline() {
  await scenario('hw1-case-timeline.png', 'HW1-4', 'HW1 — sourced case timeline', async () => {
    const { context, page } = await openApp();
    try {
      await page.click('#tab-evidence');
      const tl = page.locator('.case-timeline');
      await tl.waitFor({ timeout: 15_000 });
      const items = await tl.locator('.case-timeline__item').evaluateAll((els) => els.map((el) => ({
        date: el.querySelector('time')?.getAttribute('datetime'),
        text: el.innerText.split('\n').filter(Boolean)[1] ?? '',
        sources: [...el.querySelectorAll('a')].map((a) => ({ label: a.textContent.trim(), href: a.href, newTab: a.target === '_blank', rel: a.rel })),
      })));
      const shot = await tl.screenshot();
      const disclaimer = await page.getByText(/synthetic demo data/i).count();
      const allSourced = items.length > 0 && items.every((i) => i.sources.length > 0 && i.sources.every((s) => /^https:\/\//.test(s.href)));
      const safeLinks = items.every((i) => i.sources.every((s) => !s.newTab || /noopener|noreferrer/.test(s.rel)));
      const pass = allSourced && safeLinks && disclaimer > 0;
      record('HW1-4', 'Every timeline event has an https source; synthetic disclaimer shown', pass,
        `events=${items.length}, sources=${items.reduce((n, i) => n + i.sources.length, 0)}, disclaimer=${disclaimer > 0}`);
      await shootReport('hw1-case-timeline.png', {
        title: 'Homework 1 — Case timeline with sources',
        subtitle: 'Read from the rendered Evidence tab',
        sections: [
          { heading: 'Rendered timeline', html: img(shot, '.case-timeline') },
          {
            heading: 'Events and sources',
            html: table(['Date', 'Event', 'Sources (href)'], items.map((i) => [
              code(i.date), i.text, i.sources.map((s) => `${s.label}: ${code(s.href)}`).join('<br>'),
            ])),
          },
        ],
        verdicts: [
          { text: `${items.length} events, each with ≥ 1 https source`, pass: allSourced },
          { text: 'External links opened in a new tab carry rel="noopener"/"noreferrer"', pass: safeLinks },
          { text: 'Page states that clips and telemetry are synthetic demo data', pass: disclaimer > 0 },
        ],
      });
    } finally {
      await context.close();
    }
  });
}

// ===========================================================================
async function main() {
  const stopServers = await ensureLocalServers();
  ({ browser, label: browserLabel } = await launchBrowser());
  try {
    const steps = { hud, sign, filters, timeline };
    const picked = process.argv.slice(2).filter((a) => a in steps);
    for (const name of picked.length ? picked : Object.keys(steps)) await steps[name]();
  } finally {
    await browser.close();
    stopServers();
  }
  R.summary('HW1');
}

await main();
