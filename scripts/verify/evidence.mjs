// Exercises 1.1, 1.2, Sprint 2, 2.1, 2.2, 3.1, 3.2 verification on the REAL app.
//
//   npm run verify:evidence      (runs ex0.mjs, then this script)
//   node scripts/verify/evidence.mjs
//
// - Starts the backend (server: npm run dev) and the Vite dev server if they are not already up.
// - Signs in with "Continue as guest" (Firebase anonymous auth), never the Google popup.
// - Every PNG in evidence/ is either a capture of the running app or a report page rendered from data
//   measured in this same run (DevTools / Compass / Lighthouse / native confirm UIs cannot be captured).
// - A failing check is still captured and reported as FAIL; the process then exits with code 1.
// - Secrets from .env / server/.env, Pusher app keys in URLs and JWTs are masked in every report and log.

import { spawn, execSync } from 'node:child_process';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { chromium } from 'playwright';
import { evidencePath, evidenceRel, LOCAL_WEB_ENV } from './lib/kit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SERVER_DIR = path.join(ROOT, 'server');
const OUT_DIR = path.join(ROOT, 'evidence');
const SCRIPT_NAME = 'scripts/verify/evidence.mjs';
const WEB_PORT = 5173;
const WEB_URL = `http://localhost:${WEB_PORT}/`;

const readEnv = (p) => (existsSync(p) ? parseEnv(readFileSync(p, 'utf8')) : {});
const webEnv = readEnv(path.join(ROOT, '.env'));
const serverEnv = readEnv(path.join(SERVER_DIR, '.env'));
const API_URL = `http://localhost:${serverEnv.PORT || 5000}`;

// ---------------------------------------------------------------------------
// Secret masking: every string that reaches a report or the console goes through mask()
// ---------------------------------------------------------------------------
const SECRET_VALUES = Object.entries({ ...webEnv, ...serverEnv })
  .filter(([k, v]) => /KEY|SECRET|APP_ID|TOKEN|PROJECT_ID|AUTH_DOMAIN/.test(k) && v && v.length >= 6)
  .map(([, v]) => v)
  .sort((a, b) => b.length - a.length);
const mask = (input) => {
  let s = String(input);
  for (const v of SECRET_VALUES) s = s.split(v).join('•••');
  return s
    .replace(/\/app\/[^/?\s]+/g, '/app/•••')
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<JWT •••>')
    .replace(/mongodb(\+srv)?:\/\/[^\s'"]+/g, 'mongodb://•••');
};
const log = (...a) => console.log(mask(a.join(' ')));

const runStartedAt = new Date();
const stamp = runStartedAt.toLocaleString('sv-SE');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => mask(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const results = [];
const record = (id, label, pass, detail) => {
  results.push({ id, label, pass, detail: mask(detail) });
  log(`${pass ? 'PASS' : 'FAIL'}  ${id}  ${label}  ${detail}`);
};

// ---------------------------------------------------------------------------
// Process helpers
// ---------------------------------------------------------------------------
function runNpm(cwd, args) {
  return new Promise((resolve) => {
    const child = spawn(`npm ${args}`, { cwd, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ code, out: mask(out.replace(/\r(?!\n)/g, '\n')) }));
  });
}

async function waitFor(check, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check().catch(() => false)) return;
    await sleep(300);
  }
  throw new Error(`${label} not ready within ${timeoutMs} ms`);
}

const backendUp = async () => {
  const res = await fetch(`${API_URL}/api/health`);
  return res.ok && (await res.json()).db === 'up';
};
const webUp = async () => (await fetch(WEB_URL)).ok;

function startProcess(cwd, cmd, tag, env = process.env) {
  const child = spawn(cmd, { cwd, shell: true, env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (d) => process.stdout.write(mask(`[${tag}] ${d}`)));
  child.stderr.on('data', (d) => process.stderr.write(mask(`[${tag}] ${d}`)));
  return child;
}

function stopProcess(child, tag) {
  if (!child || child.exitCode !== null) return;
  try {
    if (process.platform === 'win32') execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' });
    else child.kill('SIGTERM');
    log(`[${tag}] stopped`);
  } catch (err) {
    log(`[${tag}] could not stop: ${err.message}`);
  }
}

async function ensureServers() {
  const started = [];
  if (!(await backendUp().catch(() => false))) {
    log('[api] starting server: npm run dev …');
    started.push(['api', startProcess(SERVER_DIR, 'npm run dev', 'api')]);
    await waitFor(backendUp, 60_000, 'Backend');
  } else log(`[api] reusing backend at ${API_URL}`);
  if (!(await webUp().catch(() => false))) {
    log('[web] starting vite: npm run dev …');
    started.push(['web', startProcess(ROOT, `npm run dev -- --port ${WEB_PORT} --strictPort`, 'web', LOCAL_WEB_ENV)]);
    await waitFor(webUp, 60_000, 'Vite dev server');
  } else log(`[web] reusing dev server at ${WEB_URL}`);
  return started;
}

// MongoDB access through the server's own mongoose install (mongosh is not required)
const serverRequire = createRequire(path.join(SERVER_DIR, 'package.json'));
const mongoose = serverRequire('mongoose');
async function withDb(fn) {
  const conn = await mongoose.createConnection(serverEnv.MONGODB_URI, { serverSelectionTimeoutMS: 5000 }).asPromise();
  try {
    return await fn(conn.db);
  } finally {
    await conn.close();
  }
}

const api = async (p, init) => {
  const res = await fetch(`${API_URL}${p}`, init);
  return { status: res.status, body: await res.json().catch(() => null) };
};

// ---------------------------------------------------------------------------
// Report pages
// ---------------------------------------------------------------------------
let browserLabel = 'unknown';
const table = (columns, rows, empty = 'No rows recorded') =>
  `<table><thead><tr>${columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${
    rows.length
      ? rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')
      : `<tr><td colspan="${columns.length}" class="empty">${esc(empty)}</td></tr>`
  }</tbody></table>`;
const pre = (text) => `<pre>${esc(text)}</pre>`;
const img = (buf, caption) =>
  `<figure><img src="data:image/png;base64,${buf.toString('base64')}"><figcaption>${esc(caption)}</figcaption></figure>`;
const imgRow = (items) => `<div class="row">${items.map(([b, c]) => img(b, c)).join('')}</div>`;
const code = (s) => `<code>${esc(s)}</code>`;

function reportHtml({ title, subtitle, steps = [], sections = [], verdicts, notes = [] }) {
  const overall = verdicts.every((v) => v.pass);
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
  body{margin:0;padding:28px 32px;font:14px/1.5 "Segoe UI",system-ui,sans-serif;background:#fff;color:#1b1f24}
  h1{font-size:22px;margin:0 0 4px} h2{font-size:15px;margin:18px 0 8px} .sub{color:#57606a;margin:0 0 14px}
  .banner{font-size:15px;font-weight:700;padding:8px 14px;border-radius:8px;margin:0 0 14px;display:inline-block}
  .meta{display:grid;grid-template-columns:max-content 1fr;gap:2px 14px;font-size:13px;background:#f6f8fa;
        border:1px solid #d0d7de;border-radius:8px;padding:10px 14px;margin-bottom:14px} .meta b{color:#57606a}
  ol{margin:0 0 12px;padding-left:20px}
  table{border-collapse:collapse;width:100%;font-size:13px;margin-bottom:10px}
  th,td{border:1px solid #d0d7de;padding:5px 9px;text-align:left;vertical-align:top} th{background:#f6f8fa}
  td.empty{color:#57606a;font-style:italic;text-align:center}
  code{font:12px Consolas,monospace;background:#eff1f3;padding:1px 4px;border-radius:4px}
  pre{font:12px/1.45 Consolas,monospace;background:#0d1117;color:#e6edf3;padding:12px 14px;border-radius:8px;white-space:pre-wrap;margin:0 0 10px}
  figure{margin:0 0 10px;flex:1} figure img{max-width:100%;border:1px solid #d0d7de;border-radius:6px;display:block}
  figcaption{font-size:12px;color:#57606a;margin-top:4px} .row{display:flex;gap:12px;align-items:flex-start}
  .verdict{font-size:15px;font-weight:600;padding:8px 14px;border-radius:8px;margin:6px 0}
  .PASS{background:#dafbe1;color:#116329;border:1px solid #4ac26b} .FAIL{background:#ffebe9;color:#a40e26;border:1px solid #ff8182}
  .ok{color:#116329;font-weight:600} .bad{color:#a40e26;font-weight:600}
  .notes{color:#57606a;font-size:12.5px} footer{margin-top:16px;color:#57606a;font-size:12px;border-top:1px solid #d0d7de;padding-top:8px}
</style></head><body>
<h1>${esc(title)}</h1><p class="sub">${esc(subtitle)}</p>
<div class="banner ${overall ? 'PASS' : 'FAIL'}">Overall: ${overall ? 'PASS' : 'FAIL'}</div>
<div class="meta"><b>Run at</b><span>${esc(stamp)} (${esc(runStartedAt.toISOString())})</span>
<b>Browser</b><span>${esc(browserLabel)}</span><b>App</b><span>${esc(WEB_URL)} (Vite dev, StrictMode) → API ${esc(API_URL)}</span></div>
${steps.length ? `<h2>Steps</h2><ol>${steps.map((s) => `<li>${s}</li>`).join('')}</ol>` : ''}
${sections.map((s) => `<h2>${esc(s.heading)}</h2>${s.html}`).join('')}
<h2>Verdicts</h2>
${verdicts.map((v) => `<div class="verdict ${v.pass ? 'PASS' : 'FAIL'}">${esc(v.text)} → ${v.pass ? 'PASS' : 'FAIL'}</div>`).join('')}
${notes.map((n) => `<p class="notes">${n}</p>`).join('')}
<footer>Generated by ${esc(SCRIPT_NAME)} via Playwright — ${esc(stamp)} · ${esc(os.version())} ${esc(os.release())}</footer>
</body></html>`;
}

let browser;
async function shootReport(file, spec) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  await page.setContent(reportHtml(spec), { waitUntil: 'load' });
  await page.screenshot({ path: evidencePath(file), fullPage: true });
  await page.close();
  log(`[shot] ${evidenceRel(file)}`);
}

/** Runs one scenario; any exception still produces a FAIL report image for that file */
async function scenario(file, id, label, fn) {
  try {
    await fn();
  } catch (err) {
    record(id, label, false, `exception: ${err.message}`);
    await shootReport(file, {
      title: label,
      subtitle: 'Scenario crashed before it could finish',
      sections: [{ heading: 'Error', html: pre(err.stack ?? String(err)) }],
      verdicts: [{ text: `Scenario completed without error`, pass: false }],
    });
  }
}

// ---------------------------------------------------------------------------
// App helpers
// ---------------------------------------------------------------------------
async function openApp(context, tab) {
  const page = await context.newPage();
  await page.goto(WEB_URL, { waitUntil: 'load' });
  await page.locator('[role="tablist"]').waitFor();
  if (tab) await page.click(`#tab-${tab}`);
  return page;
}

async function signInAsGuest(page) {
  await page.getByRole('button', { name: 'Continue as guest' }).click({ timeout: 15_000 });
  await page.locator('.auth-bar__user').waitFor({ timeout: 20_000 });
  return (await page.locator('.auth-bar__user').innerText()).trim();
}

async function waitChatLive(page) {
  await page.locator('.chat__status', { hasText: 'Live' }).waitFor({ timeout: 20_000 });
}

// ===========================================================================
// Exercise 1.2 — stress + "Compass" (document + race demo)
// ===========================================================================
async function ex12() {
  await scenario('ex1.2-stress.png', '1.2-A', 'Ex 1.2 — 100 parallel PATCH /endorse', async () => {
    const run = await runNpm(SERVER_DIR, 'run stress');
    const get = (re) => run.out.match(re)?.[1];
    const checks = [
      ['HTTP 200', get(/HTTP 200\s*:\s*(\S+)/)],
      ['Distinct values', get(/distinct values\s*:\s*(\S+)/)],
      ['Contiguous', get(/contiguous (\S+ : \S+)/)],
      ['After', get(/after: (.+)$/m)],
      ['Elapsed', get(/done in (\d+ ms)/)],
    ];
    const pass = run.code === 0 && /PASSED/.test(run.out);
    record('1.2-A', '100 parallel PATCH → +100, zero lost updates', pass, `exit=${run.code}; ${checks.map((c) => c.join('=')).join('; ')}`);
    ex12Stress = { elapsed: get(/done in (\d+) ms/), after: get(/after: (\d+)/), before: get(/before: (\d+)/) };
    await shootReport('ex1.2-stress.png', {
      title: 'Exercise 1.2 — Concurrency stress test (atomic $inc)',
      subtitle: '`npm run stress` (server/scripts/stress-endorse.js) against the running Express 5 API',
      steps: [`Run ${code('npm run stress')} in ${code('server/')}: 100 parallel ${code('PATCH /api/v2/reels/:id/endorse')} on one reel.`],
      sections: [
        { heading: 'Terminal output (captured)', html: pre(run.out.trim()) },
        { heading: 'Parsed', html: table(['Check', 'Value'], checks.map(([k, v]) => [esc(k), esc(v ?? '—')])) },
      ],
      verdicts: [{ text: `Exit code ${run.code}, script reports PASSED`, pass }],
    });
  });

  await scenario('ex1.2-compass.png', '1.2-B', 'Ex 1.2 — DB document + legacy vs atomic race', async () => {
    const race = await runNpm(SERVER_DIR, 'run race-demo');
    const naive = race.out.match(/naive[^\n]*final\s+(\d+)\/(\d+)\s+lost (\d+)/);
    const atomic = race.out.match(/atomic \$inc[^\n]*final\s+(\d+)\/(\d+)\s+lost (\d+)/);
    const db = await withDb(async (d) => {
      const reels = d.collection('reels');
      const doc = await reels.findOne({ _id: new mongoose.Types.ObjectId('6745f1b2d4e3c9a5fab20001') });
      return {
        doc,
        total: await reels.countDocuments(),
        nonNumeric: await reels.countDocuments({ endorsements: { $not: { $type: 'number' } } }),
        legacyLikes: await reels.countDocuments({ likes: { $exists: true } }),
        types: await reels.aggregate([{ $group: { _id: { $type: '$endorsements' }, n: { $sum: 1 } } }]).toArray(),
        indexes: (await reels.indexes()).map((i) => JSON.stringify(i.key)),
      };
    });
    const atomicOk = atomic && atomic[3] === '0';
    const docOk = typeof db.doc?.endorsements === 'number' && String(db.doc.endorsements) === String(ex12Stress?.after);
    const schemaOk = db.nonNumeric === 0 && db.legacyLikes === 0;
    record('1.2-B', 'DB: numeric endorsements = stress result; $inc loses 0, naive loses updates', atomicOk && docOk && schemaOk,
      `naive lost=${naive?.[3]}, atomic lost=${atomic?.[3]}, doc.endorsements=${db.doc?.endorsements} (stress after=${ex12Stress?.after}), nonNumeric=${db.nonNumeric}, likes=${db.legacyLikes}`);
    await shootReport('ex1.2-compass.png', {
      title: 'Exercise 1.2 — MongoDB state (Compass-equivalent) + race demo',
      subtitle: 'Compass UI cannot be automated: the same data is read with the MongoDB driver (server/node_modules/mongoose)',
      steps: [
        `${code('db.reels.findOne({ _id: ObjectId("6745f1b2d4e3c9a5fab20001") })')} — the reel hit by the stress test.`,
        `${code('db.reels.countDocuments({ endorsements: { $not: { $type: "number" } } })')} and ${code('{ likes: { $exists: true } }')} — legacy String counter gone.`,
        `${code('npm run race-demo')} — 100 concurrent increments, legacy ${code('findById → +1 → save()')} vs ${code('$inc')}.`,
      ],
      sections: [
        { heading: 'reels document (lab05.reels)', html: pre(JSON.stringify(db.doc, null, 2)) },
        {
          heading: 'Collection checks',
          html: table(['Query', 'Result'], [
            ['Documents', String(db.total)],
            ['BSON type of endorsements', esc(db.types.map((t) => `${t._id}: ${t.n}`).join(', '))],
            ['endorsements not a number', `<span class="${db.nonNumeric ? 'bad' : 'ok'}">${db.nonNumeric}</span>`],
            ['legacy likes field present', `<span class="${db.legacyLikes ? 'bad' : 'ok'}">${db.legacyLikes}</span>`],
            ['Indexes', esc(db.indexes.join('  '))],
          ]),
        },
        { heading: 'npm run race-demo (captured)', html: pre(race.out.trim()) },
      ],
      verdicts: [
        { text: `Stress reel endorsements in DB = ${db.doc?.endorsements} (stress reported ${ex12Stress?.after})`, pass: docOk },
        { text: `Schema: 0 non-numeric counters, 0 legacy likes`, pass: schemaOk },
        { text: `atomic $inc: final ${atomic?.[1]}/${atomic?.[2]}, lost ${atomic?.[3]}`, pass: !!atomicOk },
      ],
      notes: [`Naive read-modify-write in the same run: final ${esc(naive?.[1])}/${esc(naive?.[2])}, lost ${esc(naive?.[3])} (expected to lose updates — that is the point of the demo).`],
    });
  });
}
let ex12Stress = null;

// ===========================================================================
// Exercise 1.1 — rapid scroll, frame rate, CLS
// ===========================================================================
const CLS_INIT = `(() => {
  window.__cls = { value: 0, entries: [] };
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (e.hadRecentInput) continue;
      window.__cls.value += e.value;
      window.__cls.entries.push({ value: e.value, t: Math.round(e.startTime),
        sources: (e.sources || []).map((s) => s.node ? (s.node.className || s.node.nodeName) : '?').join(', ') });
    }
  }).observe({ type: 'layout-shift', buffered: true });
})();`;

const reelStates = (page) =>
  page.evaluate(() => {
    const feed = document.querySelector('.reel-feed');
    const fr = feed.getBoundingClientRect();
    return [...document.querySelectorAll('.reel-card')].map((card) => {
      const r = card.getBoundingClientRect();
      const overlap = Math.max(0, Math.min(r.bottom, fr.bottom) - Math.max(r.top, fr.top));
      const v = card.querySelector('video');
      return {
        title: card.getAttribute('aria-label'),
        ratio: +(overlap / r.height).toFixed(2),
        paused: v.paused,
        time: +v.currentTime.toFixed(2),
        readyState: v.readyState,
        fit: getComputedStyle(v).objectFit,
      };
    });
  });

async function ex11() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await openApp(context, 'reels');
  try {
    await page.locator('.reel-card video').first().waitFor({ timeout: 15_000 });
    await page.waitForFunction(() => [...document.querySelectorAll('video')].some((v) => !v.paused), null, { timeout: 15_000 });

    // ---- A. rapid scroll ----
    await scenario('ex1.1-rapid-scroll.png', '1.1-A', 'Ex 1.1 — rapid scroll', async () => {
      await page.evaluate(() => {
        window.__maxPlaying = 0;
        window.__sampler = setInterval(() => {
          const n = [...document.querySelectorAll('video')].filter((v) => !v.paused).length;
          window.__maxPlaying = Math.max(window.__maxPlaying, n);
        }, 30);
      });
      const feed = page.locator('.reel-feed');
      const box = await feed.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      const wheel = [700, 700, 700, -700, 700, 700, -700, 700];
      for (const dy of wheel) {
        await page.mouse.wheel(0, dy);
        await sleep(60);
      }
      await sleep(1800);
      const states = await reelStates(page);
      const maxPlaying = await page.evaluate(() => (clearInterval(window.__sampler), window.__maxPlaying));
      const playing = states.filter((s) => !s.paused);
      const visible = states.reduce((a, b) => (b.ratio > a.ratio ? b : a));
      const pass = playing.length === 1 && playing[0].title === visible.title && visible.ratio >= 0.75 && maxPlaying <= 1;
      record('1.1-A', 'Rapid scroll: exactly 1 playing video = the visible reel', pass,
        `states=[${states.map((s) => (s.paused ? 'paused' : 'PLAYING')).join(', ')}], visible="${visible.title}" (${visible.ratio}), max simultaneous=${maxPlaying}`);
      const shot = await page.screenshot();

      // Teardown: leave the Reels tab
      await page.click('#tab-evidence');
      await page.locator('.evidence-grid').waitFor();
      const afterLeave = await page.evaluate(() => document.querySelectorAll('video').length);
      record('1.1-D', 'Leaving Reels removes every <video>', afterLeave === 0, `videos after tab switch=${afterLeave}`);
      await page.click('#tab-reels');
      await page.locator('.reel-card video').first().waitFor();

      await shootReport('ex1.1-rapid-scroll.png', {
        title: 'Exercise 1.1 — Rapid scroll: only the visible reel plays',
        subtitle: 'IntersectionObserver({ threshold: 0.75 }) → play().catch() / pause()',
        steps: [
          `Mouse-wheel over ${code('.reel-feed')}: ${esc(wheel.join(', '))} px, 60 ms apart; wait 1.8 s for scroll-snap.`,
          'A 30 ms sampler counts simultaneously playing videos during the whole burst.',
          `Then switch to the Evidence tab and count ${code('<video>')} elements (teardown).`,
        ],
        sections: [
          {
            heading: 'Video state after the burst',
            html: table(['Reel', 'Visible ratio', 'State', 'currentTime', 'readyState', 'object-fit'], states.map((s) => [
              esc(s.title), String(s.ratio), s.paused ? 'paused' : '<span class="ok">PLAYING</span>', String(s.time), String(s.readyState), esc(s.fit),
            ])),
          },
          { heading: 'App screenshot (same moment)', html: img(shot, 'Reels tab after the scroll burst') },
        ],
        verdicts: [
          { text: `Playing videos: ${playing.length} (expected 1), it is the visible reel`, pass: pass },
          { text: `Max simultaneously playing during the burst: ${maxPlaying}`, pass: maxPlaying <= 1 },
          { text: `<video> elements after leaving the Reels tab: ${afterLeave}`, pass: afterLeave === 0 },
        ],
      });
    });

    // ---- B. frame rate ----
    await scenario('ex1.1-performance.png', '1.1-B', 'Ex 1.1 — frame rate while scrolling', async () => {
      await page.waitForFunction(() => [...document.querySelectorAll('video')].some((v) => !v.paused), null, { timeout: 15_000 });
      const m = await page.evaluate(async () => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        const feed = document.querySelector('.reel-feed');
        feed.scrollTo({ top: 0 });
        await wait(800);
        const longtasks = [];
        let po = null;
        try {
          po = new PerformanceObserver((l) => longtasks.push(...l.getEntries().map((e) => Math.round(e.duration))));
          po.observe({ type: 'longtask' });
        } catch { /* longtask unsupported */ }
        const frames = [];
        let last = performance.now();
        let run = true;
        const loop = (t) => { frames.push(t - last); last = t; if (run) requestAnimationFrame(loop); };
        requestAnimationFrame(loop);
        const h = feed.clientHeight;
        const t0 = performance.now();
        for (const i of [1, 2, 3, 2, 1, 0]) {
          feed.scrollTo({ top: i * h, behavior: 'smooth' });
          await wait(900);
        }
        run = false;
        po?.disconnect();
        return { frames: frames.slice(2), durationMs: Math.round(performance.now() - t0), longtasks };
      });
      const f = m.frames;
      const mean = f.reduce((a, b) => a + b, 0) / f.length;
      const sorted = [...f].sort((a, b) => a - b);
      const p95 = sorted[Math.floor(sorted.length * 0.95)];
      const jank = f.filter((x) => x > 25).length;
      const fps = 1000 / mean;
      const buckets = [[0, 18, '≤ 18 ms (60 fps)'], [18, 25, '18–25 ms'], [25, 34, '25–34 ms (dropped 1)'], [34, 1e9, '> 34 ms']]
        .map(([lo, hi, name]) => [name, f.filter((x) => x > lo && x <= hi).length]);
      const pass = fps >= 55 && m.longtasks.length === 0;
      record('1.1-B', 'Scroll frame rate ≈ 60 fps, no long tasks', pass,
        `avg ${fps.toFixed(1)} fps, p95 ${p95.toFixed(1)} ms, frames>25ms=${jank}/${f.length}, longtasks=${m.longtasks.length}`);
      const max = Math.max(...buckets.map((b) => b[1]), 1);
      await shootReport('ex1.1-performance.png', {
        title: 'Exercise 1.1 — Frame rate while scrolling the reels',
        subtitle: 'requestAnimationFrame frame-time sampling + PerformanceObserver("longtask") (instead of the DevTools Performance panel)',
        steps: [
          `Programmatic smooth scroll through reels 0→1→2→3→2→1→0 (${code('scrollTo({ behavior: "smooth" })')}, 900 ms per step) with a video playing.`,
          `Every rAF callback records the time since the previous frame (${f.length} frames over ${m.durationMs} ms).`,
        ],
        sections: [
          {
            heading: 'Summary',
            html: table(['Metric', 'Value'], [
              ['Average frame rate', `${fps.toFixed(1)} fps`],
              ['Mean frame time', `${mean.toFixed(2)} ms`],
              ['p95 frame time', `${p95.toFixed(2)} ms`],
              ['Worst frame', `${sorted.at(-1).toFixed(2)} ms`],
              ['Frames > 25 ms', `${jank} / ${f.length}`],
              ['Long tasks (> 50 ms)', m.longtasks.length ? esc(m.longtasks.join(', ') + ' ms') : '0'],
            ]),
          },
          {
            heading: 'Frame-time histogram',
            html: table(['Bucket', 'Frames', ''], buckets.map(([n, c]) => [esc(n), String(c),
              `<div style="background:#4c8bf5;height:12px;width:${Math.round((c / max) * 500)}px"></div>`])),
          },
        ],
        verdicts: [
          { text: `Average ${fps.toFixed(1)} fps (≥ 55 required)`, pass: fps >= 55 },
          { text: `Long tasks on the main thread: ${m.longtasks.length}`, pass: m.longtasks.length === 0 },
        ],
        notes: ['Headless browser on this machine; frame pacing follows the compositor\'s 60 Hz clock.'],
      });
    });
  } finally {
    await context.close();
  }

  // ---- C. CLS (fresh load, Lighthouse-like mobile viewport) ----
  await scenario('ex1.1-lighthouse-cls.png', '1.1-C', 'Ex 1.1 — Cumulative Layout Shift', async () => {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true });
    await ctx.addInitScript(CLS_INIT);
    try {
      const p = await ctx.newPage();
      await p.goto(WEB_URL, { waitUntil: 'load' });
      await p.locator('.reel-card video').first().waitFor({ timeout: 15_000 });
      await p.waitForLoadState('networkidle');
      await sleep(2000);
      const loadCls = await p.evaluate(() => JSON.parse(JSON.stringify(window.__cls)));
      await p.evaluate(async () => {
        const feed = document.querySelector('.reel-feed');
        for (const i of [1, 2, 3]) { feed.scrollTo({ top: i * feed.clientHeight }); await new Promise((r) => setTimeout(r, 700)); }
      });
      const total = await p.evaluate(() => JSON.parse(JSON.stringify(window.__cls)));
      const shot = await p.screenshot();
      const pass = total.value === 0;
      record('1.1-C', 'CLS = 0 (load + scroll through 4 reels)', pass,
        `load CLS=${loadCls.value.toFixed(4)}, after scroll=${total.value.toFixed(4)}, shifts=${total.entries.length}`);
      await shootReport('ex1.1-lighthouse-cls.png', {
        title: 'Exercise 1.1 — Cumulative Layout Shift',
        subtitle: 'PerformanceObserver({ type: "layout-shift", buffered: true }) — the same entries Lighthouse sums (Lighthouse UI not automated)',
        steps: [
          'Fresh context, mobile viewport 412×823 @1.75x (Lighthouse mobile size), observer installed before any script runs.',
          'Load the app (Reels tab), wait for videos + network idle + 2 s → read CLS.',
          'Scroll through reels 1→2→3 → read CLS again. Entries with hadRecentInput are excluded.',
        ],
        sections: [
          {
            heading: 'Layout-shift entries',
            html: table(['#', 'Time (ms)', 'Value', 'Sources'], total.entries.map((e, i) => [String(i + 1), String(e.t), e.value.toFixed(4), esc(e.sources)]), 'No layout shift recorded'),
          },
          { heading: 'App at the end of the run', html: `<div style="max-width:300px">${img(shot, '412×823 viewport')}</div>` },
        ],
        verdicts: [
          { text: `CLS after load: ${loadCls.value.toFixed(4)}`, pass: loadCls.value === 0 },
          { text: `CLS after scrolling all reels: ${total.value.toFixed(4)} (criterion: CLS = 0)`, pass },
        ],
      });
    } finally {
      await ctx.close();
    }
  });
}

// ===========================================================================
// Sprint 2 — endorse button wired to the atomic API
// ===========================================================================
const endorseCount = (page) =>
  page.locator('.endorse__btn').first().getAttribute('aria-label').then((l) => Number(l.match(/(\d+) endorsements/)[1]));

async function sprint2() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await openApp(context, 'reels');
  try {
    await page.locator('.endorse__btn').first().waitFor({ timeout: 15_000 });
    const firstId = (await api('/api/v2/reels')).body[0]._id;
    const patches = [];
    page.on('response', (r) => {
      if (r.request().method() === 'PATCH' && r.url().includes('/endorse')) patches.push(r.status());
    });

    await scenario('sprint2-endorse.png', 'S2-A', 'Sprint 2 — N clicks → +N in DB', async () => {
      const N = 10;
      const dbBefore = (await api(`/api/v2/reels/${firstId}`)).body.endorsements;
      const uiBefore = await endorseCount(page);
      await page.evaluate(() => {
        window.__seq = [];
        const btn = document.querySelector('.endorse__btn');
        new MutationObserver(() => window.__seq.push(Number(btn.getAttribute('aria-label').match(/(\d+) endorsements/)[1])))
          .observe(btn, { attributes: true, attributeFilter: ['aria-label'] });
      });
      patches.length = 0;
      for (let i = 0; i < N; i++) await page.locator('.endorse__btn').first().click({ delay: 0 });
      await page.waitForFunction(() => document.querySelector('.endorse__btn').getAttribute('aria-busy') === 'false', null, { timeout: 15_000 });
      await sleep(300);
      const uiAfter = await endorseCount(page);
      const dbAfter = (await api(`/api/v2/reels/${firstId}`)).body.endorsements;
      const seq = await page.evaluate(() => window.__seq);
      const monotonic = seq.every((v, i) => i === 0 || v >= seq[i - 1]);
      const shot = await page.screenshot();
      const pass = patches.length === N && patches.every((s) => s === 200) && dbAfter === dbBefore + N && uiAfter === dbAfter && monotonic;
      record('S2-A', `${N} rapid clicks → +${N} in DB, UI = DB, never decreasing`, pass,
        `PATCH=${patches.length} (${[...new Set(patches)].join('/')}), DB ${dbBefore}→${dbAfter}, UI ${uiBefore}→${uiAfter}, seq=[${seq.join(',')}]`);
      await shootReport('sprint2-endorse.png', {
        title: 'Sprint 2 — EndorseButton → PATCH /api/v2/reels/:id/endorse',
        subtitle: 'Rapid clicks in the real UI; DB value read from the API before and after',
        steps: [
          `Reel ${code(firstId)} (first card). Read DB count (${code('GET /api/v2/reels/:id')}) and UI count (button ${code('aria-label')}).`,
          `Click the ✊ button ${N}× with no delay; MutationObserver records every displayed count.`,
          `Wait until ${code('aria-busy="false"')} (all in-flight requests settled), read UI and DB again.`,
        ],
        sections: [
          {
            heading: 'Measurements',
            html: table(['Measure', 'Before', 'After', 'Expected'], [
              ['DB endorsements', String(dbBefore), String(dbAfter), String(dbBefore + N)],
              ['UI endorsements', String(uiBefore), String(uiAfter), String(dbAfter) + ' (= DB)'],
              ['PATCH responses', '', `${patches.length} × HTTP ${esc([...new Set(patches)].join('/'))}`, `${N} × 200`],
            ]),
          },
          { heading: 'UI count sequence (each displayed value)', html: pre(seq.join(' → ') || '(no change)') },
          { heading: 'App screenshot after the clicks', html: img(shot, 'Reels tab, first reel') },
        ],
        verdicts: [
          { text: `${patches.length} PATCH requests, all 200`, pass: patches.length === N && patches.every((s) => s === 200) },
          { text: `DB +${dbAfter - dbBefore} (expected +${N})`, pass: dbAfter === dbBefore + N },
          { text: `UI ${uiAfter} = DB ${dbAfter}`, pass: uiAfter === dbAfter },
          { text: 'Displayed count never decreased', pass: monotonic },
        ],
      });
    });

    await scenario('sprint2-stress.png', 'S2-B', 'Sprint 2 — UI matches DB after parallel stress', async () => {
      const uiBefore = await endorseCount(page);
      const run = await runNpm(SERVER_DIR, `run stress -- ${firstId} 100`);
      const uiDuring = await endorseCount(page);
      patches.length = 0;
      await page.locator('.endorse__btn').first().click();
      await page.waitForFunction(() => document.querySelector('.endorse__btn').getAttribute('aria-busy') === 'false', null, { timeout: 15_000 });
      await sleep(300);
      const uiAfter = await endorseCount(page);
      const dbAfter = (await api(`/api/v2/reels/${firstId}`)).body.endorsements;
      const shot = await page.screenshot();
      const stressOk = run.code === 0 && /PASSED/.test(run.out);
      const pass = stressOk && dbAfter === uiBefore + 101 && uiAfter === dbAfter;
      record('S2-B', 'After 100 external parallel PATCH + 1 UI click: UI = DB = before+101', pass,
        `stress exit=${run.code}, UI ${uiBefore}→${uiAfter}, DB=${dbAfter}`);
      await shootReport('sprint2-stress.png', {
        title: 'Sprint 2 — UI matches DB after a parallel stress run',
        subtitle: 'Server count is the source of truth: one UI click after the stress run must show the DB value',
        steps: [
          `UI shows ${uiBefore} for reel ${code(firstId)}.`,
          `Run ${code(`npm run stress -- ${firstId} 100`)} (100 parallel PATCH from outside the browser).`,
          'Click ✊ once in the UI; compare the UI count with the DB.',
        ],
        sections: [
          { heading: 'Stress output (captured)', html: pre(run.out.trim()) },
          {
            heading: 'Measurements',
            html: table(['Moment', 'UI', 'DB'], [
              ['Before stress', String(uiBefore), String(uiBefore)],
              ['After stress (no realtime for reels → UI unchanged)', String(uiDuring), String(uiBefore + 100)],
              ['After 1 UI click', String(uiAfter), String(dbAfter)],
            ]),
          },
          { heading: 'App screenshot', html: img(shot, 'Reels tab after the click') },
        ],
        verdicts: [
          { text: 'Stress script PASSED (100/100, zero lost updates)', pass: stressOk },
          { text: `DB = ${dbAfter} (expected ${uiBefore + 101})`, pass: dbAfter === uiBefore + 101 },
          { text: `UI = ${uiAfter} = DB`, pass: uiAfter === dbAfter },
        ],
      });
    });
  } finally {
    await context.close();
  }
}

// ===========================================================================
// Exercise 2.1 — exactly one WebSocket
// ===========================================================================
async function ex21() {
  await scenario('ex2.1-single-websocket.png', '2.1', 'Ex 2.1 — single WebSocket', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const t0 = Date.now();
    const sockets = [];
    page.on('websocket', (ws) => {
      if (!/pusher/.test(ws.url())) return;
      const s = { url: mask(ws.url()), opened: Date.now() - t0, closed: null, frames: 0, rooms: new Set() };
      sockets.push(s);
      ws.on('framereceived', ({ payload }) => {
        try {
          const msg = JSON.parse(payload);
          if (msg.event === 'chat-message') { s.frames += 1; s.rooms.add(msg.channel); }
        } catch { /* binary / ping */ }
      });
      ws.on('close', () => (s.closed = Date.now() - t0));
    });
    try {
      await page.goto(WEB_URL, { waitUntil: 'load' });
      const who = await signInAsGuest(page);
      await page.click('#tab-chat');
      await waitChatLive(page);
      await sleep(1500);
      const openBefore = sockets.filter((s) => s.closed === null).length;

      const burst = await runNpm(SERVER_DIR, 'run burst -- appeal 25 150');
      await sleep(2500);
      const uiBurst = await page.locator('.chat-msg', { hasText: 'Telemetry frame #' }).count();
      const openAfter = sockets.filter((s) => s.closed === null);
      const carrier = openAfter[0];
      const shot = await page.screenshot();

      // Room switch: Appeal → Hẹn Hò Nhưng Không Yêu (HW3 room)
      const beforeSwitch = new Set(openAfter);
      await page.getByRole('button', { name: 'Hẹn Hò Nhưng Không Yêu' }).click();
      await waitChatLive(page);
      await sleep(1500);
      const nowOpen = sockets.filter((s) => s.closed === null);
      const oldClosed = [...beforeSwitch].every((s) => s.closed !== null);
      const newOne = nowOpen.length === 1 && !beforeSwitch.has(nowOpen[0]);
      const listCleared = (await page.locator('.chat-msg', { hasText: 'Telemetry frame #' }).count()) === 0;

      const singleSocket = openAfter.length === 1 && carrier?.frames === 25;
      const pass = burst.code === 0 && singleSocket && uiBurst === 25 && oldClosed && newOne && listCleared;
      record('2.1', 'Exactly 1 open WebSocket across 25 messages; clean reconnect on room switch', pass,
        `open during burst=${openAfter.length}, frames on it=${carrier?.frames}, UI msgs=${uiBurst}, total sockets=${sockets.length}, switch: oldClosed=${oldClosed}, newOpen=${nowOpen.length}`);
      await shootReport('ex2.1-single-websocket.png', {
        title: 'Exercise 2.1 — Exactly one WebSocket across 25 messages',
        subtitle: 'page.on("websocket") + framereceived (instead of the DevTools Network → WS tab); app key masked',
        steps: [
          `Load app, "Continue as guest" (${esc(who)}), open Chat (room Appeal), wait for status "Live". Open Pusher sockets: ${openBefore}.`,
          `Run ${code('npm run burst -- appeal 25 150')} in server/ (25 ${code('chat-message')} events via Pusher).`,
          'Count frames per socket and rendered messages; then switch room to Hẹn Hò Nhưng Không Yêu.',
        ],
        sections: [
          {
            heading: 'Pusher WebSockets opened by the page',
            html: table(['#', 'URL', 'Opened (ms)', 'Closed (ms)', 'chat-message frames', 'Channels'], sockets.map((s, i) => [
              String(i + 1), `<code>${esc(s.url.replace(/\?.*/, '?…'))}</code>`, String(s.opened), s.closed === null ? '<span class="ok">open</span>' : String(s.closed),
              String(s.frames), esc([...s.rooms].join(', ')),
            ])),
          },
          { heading: 'npm run burst (captured)', html: pre(burst.out.trim()) },
          { heading: 'Chat after the burst (before room switch)', html: img(shot, 'Chat tab, room Appeal') },
        ],
        verdicts: [
          { text: `Open sockets during the burst: ${openAfter.length}, carrying ${carrier?.frames ?? 0}/25 frames`, pass: singleSocket },
          { text: `Messages rendered: ${uiBurst}/25`, pass: uiBurst === 25 },
          { text: `Room switch: previous socket closed, exactly 1 new socket open, list reset`, pass: oldClosed && newOne && listCleared },
        ],
        notes: ['Dev StrictMode mounts → unmounts → re-mounts the effect, so an extra socket may appear and close immediately: that is the teardown working, not a leak.'],
      });
    } finally {
      await context.close();
    }
  });
}

// ===========================================================================
// Exercise 2.2 — Change Stream + end-to-end
// ===========================================================================
async function ex22() {
  await scenario('ex2.2-change-stream.png', '2.2-A', 'Ex 2.2 — DB insert reaches the UI', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    try {
      const page = await openApp(context, 'chat');
      await waitChatLive(page);
      await sleep(1000);
      const text = `Inserted directly into MongoDB (no API) — verify ${Date.now().toString(36)}`;
      const doc = { roomId: 'appeal', senderUid: 'verify-db-insert', senderName: 'DB insert (verify)', role: 'moderator', text, createdAt: new Date(), updatedAt: new Date() };
      const t = Date.now();
      const id = await withDb(async (d) => (await d.collection('messages').insertOne(doc)).insertedId);
      let latency = null;
      try {
        await page.locator('.chat-msg', { hasText: text }).waitFor({ timeout: 10_000 });
        latency = Date.now() - t;
      } catch { /* stays null → FAIL */ }
      const shot = await page.screenshot();
      record('2.2-A', 'Insert done directly in MongoDB appears live in the UI', latency !== null, `latency=${latency ?? 'timeout'} ms, _id=${id}`);
      await shootReport('ex2.2-change-stream.png', {
        title: 'Exercise 2.2 — Change Stream: a raw DB insert appears live',
        subtitle: 'Insert with the MongoDB driver (Compass-equivalent, no API) → Message.watch(insert) → pusher.trigger → UI',
        steps: [
          'Open Chat (room Appeal) without signing in, wait for "Live".',
          `${code('db.messages.insertOne(…)')} through the driver, bypassing Express entirely.`,
          'Wait for the bubble to appear in the UI (timeout 10 s).',
        ],
        sections: [
          { heading: 'Inserted document', html: pre(JSON.stringify({ _id: id, ...doc }, null, 2)) },
          { heading: 'UI after the insert', html: img(shot, 'Chat tab, room Appeal') },
        ],
        verdicts: [{ text: `Message rendered ${latency !== null ? `after ${latency} ms` : 'never (timeout 10 s)'}`, pass: latency !== null }],
      });
    } finally {
      await context.close();
    }
  });

  await scenario('ex2.2-e2e.png', '2.2-B', 'Ex 2.2 — two browsers end-to-end', async () => {
    const ctxA = await browser.newContext({ viewport: { width: 900, height: 820 } });
    const ctxB = await browser.newContext({ viewport: { width: 900, height: 820 } });
    try {
      const a = await openApp(ctxA);
      const b = await openApp(ctxB);
      const whoA = await signInAsGuest(a);
      const whoB = await signInAsGuest(b);
      for (const p of [a, b]) { await p.click('#tab-chat'); await waitChatLive(p); }
      await sleep(1000);
      const posts = [];
      a.on('request', (r) => {
        if (r.method() === 'POST' && r.url().includes('/api/v2/chat/')) {
          const auth = r.headers().authorization ?? '';
          posts.push({ url: r.url().replace(/^https?:\/\/[^/]+/, ''), auth: auth ? `Bearer <Firebase ID token, ${auth.length - 7} chars>` : '(none)', req: r });
        }
      });
      const text = `E2E from browser A — ${Date.now().toString(36)}`;
      await a.fill('#chat-input', text);
      const t = Date.now();
      await a.getByRole('button', { name: 'Send' }).click();
      const times = {};
      await Promise.all([a, b].map(async (p, i) => {
        try { await p.locator('.chat-msg', { hasText: text }).waitFor({ timeout: 10_000 }); times[i ? 'B' : 'A'] = Date.now() - t; } catch { /* FAIL */ }
      }));
      const postStatus = posts[0] ? (await posts[0].req.response())?.status() : null;
      const noToken = await api('/api/v2/chat/appeal/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"text":"x"}' });
      const forged = await api('/api/v2/chat/appeal/messages', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer forged.token.value' }, body: '{"text":"x"}' });
      const [shotA, shotB] = [await a.screenshot(), await b.screenshot()];
      const pass = postStatus === 201 && times.A != null && times.B != null && noToken.status === 401 && forged.status === 401 && whoA !== whoB;
      record('2.2-B', 'A sends (Bearer) → both A and B receive; no/forged token → 401', pass,
        `POST=${postStatus}, A=${times.A ?? 'timeout'} ms, B=${times.B ?? 'timeout'} ms, noToken=${noToken.status}, forged=${forged.status}`);
      await shootReport('ex2.2-e2e.png', {
        title: 'Exercise 2.2 — End-to-end: two browsers, one message',
        subtitle: 'POST (Bearer Firebase ID token) → MongoDB → Change Stream → Pusher → every client',
        steps: [
          `Two isolated browser contexts, each "Continue as guest": A = ${esc(whoA)}, B = ${esc(whoB)}.`,
          'Both open Chat (room Appeal) and wait for "Live".',
          `A types "${esc(text)}" and clicks Send. Wait for the bubble in A and B.`,
          `Negative checks against the API: POST without token, POST with a forged token.`,
        ],
        sections: [
          {
            heading: 'Requests',
            html: table(['Request', 'Authorization', 'Status'], [
              ...posts.map((p) => [`<code>POST ${esc(p.url)}</code> (browser A)`, esc(p.auth), String(postStatus)]),
              ['<code>POST /api/v2/chat/appeal/messages</code> (no header)', '(none)', String(noToken.status) + ' ' + esc(noToken.body?.error ?? '')],
              ['<code>POST /api/v2/chat/appeal/messages</code>', 'Bearer forged.token.value', String(forged.status) + ' ' + esc(forged.body?.error ?? '')],
            ]),
          },
          { heading: 'Delivery', html: table(['Browser', 'User', 'Rendered after'], [['A (sender)', esc(whoA), times.A != null ? `${times.A} ms` : 'timeout'], ['B', esc(whoB), times.B != null ? `${times.B} ms` : 'timeout']]) },
          { heading: 'Screenshots', html: imgRow([[shotA, 'Browser A (sender)'], [shotB, 'Browser B']]) },
        ],
        verdicts: [
          { text: `POST with Bearer token → ${postStatus} (expected 201)`, pass: postStatus === 201 },
          { text: 'Message rendered in both browsers via the Change Stream', pass: times.A != null && times.B != null },
          { text: `Missing token → ${noToken.status}, forged token → ${forged.status} (expected 401)`, pass: noToken.status === 401 && forged.status === 401 },
        ],
        notes: ['Both users are anonymous guests (the Google popup is not automated). The token itself is never shown.'],
      });
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });
}

// ===========================================================================
// Exercise 3.1 — read-only WebMCP tool (navigator.modelContext stub records the real API calls)
// ===========================================================================
const MC_STUB = `(() => {
  const calls = []; const tools = new Map();
  Object.defineProperty(navigator, 'modelContext', { configurable: true, value: {
    registerTool(t) { calls.push({ op: 'registerTool', name: t.name, readOnlyHint: t.readOnlyHint, annotations: t.annotations, t: Math.round(performance.now()) }); tools.set(t.name, t); },
    unregisterTool(n) { calls.push({ op: 'unregisterTool', name: n, t: Math.round(performance.now()) }); tools.delete(n); },
  } });
  window.__mc = { calls, tools };
})();`;

async function ex31() {
  await scenario('ex3.1-webmcp.png', '3.1', 'Ex 3.1 — searchEvidenceClips', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addInitScript(MC_STUB);
    try {
      const page = await openApp(context);
      await sleep(1000);
      const mutating = [];
      page.on('request', (r) => { if (r.method() !== 'GET') mutating.push(`${r.method()} ${r.url()}`); });
      const out = await page.evaluate(async () => {
        let prompts = 0;
        const client = { requestUserInteraction: async () => { prompts += 1; return false; } };
        const tool = window.__mc.tools.get('searchEvidenceClips');
        const result = await tool.execute({ player: 'Himass' }, client);
        return { calls: window.__mc.calls, live: [...window.__mc.tools.keys()], result, prompts };
      });
      await sleep(500);
      const reg = out.calls.filter((c) => c.name === 'searchEvidenceClips');
      const last = reg.filter((c) => c.op === 'registerTool').at(-1);
      const readOnly = last?.readOnlyHint === true && last?.annotations?.readOnlyHint === true;
      const unregistered = reg.some((c) => c.op === 'unregisterTool');
      const r = out.result;
      const players = [...new Set([...r.evidence, ...r.reels].map((x) => x.title))];
      const onlyHimass = r.evidence.length > 0 && r.reels.length > 0;
      const pass = readOnly && unregistered && mutating.length === 0 && out.prompts === 0 && onlyHimass;
      record('3.1', 'readOnlyHint true, unregisterTool on cleanup, no mutation, results returned', pass,
        `readOnly=${readOnly}, unregister seen=${unregistered}, non-GET=${mutating.length}, prompts=${out.prompts}, evidence=${r.evidence.length}, reels=${r.reels.length}`);
      await shootReport('ex3.1-webmcp.png', {
        title: 'Exercise 3.1 — WebMCP read-only tool: searchEvidenceClips',
        subtitle: 'navigator.modelContext is stubbed before the app loads; the stub records the app\'s real registerTool / unregisterTool calls',
        steps: [
          'Init script defines a recording <code>navigator.modelContext</code> (no native WebMCP in this browser).',
          'Load the app (dev, StrictMode: effect runs mount → cleanup → mount).',
          `Call ${code('searchEvidenceClips.execute({ player: "Himass" }, client)')} while recording every non-GET request and consent prompt.`,
        ],
        sections: [
          {
            heading: 'modelContext calls made by the app',
            html: table(['#', 'Call', 'Tool', 'readOnlyHint', 'annotations', 't (ms)'], out.calls.map((c, i) => [
              String(i + 1), code(c.op), esc(c.name), c.readOnlyHint === undefined ? '' : String(c.readOnlyHint), c.annotations ? code(JSON.stringify(c.annotations)) : '', String(c.t),
            ])),
          },
          {
            heading: 'Tool result (player "Himass")',
            html: table(['Type', 'Count', 'Titles'], [
              ['evidence', String(r.evidence.length), esc(r.evidence.map((e) => e.title).join(' · '))],
              ['reels', String(r.reels.length), esc(r.reels.map((e) => `${e.title} (${e.endorsements})`).join(' · '))],
            ]),
          },
        ],
        verdicts: [
          { text: 'readOnlyHint: true (top level and annotations)', pass: readOnly },
          { text: 'unregisterTool("searchEvidenceClips") called on effect cleanup', pass: unregistered },
          { text: `Non-GET requests during the call: ${mutating.length}; consent prompts: ${out.prompts}`, pass: mutating.length === 0 && out.prompts === 0 },
          { text: `Returned ${r.evidence.length} evidence + ${r.reels.length} reels`, pass: onlyHimass },
        ],
        notes: [`Distinct titles returned: ${players.length}. Tools registered at the end: ${esc(out.live.join(', '))}.`],
      });
    } finally {
      await context.close();
    }
  });
}

// ===========================================================================
// Exercise 3.2 — consent-gated mutating tool + llms.txt (dev fallback → window.confirm)
// ===========================================================================
async function ex32() {
  await scenario('ex3.2-consent.png', '3.2', 'Ex 3.2 — sendSupportMessage consent gate', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    try {
      const page = await openApp(context);
      const dialogs = [];
      let answer = 'dismiss';
      page.on('dialog', async (d) => {
        dialogs.push({ type: d.type(), message: d.message(), answer });
        if (answer === 'accept') await d.accept(); else await d.dismiss();
      });
      const posts = [];
      page.on('response', (r) => {
        if (r.request().method() === 'POST' && r.url().includes('/api/v2/chat/')) posts.push(r.status());
      });
      const call = (input) => page.evaluate(async (inp) => {
        try { return { ok: true, value: await window.__webmcp.call('sendSupportMessage', inp) }; } catch (e) { return { ok: false, error: e.message }; }
      }, input);
      const tools = await page.evaluate(() => window.__webmcp?.list() ?? []);
      const cases = [];
      const runCase = async (name, input, mode, expect) => {
        answer = mode;
        const d0 = dialogs.length; const p0 = posts.length;
        const res = await call(input);
        await sleep(mode === 'accept' ? 1500 : 3000);
        const c = { name, input, res, dialogs: dialogs.length - d0, posts: posts.slice(p0) };
        c.pass = expect(c);
        cases.push(c);
        return c;
      };

      await runCase('Not signed in', { text: 'Agent message before sign-in' }, 'accept',
        (c) => !c.res.ok && c.dialogs === 0 && c.posts.length === 0);
      const who = await signInAsGuest(page);
      await page.click('#tab-chat');
      await waitChatLive(page);
      await runCase('Invalid input (empty text)', { text: '   ' }, 'accept',
        (c) => !c.res.ok && c.dialogs === 0 && c.posts.length === 0);
      const declined = `Agent draft (user declines) ${Date.now().toString(36)}`;
      await runCase('User clicks Cancel', { roomId: 'appeal', text: declined }, 'dismiss',
        (c) => c.res.ok && c.res.value?.status === 'cancelled' && c.dialogs === 1 && c.posts.length === 0);
      const declinedShown = await page.locator('.chat-msg', { hasText: declined }).count();
      const accepted = `Agent support message (user approved) ${Date.now().toString(36)}`;
      const acc = await runCase('User clicks OK', { roomId: 'appeal', text: accepted }, 'accept',
        (c) => c.res.ok && c.res.value?.status === 'sent' && c.dialogs === 1 && c.posts.length === 1 && c.posts[0] === 201);
      let arrived = true;
      try { await page.locator('.chat-msg', { hasText: accepted }).waitFor({ timeout: 10_000 }); } catch { arrived = false; }
      const shot = await page.screenshot();

      const llms = await fetch(`${WEB_URL}llms.txt`);
      const llmsText = await llms.text();
      const llmsOk = llms.status === 200 && /sendSupportMessage/.test(llmsText) && /searchEvidenceClips/.test(llmsText);

      const casesOk = cases.every((c) => c.pass);
      const pass = casesOk && declinedShown === 0 && arrived && llmsOk && tools.includes('sendSupportMessage');
      record('3.2', 'Consent gate: cancel = 0 requests, OK = 1 POST 201, invalid = no prompt; llms.txt served', pass,
        `${cases.map((c) => `${c.name}: dialogs=${c.dialogs} posts=${c.posts.length} ${c.pass ? 'ok' : 'BAD'}`).join('; ')}; accepted arrived=${arrived}; llms=${llms.status}`);
      const resText = (r) => (r.ok ? JSON.stringify(r.value) : `throws: ${r.error}`);
      await shootReport('ex3.2-consent.png', {
        title: 'Exercise 3.2 — sendSupportMessage: consent before mutation',
        subtitle: 'Dev WebMCP fallback (window.__webmcp.call) → client.requestUserInteraction → native window.confirm, answered with page.on("dialog")',
        steps: [
          `Registered tools: ${esc(tools.join(', '))}.`,
          `Call the tool before sign-in; then "Continue as guest" (${esc(who)}) and open Chat (Appeal).`,
          'Call with invalid input, then with valid input answering Cancel, then OK. Every POST to /api/v2/chat is recorded.',
        ],
        sections: [
          {
            heading: 'Cases',
            html: table(['Case', 'Confirm dialogs', 'POST requests', 'Tool result', 'Result'], cases.map((c) => [
              esc(c.name), String(c.dialogs), c.posts.length ? esc(c.posts.map((s) => `HTTP ${s}`).join(', ')) : '0', code(resText(c.res)),
              c.pass ? '<span class="ok">PASS</span>' : '<span class="bad">FAIL</span>',
            ])),
          },
          { heading: 'Native confirm dialogs captured (text as shown to the user)', html: table(['#', 'Type', 'Answer', 'Message'], dialogs.map((d, i) => [String(i + 1), esc(d.type), esc(d.answer), `<pre>${esc(d.message)}</pre>`])) },
          { heading: 'Chat after the approved call', html: img(shot, `Approved message ${acc.res.value?._id ?? ''}, delivered via Change Stream → Pusher`) },
          { heading: `GET /llms.txt → ${llms.status} ${llms.headers.get('content-type') ?? ''}`, html: pre(llmsText.split('\n').slice(0, 12).join('\n') + '\n…') },
        ],
        verdicts: [
          ...cases.map((c) => ({ text: `${c.name}: ${c.dialogs} dialog(s), ${c.posts.length} POST(s)`, pass: c.pass })),
          { text: `Declined text never appeared in chat (${declinedShown})`, pass: declinedShown === 0 },
          { text: 'Approved message delivered to the chat UI', pass: arrived },
          { text: '/llms.txt served and documents both tools', pass: llmsOk },
        ],
      });
    } finally {
      await context.close();
    }
  });
}

// ---------------------------------------------------------------------------
async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const started = await ensureServers();
  try {
    let channel = 'msedge';
    try {
      browser = await chromium.launch({ channel }); // real Edge: proprietary codecs (H.264 reels) guaranteed
    } catch {
      channel = 'chromium (Playwright build)';
      browser = await chromium.launch();
    }
    const pwVersion = JSON.parse(readFileSync(path.join(ROOT, 'node_modules', 'playwright', 'package.json'), 'utf8')).version;
    browserLabel = `${channel} ${browser.version()} (headless, Playwright ${pwVersion})`;
    log(`[browser] ${browserLabel}`);
    // Optional filter: node scripts/verify/evidence.mjs 1.1 3.2
    const only = process.argv.slice(2);
    const all = [['1.2', ex12], ['1.1', ex11], ['sprint2', sprint2], ['2.1', ex21], ['2.2', ex22], ['3.1', ex31], ['3.2', ex32]];
    for (const [name, fn] of all.filter(([n]) => !only.length || only.includes(n))) {
      try {
        await fn();
      } catch (err) {
        record(name, `Exercise ${name} setup`, false, `exception: ${err.message}`);
      }
    }
  } finally {
    await browser?.close();
    for (const [tag, child] of started.reverse()) stopProcess(child, tag);
  }
  console.log('\n=== Summary ===');
  for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.id.padEnd(6)} ${r.label} — ${r.detail}`);
  if (results.some((r) => !r.pass)) process.exitCode = 1;
}

main().catch((err) => {
  console.error(mask(err.stack ?? err));
  process.exitCode = 1;
});
