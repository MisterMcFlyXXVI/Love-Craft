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
 *
 * Character pass (game page only, on by default; --no-chars skips it, --chars-only runs just it): for every Dread level and
 * viewport it stages the player and the villagers on a clear patch of grass and drives the debug close-up camera
 * (window.__GC_CHARCAM, see World3D.applyCharCam) through front / three-quarter / side / back angles, outing poses, and a
 * night lantern shot, writing verify_shots/chars/<shot>-<viewport>-dreadNNN.png plus one contact sheet per Dread x viewport
 * (verify_shots/chars/sheet-<viewport>-dreadNNN.png), and a 4-angle turnaround sheet (chars/turn-<viewport>-dreadNNN.png:
 * front / 3/4 / profile / back for the player and each kin archetype). Inspecting those sheets is part of the visual gate (CLAUDE.md).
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
  const a = { page: '/', url: null, out: path.join(ROOT, 'verify_shots'), dread: [], scale: 1, waitMs: 1200, port: 5199, clean: true, chars: true, charsOnly: false };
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
    else if (k === '--no-chars') a.chars = false;
    else if (k === '--chars-only') a.charsOnly = true;
    else if (k === '-h' || k === '--help') { console.log(HELP); process.exit(0); }
    else throw new Error(`Unknown argument: ${k}`);
  }
  return a;
}
const HELP = 'Usage: node scripts/verify_3d.mjs [--page models.html] [--url URL] [--dread 0,50,100] [--scale 1|2] [--wait-ms N] [--out DIR] [--keep] [--no-chars] [--chars-only]';

/**
 * Character close-ups. `cam` is World3D's CharCam: target ('player' or an npc id), yaw relative to the character's facing
 * (0 front, 40 three-quarter, 90 side, 180 back), optional pose (an outing/hobby kind) and walk. NPCs are staged 1.8 tiles
 * east of the player. `night` shots load a second page at 21:00 so the held lantern and the lamp posts are lit.
 */
const STAGE = 'x=30.5&y=50.5&unlock=all&freeze=1&autostart=1';
const CHAR_SHOTS = [
  { name: 'player-front', cam: { target: 'player', yaw: 0 } },
  { name: 'player-34', cam: { target: 'player', yaw: 40 } },
  { name: 'player-side-walk', cam: { target: 'player', yaw: 90, walk: true } },
  { name: 'player-back', cam: { target: 'player', yaw: 180 } },
  { name: 'obediah-34', cam: { target: 'malakor', yaw: 30 } },
  { name: 'keziah-chant', cam: { target: 'vespera', yaw: -30, pose: 'chant' } },
  { name: 'zadok-sweep', cam: { target: 'barnaby', yaw: 35, pose: 'sweep' } },
  { name: 'lavinia-walk-side', cam: { target: 'gideon', yaw: -80, walk: true } },
  { name: 'armitage-sit', cam: { target: 'mordecai', yaw: 30, pose: 'sit' } },
  { name: 'zadok-back', cam: { target: 'barnaby', yaw: 160 } },
  { name: 'player-lantern-night', cam: { target: 'player', yaw: 30 }, night: true },
  { name: 'obediah-lamp-night', cam: { target: 'malakor', yaw: -35, pose: 'lamp' }, night: true },
];
/**
 * Turnaround gate: every row is one character seen from the four TURN_ANGLES, on one sheet per Dread x viewport
 * (verify_shots/chars/turn-<viewport>-dreadNNN.png). Rows cover the player (bare, in worn gear, and by lantern light at night)
 * and each kin archetype: dream/snout (Obediah), cephalopod (Keziah), deep-one fins + goggles (Zadok), carapace (Armitage),
 * deep-one bob (Lavinia). `scene` picks the page: day 13:30, night 21:00, or day with hat + face wearables on the player.
 */
const TURN_ANGLES = [['front', 0], ['3/4', 40], ['profile', 90], ['back', 180]];
const TURN_ROWS = [
  { label: 'player', target: 'player', scene: 'day' },
  { label: 'obediah (dream)', target: 'malakor', scene: 'day' },
  { label: 'keziah (cephalopod)', target: 'vespera', scene: 'day' },
  { label: 'zadok (deep)', target: 'barnaby', scene: 'day' },
  { label: 'armitage (carapace)', target: 'mordecai', scene: 'day' },
  { label: 'lavinia (deep)', target: 'gideon', scene: 'day' },
  { label: 'player hood+mask+habit', target: 'player', scene: 'worn' },
  { label: 'player tricorn+patch+coat', target: 'player', scene: 'worn2' },
  { label: 'player lantern night', target: 'player', scene: 'night' },
  { label: 'keziah night', target: 'vespera', scene: 'night' },
];
const TURN_SCENES = {
  day: 'minute=810',
  night: 'minute=1260',
  worn: 'minute=810&wear=wear_cultist_plum,wear_mask_bone,wear_habit_bone',
  worn2: 'minute=810&wear=wear_tricorn_heather,wear_eyepatch_rust,wear_coat_oilskin',
};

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
      if (args.charsOnly) break;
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

  if (isGamePage && !args.charsOnly) {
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

    // Pass 4 HUD guardrail: comma-formatted currency stays readable inside the HUD at both viewports, and the clean
    // world shows at most one proximity cue (never standing nameplates over characters or buildings).
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
      const page = await ctx.newPage();
      const errors = [];
      wireErrors(page, errors);
      await page.goto(gameTarget({ autostart: '1', minute: '810', freeze: '1', teeth: '1234567890', day: '12' }), { waitUntil: 'load' });
      const extraIssues = [];
      try {
        await page.waitForFunction(() => document.getElementById('val-teeth')?.textContent === '1,234,567,890', null, { timeout: 8000 });
        const check = await page.evaluate(() => {
          const wallet = document.querySelector('.hud-wallet');
          const pill = document.querySelector('.hud-top .hud-pill');
          const wr = wallet?.getBoundingClientRect();
          const pr = pill?.getBoundingClientRect();
          const labels = [...document.querySelectorAll('.gc-label')].filter((el) => getComputedStyle(el).display !== 'none');
          return {
            teeth: document.getElementById('val-teeth')?.textContent ?? '',
            walletOverflow: wallet ? wallet.scrollWidth > wallet.clientWidth + 1 : true,
            pillOverflow: pill ? pill.scrollWidth > pill.clientWidth + 1 : true,
            clipRight: !!wr && wr.right > innerWidth + 1,
            clipLeft: !!wr && wr.left < -1,
            pillRight: !!pr && pr.right > innerWidth + 1,
            labels: labels.length,
            labelClasses: labels.map((el) => el.className),
            title: wallet?.getAttribute('title') ?? '',
          };
        });
        if (check.teeth !== '1,234,567,890') extraIssues.push(`teeth display unexpected: ${JSON.stringify(check.teeth)}`);
        if (check.walletOverflow) extraIssues.push('HUD wallet overflows its pill');
        if (check.pillOverflow) extraIssues.push('HUD pill overflows its box');
        if (check.clipRight || check.clipLeft) extraIssues.push('HUD wallet clips outside the viewport');
        if (check.pillRight) extraIssues.push('HUD pill clips outside the viewport');
        if (!/1,234,567,890/.test(check.title)) extraIssues.push('HUD wallet title does not hold the full Teeth value');
        if (check.labels > 1) extraIssues.push(`expected at most one proximity cue, found ${check.labels} labels`);
        if (check.labelClasses.some((c) => !/\b(cue|speech)\b/.test(c))) extraIssues.push(`unexpected standing label: ${check.labelClasses.join(', ')}`);
      } catch {
        extraIssues.push('comma-formatted HUD currency did not render');
      }
      const name = `hud-currency-${vp.label}-${vp.width}x${vp.height}.png`;
      await captureShot(page, errors, name, 'hud-currency', extraIssues);
      await ctx.close();
    }
  }
  // ---------------------------------------------------------------- character close-up pass
  if (args.chars && isGamePage) {
    const outDir = path.join(args.out, 'chars');
    await mkdir(outDir, { recursive: true });
    for (const dread of dreads) {
      for (const vp of VIEWPORTS) {
        const tag = `${vp.label}-${vp.width}x${vp.height}${dread === null ? '' : `-dread${String(dread).padStart(3, '0')}`}`;
        const sheet = [];
        for (const night of [false, true]) {
          const shots = CHAR_SHOTS.filter((c) => !!c.night === night);
          const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
          const page = await ctx.newPage();
          const errors = [];
          page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
          page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
          const q = `${STAGE}&minute=${night ? 1260 : 810}${dread === null ? '' : `&dread=${dread}`}`;
          await page.goto(`${base}/?${q}`, { waitUntil: 'load' });
          await page.waitForFunction(() => window.__GC_READY__, null, { timeout: 60000 }).catch(() => errors.push('never ready'));
          await page.evaluate(() => document.body.classList.add('no-hud'));
          for (const shot of shots) {
            await page.evaluate((cam) => { window.__GC_CHARCAM = cam; }, shot.cam);
            await page.waitForTimeout(Math.max(900, args.waitMs * 0.75));
            const name = `${shot.name}-${tag}.png`;
            const png = await page.screenshot({ path: path.join(outDir, name) });
            const stats = await frameStats(browser, png);
            const issues = [...errors.splice(0)];
            if (stats.distinctColors < 24) issues.push(`close-up looks flat (${stats.distinctColors} colours)`);
            if (stats.nearBlackPct > 60) issues.push(`close-up is ${stats.nearBlackPct}% near-black`);
            if (issues.length) problems.push(`chars/${name}: ${issues.join('; ')}`);
            report.push({ file: path.join(path.basename(args.out), 'chars', name), ...stats, ok: issues.length === 0 });
            sheet.push({ label: shot.name, b64: png.toString('base64') });
          }
          await ctx.close();
        }
        // contact sheet: every close-up of this Dread x viewport on one page, labelled, so nothing gets skipped when judging
        const sp = await browser.newPage();
        const sheetB64 = await sp.evaluate(async ({ shots, w, h }) => {
          const cols = w < h ? 6 : 4, sc = w < h ? 0.5 : 0.75, cw = Math.round(w * sc), ch = Math.round(h * sc);
          const rows = Math.ceil(shots.length / cols);
          const c = document.createElement('canvas'); c.width = cols * cw; c.height = rows * (ch + 18);
          const g = c.getContext('2d'); g.fillStyle = '#1b1d22'; g.fillRect(0, 0, c.width, c.height);
          g.font = '12px sans-serif'; g.fillStyle = '#efe4c4';
          for (let i = 0; i < shots.length; i++) {
            const img = new Image(); img.src = `data:image/png;base64,${shots[i].b64}`; await img.decode();
            const x = (i % cols) * cw, y = Math.floor(i / cols) * (ch + 18);
            g.drawImage(img, x, y + 18, cw, ch); g.fillText(shots[i].label, x + 4, y + 13);
          }
          return c.toDataURL('image/png').split(',')[1];
        }, { shots: sheet, w: vp.width, h: vp.height });
        await sp.close();
        await writeFile(path.join(outDir, `sheet-${tag}.png`), Buffer.from(sheetB64, 'base64'));
        report.push({ file: path.join(path.basename(args.out), 'chars', `sheet-${tag}.png`), sheet: true, ok: true });

        // turnaround: rows = characters, columns = front / 3/4 / profile / back
        const turn = new Map();
        for (const [scene, sq] of Object.entries(TURN_SCENES)) {
          const rows = TURN_ROWS.filter((r) => r.scene === scene);
          if (!rows.length) continue;
          const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
          const page = await ctx.newPage();
          const errors = [];
          page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
          page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
          await page.goto(`${base}/?${STAGE}&${sq}${dread === null ? '' : `&dread=${dread}`}`, { waitUntil: 'load' });
          await page.waitForFunction(() => window.__GC_READY__, null, { timeout: 60000 }).catch(() => errors.push('never ready'));
          await page.evaluate(() => document.body.classList.add('no-hud'));
          for (const row of rows) {
            const cells = [];
            for (const [angle, yaw] of TURN_ANGLES) {
              await page.evaluate((cam) => { window.__GC_CHARCAM = cam; }, { target: row.target, yaw });
              await page.waitForTimeout(Math.max(700, args.waitMs * 0.6));
              const png = await page.screenshot();
              const stats = await frameStats(browser, png);
              const issues = [...errors.splice(0)];
              if (stats.distinctColors < 24) issues.push(`turnaround looks flat (${stats.distinctColors} colours)`);
              if (stats.nearBlackPct > 60) issues.push(`turnaround is ${stats.nearBlackPct}% near-black`);
              if (issues.length) problems.push(`chars/turn ${row.label} ${angle} ${tag}: ${issues.join('; ')}`);
              cells.push(png.toString('base64'));
            }
            turn.set(row.label, cells);
          }
          await ctx.close();
        }
        const tp = await browser.newPage();
        const turnB64 = await tp.evaluate(async ({ rows, angles, w, h }) => {
          // crop the centre of each frame (the character) so a 10 x 4 grid stays legible
          const cw = Math.round(Math.min(w, h) * 0.62), chh = Math.round(cw * 1.25), lw = 150, pad = 4;
          const c = document.createElement('canvas'); c.width = lw + angles.length * (cw + pad); c.height = 20 + rows.length * (chh + pad);
          const g = c.getContext('2d'); g.fillStyle = '#1b1d22'; g.fillRect(0, 0, c.width, c.height);
          g.font = '13px sans-serif'; g.fillStyle = '#efe4c4';
          angles.forEach((a, i) => g.fillText(a, lw + i * (cw + pad) + 4, 14));
          for (let r = 0; r < rows.length; r++) {
            const y = 20 + r * (chh + pad);
            g.fillText(rows[r][0], 4, y + chh / 2);
            for (let i = 0; i < rows[r][1].length; i++) {
              const img = new Image(); img.src = `data:image/png;base64,${rows[r][1][i]}`; await img.decode();
              const sw = Math.min(w, cw / chh * h), sh = sw * chh / cw;
              g.drawImage(img, (w - sw) / 2, (h - sh) / 2, sw, sh, lw + i * (cw + pad), y, cw, chh);
            }
          }
          return c.toDataURL('image/png').split(',')[1];
        }, { rows: TURN_ROWS.filter((r) => turn.has(r.label)).map((r) => [r.label, turn.get(r.label)]), angles: TURN_ANGLES.map((a) => a[0]), w: vp.width * args.scale, h: vp.height * args.scale });
        await tp.close();
        await writeFile(path.join(outDir, `turn-${tag}.png`), Buffer.from(turnB64, 'base64'));
        report.push({ file: path.join(path.basename(args.out), 'chars', `turn-${tag}.png`), sheet: true, ok: true });
      }
    }
  }
} finally {
  await browser.close();
  if (vite) vite.kill('SIGTERM');
}

await writeFile(path.join(args.out, 'report.json'), JSON.stringify(report, null, 2));
for (const r of report) if (r.sheet) console.log(`sheet ${r.file}  <- open and inspect`); else console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.file}  colours=${r.distinctColors} luma=${r.meanLuma} black=${r.nearBlackPct}%${r.ready ? `  ready=${JSON.stringify(r.ready)}` : ''}`);
{ const r0 = report.find((r) => r.renderer); if (r0) console.log(`renderer: ${r0.renderer}`); }
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n - ${problems.join('\n - ')}`);
  process.exit(1);
}
console.log(`\nWrote ${report.length} screenshot(s) to ${args.out}`);
process.exit(0);
