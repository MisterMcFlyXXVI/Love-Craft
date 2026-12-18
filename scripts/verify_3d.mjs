#!/usr/bin/env node
/**
 * Headless WebGL screenshot gate for Drowned Hollow.
 *
 *   node scripts/verify_3d.mjs                          # game at "/" -> verify_shots/
 *   node scripts/verify_3d.mjs --page models.html       # the GC model gallery
 *   node scripts/verify_3d.mjs --dread 0,50,100         # one shot set per Dread level (?dread=N)
 *   node scripts/verify_3d.mjs --url http://localhost:5173 --page "/?debug=1"
 *
 * Renders at 390x844 (phone portrait) and 480x320 (GBA-ish landscape), writes PNGs to
 * verify_shots/, then prints per-shot health stats and exits 1 on: no WebGL, page errors,
 * console errors, a missing canvas, or a (near-)blank frame. Touch emulation (hasTouch) is
 * enabled on both viewports.
 *
 * For the game page it also captures and checks the Pass 1 save-recovery UI:
 *  - a pre-v13 save produces the reset notice with Export backup and Continue fresh, keeps
 *    the raw save untouched in the backup slot, and hides Continue;
 *  - a failing localStorage save write surfaces the persistent save warning.
 *
 * The app may expose `window.__GC_READY__` (truthy when the first 3D frame is drawn); the
 * script waits for it when present and otherwise just waits for a <canvas> + --wait-ms.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VIEWPORTS = [
  { label: 'portrait', width: 390, height: 844 },
  { label: 'landscape', width: 480, height: 320 },
];
const SAVE_KEY = 'drowned_hollow_save_v1';
const SAVE_BACKUP_KEY = 'drowned_hollow_save_backup_v1';

function parseArgs(argv) {
  const a = { page: '/', url: null, out: path.join(ROOT, 'verify_shots'), dread: [], scale: 1, waitMs: 1200, port: 5199, clean: true };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = () => argv[++i];
    if (k === '--page') a.page = v();
    else if (k === '--url') a.url = v().replace(/\/$/, '');
    else if (k === '--out') a.out = path.resolve(v());
    else if (k === '--dread') a.dread = v().split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
    else if (k === '--scale') a.scale = Number(v());
    else if (k === '--wait-ms') a.waitMs = Number(v());
    else if (k === '--port') a.port = Number(v());
    else if (k === '--keep') a.clean = false;
    else if (k === '-h' || k === '--help') { console.log(HELP); process.exit(0); }
    else throw new Error(`Unknown argument: ${k}`);
  }
  return a;
}
const HELP = 'Usage: node scripts/verify_3d.mjs [--page models.html] [--url URL] [--dread 0,50,100] [--scale 1|2] [--wait-ms N] [--out DIR] [--keep]';

async function startVite(port) {
  // Run vite's JS entry with our own node so kill() hits the real server (npx would leave a grandchild alive).
  const child = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`vite exited early:\n${log}`);
    try { if ((await fetch(base)).ok) return { child, base }; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  child.kill();
  throw new Error(`vite did not start on ${base}:\n${log}`);
}

async function loadChromium() {
  const { chromium } = await import('playwright');
  const exe = process.env.VERIFY_CHROMIUM;
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--no-sandbox'];
  try {
    return await chromium.launch({ args, ...(exe ? { executablePath: exe } : {}) });
  } catch (err) {
    if (existsSync('/opt/pw-browsers/chromium')) return chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' });
    throw new Error(`${err.message}\nHint: run "npx playwright install chromium" or set VERIFY_CHROMIUM=/path/to/chrome`);
  }
}

/** Decode a PNG in a throwaway page and measure it - no image deps needed. */
async function frameStats(browser, png) {
  const page = await browser.newPage();
  const stats = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const seen = new Set();
    let lum = 0, dark = 0;
    for (let i = 0; i < d.length; i += 4) {
      seen.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
      const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      lum += l; if (l < 12) dark++;
    }
    const n = d.length / 4;
    return { distinctColors: seen.size, meanLuma: +(lum / n).toFixed(1), nearBlackPct: +((100 * dark) / n).toFixed(1) };
  }, png.toString('base64'));
  await page.close();
  return stats;
}

const args = parseArgs(process.argv.slice(2));
if (args.clean) await rm(args.out, { recursive: true, force: true });
await mkdir(args.out, { recursive: true });

let vite = null;
let base = args.url;
if (!base) ({ child: vite, base } = await startVite(args.port));
const browser = await loadChromium();
const problems = [];
const report = [];

function wireErrors(page, errors) {
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
}

async function captureShot(page, errors, name, kind = null, extraIssues = []) {
  const hasCanvas = await page.waitForSelector('canvas', { timeout: 15000 }).then(() => true, () => false);
  const gl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    const ctx = c.getContext('webgl2') || c.getContext('webgl');
    if (!ctx) return null;
    const ext = ctx.getExtension('WEBGL_debug_renderer_info');
    return ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'webgl';
  });
  // If the app publishes a ready flag, wait for it (up to 15s).
  const ready = await page.waitForFunction(() => window.__GC_READY__ !== undefined || undefined, null, { timeout: 15000 }).then(
    async (h) => h.jsonValue(), () => false);
  await page.waitForTimeout(args.waitMs);
  const readyInfo = await page.evaluate(() => window.__GC_READY__ ?? null);

  const png = await page.screenshot({ path: path.join(args.out, name) });
  const stats = await frameStats(browser, png);

  const issues = [];
  if (!hasCanvas) issues.push('no <canvas> found');
  if (!gl) issues.push('WebGL unavailable');
  if (errors.length) issues.push(...errors.slice(0, 5));
  if (stats.distinctColors < 8) issues.push(`frame looks blank (${stats.distinctColors} distinct colours)`);
  if (stats.nearBlackPct > 97) issues.push(`frame is ${stats.nearBlackPct}% near-black`);
  issues.push(...extraIssues);
  if (issues.length) problems.push(`${name}: ${issues.join('; ')}`);
  report.push({ file: path.join(path.basename(args.out), name), renderer: gl, ready: ready ? readyInfo : null, ...stats, ok: issues.length === 0, ...(kind ? { kind } : {}) });
}

function gameTarget(searchParams) {
  const target = new URL(args.page, `${base}/`);
  for (const [key, value] of Object.entries(searchParams)) target.searchParams.set(key, value);
  return target.href;
}

try {
  const dreads = args.dread.length ? args.dread : [null];
  const pageName = new URL(args.page, 'http://x').pathname.replace(/^\//, '').replace(/\.html$/, '').replace(/[^\w-]+/g, '_') || 'game';
  const isGamePage = new URL(args.page, 'http://x').pathname === '/';

  for (const dread of dreads) {
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
      const page = await ctx.newPage();
      const errors = [];
      wireErrors(page, errors);

      const target = new URL(args.page, `${base}/`);
      if (dread !== null) target.searchParams.set('dread', String(dread));
      await page.goto(target.href, { waitUntil: 'load' });

      const name = `${pageName}-${vp.label}-${vp.width}x${vp.height}${dread === null ? '' : `-dread${String(dread).padStart(3, '0')}`}.png`;
      await captureShot(page, errors, name);
      await ctx.close();
    }
  }

  if (isGamePage) {
    // Pass 1 recovery UI #1: a pre-v13 save triggers the reset notice; the raw save must stay in backup.
    const oldSaveRaw = JSON.stringify({ version: 12, teeth: 5000, day: 9, note: 'legacy fixture save' });
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
      await ctx.addInitScript(({ saveKey, raw }) => {
        try { if (!localStorage.getItem(saveKey)) localStorage.setItem(saveKey, raw); } catch { /* ignore */ }
      }, { saveKey: SAVE_KEY, raw: oldSaveRaw });
      const page = await ctx.newPage();
      const errors = [];
      wireErrors(page, errors);
      await page.goto(gameTarget({ autostart: '1', minute: '810', freeze: '1' }), { waitUntil: 'load' });

      const extraIssues = [];
      try {
        await page.locator('#save-notice').waitFor({ state: 'visible', timeout: 8000 });
        const notice = await page.evaluate(({ backupKey }) => ({
          title: document.getElementById('save-notice-title')?.textContent?.trim() ?? '',
          buttons: [...document.querySelectorAll('#save-notice button')].map((b) => b.textContent?.trim() ?? ''),
          continueDisplay: getComputedStyle(document.getElementById('btn-continue')).display,
          backup: localStorage.getItem(backupKey),
        }), { backupKey: SAVE_BACKUP_KEY });
        if (!/reset/i.test(notice.title)) extraIssues.push(`reset notice title missing: ${JSON.stringify(notice.title)}`);
        if (!notice.buttons.some((t) => /export/i.test(t))) extraIssues.push('reset notice has no Export button');
        if (!notice.buttons.some((t) => /continue fresh/i.test(t))) extraIssues.push('reset notice has no Continue fresh button');
        if (notice.continueDisplay !== 'none') extraIssues.push('Continue button is still visible after reset');
        if (notice.backup !== oldSaveRaw) extraIssues.push('raw reset save was not kept in the backup slot');
      } catch {
        extraIssues.push('reset notice not visible');
      }
      const name = `recovery-reset-notice-${vp.label}-${vp.width}x${vp.height}.png`;
      await captureShot(page, errors, name, 'recovery-reset-notice', extraIssues);
      await ctx.close();
    }

    // Pass 1 recovery UI #2: failing localStorage writes surface the persistent save warning.
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
      await ctx.addInitScript(() => {
        const originalSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function setItem(key, value) {
          if (String(key).startsWith('drowned_hollow_save')) {
            throw Object.assign(new Error('Storage quota exceeded'), { name: 'QuotaExceededError' });
          }
          return originalSetItem.call(this, key, value);
        };
      });
      const page = await ctx.newPage();
      const errors = [];
      wireErrors(page, errors);
      await page.goto(gameTarget({ autostart: '1', minute: '810', freeze: '1' }), { waitUntil: 'load' });

      const extraIssues = [];
      try {
        await page.locator('#save-warning').waitFor({ state: 'visible', timeout: 8000 });
        const warning = (await page.locator('#save-warning').innerText()).trim();
        if (!/storage is full/i.test(warning)) extraIssues.push(`save warning text unexpected: ${JSON.stringify(warning)}`);
      } catch {
        extraIssues.push('save warning not visible');
      }
      const name = `recovery-save-warning-${vp.label}-${vp.width}x${vp.height}.png`;
      await captureShot(page, errors, name, 'recovery-save-warning', extraIssues);
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  if (vite) vite.kill('SIGTERM');
}

await writeFile(path.join(args.out, 'report.json'), JSON.stringify(report, null, 2));
for (const r of report) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.file}  colours=${r.distinctColors} luma=${r.meanLuma} black=${r.nearBlackPct}%${r.ready ? `  ready=${JSON.stringify(r.ready)}` : ''}`);
if (report[0]) console.log(`renderer: ${report[0].renderer}`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n - ${problems.join('\n - ')}`);
  process.exit(1);
}
console.log(`\nWrote ${report.length} screenshot(s) to ${args.out}`);
process.exit(0);
