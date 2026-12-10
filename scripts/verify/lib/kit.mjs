// Shared helpers for the evidence scripts (hw1.mjs, hw2.mjs, hw3.mjs; ex0.mjs / evidence.mjs use evidencePath()).
//
// - EVIDENCE maps every logical image name to its place in evidence/ (see evidence/README.md),
//   so scripts keep short names and the folder layout lives in ONE table.
// - mask() hides every .env secret, Pusher app keys in URLs, JWTs and MongoDB URIs in reports and logs.
// - reportHtml()/shootReport() render a report page from data measured in the same run and screenshot it.

import { spawn, execSync } from 'node:child_process';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { chromium } from 'playwright';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const SERVER_DIR = path.join(ROOT, 'server');
export const EVIDENCE_DIR = path.join(ROOT, 'evidence');

// ---------------------------------------------------------------------------
// Evidence layout: logical name → path under evidence/ (ordered as a reviewer should view them)
// ---------------------------------------------------------------------------
export const EVIDENCE = Object.freeze({
  // Exercises
  'ex0.1-profiler-tabs.png': 'exercises/ex0.1/01-profiler-tabs.png',
  'ex0.1-profiler-same-tab.png': 'exercises/ex0.1/02-profiler-same-tab.png',
  'ex0.2-evidence-desktop.png': 'exercises/ex0.2/01-evidence-desktop.png',
  'ex0.2-mobile.png': 'exercises/ex0.2/02-evidence-mobile.png',
  'ex0.2-profiler-page.png': 'exercises/ex0.2/03-profiler-page-change.png',
  'ex0.2-network-abort.png': 'exercises/ex0.2/04-network-abort.png',
  'ex1.1-rapid-scroll.png': 'exercises/ex1.1/01-rapid-scroll-single-playback.png',
  'ex1.1-performance.png': 'exercises/ex1.1/02-performance-fps.png',
  'ex1.1-lighthouse-cls.png': 'exercises/ex1.1/03-layout-shift-cls.png',
  'ex1.2-stress.png': 'exercises/ex1.2/01-stress-100-parallel-inc.png',
  'ex1.2-compass.png': 'exercises/ex1.2/02-compass-document.png',
  'ex2.1-single-websocket.png': 'exercises/ex2.1/01-single-websocket.png',
  'ex2.2-change-stream.png': 'exercises/ex2.2/01-change-stream.png',
  'ex2.2-e2e.png': 'exercises/ex2.2/02-end-to-end-two-clients.png',
  'ex3.1-webmcp.png': 'exercises/ex3.1/01-search-evidence-clips.png',
  'ex3.2-consent.png': 'exercises/ex3.2/01-send-support-message-consent.png',
  // Sprints
  'sprint2-endorse.png': 'sprints/01-sprint2-endorse.png',
  'sprint2-stress.png': 'sprints/02-sprint2-stress.png',
  // Homework 1
  'hw1-hud-badges.png': 'homework-1/01-hud-three-badges.png',
  'hw1-sign-appeal.png': 'homework-1/02-sign-appeal-201-then-409.png',
  'hw1-filters.png': 'homework-1/03-player-stage-filters.png',
  'hw1-case-timeline.png': 'homework-1/04-case-timeline-sourced.png',
  // Homework 2
  'hw2-read-tools.png': 'homework-2/01-four-read-only-tools.png',
  'hw2-draft-consent.png': 'homework-2/02-draft-appeal-consent-and-staged.png',
  'hw2-injection.png': 'homework-2/03-injection-refused-and-flagged.png',
  'hw2-rate-limit.png': 'homework-2/04-rate-limit-429.png',
  'hw2-discovery.png': 'homework-2/05-telemetry-endpoint-llms-robots.png',
  // Homework 3
  'hw3-app-production.png': 'homework-3/01-app-on-production.png',
  'hw3-chat-workspace-prod.png': 'homework-3/02-chat-workspace-drawer-wcag.png',
  'hw3-single-websocket-prod.png': 'homework-3/03-single-websocket-20-messages.png',
  'hw3-token-401.png': 'homework-3/04-token-guard-401.png',
  'hw3-cors-prod.png': 'homework-3/05-cors-allowlist.png',
  'hw3-no-secrets.png': 'homework-3/06-no-hardcoded-secrets.png',
  'hw3-lighthouse-a11y.png': 'homework-3/07-lighthouse-accessibility.png',
  'hw3-chat-workspace-local.png': 'homework-3/08-contrast-fix-local.png',
});

/** Absolute path for a logical evidence name (creates the folder). Unknown names land in evidence/ as-is. */
export function evidencePath(name) {
  const rel = EVIDENCE[name] ?? name;
  const abs = path.join(EVIDENCE_DIR, rel);
  mkdirSync(path.dirname(abs), { recursive: true });
  return abs;
}
export const evidenceRel = (name) => `evidence/${EVIDENCE[name] ?? name}`;

// ---------------------------------------------------------------------------
// Secrets + small utils
// ---------------------------------------------------------------------------
export const readEnv = (p) => (existsSync(p) ? parseEnv(readFileSync(p, 'utf8')) : {});
export const webEnv = readEnv(path.join(ROOT, '.env'));
export const serverEnv = readEnv(path.join(SERVER_DIR, '.env'));

const SECRET_VALUES = Object.entries({ ...webEnv, ...serverEnv })
  .filter(([k, v]) => /KEY|SECRET|APP_ID|TOKEN|PROJECT_ID|AUTH_DOMAIN|URI|SALT/.test(k) && v && v.length >= 6)
  .map(([, v]) => v)
  .sort((a, b) => b.length - a.length);

export const mask = (input) => {
  let s = String(input);
  for (const v of SECRET_VALUES) s = s.split(v).join('•••');
  return s
    .replace(/\/app\/[^/?\s]+/g, '/app/•••')
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<JWT •••>')
    .replace(/mongodb(\+srv)?:\/\/[^\s'"]+/g, 'mongodb://•••');
};
export const log = (...a) => console.log(mask(a.join(' ')));
export const esc = (s) => mask(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const json = (v) => JSON.stringify(v, null, 2);

/** Runs a shell command; resolves { code, out } with stdout+stderr masked */
export function run(cmd, cwd = ROOT) {
  return new Promise((resolve) => {
    const child = spawn(cmd, { cwd, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ code, out: mask(out.replace(/\r(?!\n)/g, '\n')) }));
  });
}

// ---------------------------------------------------------------------------
// Local servers (backend + Vite dev) — reused if already up, otherwise started and stopped afterwards
// ---------------------------------------------------------------------------
export const LOCAL_WEB = 'http://localhost:5173/';
export const LOCAL_API = `http://localhost:${serverEnv.PORT || 5000}`;

async function waitFor(check, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check().catch(() => false)) return;
    await sleep(300);
  }
  throw new Error(`${label} not ready within ${timeoutMs} ms`);
}

// Dev server for the checks: same-origin /api through the Vite proxy to the LOCAL backend, even if .env
// sets VITE_API_BASE_URL to the production API (process env wins over .env in Vite).
export const LOCAL_WEB_ENV = { ...process.env, VITE_API_BASE_URL: '' };

function startProcess(cwd, cmd, tag, env = process.env) {
  const child = spawn(cmd, { cwd, shell: true, env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (d) => process.stdout.write(mask(`[${tag}] ${d}`)));
  child.stderr.on('data', (d) => process.stderr.write(mask(`[${tag}] ${d}`)));
  return child;
}

function stopProcess(child, tag) {
  if (!child || child.exitCode !== null) return;
  try {
    // /T kills the whole tree (npm → node --watch → node), otherwise the server keeps the port
    if (process.platform === 'win32') execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' });
    else child.kill('SIGTERM');
    log(`[${tag}] stopped`);
  } catch (err) {
    log(`[${tag}] could not stop: ${err.message}`);
  }
}

/** Starts what is not running; returns a stop() that only stops what this call started */
export async function ensureLocalServers() {
  const backendUp = async () => (await (await fetch(`${LOCAL_API}/api/health`)).json()).db === 'up';
  const webUp = async () => (await fetch(LOCAL_WEB)).ok;
  const started = [];
  if (!(await backendUp().catch(() => false))) {
    log('[api] starting server: npm run dev …');
    started.push(['api', startProcess(SERVER_DIR, 'npm run dev', 'api')]);
    await waitFor(backendUp, 60_000, 'Backend');
  } else log(`[api] reusing backend at ${LOCAL_API}`);
  if (!(await webUp().catch(() => false))) {
    log('[web] starting vite: npm run dev …');
    started.push(['web', startProcess(ROOT, 'npm run dev -- --port 5173 --strictPort', 'web', LOCAL_WEB_ENV)]);
    await waitFor(webUp, 60_000, 'Vite dev server');
  } else log(`[web] reusing dev server at ${LOCAL_WEB}`);
  return () => started.reverse().forEach(([tag, child]) => stopProcess(child, tag));
}

export async function launchBrowser() {
  const browser = await chromium.launch();
  return { browser, label: `Chromium ${browser.version()} (Playwright, headless)` };
}

// ---------------------------------------------------------------------------
// Report pages
// ---------------------------------------------------------------------------
export const table = (columns, rows, empty = 'No rows recorded') =>
  `<table><thead><tr>${columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${
    rows.length
      ? rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')
      : `<tr><td colspan="${columns.length}" class="empty">${esc(empty)}</td></tr>`
  }</tbody></table>`;
export const pre = (text) => `<pre>${esc(text)}</pre>`;
export const code = (s) => `<code>${esc(s)}</code>`;
export const img = (buf, caption) =>
  `<figure><img src="data:image/png;base64,${buf.toString('base64')}"><figcaption>${esc(caption)}</figcaption></figure>`;
export const imgRow = (items) => `<div class="row">${items.map(([b, c]) => img(b, c)).join('')}</div>`;
export const ok = (pass) => (pass ? '<span class="ok">yes</span>' : '<b class="bad">NO</b>');

/**
 * One reporter per script run.
 * meta: [[label, value], …] rows shown in every report header (app URL, backend, browser…).
 */
export function createReporter({ scriptName, meta = [] }) {
  const runStartedAt = new Date();
  const stamp = runStartedAt.toLocaleString('sv-SE');
  const results = [];

  const record = (id, label, pass, detail) => {
    results.push({ id, label, pass, detail: mask(detail) });
    log(`${pass ? 'PASS' : 'FAIL'}  ${id}  ${label}  ${detail}`);
  };

  const reportHtml = ({ title, subtitle, steps = [], sections = [], verdicts, notes = [] }) => {
    const overall = verdicts.every((v) => v.pass);
    const metaRows = [['Run at', `${stamp} (${runStartedAt.toISOString()})`], ...(typeof meta === 'function' ? meta() : meta)];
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
<div class="meta">${metaRows.map(([k, v]) => `<b>${esc(k)}</b><span>${esc(v)}</span>`).join('')}</div>
${steps.length ? `<h2>Steps</h2><ol>${steps.map((s) => `<li>${s}</li>`).join('')}</ol>` : ''}
${sections.map((s) => `<h2>${esc(s.heading)}</h2>${s.html}`).join('')}
<h2>Verdicts</h2>
${verdicts.map((v) => `<div class="verdict ${v.pass ? 'PASS' : 'FAIL'}">${esc(v.text)} → ${v.pass ? 'PASS' : 'FAIL'}</div>`).join('')}
${notes.map((n) => `<p class="notes">${n}</p>`).join('')}
<footer>Generated by ${esc(scriptName)} via Playwright — ${esc(stamp)} · ${esc(os.version())} ${esc(os.release())}</footer>
</body></html>`;
  };

  const shootReport = async (browser, name, spec) => {
    const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
    await page.setContent(reportHtml(spec), { waitUntil: 'load' });
    await page.screenshot({ path: evidencePath(name), fullPage: true });
    await page.close();
    log(`[shot] ${evidenceRel(name)}`);
  };

  /** Runs one scenario; an exception still produces a FAIL report image */
  const scenario = async (browser, name, id, label, fn) => {
    try {
      await fn();
    } catch (err) {
      record(id, label, false, `exception: ${err.message}`);
      await shootReport(browser, name, {
        title: label,
        subtitle: 'Scenario crashed before it could finish',
        sections: [{ heading: 'Error', html: pre(err.stack ?? String(err)) }],
        verdicts: [{ text: 'Scenario completed without error', pass: false }],
      });
    }
  };

  const summary = (label) => {
    const failed = results.filter((r) => !r.pass);
    console.log(`\n${results.length - failed.length}/${results.length} ${label} checks PASSED`);
    process.exitCode = failed.length ? 1 : 0;
    return failed.length;
  };

  return { record, results, reportHtml, shootReport, scenario, summary };
}

// ---------------------------------------------------------------------------
// App helpers (same UI on local dev and production)
// ---------------------------------------------------------------------------
export async function signInAsGuest(page) {
  await page.getByRole('button', { name: 'Continue as guest' }).click({ timeout: 20_000 });
  await page.locator('.auth-bar__user').waitFor({ timeout: 30_000 });
  return (await page.locator('.auth-bar__user').innerText()).trim();
}

export async function openChatLive(page) {
  await page.click('#tab-chat');
  await page.locator('.chat__status', { hasText: 'Live' }).waitFor({ timeout: 30_000 });
}
