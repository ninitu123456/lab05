// Homework 3 — Step 5 live verification against PRODUCTION.
//
//   node scripts/verify/hw3.mjs          (also run by npm run verify:evidence)
//
//   A. Lighthouse CLI (mobile, accessibility only) on the Vercel URL → HTML/JSON report + screenshot of it
//   B. Playwright on the Vercel URL: "Continue as guest" → Chat (room appeal), record page.on('websocket')
//      while `npm run burst -- appeal 20` (server/) pushes 20 'chat-message' events through Pusher
//   C. curl.exe POST /api/v2/chat/appeal/messages on Railway without a token and with a fake one → 401
//   D. ChatWorkspace on Vercel: @container drawer at 600px, aria-expanded, 44×44 targets, text contrast ≥ 4.5:1
//   E. curl.exe CORS preflight/GET from the allowlisted Vercel origin and from an unknown origin
//   F. no .env tracked; no .env value in HEAD or git history (values never printed)
//
// Every PNG is either a capture of the live app / Lighthouse report or a page rendered from data measured
// in this same run. Secrets from .env / server/.env, Pusher app keys in URLs and JWTs are masked.
// A failing check still produces its image and makes the process exit with code 1.
//
// Override targets with HW3_WEB_URL / HW3_API_URL. Run a subset: node scripts/verify/hw3.mjs lighthouse websocket token

import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SERVER_DIR = path.join(ROOT, 'server');
const OUT_DIR = path.join(ROOT, 'evidence');
const REPORT_DIR = path.join(OUT_DIR, 'reports');
const SCRIPT_NAME = 'scripts/verify/hw3.mjs';
const WEB_URL = process.env.HW3_WEB_URL ?? 'https://lab05-pi.vercel.app/';
const API_URL = process.env.HW3_API_URL ?? 'https://lab05-production.up.railway.app';
const BURST_COUNT = 20;
const IS_LOCAL = /localhost|127\.0\.0\.1/.test(WEB_URL);
const shotName = (base) => (IS_LOCAL ? base.replace('-prod.png', '-local.png') : base);
const LH_MIN = 95;

// ---------------------------------------------------------------------------
// Secret masking
// ---------------------------------------------------------------------------
const readEnv = (p) => (existsSync(p) ? parseEnv(readFileSync(p, 'utf8')) : {});
const SECRET_VALUES = Object.entries({ ...readEnv(path.join(ROOT, '.env')), ...readEnv(path.join(SERVER_DIR, '.env')) })
  .filter(([k, v]) => /KEY|SECRET|APP_ID|TOKEN|PROJECT_ID|AUTH_DOMAIN|URI|SALT/.test(k) && v && v.length >= 6)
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
const esc = (s) => mask(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const runStartedAt = new Date();
const stamp = runStartedAt.toLocaleString('sv-SE');
const results = [];
const record = (id, label, pass, detail) => {
  results.push({ id, label, pass, detail: mask(detail) });
  log(`${pass ? 'PASS' : 'FAIL'}  ${id}  ${label}  ${detail}`);
};

/** Runs a shell command, captures stdout+stderr (masked) */
function run(cmd, cwd = ROOT) {
  return new Promise((resolve) => {
    const child = spawn(cmd, { cwd, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ code, out: mask(out.replace(/\r(?!\n)/g, '\n')) }));
  });
}

// ---------------------------------------------------------------------------
// Report pages
// ---------------------------------------------------------------------------
let browser;
let browserLabel = 'unknown';
const table = (columns, rows) =>
  `<table><thead><tr>${columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;
const pre = (text) => `<pre>${esc(text)}</pre>`;
const code = (s) => `<code>${esc(s)}</code>`;
const img = (buf, caption) =>
  `<figure><img src="data:image/png;base64,${buf.toString('base64')}"><figcaption>${esc(caption)}</figcaption></figure>`;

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
  code{font:12px Consolas,monospace;background:#eff1f3;padding:1px 4px;border-radius:4px}
  pre{font:12px/1.45 Consolas,monospace;background:#0d1117;color:#e6edf3;padding:12px 14px;border-radius:8px;white-space:pre-wrap;margin:0 0 10px}
  figure{margin:0 0 10px} figure img{max-width:100%;border:1px solid #d0d7de;border-radius:6px;display:block}
  figcaption{font-size:12px;color:#57606a;margin-top:4px}
  .verdict{font-size:15px;font-weight:600;padding:8px 14px;border-radius:8px;margin:6px 0}
  .PASS{background:#dafbe1;color:#116329;border:1px solid #4ac26b} .FAIL{background:#ffebe9;color:#a40e26;border:1px solid #ff8182}
  .ok{color:#116329;font-weight:600} .notes{color:#57606a;font-size:12.5px}
  footer{margin-top:16px;color:#57606a;font-size:12px;border-top:1px solid #d0d7de;padding-top:8px}
</style></head><body>
<h1>${esc(title)}</h1><p class="sub">${esc(subtitle)}</p>
<div class="banner ${overall ? 'PASS' : 'FAIL'}">Overall: ${overall ? 'PASS' : 'FAIL'}</div>
<div class="meta"><b>Run at</b><span>${esc(stamp)} (${esc(runStartedAt.toISOString())})</span>
<b>Browser</b><span>${esc(browserLabel)}</span><b>Frontend</b><span>${esc(WEB_URL)} (${IS_LOCAL ? 'local' : 'Vercel, production build'})</span>
<b>Backend</b><span>${esc(API_URL)} (Railway)</span></div>
${steps.length ? `<h2>Steps</h2><ol>${steps.map((s) => `<li>${s}</li>`).join('')}</ol>` : ''}
${sections.map((s) => `<h2>${esc(s.heading)}</h2>${s.html}`).join('')}
<h2>Verdicts</h2>
${verdicts.map((v) => `<div class="verdict ${v.pass ? 'PASS' : 'FAIL'}">${esc(v.text)} → ${v.pass ? 'PASS' : 'FAIL'}</div>`).join('')}
${notes.map((n) => `<p class="notes">${n}</p>`).join('')}
<footer>Generated by ${esc(SCRIPT_NAME)} via Playwright — ${esc(stamp)} · ${esc(os.version())} ${esc(os.release())}</footer>
</body></html>`;
}

async function shootReport(file, spec) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  await page.setContent(reportHtml(spec), { waitUntil: 'load' });
  await page.screenshot({ path: path.join(OUT_DIR, file), fullPage: true });
  await page.close();
  log(`[shot] evidence/${file}`);
}

async function scenario(file, id, label, fn) {
  try {
    await fn();
  } catch (err) {
    record(id, label, false, `exception: ${err.message}`);
    await shootReport(file, {
      title: label,
      subtitle: 'Scenario crashed before it could finish',
      sections: [{ heading: 'Error', html: pre(err.stack ?? String(err)) }],
      verdicts: [{ text: 'Scenario completed without error', pass: false }],
    });
  }
}

// ===========================================================================
// A. Lighthouse accessibility (mobile)
// ===========================================================================
async function lighthouse() {
  const file = 'hw3-lighthouse-a11y.png';
  await scenario(file, 'HW3-A', 'HW3 — Lighthouse Accessibility (mobile) on production', async () => {
    const base = path.join(REPORT_DIR, 'hw3-lighthouse-a11y');
    const cmd = `npx --yes lighthouse ${WEB_URL} --only-categories=accessibility --form-factor=mobile `
      + `--output=html --output=json --output-path="${base}" --chrome-flags="--headless=new" --quiet`;
    const lh = await run(cmd);
    const json = JSON.parse(readFileSync(`${base}.report.json`, 'utf8'));
    const cat = json.categories.accessibility;
    const score = Math.round(cat.score * 100);
    const audits = cat.auditRefs.map((r) => ({ ...json.audits[r.id], weight: r.weight }));
    // Same buckets as the Lighthouse UI: weighted pass/fail, manual checks, not applicable
    const scored = audits.filter((a) => a.weight > 0 && a.scoreDisplayMode !== 'notApplicable');
    const failed = scored.filter((a) => a.score < 1);
    const passed = scored.length - failed.length;
    const manual = audits.filter((a) => a.scoreDisplayMode === 'manual').length;
    const na = audits.filter((a) => a.scoreDisplayMode === 'notApplicable').length;

    const page = await browser.newPage({ viewport: { width: 980, height: 820 } });
    await page.goto(pathToFileURL(`${base}.report.html`).href, { waitUntil: 'load' });
    await page.locator('.lh-gauge__percentage').first().waitFor({ timeout: 15_000 });
    await sleep(800); // gauge animation
    const shot = await page.screenshot();
    await page.close();

    const pass = lh.code === 0 && score >= LH_MIN;
    record('HW3-A', 'Lighthouse accessibility ≥ 95 (mobile)', pass,
      `score=${score}, weighted audits passed=${passed} failed=${failed.length}, manual=${manual}, n/a=${na}, lighthouse ${json.lighthouseVersion}`);
    await shootReport(file, {
      title: 'Homework 3 — Lighthouse Accessibility (mobile) on the Vercel deployment',
      subtitle: 'Real Lighthouse CLI run; HTML report saved to evidence/reports/hw3-lighthouse-a11y.report.html',
      steps: [`${code(cmd.replace(`"${base}"`, 'evidence/reports/hw3-lighthouse-a11y'))}`],
      sections: [
        {
          heading: 'Result',
          html: table(['Metric', 'Value'], [
            ['Accessibility score', `<b>${score}</b> / 100`],
            ['Lighthouse version', esc(json.lighthouseVersion)],
            ['Form factor / screen emulation', esc(`${json.configSettings.formFactor} · ${json.configSettings.screenEmulation.width}×${json.configSettings.screenEmulation.height}`)],
            ['Final URL', esc(json.finalDisplayedUrl)],
            ['Weighted audits passed / failed', `${passed} / ${failed.length}`],
            ['Manual checks (not scored) / not applicable', `${manual} / ${na}`],
          ]),
        },
        ...(failed.length
          ? [{ heading: 'Failed audits', html: table(['Audit', 'Weight', 'Title'], failed.map((a) => [code(a.id), String(a.weight), esc(a.title)])) }]
          : []),
        { heading: 'Lighthouse report (rendered)', html: img(shot, 'evidence/reports/hw3-lighthouse-a11y.report.html') },
      ],
      verdicts: [{ text: `Accessibility score ${score} ≥ ${LH_MIN}`, pass }],
    });
  });
}

// ===========================================================================
// B. Exactly one WebSocket across 20 messages (production)
// ===========================================================================
async function singleWebSocket() {
  const file = 'hw3-single-websocket-prod.png';
  await scenario(file, 'HW3-B', 'HW3 — single WebSocket across 20 messages (production)', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const t0 = Date.now();
    const sockets = [];
    page.on('websocket', (ws) => {
      const s = { url: mask(ws.url()), opened: Date.now() - t0, closed: null, frames: 0, channels: new Set() };
      sockets.push(s);
      ws.on('framereceived', ({ payload }) => {
        try {
          const msg = JSON.parse(payload);
          if (msg.event === 'chat-message') { s.frames += 1; s.channels.add(msg.channel); }
        } catch { /* binary / ping */ }
      });
      ws.on('close', () => (s.closed = Date.now() - t0));
    });
    try {
      await page.goto(WEB_URL, { waitUntil: 'load' });
      await page.getByRole('button', { name: 'Continue as guest' }).click({ timeout: 20_000 });
      await page.locator('.auth-bar__user').waitFor({ timeout: 30_000 });
      const who = (await page.locator('.auth-bar__user').innerText()).trim();
      await page.click('#tab-chat');
      const room = (await page.locator('.chat-main__title').innerText()).trim();
      await page.locator('.chat__status', { hasText: 'Live' }).waitFor({ timeout: 30_000 });
      await sleep(1500);
      const openBefore = sockets.filter((s) => s.closed === null).length;

      const burst = await run(`npm run burst -- appeal ${BURST_COUNT}`, SERVER_DIR);
      await sleep(3000);
      const uiBurst = await page.locator('.chat-msg', { hasText: 'Telemetry frame #' }).count();
      await page.locator('.chat-msg').last().scrollIntoViewIfNeeded().catch(() => {});
      const shot = await page.screenshot();

      const pusherOpen = sockets.filter((s) => s.closed === null && /ws-[^/]*\.pusher\.com/.test(s.url));
      const allOpen = sockets.filter((s) => s.closed === null);
      const frames = pusherOpen[0]?.frames ?? 0;
      const oneSocket = pusherOpen.length === 1 && allOpen.length === 1;
      const pass = burst.code === 0 && oneSocket && frames >= BURST_COUNT;
      record('HW3-B', `Exactly 1 open ws-*.pusher.com socket, ≥ ${BURST_COUNT} chat-message frames`, pass,
        `open pusher sockets=${pusherOpen.length}, open sockets total=${allOpen.length}, frames=${frames}, UI msgs=${uiBurst}, sockets seen=${sockets.length}, burst exit=${burst.code}`);
      await shootReport(file, {
        title: `Homework 3 — Exactly one WebSocket across ${BURST_COUNT} messages (production)`,
        subtitle: 'Playwright page.on("websocket") + framereceived on the Vercel build; Pusher app key masked',
        steps: [
          `Open ${esc(WEB_URL)}, "Continue as guest" (${esc(who)}), open Chat → room "${esc(room)}", wait for "Live". Open sockets before burst: ${openBefore}.`,
          `Run ${code(`npm run burst -- appeal ${BURST_COUNT}`)} in server/ (${BURST_COUNT} ${code('chat-message')} events through Pusher).`,
          'Count open sockets and chat-message frames per socket, and messages rendered in the UI.',
        ],
        sections: [
          {
            heading: 'WebSockets opened by the page',
            html: table(['#', 'URL', 'Opened (ms)', 'Closed (ms)', 'chat-message frames', 'Channels'], sockets.map((s, i) => [
              String(i + 1), code(s.url.replace(/\?.*/, '?…')), String(s.opened),
              s.closed === null ? '<span class="ok">open</span>' : String(s.closed), String(s.frames), esc([...s.channels].join(', ')),
            ])),
          },
          { heading: 'npm run burst (captured)', html: pre(burst.out.trim()) },
          { heading: 'Chat UI after the burst (production)', html: img(shot, `Chat tab, room ${room}`) },
        ],
        verdicts: [
          { text: `Open ws-*.pusher.com sockets: ${pusherOpen.length} (all open sockets: ${allOpen.length})`, pass: oneSocket },
          { text: `chat-message frames on that socket: ${frames} ≥ ${BURST_COUNT}`, pass: frames >= BURST_COUNT },
          { text: `Burst script exited 0 (UI rendered ${uiBurst} burst messages)`, pass: burst.code === 0 },
        ],
        notes: ['Production build (no StrictMode double-mount), so no transient extra socket is expected.'],
      });
    } finally {
      await context.close();
    }
  });
}

// ===========================================================================
// C. 401 guard on POST /api/v2/chat/appeal/messages (production)
// ===========================================================================
async function tokenGuard() {
  const file = 'hw3-token-401.png';
  await scenario(file, 'HW3-C', 'HW3 — 401 on missing / invalid token (production)', async () => {
    const url = `${API_URL}/api/v2/chat/appeal/messages`;
    const body = `-H "Content-Type: application/json" -d "{\\"text\\":\\"hw3 401 probe\\"}"`;
    const cases = [
      { name: 'No Authorization header', cmd: `curl.exe -s -i -X POST ${body} ${url}`, want: 'Missing Bearer token' },
      { name: 'Authorization: Bearer fake.token.value', cmd: `curl.exe -s -i -X POST -H "Authorization: Bearer fake.token.value" ${body} ${url}`, want: 'Invalid token' },
    ];
    for (const c of cases) {
      const r = await run(c.cmd);
      c.out = r.out.trim();
      c.status = Number(c.out.match(/^HTTP\/[\d.]+ (\d{3})/m)?.[1]);
      const json = c.out.slice(c.out.lastIndexOf('\n') + 1);
      try { c.error = JSON.parse(json).error; } catch { c.error = json; }
      c.pass = c.status === 401 && c.error === c.want;
    }
    const pass = cases.every((c) => c.pass);
    record('HW3-C', '401 Missing Bearer token / 401 Invalid token', pass,
      cases.map((c) => `${c.status} "${c.error}"`).join(' · '));
    await shootReport(file, {
      title: 'Homework 3 — verifyFirebaseToken guard on the Railway backend',
      subtitle: `POST ${url} — terminal output of curl.exe captured in this run`,
      sections: cases.map((c) => ({ heading: `${c.name}`, html: `<p>${code(c.cmd)}</p>${pre(c.out)}` })),
      verdicts: cases.map((c) => ({ text: `${c.name} → ${c.status} "${c.error}" (expected 401 "${c.want}")`, pass: c.pass })),
      notes: ['The request body is never read: the middleware rejects before the route handler and before any database write.'],
    });
  });
}

// ===========================================================================
// D. ChatWorkspace on production: @container 600px drawer, aria-expanded, 44px targets, contrast
// ===========================================================================
/** In-page: WCAG contrast of an element's text against the first opaque background up the tree */
const contrastOf = (el) => {
  const parse = (c) => (c.match(/[\d.]+/g) ?? []).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const fg = parse(getComputedStyle(el).color);
  let node = el;
  let bg = [255, 255, 255];
  while (node) {
    const c = parse(getComputedStyle(node).backgroundColor);
    if (c.length >= 3 && (c[3] === undefined || c[3] > 0.95)) { bg = c; break; }
    node = node.parentElement;
  }
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return { ratio: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100, fg: getComputedStyle(el).color, bg: `rgb(${bg.slice(0, 3).join(', ')})` };
};

async function workspace() {
  const file = shotName('hw3-chat-workspace-prod.png');
  await scenario(file, 'HW3-D', 'HW3 — ChatWorkspace drawer, 44px targets, contrast (production)', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    try {
      await page.goto(WEB_URL, { waitUntil: 'load' });
      await page.getByRole('button', { name: 'Continue as guest' }).click({ timeout: 20_000 });
      await page.locator('.auth-bar__user').waitFor({ timeout: 30_000 });
      await page.click('#tab-chat');
      await page.locator('.chat__status', { hasText: 'Live' }).waitFor({ timeout: 30_000 });
      await page.locator('.chat-msg').first().waitFor({ timeout: 15_000 }).catch(() => {});

      const layout = () => page.evaluate(() => {
        const toggle = document.querySelector('.drawer-toggle');
        const nav = document.querySelector('.chat-drawer');
        const box = (el) => (el ? el.getBoundingClientRect() : null);
        const shown = (el) => !!el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && box(el).width > 0;
        return {
          container: Math.round(box(document.querySelector('.chat-workspace-container')).width),
          toggleVisible: shown(toggle),
          ariaExpanded: toggle?.getAttribute('aria-expanded'),
          ariaControlsOk: !!toggle && document.getElementById(toggle.getAttribute('aria-controls')) === nav,
          navVisible: shown(nav),
        };
      });

      const wide = await layout();
      const wideShot = await page.locator('.chat-workspace-container').screenshot();

      await page.setViewportSize({ width: 375, height: 812 });
      await sleep(400);
      const narrowClosed = await layout();
      const narrowClosedShot = await page.screenshot();
      await page.locator('.drawer-toggle').click();
      await sleep(400);
      const narrowOpen = await layout();
      const narrowOpenShot = await page.screenshot();

      // 44×44 targets and text contrast, measured in the narrow layout with the drawer open, in BOTH themes
      const measure = () => page.evaluate((contrastSrc) => {
        const contrast = new Function(`return (${contrastSrc})`)();
        const size = (sel, label) => [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().width > 0).map((e) => {
          const r = e.getBoundingClientRect();
          return { label: label ?? sel, text: (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) };
        });
        const targets = [
          ...size('.drawer-toggle'), ...size('.chat-drawer__room'),
          ...size('.composer__send'),
          ...size('[role="tab"]', 'tab'),
        ];
        const texts = [
          ['.chat-msg__text', 'Message text (bubble)'], ['.chat-msg__sender', 'Sender name'], ['.chat-msg__meta time, .chat-msg__time', 'Timestamp'],
          ['.chat-msg--own .chat-msg__text', 'Own message text'], ['.chat__status', 'Connection status'], ['.chat-drawer__desc', 'Room description'], ['.composer__counter', 'Composer counter'],
        ].map(([sel, label]) => { const el = document.querySelector(sel); return el ? { label, sel, ...contrast(el) } : { label, sel, missing: true }; });
        // No own message on screen (the check never posts): measure a temporary DOM clone with the own-bubble class
        const ownRow = texts.find((t) => t.sel === '.chat-msg--own .chat-msg__text');
        const sample = document.querySelector('.chat-msg');
        if (ownRow?.missing && sample) {
          const clone = sample.cloneNode(true);
          clone.classList.add('chat-msg--own');
          sample.parentElement.appendChild(clone);
          Object.assign(ownRow, { missing: false, ...contrast(clone.querySelector('.chat-msg__text')), label: 'Own message text (DOM clone with .chat-msg--own)' });
          clone.remove();
        }
        return { theme: document.documentElement.dataset.theme, targets, texts };
      }, contrastOf.toString());
      const themeRuns = [await measure()];
      await page.locator('.theme-toggle').click();
      await sleep(400);
      themeRuns.push(await measure());
      await page.locator('.theme-toggle').click(); // restore
      await sleep(300);
      const metrics = { targets: themeRuns[0].targets, texts: themeRuns.flatMap((r) => r.texts.map((t) => ({ ...t, theme: r.theme }))) };

      await page.locator('.chat-drawer__room').first().click();
      await sleep(300);
      const afterPick = await layout();

      const containerOk = wide.container >= 600 && !wide.toggleVisible && wide.navVisible
        && narrowClosed.container < 600 && narrowClosed.toggleVisible && !narrowClosed.navVisible;
      const ariaOk = narrowClosed.ariaExpanded === 'false' && narrowOpen.ariaExpanded === 'true' && narrowOpen.navVisible
        && narrowOpen.ariaControlsOk && afterPick.ariaExpanded === 'false';
      const smallTargets = metrics.targets.filter((t) => t.w < 44 || t.h < 44);
      const measured = metrics.texts.filter((t) => !t.missing);
      const lowContrast = measured.filter((t) => t.ratio < 4.5);
      const pass = containerOk && ariaOk && smallTargets.length === 0 && lowContrast.length === 0 && measured.length > 0;
      record('HW3-D', '@container drawer at 600px + aria-expanded; targets ≥ 44px; contrast ≥ 4.5:1', pass,
        `wide container=${wide.container}px sidebar=${wide.navVisible} toggle=${wide.toggleVisible}; narrow=${narrowClosed.container}px aria-expanded ${narrowClosed.ariaExpanded}→${narrowOpen.ariaExpanded}→${afterPick.ariaExpanded}; `
        + `targets<44=${smallTargets.length}/${metrics.targets.length}; contrast<4.5=${lowContrast.map((t) => `${t.theme}:${t.label}=${t.ratio}`).join(', ') || 'none'}; min=${Math.min(...measured.map((t) => t.ratio))}`);

      await shootReport(file, {
        title: 'Homework 3 — ChatWorkspace on production: container query, drawer, WCAG checks',
        subtitle: 'Playwright on the Vercel build at 1280×900 and 375×812; sizes from getBoundingClientRect, contrast from computed colours',
        steps: [
          '"Continue as guest" → Chat. Measure the workspace container width, sidebar and toggle visibility at 1280px.',
          'Resize to 375px: drawer must collapse behind the toggle (aria-expanded="false"). Click toggle → "true", drawer visible. Pick a room → "false".',
          'Measure every interactive target in the chat (≥ 44×44 px) and the text/background contrast of the chat text (≥ 4.5:1) in the dark theme, then again after the theme toggle (light).',
        ],
        sections: [
          {
            heading: 'Layout states',
            html: table(['State', 'Container width', 'Sidebar/drawer visible', 'Toggle visible', 'aria-expanded'], [
              ['1280px viewport', `${wide.container}px`, String(wide.navVisible), String(wide.toggleVisible), esc(wide.ariaExpanded)],
              ['375px, drawer closed', `${narrowClosed.container}px`, String(narrowClosed.navVisible), String(narrowClosed.toggleVisible), esc(narrowClosed.ariaExpanded)],
              ['375px, after toggle click', `${narrowOpen.container}px`, String(narrowOpen.navVisible), String(narrowOpen.toggleVisible), `${esc(narrowOpen.ariaExpanded)} (aria-controls → drawer: ${narrowOpen.ariaControlsOk})`],
              ['375px, after picking a room', `${afterPick.container}px`, String(afterPick.navVisible), String(afterPick.toggleVisible), esc(afterPick.ariaExpanded)],
            ]),
          },
          { heading: 'Wide layout (1280px): rooms sidebar + conversation', html: img(wideShot, '.chat-workspace-container at 1280px') },
          {
            heading: 'Narrow layout (375px): drawer closed → open',
            html: `<div style="display:flex;gap:12px">${img(narrowClosedShot, 'aria-expanded="false"')}${img(narrowOpenShot, 'aria-expanded="true"')}</div>`,
          },
          {
            heading: 'Touch targets (375px, drawer open)',
            html: table(['Target', 'Label', 'Width', 'Height', '≥ 44×44'], metrics.targets.map((t) => [
              code(t.label), esc(t.text), `${t.w}px`, `${t.h}px`, t.w >= 44 && t.h >= 44 ? '<span class="ok">yes</span>' : '<b>NO</b>',
            ])),
          },
          {
            heading: 'Text contrast',
            html: table(['Theme', 'Text', 'Selector', 'Foreground', 'Background', 'Ratio', '≥ 4.5:1'], metrics.texts.map((t) => (t.missing
              ? [esc(t.theme), esc(t.label), code(t.sel), '—', '—', 'not on screen', '—']
              : [esc(t.theme), esc(t.label), code(t.sel), esc(t.fg), esc(t.bg), `${t.ratio}:1`, t.ratio >= 4.5 ? '<span class="ok">yes</span>' : '<b>NO</b>']))),
          },
        ],
        verdicts: [
          { text: `Container query: sidebar at ${wide.container}px, drawer + toggle at ${narrowClosed.container}px`, pass: containerOk },
          { text: `aria-expanded follows the drawer: ${narrowClosed.ariaExpanded} → ${narrowOpen.ariaExpanded} → ${afterPick.ariaExpanded}`, pass: ariaOk },
          { text: `Targets under 44×44 px: ${smallTargets.length} of ${metrics.targets.length}`, pass: smallTargets.length === 0 },
          { text: `Text below 4.5:1 (dark + light theme): ${lowContrast.length} of ${measured.length} measured${lowContrast.length ? ` — ${lowContrast.map((t) => `${t.theme}: ${t.label} ${t.ratio}:1`).join('; ')}` : ''}`, pass: lowContrast.length === 0 && measured.length > 0 },
        ],
        notes: ['The check never posts to production. If no own message is on screen, an existing message is cloned in the DOM with class chat-msg--own, measured with the production CSS, and removed.'],
      });
    } finally {
      await context.close();
    }
  });
}

// ===========================================================================
// E. CORS allowlist on production
// ===========================================================================
async function cors() {
  const file = 'hw3-cors-prod.png';
  await scenario(file, 'HW3-E', 'HW3 — CORS allowlist (production)', async () => {
    const good = new URL(WEB_URL).origin;
    const bad = 'https://evil.example';
    const health = `${API_URL}/api/health`;
    const cases = [
      { name: `Preflight from ${good}`, cmd: `curl.exe -s -i -X OPTIONS -H "Origin: ${good}" -H "Access-Control-Request-Method: POST" ${API_URL}/api/v2/chat/appeal/messages`, status: 204, acao: good },
      { name: `Preflight from ${bad}`, cmd: `curl.exe -s -i -X OPTIONS -H "Origin: ${bad}" -H "Access-Control-Request-Method: POST" ${API_URL}/api/v2/chat/appeal/messages`, status: 403, acao: null },
      { name: `GET /api/health from ${good}`, cmd: `curl.exe -s -i -H "Origin: ${good}" ${health}`, status: 200, acao: good },
      { name: `GET /api/health from ${bad}`, cmd: `curl.exe -s -i -H "Origin: ${bad}" ${health}`, status: 200, acao: null },
    ];
    for (const c of cases) {
      const r = await run(c.cmd);
      c.out = r.out.trim();
      c.got = Number(c.out.match(/^HTTP\/[\d.]+ (\d{3})/m)?.[1]);
      c.gotAcao = c.out.match(/^access-control-allow-origin:\s*(.+)$/im)?.[1]?.trim() ?? null;
      c.pass = c.got === c.status && c.gotAcao === c.acao;
    }
    const pass = cases.every((c) => c.pass);
    record('HW3-E', 'CORS: allowlisted origin gets ACAO, unknown origin refused', pass,
      cases.map((c) => `${c.got}/${c.gotAcao ?? 'no ACAO'}`).join(' · '));
    await shootReport(file, {
      title: 'Homework 3 — CORS allowlist on the Railway backend',
      subtitle: 'curl.exe with an allowlisted Origin (the Vercel frontend) and an unknown one; terminal output captured in this run',
      sections: [
        {
          heading: 'Summary',
          html: table(['Request', 'Status (expected)', 'Access-Control-Allow-Origin (expected)'], cases.map((c) => [
            esc(c.name), `${c.got} (${c.status})`, `${esc(c.gotAcao ?? 'absent')} (${esc(c.acao ?? 'absent')})`,
          ])),
        },
        ...cases.map((c) => ({ heading: c.name, html: `<p>${code(c.cmd)}</p>${pre(c.out)}` })),
      ],
      verdicts: cases.map((c) => ({ text: `${c.name} → ${c.got}, ACAO ${c.gotAcao ?? 'absent'}`, pass: c.pass })),
      notes: ['A non-preflight GET from an unknown origin still returns 200 to curl; the browser blocks the page from reading it because no Access-Control-Allow-Origin header is sent.'],
    });
  });
}

// ===========================================================================
// F. Zero hardcoded secrets: no .env tracked, no .env value in tracked files or git history
// ===========================================================================
async function secrets() {
  const file = 'hw3-no-secrets.png';
  await scenario(file, 'HW3-F', 'HW3 — zero hardcoded secrets', async () => {
    const tracked = (await run('git ls-files')).out.split('\n').map((s) => s.trim()).filter(Boolean);
    const envTracked = tracked.filter((f) => /(^|\/)\.env($|\.)/.test(f) && !f.endsWith('.env.example'));
    const envFiles = [['.env', path.join(ROOT, '.env')], ['server/.env', path.join(SERVER_DIR, '.env')]];
    const publicValues = new Set(Object.entries(readEnv(path.join(ROOT, '.env'))).filter(([k]) => k.startsWith('VITE_')).map(([, v]) => v));
    const rows = [];
    for (const [label, p] of envFiles) {
      for (const [name, value] of Object.entries(readEnv(p))) {
        if (!value || value.length < 8 || /^(\d+|true|false|localhost|development|production)$/i.test(value)) continue;
        // Values are passed through a temp-free pipe: git grep reads the pattern from stdin (-f -)
        const headFiles = await new Promise((resolve) => {
          const child = spawn('git', ['grep', '-I', '-l', '-F', '-f', '-', 'HEAD'], { cwd: ROOT });
          let out = '';
          child.stdout.on('data', (d) => (out += d));
          child.on('close', () => resolve(out.split('\n').filter(Boolean).map((f) => f.replace(/^HEAD:/, ''))));
          child.stdin.end(value);
        });
        const inHistory = await new Promise((resolve) => {
          const child = spawn('git', ['log', '--all', '--oneline', `-S${value}`], { cwd: ROOT });
          let out = '';
          child.stdout.on('data', (d) => (out += d));
          child.on('close', () => resolve(out.split('\n').filter(Boolean).length));
        });
        // A URL with no user:password (localhost proxy target, public API URL) is configuration, not a secret
        let kind = 'secret / key';
        try { const u = new URL(value); if (!u.username && !u.password) kind = `URL without credentials (${/^(localhost|127\.0\.0\.1)$/.test(u.hostname) ? 'local' : 'public host'})`; } catch { /* not a URL */ }
        // VITE_* values ship in the public bundle (Firebase web config, Pusher key): they must not be hardcoded
        // in source, but captured reports of the live site (evidence/) may contain them
        if (kind === 'secret / key' && publicValues.has(value)) kind = 'public (VITE_* / shipped in bundle)';
        const isPublic = kind !== 'secret / key';
        const inHead = (isPublic ? headFiles.filter((f) => !f.startsWith('evidence/')) : headFiles).length;
        rows.push({ label, name, kind, secret: !isPublic, inHead, inHistory: isPublic ? 0 : inHistory });
      }
    }
    // URLs without credentials are configuration; findings = secrets anywhere, or VITE_* values hardcoded in source
    const leaks = rows.filter((r) => (r.secret || r.kind.startsWith('public (')) && (r.inHead || r.inHistory));
    const secretRows = rows.filter((r) => r.secret);
    const ignore = (await run('git check-ignore -v .env server/.env')).out.trim();
    const pass = envTracked.length === 0 && leaks.length === 0 && secretRows.length > 0;
    record('HW3-F', 'No .env tracked; no secret in HEAD/history; no public VITE_* value hardcoded in source', pass,
      `tracked .env files=${envTracked.length}, secrets checked=${secretRows.length}, public values checked=${rows.length - secretRows.length}, findings=${leaks.length}`);
    await shootReport(file, {
      title: 'Homework 3 — zero hardcoded secrets',
      subtitle: 'Each value of .env / server/.env is searched in HEAD (git grep -F) and in every commit (git log --all -S). Values are never printed.',
      sections: [
        { heading: 'git ls-files: .env files tracked', html: pre(envTracked.length ? envTracked.join('\n') : '(none — only .env.example files are tracked)') },
        { heading: 'git check-ignore -v .env server/.env', html: pre(ignore || '(no output)') },
        {
          heading: 'Values searched (names only)',
          html: table(['File', 'Variable', 'Kind', 'Files in HEAD containing the value (public: outside evidence/)', 'Commits adding/removing the value (secrets only)'], rows.map((r) => [
            code(r.label), code(r.name), esc(r.kind), String(r.inHead), r.secret ? String(r.inHistory) : '—',
          ])),
        },
      ],
      verdicts: [
        { text: `.env files tracked by git: ${envTracked.length}`, pass: envTracked.length === 0 },
        { text: `Secret values found in HEAD: ${secretRows.filter((r) => r.inHead).length} of ${secretRows.length}`, pass: secretRows.every((r) => !r.inHead) },
        { text: `Secret values found in git history: ${secretRows.filter((r) => r.inHistory).length} of ${secretRows.length}`, pass: secretRows.every((r) => !r.inHistory) },
        { text: `Public VITE_* values hardcoded in source (outside evidence/): ${rows.filter((r) => !r.secret && r.kind.startsWith('public (') && r.inHead).length}`, pass: rows.filter((r) => !r.secret && r.kind.startsWith('public (')).every((r) => !r.inHead) },
      ],
      notes: [
        'Credential-free URLs (the Vite proxy target http://localhost:5000, the public Railway API URL, a local mongodb://127.0.0.1 URI) are expected in .env.example / README / vite.config.js and do not count as leaks. A URL carrying user:password is treated as a secret.',
        'VITE_* values (Firebase web config, Pusher key) are public by design and end up in the built bundle; the check proves they are injected from env at build time, not committed.',
      ],
    });
  });
}

// ===========================================================================
async function main() {
  mkdirSync(REPORT_DIR, { recursive: true });
  browser = await chromium.launch();
  browserLabel = `Chromium ${browser.version()} (Playwright, headless)`;
  try {
    const steps = { lighthouse, websocket: singleWebSocket, token: tokenGuard, workspace, cors, secrets };
    const picked = process.argv.slice(2).filter((a) => a in steps);
    for (const name of picked.length ? picked : Object.keys(steps)) await steps[name]();
  } finally {
    await browser.close();
  }
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} HW3 checks PASSED`);
  process.exitCode = failed.length ? 1 : 0;
}

await main();
