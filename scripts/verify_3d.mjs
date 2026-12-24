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
 * deep-one bob (Lavinia), plus a second sheet (turn-visitors-*) with every rotating visitor. `scene` picks the page: day 13:30, night 21:00, or day with hat + face wearables on the player.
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
  { label: 'obediah night', target: 'malakor', scene: 'night' },
  { label: 'armitage night', target: 'mordecai', scene: 'night' },
  { label: 'habit + lantern night', target: 'player', scene: 'wornNight' },
  { label: 'coat + lantern night', target: 'player', scene: 'worn2Night' },
  // rotating visitors share the villagers' kin anatomy but not their outfits: every one gets a row (twins share a frame)
  { label: 'pickman (carapace)', target: 'quillon', scene: 'day', sheet: 'visitors' },
  { label: 'johansen (deep)', target: 'marrow', scene: 'day', sheet: 'visitors' },
  { label: 'kuranes (dream)', target: 'lamplighter', scene: 'day', sheet: 'visitors' },
  { label: 'wilbur & whate', target: 'pip_pym', scene: 'day', sheet: 'visitors', dist: 7.4 },
  { label: 'asenath & waite', target: 'maren_selene', scene: 'day', sheet: 'visitors', dist: 7.4 },
  { label: 'delapore (cephalopod)', target: 'salt_draper', scene: 'day', sheet: 'visitors' },
  { label: 'tillinghast (carapace)', target: 'vex', scene: 'day', sheet: 'visitors' },
  { label: 'wilcox (deep)', target: 'orin', scene: 'day', sheet: 'visitors' },
];
const TURN_SCENES = {
  day: 'minute=810',
  night: 'minute=1260',
  worn: 'minute=810&wear=wear_cultist_plum,wear_mask_bone,wear_habit_bone',
  worn2: 'minute=810&wear=wear_tricorn_heather,wear_eyepatch_rust,wear_coat_oilskin',
  wornNight: 'minute=1260&wear=wear_cultist_plum,wear_mask_bone,wear_habit_bone',
  worn2Night: 'minute=1260&wear=wear_tricorn_heather,wear_eyepatch_rust,wear_coat_oilskin',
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

    // Pass 18 UI visual gate: custom dialogue plaque, fisherman's satchel, home inventory, astrolabe tool wheel,
    // hanging proximity cue + HUD buttons (two wrapped rows at >=10.2px in landscape), and the catch-card clearance guard.
    const uiFonts = (page) => page.evaluate(async () => {
      try { await document.fonts.ready; } catch { /* ignore */ }
      return { fraunces: document.fonts.check('700 16px Fraunces'), nunito: document.fonts.check('700 16px Nunito') };
    });
    const overlap = (a, b) => !!a && !!b && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    const rectOf = (page, sel) => page.evaluate((s) => {
      const el = document.querySelector(s); if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    }, sel);

    // 1. Dialogue: visitor line + weather/tide reaction, finished typewriter, coffin/plaque silhouette and wax-seal ribbon.
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
      const page = await ctx.newPage();
      const errors = []; wireErrors(page, errors);
      await page.goto(gameTarget({ autostart: '1', minute: '810', freeze: '1', talk: 'pip_pym', weather: 'rain', tide: 'rising' }), { waitUntil: 'load' });
      const extraIssues = [];
      try {
        await page.locator('#dialogue-box').waitFor({ state: 'visible', timeout: 15000 });
        const fonts = await uiFonts(page);
        await page.keyboard.press('e'); // finish the typewriter without leaving the dialogue
        await page.waitForTimeout(280);
        const info = await page.evaluate(() => {
          const box = document.getElementById('dialogue-box');
          const inner = box.querySelector('.dialogue-plaque-inner');
          const sp = document.getElementById('dlg-speaker');
          const tx = document.getElementById('dlg-text');
          const ch = document.getElementById('dlg-choices');
          const br = box.getBoundingClientRect(), ir = inner.getBoundingClientRect(), sr = sp.getBoundingClientRect();
          return {
            text: tx.textContent ?? '', speaker: sp.textContent ?? '', choices: ch.children.length,
            textSize: parseFloat(getComputedStyle(tx).fontSize), speakerFont: getComputedStyle(sp).fontFamily,
            flourish: box.querySelectorAll('.dlg-flourish').length,
            clip: br.left < -1 || br.right > innerWidth + 1 || br.top < -1 || br.bottom > innerHeight + 1,
            overflowX: inner.scrollWidth > inner.clientWidth + 1,
            speakerOut: sr.left < ir.left - 8 || sr.right > ir.right + 6,
            speakerVisible: sr.width > 40 && sr.height > 10,
            plaqueRadius: getComputedStyle(box.querySelector('.dialogue-plaque')).clipPath,
          };
        });
        if (fonts.fraunces !== true || fonts.nunito !== true) extraIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
        if (!/Wilbur/.test(info.speaker)) extraIssues.push(`visitor speaker missing: ${JSON.stringify(info.speaker)}`);
        if (info.text.length < 30) extraIssues.push('dialogue text did not finish typing');
        if (info.choices < 1) extraIssues.push('dialogue has no choices');
        if (!/Fraunces/.test(info.speakerFont)) extraIssues.push(`name ribbon is not Fraunces: ${info.speakerFont}`);
        if (info.flourish !== 4) extraIssues.push(`expected 4 corner flourishes, found ${info.flourish}`);
        if (!/polygon/.test(info.plaqueRadius)) extraIssues.push('dialogue plaque is not shaped');
        if (info.textSize < 10.2) extraIssues.push(`dialogue text too small: ${info.textSize}px`);
        if (info.clip) extraIssues.push('dialogue box clips outside the viewport');
        if (info.overflowX) extraIssues.push('dialogue plaque overflows horizontally');
        if (info.speakerOut || !info.speakerVisible) extraIssues.push('speaker ribbon clips or is hidden');
      } catch { extraIssues.push('dialogue shot did not render'); }
      await captureShot(page, errors, `ui-dialogue-${vp.label}-${vp.width}x${vp.height}.png`, 'ui-dialogue', extraIssues);
      await ctx.close();
    }

    // 2. Backpack: open fisherman's satchel, icon pouches, selected bounce/glow and the floating inspection tag.
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
      const page = await ctx.newPage();
      const errors = []; wireErrors(page, errors);
      await page.goto(gameTarget({ autostart: '1', minute: '810', freeze: '1', teeth: '1234567890', bag: '1', give: 'whalebone:2000,codling:3,driftwood:12,rusted_relic:1,lantern_eel:1,pearl_oyster:2,barnacle_iron_rod:1,wear_slicker:1,void_egg:1' }), { waitUntil: 'load' });
      const extraIssues = [];
      try {
        await page.locator('.satchel-pouch').first().waitFor({ state: 'visible', timeout: 15000 });
        const fonts = await uiFonts(page);
        await page.locator('.satchel-pouch[data-id="whalebone"]').click();
        await page.waitForTimeout(320);
        const info = await page.evaluate(() => {
          const panel = document.querySelector('.modal-panel');
          const tag = document.getElementById('satchel-tag');
          const pouches = [...document.querySelectorAll('.satchel-pouch')];
          const pr = panel.getBoundingClientRect(), tr = tag.getBoundingClientRect();
          const selected = document.querySelector('.satchel-pouch.sel');
          return {
            count: pouches.length, selected: selected?.dataset.id ?? '', selGlow: selected ? getComputedStyle(selected).borderColor : '',
            tagText: tag.textContent ?? '', tagButtons: tag.querySelectorAll('button').length,
            tagOut: tr.left < pr.left - 1 || tr.right > pr.right + 1 || tr.top > innerHeight || tr.left < -1 || tr.right > innerWidth + 1,
            panelOverflowX: panel.scrollWidth > panel.clientWidth + 1,
            pouchOverflow: pouches.some((p) => p.scrollWidth > p.clientWidth + 1),
            icons: document.querySelectorAll('.satchel-pouch .item-glyph svg').length,
            panelBottom: pr.bottom, vh: innerHeight,
          };
        });
        if (fonts.fraunces !== true || fonts.nunito !== true) extraIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
        if (info.count < 8) extraIssues.push(`expected the given items in the satchel, found ${info.count}`);
        if (info.selected !== 'whalebone') extraIssues.push(`pouch selection did not stick: ${info.selected}`);
        if (info.icons !== info.count) extraIssues.push(`pouches without icons: ${info.icons}/${info.count}`);
        if (!/Whalebone/.test(info.tagText) || !/\d{1,3}(?:,\d{3})+T/.test(info.tagText)) extraIssues.push(`inspection tag missing name/comma value: ${JSON.stringify(info.tagText.slice(0, 90))}`);
        if (info.tagButtons < 1) extraIssues.push('inspection tag has no quick actions');
        if (info.tagOut) extraIssues.push('inspection tag clips outside the panel or viewport');
        if (info.panelOverflowX || info.pouchOverflow) extraIssues.push('satchel grid overflows horizontally');
        if (info.panelBottom > info.vh + 1) extraIssues.push('satchel panel runs off the bottom of the viewport');
      } catch { extraIssues.push('backpack shot did not render'); }
      await captureShot(page, errors, `ui-backpack-${vp.label}-${vp.width}x${vp.height}.png`, 'ui-backpack', extraIssues);
      await ctx.close();
    }

    // 3. Home Inventory: icon category tabs, brass search and cozy grid; search stays focused while filtering.
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
      const page = await ctx.newPage();
      const errors = []; wireErrors(page, errors);
      await page.goto(gameTarget({ autostart: '1', minute: '810', freeze: '1', teeth: '1234567890', shop: 'storage', give: 'codling:3,driftwood:12,sea_glass:4,rusted_relic:1,lantern_eel:2,pearl_oyster:2,wear_slicker:1,barnacle_iron_rod:1', store: 'whalebone:8,void_egg:1,driftwood:240,sea_glass:8,codling:12' }), { waitUntil: 'load' });
      const extraIssues = [];
      try {
        await page.locator('.storage-cat').first().waitFor({ state: 'visible', timeout: 15000 });
        const fonts = await uiFonts(page);
        const labels = await page.locator('.storage-cat').allTextContents();
        for (const need of ['Furniture', 'Tools', 'Critters/Fish', 'Relics', 'Wardrobe', 'Walls/Floors']) if (!labels.some((t) => t.trim().includes(need))) extraIssues.push(`missing category tab: ${need}`);
        const search = page.locator('.storage-search');
        await search.fill('cod');
        await page.waitForTimeout(180);
        const filtered = await page.evaluate(() => ({
          cards: [...document.querySelectorAll('.storage-card:not(.storage-move-all)')].map((c) => c.dataset.id),
          focused: document.activeElement === document.querySelector('.storage-search'),
          value: document.querySelector('.storage-search')?.value ?? '',
        }));
        if (!filtered.focused || filtered.value !== 'cod') extraIssues.push('storage search lost focus while filtering');
        if (filtered.cards.length === 0 || filtered.cards.some((id) => !/cod|oyster|eel/.test(id))) extraIssues.push(`storage search filter wrong: ${filtered.cards.join(',')}`);
        await search.fill('');
        await page.waitForTimeout(180);
        const info = await page.evaluate(() => {
          const panel = document.querySelector('.modal-panel');
          const pr = panel.getBoundingClientRect();
          const tabs = [...document.querySelectorAll('.storage-cat')];
          const cards = [...document.querySelectorAll('.storage-card')];
          const grid = document.querySelector('.storage-grid');
          return {
            tabs: tabs.length, tabOut: tabs.some((t) => { const r = t.getBoundingClientRect(); return r.left < pr.left - 1 || r.right > pr.right + 1 || r.right > innerWidth + 1; }),
            cards: cards.length, cardOut: cards.some((c) => { const r = c.getBoundingClientRect(); return r.left < pr.left - 1 || r.right > pr.right + 1; }),
            actions: cards.reduce((n, c) => n + c.querySelectorAll('button').length, 0),
            search: !!document.querySelector('.brass-search .storage-search'),
            panelOverflowX: panel.scrollWidth > panel.clientWidth + 1, gridOverflowX: grid.scrollWidth > grid.clientWidth + 1,
            title: document.getElementById('modal-title')?.textContent ?? '',
          };
        });
        if (fonts.fraunces !== true || fonts.nunito !== true) extraIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
        if (info.tabs < 8) extraIssues.push(`expected 8 category tabs, found ${info.tabs}`);
        if (info.search !== true) extraIssues.push('brass-framed search bar missing');
        if (info.cards < 3) extraIssues.push(`too few storage cards: ${info.cards}`);
        if (info.actions < 4) extraIssues.push('storage cards have no quick move actions');
        if (info.tabOut || info.cardOut || info.panelOverflowX || info.gridOverflowX) extraIssues.push('storage layout overflows horizontally');
        if (!/Inventory/.test(info.title)) extraIssues.push(`storage title unexpected: ${info.title}`);
      } catch { extraIssues.push('storage shot did not render'); }
      await captureShot(page, errors, `ui-storage-${vp.label}-${vp.width}x${vp.height}.png`, 'ui-storage', extraIssues);
      await ctx.close();
    }

    // 4. Astrolabe tool wheel at Dread 0 and Dread 100: carved rings, 24 graduations, bone hub; tint follows Dread.
    for (const d of [{ tag: '', dread: '0' }, { tag: '-dread100', dread: '100' }]) {
      for (const vp of VIEWPORTS) {
        const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
        const page = await ctx.newPage();
        const errors = []; wireErrors(page, errors);
        await page.goto(gameTarget({ autostart: '1', minute: '810', freeze: '1', wheel: '1', dread: d.dread }), { waitUntil: 'load' });
        const extraIssues = [];
        try {
          await page.locator('.tool-wheel.open').waitFor({ state: 'visible', timeout: 12000 });
          const fonts = await uiFonts(page);
          await page.waitForTimeout(260);
          const info = await page.evaluate(() => {
            const w = document.querySelector('.tool-wheel');
            const wr = w.getBoundingClientRect();
            const hub = w.querySelector('.hub');
            return {
              ticks: w.querySelectorAll('.astro-tick').length, rings: w.querySelectorAll('.astro-ring').length,
              studs: w.querySelectorAll('.astro-stud').length, hubText: w.querySelector('.hub-read')?.textContent ?? '',
              stats: { left: wr.left, right: wr.right, top: wr.top, bottom: wr.bottom },
              clip: wr.left < -1 || wr.right > innerWidth + 1 || wr.top < -1 || wr.bottom > innerHeight + 1,
              tint: hub ? getComputedStyle(hub).fill : '',
            };
          });
          if (fonts.fraunces !== true || fonts.nunito !== true) extraIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
          if (info.ticks !== 24) extraIssues.push(`astrolabe graduations missing: ${info.ticks}`);
          if (info.rings < 3 || info.studs !== 4) extraIssues.push(`astrolabe rings/studs missing: ${info.rings}/${info.studs}`);
          if (!info.hubText || info.hubText.length < 2) extraIssues.push('tool wheel hub label missing');
          if (info.clip) extraIssues.push('tool wheel clips outside the viewport');
        } catch { extraIssues.push('tool wheel shot did not render'); }
        await captureShot(page, errors, `ui-tool-wheel${d.tag}-${vp.label}-${vp.width}x${vp.height}.png`, 'ui-tool-wheel', extraIssues);
        await ctx.close();
      }
    }

    // 5. HUD + hanging wooden proximity cue: wallet/tide/weather intact, landscape buttons wrap in two rows at >=10.2px.
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
      const page = await ctx.newPage();
      const errors = []; wireErrors(page, errors);
      await page.goto(gameTarget({ autostart: '1', minute: '810', freeze: '1', day: '12', teeth: '1234567890', tide: 'rising', weather: 'fog', x: '16.35', y: '48.55' }), { waitUntil: 'load' });
      const extraIssues = [];
      try {
        await page.locator('.gc-label.cue').waitFor({ state: 'visible', timeout: 12000 });
        const fonts = await uiFonts(page);
        await page.waitForTimeout(300);
        const info = await page.evaluate(() => {
          const cue = document.querySelector('.gc-label.cue');
          const cr = cue.getBoundingClientRect();
          const wallet = document.querySelector('.hud-wallet');
          const pill = document.querySelector('.hud-top .hud-pill');
          const actions = document.querySelector('.hud-actions');
          const btns = [...document.querySelectorAll('.hud-actions > .eldritch-btn')];
          const ar = actions.getBoundingClientRect(), plr = pill.getBoundingClientRect();
          const rows = [...new Set(btns.map((b) => Math.round(b.getBoundingClientRect().top)))].sort((a, b) => a - b);
          const wx = document.getElementById('hud-wx');
          return {
            cueText: cue.textContent ?? '', cueOut: cr.left < -1 || cr.right > innerWidth + 1 || cr.top < -1 || cr.bottom > innerHeight + 1,
            cueOverflow: cue.scrollWidth > cue.clientWidth + 1, key: cue.querySelector('.cue-key')?.textContent ?? '',
            walletOk: wallet.scrollWidth <= wallet.clientWidth + 1, pillOk: pill.scrollWidth <= pill.clientWidth + 1,
            teeth: document.getElementById('val-teeth')?.textContent ?? '', tide: wx.dataset.tide ?? '', wxText: wx.textContent ?? '', wxTitle: wx.title ?? '',
            rows: rows.length, rowTops: rows, minFont: Math.min(...btns.map((b) => parseFloat(getComputedStyle(b).fontSize))),
            btnCount: btns.length, overlapTop: ar.left < plr.right - 1, actionsOut: ar.right > innerWidth + 1 || ar.left < -1 || ar.bottom > innerHeight,
            anyOut: btns.some((b) => { const r = b.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }),
          };
        });
        if (fonts.fraunces !== true || fonts.nunito !== true) extraIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
        if (!info.cueText || !info.key) extraIssues.push('proximity cue missing');
        if (info.cueOut || info.cueOverflow) extraIssues.push('proximity cue clips or overflows');
        if (!info.walletOk || !info.pillOk) extraIssues.push('wallet or HUD pill overflows');
        if (info.teeth !== '1,234,567,890') extraIssues.push(`teeth not formatted: ${info.teeth}`);
        if (info.tide !== 'rising' || !/Fog/.test(info.wxText)) extraIssues.push(`weather/tide HUD state lost: ${info.tide} ${info.wxText}`);
        if (!/tide/i.test(info.wxTitle) || !/shifts/i.test(info.wxTitle)) extraIssues.push('weather/tide tooltip lost');
        if (info.overlapTop) extraIssues.push('HUD actions overlap the left HUD pill');
        if (info.actionsOut || info.anyOut) extraIssues.push('HUD action buttons clip outside the viewport');
        if (info.minFont < 10.2) extraIssues.push(`HUD button font below 10.2px: ${info.minFont}`);
        if (vp.width === 480 && info.rows !== 2) extraIssues.push(`landscape HUD buttons should wrap in two rows, got ${info.rows}`);
      } catch { extraIssues.push('HUD/cue shot did not render'); }
      await captureShot(page, errors, `ui-hud-cue-${vp.label}-${vp.width}x${vp.height}.png`, 'ui-hud-cue', extraIssues);
      await ctx.close();
    }

    // 6. Catch card clearance: clear of the joystick, ACT button and tool chip at both viewports.
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
      const page = await ctx.newPage();
      const errors = []; wireErrors(page, errors);
      await page.goto(gameTarget({ autostart: '1', minute: '810', freeze: '1', fishdemo: 'catch' }), { waitUntil: 'load' });
      const extraIssues = [];
      try {
        await page.locator('#catch-card').waitFor({ state: 'visible', timeout: 12000 });
        const fonts = await uiFonts(page);
        await page.waitForTimeout(150);
        const card = await rectOf(page, '#catch-card');
        const joy = await rectOf(page, '.joystick-base'), act = await rectOf(page, '.touch-action-btn'), dock = await rectOf(page, '.hud-bottom'), sprintBtn = await rectOf(page, '.touch-sprint-btn');
        if (fonts.fraunces !== true || fonts.nunito !== true) extraIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
        if (!card) extraIssues.push('catch card missing');
        else {
          if (card.left < -1 || card.right > vp.width + 1 || card.top < -1 || card.bottom > vp.height + 1) extraIssues.push('catch card clips outside the viewport');
          if (overlap(card, joy)) extraIssues.push('catch card overlaps the joystick');
          if (overlap(card, act)) extraIssues.push('catch card overlaps the ACT button');
          if (overlap(card, sprintBtn)) extraIssues.push('catch card overlaps the touch B button');
          if (overlap(card, dock)) extraIssues.push('catch card overlaps the tool dock');
        }
      } catch { extraIssues.push('catch card shot did not render'); }
      await captureShot(page, errors, `ui-catch-card-${vp.label}-${vp.width}x${vp.height}.png`, 'ui-catch-card', extraIssues);
      await ctx.close();
    }
    // Pass 20/22 onboarding gate: Arrival Intro plaque, active First-Tide step cue, and post-tutorial HUD clearance
    // at both viewports across every Dread level (0, 50, 100).
    {
      const gateDreads = dreads.filter((d) => d !== null);
      const list = gateDreads.length ? gateDreads : [0];
      for (const dread of list) {
        for (const vp of VIEWPORTS) {
          const dtag = `-dread${String(dread).padStart(3, '0')}`;
          const baseQ = { autostart: '1', minute: '810', freeze: '1', dread: String(dread) };

          // A. Arrival Intro: woodcut plaque, custom fonts, four flourishes, Next/Back/Skip navigation, no clipping.
          {
            const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
            const page = await ctx.newPage();
            const errors = []; wireErrors(page, errors);
            const introIssues = [];
            try {
              await page.goto(gameTarget({ ...baseQ, intro: '1' }), { waitUntil: 'load' });
              await page.locator('#intro-layer.show').waitFor({ state: 'visible', timeout: 15000 });
              const fonts = await uiFonts(page);
              if (fonts.fraunces !== true || fonts.nunito !== true) introIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
              const info = await page.evaluate(() => {
                const layer = document.getElementById('intro-layer');
                const plaque = layer.querySelector('.intro-plaque');
                const inner = layer.querySelector('.intro-inner');
                const title = document.getElementById('intro-title');
                const body = document.getElementById('intro-body');
                const next = document.getElementById('intro-next');
                const skip = document.getElementById('intro-skip');
                const r = plaque.getBoundingClientRect(), nr = next.getBoundingClientRect(), sr = skip.getBoundingClientRect();
                return {
                  visible: layer.classList.contains('show') && getComputedStyle(layer).display !== 'none',
                  title: title?.textContent?.trim() ?? '', body: body?.textContent?.trim() ?? '',
                  kicker: document.getElementById('intro-kicker')?.textContent?.trim() ?? '',
                  art: layer.querySelectorAll('.intro-art-svg path, .intro-art-svg circle').length,
                  flourish: layer.querySelectorAll('.intro-flourish').length,
                  titleFont: title ? getComputedStyle(title).fontFamily : '', bodyFont: body ? getComputedStyle(body).fontFamily : '',
                  next: next?.textContent?.trim() ?? '', skip: skip?.textContent?.trim() ?? '',
                  backHidden: getComputedStyle(document.getElementById('intro-back')).display === 'none',
                  plaqueOut: r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1,
                  // The corner flourishes overhang the plaque on purpose, so check the text body for clipping only.
                  overflowX: inner.scrollWidth > inner.clientWidth + 1,
                  nextIn: nr.width > 10 && nr.left >= -1 && nr.right <= innerWidth + 1 && nr.top >= -1 && nr.bottom <= innerHeight + 1,
                  skipIn: sr.width > 10 && sr.left >= -1 && sr.right <= innerWidth + 1 && sr.top >= -1 && sr.bottom <= innerHeight + 1,
                  dots: { count: layer.querySelectorAll('.intro-dot').length, on: layer.querySelectorAll('.intro-dot.on').length },
                };
              });
              if (!info.visible) introIssues.push('arrival intro overlay is not visible');
              if (info.flourish !== 4) introIssues.push(`expected 4 intro flourishes, found ${info.flourish}`);
              if (!/^I/.test(info.kicker) || !/The Shore/.test(info.kicker)) introIssues.push(`intro kicker unexpected: ${JSON.stringify(info.kicker)}`);
              if (!/Washed Ashore/.test(info.title)) introIssues.push(`intro title unexpected: ${JSON.stringify(info.title)}`);
              if (info.body.length < 80) introIssues.push('intro body is missing');
              if (info.art < 8) introIssues.push(`intro art too sparse: ${info.art}`);
              if (info.dots.count !== 4 || info.dots.on !== 1) introIssues.push(`intro dots unexpected: ${JSON.stringify(info.dots)}`);
              if (!/Fraunces/.test(info.titleFont) || !/Nunito/.test(info.bodyFont)) introIssues.push(`intro fonts unexpected: ${info.titleFont} / ${info.bodyFont}`);
              if (info.plaqueOut) introIssues.push('intro plaque clips outside the viewport');
              if (info.overflowX) introIssues.push('intro plaque overflows horizontally');
              if (!info.nextIn || !info.skipIn) introIssues.push('intro action buttons are clipped');
              if (!info.backHidden) introIssues.push('intro Back button should be hidden on the first plaque');
              if (!/Next/.test(info.next) || !/(Skip|Close)/i.test(info.skip)) introIssues.push(`intro actions unexpected: ${info.next} / ${info.skip}`);
              // Navigate the four plaques, then Back, then close with the skip/close action.
              await page.locator('#intro-next').click();
              const second = await page.evaluate(() => ({
                title: document.getElementById('intro-title')?.textContent?.trim() ?? '',
                kicker: document.getElementById('intro-kicker')?.textContent?.trim() ?? '',
                backShown: getComputedStyle(document.getElementById('intro-back')).display !== 'none',
                dotsOn: document.querySelectorAll('.intro-dot.on').length,
              }));
              if (!/A Hollow to Restore/.test(second.title) || !/^II/.test(second.kicker)) introIssues.push(`intro Next did not advance: ${JSON.stringify(second)}`);
              if (!second.backShown) introIssues.push('intro Back button is hidden after advancing');
              await page.locator('#intro-back').click();
              const backTitle = await page.evaluate(() => document.getElementById('intro-title')?.textContent?.trim() ?? '');
              if (!/Washed Ashore/.test(backTitle)) introIssues.push('intro Back did not return to the first plaque');
              await page.locator('#intro-next').click();
              await page.locator('#intro-next').click();
              await page.locator('#intro-next').click();
              const last = await page.evaluate(() => ({
                title: document.getElementById('intro-title')?.textContent?.trim() ?? '',
                kicker: document.getElementById('intro-kicker')?.textContent?.trim() ?? '',
                next: document.getElementById('intro-next')?.textContent?.trim() ?? '',
                dotsOn: document.querySelectorAll('.intro-dot.on').length,
              }));
              if (!/The Door Below/.test(last.title) || !/^IV/.test(last.kicker)) introIssues.push(`intro final plaque unexpected: ${JSON.stringify(last)}`);
              if (!/(Step Ashore|Close)/.test(last.next)) introIssues.push(`intro final action unexpected: ${last.next}`);
              if (last.dotsOn !== 1) introIssues.push('intro final dot not active');
              await page.locator('#intro-skip').click();
              await page.waitForTimeout(120);
              const closed = await page.evaluate(() => {
                const layer = document.getElementById('intro-layer');
                return { show: layer.classList.contains('show'), display: getComputedStyle(layer).display, active: layer.getAttribute('aria-hidden') };
              });
              if (closed.show || closed.display !== 'none') introIssues.push('intro Skip/Close did not dismiss the overlay');
              if (closed.active !== 'true') introIssues.push('intro overlay aria-hidden not reset');
              // Clean stage for the screenshot: plaque I with the overlay open.
              await page.goto(gameTarget({ ...baseQ, intro: '1' }), { waitUntil: 'load' });
              await page.locator('#intro-layer.show').waitFor({ state: 'visible', timeout: 15000 });
              await uiFonts(page);
            } catch {
              introIssues.push('arrival intro shot did not render');
            }
            await captureShot(page, errors, `ui-arrival-intro-${vp.label}-${vp.width}x${vp.height}${dtag}.png`, 'ui-arrival-intro', introIssues);
            await ctx.close();
          }

          // B. Active First-Tide step cue: readable plaque clear of the HUD, controls and capture card; Skip hides it.
          {
            const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
            const page = await ctx.newPage();
            const errors = []; wireErrors(page, errors);
            const tutIssues = [];
            try {
              await page.goto(gameTarget({ ...baseQ, tutorial: '0' }), { waitUntil: 'load' });
              await page.locator('#quest-plaque').waitFor({ state: 'visible', timeout: 15000 });
              const fonts = await uiFonts(page);
              if (fonts.fraunces !== true || fonts.nunito !== true) tutIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
              const info = await page.evaluate(() => {
                const el = document.getElementById('quest-plaque');
                const inner = el.querySelector('.quest-plaque-inner');
                const title = el.querySelector('.quest-title');
                const goal = el.querySelector('.quest-goal');
                const skip = document.getElementById('quest-skip');
                const r = el.getBoundingClientRect();
                return {
                  title: title?.textContent?.trim() ?? '', goal: goal?.textContent?.trim() ?? '',
                  step: el.querySelector('.quest-step')?.textContent?.trim() ?? '',
                  kicker: el.querySelector('.quest-kicker')?.textContent?.trim() ?? '',
                  checks: el.querySelectorAll('.quest-check').length, checkText: [...el.querySelectorAll('.quest-check')].map((n) => n.textContent?.trim() ?? '').join(' | '),
                  skip: skip?.textContent?.trim() ?? '', skipVisible: !!skip && skip.getBoundingClientRect().width > 10 && skip.getBoundingClientRect().height > 8,
                  overflowX: (inner ? inner.scrollWidth > inner.clientWidth + 1 : false) || el.scrollWidth > el.clientWidth + 1,
                  clip: r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1,
                  rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom },
                  titleFont: title ? getComputedStyle(title).fontFamily : '', goalFont: goal ? getComputedStyle(goal).fontFamily : '',
                  goalSize: goal ? parseFloat(getComputedStyle(goal).fontSize) : 0,
                  cue: el.querySelector('.quest-cue')?.textContent?.trim() ?? '',
                };
              });
              const pill = await rectOf(page, '.hud-top .hud-pill');
              const actions = await rectOf(page, '.hud-actions');
              const joy = await rectOf(page, '.joystick-base'), act = await rectOf(page, '.touch-action-btn'), dock = await rectOf(page, '.hud-bottom'), sprintBtn = await rectOf(page, '.touch-sprint-btn');
              if (!/Meet Obediah Marsh/.test(info.title)) tutIssues.push(`tutorial title unexpected: ${JSON.stringify(info.title)}`);
              if (!/1 \/ 4/.test(info.step)) tutIssues.push(`tutorial step counter unexpected: ${JSON.stringify(info.step)}`);
              if (!/First-Tide/.test(info.kicker)) tutIssues.push(`tutorial kicker unexpected: ${JSON.stringify(info.kicker)}`);
              if (info.goal.length < 40) tutIssues.push('tutorial goal is missing');
              if (info.checks !== 1 || !/Met Obediah Marsh/.test(info.checkText)) tutIssues.push(`tutorial checks unexpected: ${info.checkText}`);
              if (!/Obediah Marsh/.test(info.cue) || !/tiles/.test(info.cue)) tutIssues.push(`tutorial objective cue missing: ${JSON.stringify(info.cue)}`);
              if (!/Skip/i.test(info.skip) || !info.skipVisible) tutIssues.push('tutorial Skip button missing or hidden');
              if (!/Fraunces/.test(info.titleFont) || !/Nunito/.test(info.goalFont)) tutIssues.push(`tutorial fonts unexpected: ${info.titleFont} / ${info.goalFont}`);
              if (info.goalSize < 10.2) tutIssues.push(`tutorial goal text too small: ${info.goalSize}px`);
              if (info.overflowX) tutIssues.push('tutorial plaque overflows horizontally');
              if (info.clip) tutIssues.push('tutorial plaque clips outside the viewport');
              for (const [name, rect] of [['HUD pill', pill], ['HUD actions', actions], ['joystick', joy], ['ACT button', act], ['touch B', sprintBtn], ['tool dock', dock]]) {
                if (overlap(info.rect, rect)) tutIssues.push(`tutorial plaque overlaps the ${name}`);
              }
              // Beat four (First Specimen): two checks, the tool wheel and the catch, with the Armitage / Reliquary pointer.
              const specimen = await page.evaluate(() => {
                const st = window.__GC_STATE__;
                Object.assign(st.tutorial, { skipped: false, introSeen: true, arc: 'first-tide', step: 3, met: true, gear: true, foraged: 2, earned: true, wheel: false, caught: false });
                window.__GC_TUTORIAL_REFRESH__?.();
                const items = [...document.querySelectorAll('#quest-plaque .quest-check')].map((n) => n.textContent ?? '');
                const skip = document.getElementById('quest-skip')?.textContent?.trim() ?? '';
                const title = document.querySelector('#quest-plaque .quest-title')?.textContent?.trim() ?? '';
                const step = document.querySelector('#quest-plaque .quest-step')?.textContent?.trim() ?? '';
                const goal = document.querySelector('#quest-plaque .quest-goal')?.textContent?.trim() ?? '';
                const cue = document.querySelector('#quest-plaque .quest-cue')?.textContent?.trim() ?? '';
                Object.assign(st.tutorial, { step: 0, met: false, gear: false, foraged: 0, earned: false, wheel: false, caught: false });
                window.__GC_TUTORIAL_REFRESH__?.();
                return { items, skip, title, step, goal, cue };
              });
              const htext = specimen.items.join(' | ');
              if (specimen.title !== 'First Specimen' || specimen.items.length !== 2) tutIssues.push(`specimen view unexpected: ${JSON.stringify(specimen)}`);
              if (!/Tool wheel opened/.test(htext) || !/Catch landed/.test(htext)) tutIssues.push(`specimen checks missing: ${htext}`);
              if (!/4 \/ 4/.test(specimen.step)) tutIssues.push(`specimen step counter unexpected: ${specimen.step}`);
              if (!/tool wheel/i.test(specimen.goal) || !/Armitage|Reliquary/.test(specimen.goal)) tutIssues.push(`specimen goal pointer missing: ${specimen.goal}`);
              if (specimen.cue) tutIssues.push('objective arrow should only appear on the meet beat');
              if (!/Skip/.test(specimen.skip)) tutIssues.push('specimen view has no Skip action');
              // Skip hides the cue and persists the dismissed flag; restore for the clean screenshot.
              await page.locator('#quest-skip').click();
              await page.waitForTimeout(140);
              const skipped = await page.evaluate(() => ({
                display: getComputedStyle(document.getElementById('quest-plaque')).display,
                skipped: window.__GC_STATE__?.tutorial?.skipped,
              }));
              if (skipped.display !== 'none' || skipped.skipped !== true) tutIssues.push(`tutorial Skip did not hide/dismiss: ${JSON.stringify(skipped)}`);
              await page.evaluate(() => { window.__GC_STATE__.tutorial.skipped = false; window.__GC_TUTORIAL_REFRESH__?.(); });
              await page.locator('#quest-plaque').waitFor({ state: 'visible', timeout: 4000 });
              // Ledger journal: Replay Intro reopens the arrival plaques without touching tutorial progress.
              try {
                await page.keyboard.press('l');
                await page.locator('#modal-backdrop').waitFor({ state: 'visible', timeout: 4000 });
                const replayBtn = page.getByRole('button', { name: 'Replay Intro' });
                if ((await replayBtn.count()) < 1) tutIssues.push('Ledger has no Replay Intro button');
                else {
                  await replayBtn.first().click();
                  await page.locator('#intro-layer.show').waitFor({ state: 'visible', timeout: 4000 });
                  const replayTitle = await page.evaluate(() => document.getElementById('intro-title')?.textContent?.trim() ?? '');
                  if (!/Washed Ashore/.test(replayTitle)) tutIssues.push('Replay Intro did not open the first arrival plaque');
                  await page.locator('#intro-skip').click();
                  await page.waitForTimeout(140);
                  const afterReplay = await page.evaluate(() => ({
                    intro: getComputedStyle(document.getElementById('intro-layer')).display,
                    quest: getComputedStyle(document.getElementById('quest-plaque')).display,
                  }));
                  if (afterReplay.intro !== 'none') tutIssues.push('Replay Intro Close did not hide the overlay');
                  if (afterReplay.quest === 'none') tutIssues.push('tutorial cue did not return after closing Replay Intro');
                }
              } catch {
                tutIssues.push('Ledger Replay Intro check failed');
              }
              // Clean stage for the screenshot: fresh step-one guide with no lingering toast.
              await page.goto(gameTarget({ ...baseQ, tutorial: '0' }), { waitUntil: 'load' });
              await page.locator('#quest-plaque').waitFor({ state: 'visible', timeout: 15000 });
              await uiFonts(page);
            } catch {
              tutIssues.push('active tutorial cue shot did not render');
            }
            await captureShot(page, errors, `ui-tutorial-step-${vp.label}-${vp.width}x${vp.height}${dtag}.png`, 'ui-tutorial-step', tutIssues);
            await ctx.close();
          }

          // C. Post-tutorial HUD clearance: no guide or intro residue, HUD inside the viewport, no overlaps, legible buttons.
          {
            const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
            const page = await ctx.newPage();
            const errors = []; wireErrors(page, errors);
            const doneIssues = [];
            try {
              await page.goto(gameTarget({ ...baseQ, tutorial: 'done' }), { waitUntil: 'load' });
              await page.waitForFunction(() => window.__GC_READY__ !== undefined, null, { timeout: 15000 }).catch(() => {});
              const fonts = await uiFonts(page);
              if (fonts.fraunces !== true || fonts.nunito !== true) doneIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
              const info = await page.evaluate(() => {
                const quest = document.getElementById('quest-plaque');
                const intro = document.getElementById('intro-layer');
                const pill = document.querySelector('.hud-top .hud-pill');
                const actions = document.querySelector('.hud-actions');
                const wallet = document.querySelector('.hud-wallet');
                const pr = pill?.getBoundingClientRect(), ar = actions?.getBoundingClientRect();
                const btns = [...document.querySelectorAll('.hud-actions .eldritch-btn')].filter((b) => b.offsetParent !== null);
                const labels = [...document.querySelectorAll('.gc-label')].filter((el) => getComputedStyle(el).display !== 'none');
                return {
                  questDisplay: quest ? getComputedStyle(quest).display : 'missing',
                  introDisplay: intro ? getComputedStyle(intro).display : 'missing',
                  pillOverflow: pill ? pill.scrollWidth > pill.clientWidth + 1 : true,
                  walletOverflow: wallet ? wallet.scrollWidth > wallet.clientWidth + 1 : true,
                  pill: pr ? { left: pr.left, right: pr.right, top: pr.top, bottom: pr.bottom } : null,
                  actions: ar ? { left: ar.left, right: ar.right, top: ar.top, bottom: ar.bottom } : null,
                  minFont: btns.length ? Math.min(...btns.map((b) => parseFloat(getComputedStyle(b).fontSize))) : 0,
                  labels: labels.length, labelClasses: labels.map((el) => el.className),
                };
              });
              const joy = await rectOf(page, '.joystick-base'), act = await rectOf(page, '.touch-action-btn'), dock = await rectOf(page, '.hud-bottom'), sprintBtn = await rectOf(page, '.touch-sprint-btn');
              if (info.questDisplay !== 'none') doneIssues.push('tutorial plaque still visible after dismissal');
              if (info.introDisplay !== 'none') doneIssues.push('arrival intro layer still visible after dismissal');
              if (info.pillOverflow) doneIssues.push('HUD pill overflows after the tutorial');
              if (info.walletOverflow) doneIssues.push('HUD wallet overflows after the tutorial');
              if (!info.pill || info.pill.left < -1 || info.pill.right > vp.width + 1 || info.pill.top < -1 || info.pill.bottom > vp.height + 1) doneIssues.push('HUD pill clips outside the viewport');
              if (!info.actions || info.actions.left < -1 || info.actions.right > vp.width + 1 || info.actions.top < -1 || info.actions.bottom > vp.height + 1) doneIssues.push('HUD actions clip outside the viewport');
              if (overlap(info.pill, info.actions)) doneIssues.push('HUD actions overlap the HUD pill after the tutorial');
              for (const [name, rect] of [['HUD pill', info.pill], ['HUD actions', info.actions]]) {
                for (const [cname, crect] of [['joystick', joy], ['ACT button', act], ['touch B', sprintBtn], ['tool dock', dock]]) {
                  if (overlap(rect, crect)) doneIssues.push(`${name} overlaps the ${cname} after the tutorial`);
                }
              }
              if (info.minFont < 10.2) doneIssues.push(`HUD button font below 10.2px: ${info.minFont}`);
              if (info.labels > 1) doneIssues.push(`expected at most one proximity cue, found ${info.labels} labels`);
              if (info.labelClasses.some((c) => !/\b(cue|speech)\b/.test(c))) doneIssues.push(`unexpected standing label: ${info.labelClasses.join(', ')}`);
            } catch {
              doneIssues.push('post-tutorial HUD shot did not render');
            }
            await captureShot(page, errors, `ui-tutorial-done-${vp.label}-${vp.width}x${vp.height}${dtag}.png`, 'ui-tutorial-done', doneIssues);
            await ctx.close();
          }
          // D. Pass 22: Obediah Marsh tiered menu, fixed speech height and paged typewriter (▾ advance).
          {
            const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
            const page = await ctx.newPage();
            const errors = []; wireErrors(page, errors);
            const menuIssues = [];
            const readDialogue = () => page.evaluate(() => {
              const box = document.getElementById('dialogue-box');
              const inner = box.querySelector('.dialogue-plaque-inner');
              const tx = document.getElementById('dlg-text');
              const ch = document.getElementById('dlg-choices');
              const more = document.getElementById('dlg-more');
              const sp = document.getElementById('dlg-speaker');
              const br = box.getBoundingClientRect(), tr = tx.getBoundingClientRect(), cr = ch.getBoundingClientRect(), mr = more.getBoundingClientRect();
              return {
                speaker: sp?.textContent?.trim() ?? '', text: tx.textContent ?? '',
                choicesTop: cr.top, choicesH: cr.height, textH: tr.height, textW: tr.width,
                moreDisplay: more ? getComputedStyle(more).display : 'missing',
                moreText: more?.textContent?.trim() ?? '',
                moreIn: mr.left >= -1 && mr.right <= innerWidth + 1 && mr.top >= -1 && mr.bottom <= innerHeight + 1,
                buttons: [...ch.querySelectorAll('button')].map((b) => ({ label: b.textContent?.trim() ?? '', disabled: b.disabled })),
                clip: br.left < -1 || br.right > innerWidth + 1 || br.top < -1 || br.bottom > innerHeight + 1,
                overflowX: inner.scrollWidth > inner.clientWidth + 1 || tx.scrollWidth > tx.clientWidth + 1,
                textSize: parseFloat(getComputedStyle(tx).fontSize),
              };
            });
            try {
              await page.goto(gameTarget({ ...baseQ, talk: 'malakor', tutorial: '0' }), { waitUntil: 'load' });
              await page.locator('#dialogue-box').waitFor({ state: 'visible', timeout: 15000 });
              const fonts = await uiFonts(page);
              if (fonts.fraunces !== true || fonts.nunito !== true) menuIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
              await page.keyboard.press('e'); // finish page 1 typewriter
              await page.waitForTimeout(200);
              const p1 = await readDialogue();
              const rootLabels = p1.buttons.map((b) => b.label);
              if (!/Obediah/.test(p1.speaker)) menuIssues.push(`Obediah speaker missing: ${JSON.stringify(p1.speaker)}`);
              if (JSON.stringify(rootLabels) !== JSON.stringify(['Talk / Ledger', 'Upgrades & Land ▸', 'Blueprints ▸', 'Give a Gift...', 'Leave'])) menuIssues.push(`Obediah root tiers unexpected: ${JSON.stringify(rootLabels)}`);
              if (p1.text.length < 20 || p1.text.length > 138) menuIssues.push(`page 1 length out of range: ${p1.text.length}`);
              if (p1.moreDisplay === 'none' || !/▾/.test(p1.moreText) || !p1.moreIn) menuIssues.push(`page 1 advance button missing: ${JSON.stringify({ display: p1.moreDisplay, text: p1.moreText, inView: p1.moreIn })}`);
              if (p1.clip) menuIssues.push('Obediah dialogue clips outside the viewport');
              if (p1.overflowX) menuIssues.push('Obediah dialogue overflows horizontally');
              if (p1.textSize < 10.2) menuIssues.push(`Obediah speech text too small: ${p1.textSize}px`);

              // Turn to page 2: the fixed speech region keeps the choice rows in the same place.
              await page.keyboard.press('e');
              await page.waitForTimeout(40);
              await page.keyboard.press('e');
              await page.waitForTimeout(220);
              const p2 = await readDialogue();
              if (!p2.text || p2.text === p1.text) menuIssues.push('▾ advance did not turn to a second page');
              if (p2.moreDisplay !== 'none') menuIssues.push(`advance button should hide on the last page: ${p2.moreDisplay}`);
              if (Math.abs(p2.choicesTop - p1.choicesTop) > 1) menuIssues.push(`choice rows moved between pages: ${p1.choicesTop} -> ${p2.choicesTop}`);
              if (Math.abs(p2.textH - p1.textH) > 1) menuIssues.push(`speech region height changed between pages: ${p1.textH} -> ${p2.textH}`);
              if (p2.clip || p2.overflowX) menuIssues.push('page 2 clips or overflows');

              // Meeting Obediah completes beat one of First-Tide.
              const met = await page.evaluate(() => ({ step: window.__GC_STATE__?.tutorial?.step, met: window.__GC_STATE__?.tutorial?.met }));
              if (met.step !== 1 || met.met !== true) menuIssues.push(`meeting Obediah did not advance First-Tide: ${JSON.stringify(met)}`);

              // Upgrades & Land sub-menu carries ← Back and the lease / land actions.
              await page.locator('#dlg-choices button', { hasText: 'Upgrades & Land' }).click();
              await page.waitForTimeout(80);
              const upg = await readDialogue();
              const upgLabels = upg.buttons.map((b) => b.label);
              if (!upgLabels.includes('← Back')) menuIssues.push(`Upgrades sub-menu has no ← Back: ${JSON.stringify(upgLabels)}`);
              if (!upgLabels.some((l) => /Pay Tithe Instalment/.test(l))) menuIssues.push(`Upgrades sub-menu missing tithe: ${JSON.stringify(upgLabels)}`);
              if (!upgLabels.some((l) => /Salt-Timber Cottage|Gothic Manor|Repair Broken Bridge/.test(l))) menuIssues.push(`Upgrades sub-menu missing land actions: ${JSON.stringify(upgLabels)}`);
              await page.locator('#dlg-choices button', { hasText: '← Back' }).click();
              await page.waitForTimeout(80);
              const rootAgain = await readDialogue();
              if (rootAgain.buttons.length !== 5) menuIssues.push(`← Back did not restore root tiers: ${JSON.stringify(rootAgain.buttons.map((b) => b.label))}`);

              // Blueprints sub-menu also carries ← Back (blueprint buys, or a disabled all-learned row).
              await page.locator('#dlg-choices button', { hasText: 'Blueprints' }).click();
              await page.waitForTimeout(80);
              const bpMenu = await readDialogue();
              const bpLabels = bpMenu.buttons.map((b) => b.label);
              if (bpLabels[bpLabels.length - 1] !== '← Back') menuIssues.push(`Blueprints sub-menu does not end with ← Back: ${JSON.stringify(bpLabels)}`);
              if (bpLabels.length < 2) menuIssues.push('Blueprints sub-menu is empty');
              if (bpLabels.length > 2 && !bpLabels.some((l) => /^Buy /.test(l))) menuIssues.push(`Blueprints sub-menu rows unexpected: ${JSON.stringify(bpLabels)}`);
              if (bpLabels.length === 2 && !bpMenu.buttons[0].disabled) menuIssues.push('all-learned blueprint row should be disabled');
              await page.locator('#dlg-choices button', { hasText: '← Back' }).click();
              await page.waitForTimeout(80);
              if ((await readDialogue()).buttons.length !== 5) menuIssues.push('Blueprints ← Back did not restore root tiers');

              // Clean stage: fresh Obediah page 1 with the ▾ advance button showing.
              await page.goto(gameTarget({ ...baseQ, talk: 'malakor', tutorial: '0' }), { waitUntil: 'load' });
              await page.locator('#dialogue-box').waitFor({ state: 'visible', timeout: 15000 });
              await uiFonts(page);
              await page.keyboard.press('e');
              await page.waitForTimeout(200);
            } catch {
              menuIssues.push('Obediah tiered menu shot did not render');
            }
            await captureShot(page, errors, `ui-obediah-menu-${vp.label}-${vp.width}x${vp.height}${dtag}.png`, 'ui-obediah-menu', menuIssues);
            await ctx.close();
          }

          // E. Pass 22: First-Tide First Specimen beat: wheel hook completes the wheel check, catch card + handoff toast close the arc.
          {
            const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
            const page = await ctx.newPage();
            const errors = []; wireErrors(page, errors);
            const catchIssues = [];
            try {
              await page.goto(gameTarget({ ...baseQ, tutorial: '3', wheel: '1' }), { waitUntil: 'load' });
              await page.locator('.tool-wheel.open').waitFor({ state: 'visible', timeout: 12000 });
              await page.waitForTimeout(180);
              const wheel = await page.evaluate(() => ({
                wheel: window.__GC_STATE__?.tutorial?.wheel, caught: window.__GC_STATE__?.tutorial?.caught,
                step: window.__GC_STATE__?.tutorial?.step,
                checks: [...document.querySelectorAll('#quest-plaque .quest-check')].map((n) => ({ text: n.textContent?.trim() ?? '', done: n.classList.contains('done') })),
              }));
              if (wheel.wheel !== true || wheel.step !== 3 || wheel.caught !== false) catchIssues.push(`opening the tool wheel did not finish the wheel check: ${JSON.stringify(wheel)}`);
              if (!wheel.checks.some((c) => /Tool wheel opened/.test(c.text) && c.done)) catchIssues.push(`tool wheel check did not tick: ${JSON.stringify(wheel.checks)}`);
              if (!wheel.checks.some((c) => /Catch landed/.test(c.text) && !c.done)) catchIssues.push(`catch check should stay open: ${JSON.stringify(wheel.checks)}`);
            } catch { catchIssues.push('First-Tide wheel check did not render'); }

            try {
              await page.goto(gameTarget({ ...baseQ, tutorial: '3', ftwheel: '1', fishdemo: 'catch', ftcatch: '1' }), { waitUntil: 'load' });
              await page.locator('#catch-card').waitFor({ state: 'visible', timeout: 12000 });
              const fonts = await uiFonts(page);
              if (fonts.fraunces !== true || fonts.nunito !== true) catchIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
              await page.waitForTimeout(200);
              const card = await rectOf(page, '#catch-card');
              const joy = await rectOf(page, '.joystick-base'), act = await rectOf(page, '.touch-action-btn'), dock = await rectOf(page, '.hud-bottom'), sprintBtn = await rectOf(page, '.touch-sprint-btn');
              const info = await page.evaluate(() => ({
                step: window.__GC_STATE__?.tutorial?.step, caught: window.__GC_STATE__?.tutorial?.caught,
                toast: document.getElementById('toast-banner')?.textContent?.trim() ?? '',
                toastVisible: document.getElementById('toast-banner')?.classList.contains('visible') ?? false,
                questDisplay: document.getElementById('quest-plaque') ? getComputedStyle(document.getElementById('quest-plaque')).display : 'missing',
                cardClip: (() => { const r = document.getElementById('catch-card')?.getBoundingClientRect(); return !r || r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1; })(),
              }));
              if (info.step !== 4 || info.caught !== true) catchIssues.push(`catch did not complete First-Tide: ${JSON.stringify(info)}`);
              if (!/First-Tide complete/.test(info.toast) || !/Armitage|Reliquary/.test(info.toast) || !info.toastVisible) catchIssues.push(`handoff toast missing: ${JSON.stringify(info)}`);
              if (info.questDisplay !== 'none') catchIssues.push('First-Tide plaque should hide behind the catch result');
              if (info.cardClip) catchIssues.push('catch card clips outside the viewport');
              if (!card) catchIssues.push('catch card missing');
              else {
                for (const [name, rect] of [['joystick', joy], ['ACT button', act], ['touch B', sprintBtn], ['tool dock', dock]]) {
                  if (overlap(card, rect)) catchIssues.push(`catch card overlaps the ${name}`);
                }
              }
            } catch { catchIssues.push('First-Tide catch/handoff shot did not render'); }
            await captureShot(page, errors, `ui-firsttide-catch-${vp.label}-${vp.width}x${vp.height}${dtag}.png`, 'ui-firsttide-catch', catchIssues);
            await ctx.close();
          }

        }
      }
    }
    // Pass 21 ACNH Passport gate: Arrival Passport creator (identity, appearance, live preview), Sanctum mirror
    // re-open flow, and custom-look turnarounds at every Dread x viewport.
    {
      const gateDreads = dreads.filter((d) => d !== null);
      const list = gateDreads.length ? gateDreads : [0];
      const passDir = path.join(args.out, 'passport');
      await mkdir(passDir, { recursive: true });
      for (const dread of list) {
        for (const vp of VIEWPORTS) {
          const dtag = `-dread${String(dread).padStart(3, '0')}`;
          const baseQ = { autostart: '1', minute: '810', freeze: '1', dread: String(dread) };

          // A. Arrival Passport creator (&passport=1&packs=all): layout, chips, live preview, identity and save.
          {
            const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
            const page = await ctx.newPage();
            const errors = []; wireErrors(page, errors);
            const ppIssues = [];
            try {
              await page.goto(gameTarget({ ...baseQ, passport: '1', packs: 'all' }), { waitUntil: 'load' });
              await page.locator('#passport-layer.show').waitFor({ state: 'visible', timeout: 30000 });
              await page.waitForFunction(() => { const c = document.getElementById('pp-canvas'); return !!c && c.width > 40 && c.height > 40 && c.clientWidth > 40; }, null, { timeout: 20000 }).catch(() => {});
              await page.waitForTimeout(900); // let the villager body load and the first preview frames draw
              const fonts = await uiFonts(page);
              if (fonts.fraunces !== true || fonts.nunito !== true) ppIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
              const info = await page.evaluate(() => {
                const layer = document.getElementById('passport-layer');
                const plaque = layer.querySelector('.passport-plaque');
                const inner = layer.querySelector('.passport-inner');
                const title = document.getElementById('pp-title');
                const canvas = document.getElementById('pp-canvas');
                const form = layer.querySelector('.pp-form');
                const done = document.getElementById('pp-done');
                const nameEl = document.getElementById('pp-name');
                const pr = plaque.getBoundingClientRect(), cr = canvas.getBoundingClientRect(), dr = done.getBoundingClientRect();
                const chips = [...layer.querySelectorAll('.pp-chip')];
                const shown = chips.filter((c) => c.offsetParent !== null);
                return {
                  show: layer.classList.contains('show') && getComputedStyle(layer).display !== 'none',
                  title: title?.textContent?.trim() ?? '', titleFont: title ? getComputedStyle(title).fontFamily : '',
                  name: nameEl?.value ?? '', nameFont: nameEl ? getComputedStyle(nameEl).fontFamily : '',
                  chips: chips.length, locked: layer.querySelectorAll('.pp-chip.locked').length,
                  minChipFont: shown.length ? Math.min(...shown.map((c) => parseFloat(getComputedStyle(c).fontSize))) : 0,
                  minChipH: shown.length ? Math.min(...shown.map((c) => c.getBoundingClientRect().height)) : 0,
                  overflowX: inner.scrollWidth > inner.clientWidth + 1, formOverflowX: form.scrollWidth > form.clientWidth + 1,
                  plaqueOut: pr.left < -1 || pr.right > innerWidth + 1 || pr.top < -1 || pr.bottom > innerHeight + 1,
                  stageIn: cr.width >= 80 && cr.height >= 90 && cr.left >= -1 && cr.right <= innerWidth + 1 && cr.top >= -1 && cr.bottom <= innerHeight + 1,
                  stage: { w: Math.round(cr.width), h: Math.round(cr.height) },
                  doneIn: dr.width > 10 && dr.left >= -1 && dr.right <= innerWidth + 1 && dr.top >= -1 && dr.bottom <= innerHeight + 1,
                  packRows: layer.querySelectorAll('.pp-pack').length,
                  sign: document.getElementById('pp-sign')?.textContent?.trim() ?? '',
                  stageName: document.getElementById('pp-stage-name')?.textContent?.trim() ?? '',
                };
              });
              if (!info.show) ppIssues.push('passport layer is not visible');
              if (!/Arrival Passport/.test(info.title)) ppIssues.push(`passport title unexpected: ${JSON.stringify(info.title)}`);
              if (!/Fraunces/.test(info.titleFont) || !/Nunito/.test(info.nameFont)) ppIssues.push(`passport fonts unexpected: ${info.titleFont} / ${info.nameFont}`);
              if (!/Groundskeeper/.test(info.name)) ppIssues.push(`default name unexpected: ${JSON.stringify(info.name)}`);
              if (info.chips < 40) ppIssues.push(`passport chips too few: ${info.chips}`);
              if (info.locked !== 0) ppIssues.push(`packs=all still leaves ${info.locked} locked chips`);
              if (info.minChipFont < 10) ppIssues.push(`passport chip text too small: ${info.minChipFont}px`);
              if (info.minChipH < 17) ppIssues.push(`passport chip target too short: ${info.minChipH}px`);
              if (info.overflowX || info.formOverflowX) ppIssues.push('passport plaque overflows horizontally');
              if (info.plaqueOut) ppIssues.push('passport plaque clips outside the viewport');
              if (!info.stageIn) ppIssues.push(`live preview canvas clipped or too small: ${JSON.stringify(info.stage)}`);
              if (!info.doneIn) ppIssues.push('passport Done button is clipped');
              if (info.packRows !== 5) ppIssues.push(`expected 5 passport pack rows, found ${info.packRows}`);
              if (!/Lantern/.test(info.sign) || !/Groundskeeper/.test(info.stageName)) ppIssues.push(`passport identity copy unexpected: ${info.sign} / ${info.stageName}`);
              // Live preview reacts to a hair style chip and to the turn buttons.
              const shot0 = await page.evaluate(() => document.getElementById('pp-canvas').toDataURL());
              await page.locator('.pp-chip[data-group="hairStyle"][data-id="wave"]').click();
              await page.waitForTimeout(350);
              const picked = await page.evaluate(() => ({
                on: document.querySelector('.pp-chip[data-group="hairStyle"][data-id="wave"]')?.classList.contains('on') ?? false,
                pressed: document.querySelector('.pp-chip[data-group="hairStyle"][data-id="wave"]')?.getAttribute('aria-pressed') ?? '',
                after: document.getElementById('pp-canvas').toDataURL(),
              }));
              if (!picked.on || picked.pressed !== 'true') ppIssues.push('hair style chip did not select');
              if (picked.after === shot0) ppIssues.push('live preview did not change when the hair style changed');
              await page.locator('#pp-turn-r').click();
              await page.waitForTimeout(300);
              const shotTurn = await page.evaluate(() => document.getElementById('pp-canvas').toDataURL());
              if (shotTurn === picked.after) ppIssues.push('preview turn button did not rotate the character');
              // Identity: name, birthday, sigil and hair colour update the tide-sign and the saved passport.
              await page.locator('#pp-name').fill('Wren Tides');
              await page.locator('#pp-name').blur();
              await page.locator('#pp-month').selectOption('6');
              await page.locator('#pp-day').selectOption('21');
              await page.locator('.pp-chip[data-group="sigil"][data-id="wave"]').click();
              await page.locator('.pp-chip[data-group="hairColor"][data-id="#3f7f8a"]').click();
              await page.waitForTimeout(250);
              const idInfo = await page.evaluate(() => ({
                sign: document.getElementById('pp-sign')?.textContent?.trim() ?? '',
                stageName: document.getElementById('pp-stage-name')?.textContent?.trim() ?? '',
                hint: document.getElementById('pp-hint')?.textContent?.trim() ?? '',
              }));
              if (!/Compass/.test(idInfo.sign)) ppIssues.push(`tide-sign did not follow the birthday: ${idInfo.sign}`);
              if (!/Wren Tides/.test(idInfo.stageName) || !/Jun 21/.test(idInfo.hint)) ppIssues.push(`identity copy unexpected: ${idInfo.stageName} / ${idInfo.hint}`);
              await page.locator('#pp-done').click();
              await page.waitForTimeout(200);
              const saved = await page.evaluate(() => {
                const layer = document.getElementById('passport-layer');
                let stored = null;
                try { stored = JSON.parse(localStorage.getItem('drowned_hollow_save_v1') || 'null')?.passport ?? null; } catch { /* ignore */ }
                return { show: layer.classList.contains('show'), display: getComputedStyle(layer).display, p: window.__GC_STATE__?.passport ?? null, stored };
              });
              if (saved.show || saved.display !== 'none') ppIssues.push('passport Done did not close the creator');
              const savedP = saved.p ?? {};
              if (savedP.name !== 'Wren Tides' || savedP.hairStyle !== 'wave' || savedP.hairColor !== '#3f7f8a' || savedP.month !== 6 || savedP.day !== 21 || savedP.sigil !== 'wave' || savedP.creatorSeen !== true) ppIssues.push(`passport state not applied: ${JSON.stringify(savedP)}`);
              if (!saved.stored || saved.stored.name !== 'Wren Tides' || saved.stored.hairStyle !== 'wave') ppIssues.push('passport edit was not saved to the v13 save');
              // Unlock gating: a fresh save without &packs=all keeps the Abyssal Pack chips locked and disabled.
              await page.goto(gameTarget({ ...baseQ, passport: '1' }), { waitUntil: 'load' });
              await page.locator('#passport-layer.show').waitFor({ state: 'visible', timeout: 30000 });
              const lock = await page.evaluate(() => {
                const rune = document.querySelector('.pp-chip[data-group="sigil"][data-id="rune"]');
                const pack = [...document.querySelectorAll('#pp-packs .pp-pack')].find((n) => /Abyssal Pack/.test(n.textContent ?? ''));
                return { runeLocked: !!rune?.classList.contains('locked') && !!rune?.disabled, packText: pack?.textContent?.trim() ?? '' };
              });
              if (!lock.runeLocked) ppIssues.push('Abyssal Pack chips are not locked on a fresh save');
              if (!/Locked/.test(lock.packText)) ppIssues.push(`locked pack row has no unlock hint: ${lock.packText}`);
              // Clean stage for the screenshot: the staged wave-hair look with every pack unlocked.
              await page.goto(gameTarget({ ...baseQ, passport: '1', plook: 'wave' }), { waitUntil: 'load' });
              await page.locator('#passport-layer.show').waitFor({ state: 'visible', timeout: 30000 });
              await page.waitForTimeout(900);
              await uiFonts(page);
            } catch {
              ppIssues.push('passport creator shot did not render');
            }
            await captureShot(page, errors, `ui-passport-arrival-${vp.label}-${vp.width}x${vp.height}${dtag}.png`, 'ui-passport-arrival', ppIssues);
            await ctx.close();
          }

          // B. Sanctum mirror: E by the hall mirror reopens the creator; Cancel keeps the look, Keep saves and persists.
          {
            const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
            const page = await ctx.newPage();
            const errors = []; wireErrors(page, errors);
            const mirIssues = [];
            try {
              await page.goto(gameTarget({ ...baseQ, passport: 'mirror', plook: 'wave', tutorial: 'done' }), { waitUntil: 'load' });
              await page.waitForFunction(() => window.__GC_READY__ !== undefined, null, { timeout: 30000 }).catch(() => {});
              await page.waitForTimeout(500);
              const fonts = await uiFonts(page);
              if (fonts.fraunces !== true || fonts.nunito !== true) mirIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
              const nearMirror = await page.evaluate(() => ({
                prompt: document.getElementById('context-prompt')?.textContent?.trim() ?? '',
                display: getComputedStyle(document.getElementById('context-prompt')).display,
                loc: window.__GC_STATE__?.location ?? '',
              }));
              if (nearMirror.loc !== 'sanctum') mirIssues.push(`mirror staging location unexpected: ${nearMirror.loc}`);
              if (nearMirror.display === 'none' || !/Mirror/i.test(nearMirror.prompt)) mirIssues.push(`Sanctum mirror prompt missing: ${JSON.stringify(nearMirror.prompt)}`);
              await page.keyboard.press('e');
              await page.locator('#passport-layer.show').waitFor({ state: 'visible', timeout: 10000 });
              await page.waitForTimeout(700);
              const mir = await page.evaluate(() => {
                const layer = document.getElementById('passport-layer');
                const plaque = layer.querySelector('.passport-plaque');
                const inner = layer.querySelector('.passport-inner');
                const canvas = document.getElementById('pp-canvas');
                const done = document.getElementById('pp-done');
                const pr = plaque.getBoundingClientRect(), cr = canvas.getBoundingClientRect(), dr = done.getBoundingClientRect();
                return {
                  title: document.getElementById('pp-title')?.textContent?.trim() ?? '',
                  kicker: document.getElementById('pp-kicker')?.textContent?.trim() ?? '',
                  done: done?.textContent?.trim() ?? '', cancel: document.getElementById('pp-cancel')?.textContent?.trim() ?? '',
                  name: document.getElementById('pp-name')?.value ?? '',
                  hair: document.querySelector('.pp-chip[data-group="hairStyle"].on')?.getAttribute('data-id') ?? '',
                  sigil: document.querySelector('.pp-chip[data-group="sigil"].on')?.getAttribute('data-id') ?? '',
                  overflowX: inner.scrollWidth > inner.clientWidth + 1,
                  plaqueOut: pr.left < -1 || pr.right > innerWidth + 1 || pr.top < -1 || pr.bottom > innerHeight + 1,
                  stageIn: cr.width >= 80 && cr.height >= 90 && cr.left >= -1 && cr.right <= innerWidth + 1 && cr.top >= -1 && cr.bottom <= innerHeight + 1,
                  doneIn: dr.width > 10 && dr.left >= -1 && dr.right <= innerWidth + 1 && dr.top >= -1 && dr.bottom <= innerHeight + 1,
                };
              });
              if (!/Sanctum Mirror/.test(mir.title) || !/Sanctum/.test(mir.kicker)) mirIssues.push(`mirror title unexpected: ${mir.title} / ${mir.kicker}`);
              if (!/Keep/i.test(mir.done) || !/Cancel/.test(mir.cancel)) mirIssues.push(`mirror actions unexpected: ${mir.done} / ${mir.cancel}`);
              if (mir.name !== 'Wren' || mir.hair !== 'wave' || mir.sigil !== 'wave') mirIssues.push(`mirror did not show the current passport: ${JSON.stringify(mir)}`);
              if (mir.overflowX || mir.plaqueOut || !mir.stageIn || !mir.doneIn) mirIssues.push('mirror creator layout clips or overflows');
              // Cancel keeps the old look.
              await page.locator('#pp-cancel').click();
              await page.waitForTimeout(180);
              const afterCancel = await page.evaluate(() => ({
                show: document.getElementById('passport-layer').classList.contains('show'),
                hair: window.__GC_STATE__?.passport?.hairStyle ?? '',
                name: window.__GC_STATE__?.passport?.name ?? '',
              }));
              if (afterCancel.show || afterCancel.hair !== 'wave' || afterCancel.name !== 'Wren') mirIssues.push(`mirror Cancel changed the look: ${JSON.stringify(afterCancel)}`);
              // Reopen with E, pick the fin crest and Keep; state and the save take the new style.
              await page.keyboard.press('e');
              await page.locator('#passport-layer.show').waitFor({ state: 'visible', timeout: 10000 });
              await page.locator('.pp-chip[data-group="hairStyle"][data-id="crest"]').click();
              await page.waitForTimeout(250);
              await page.locator('#pp-done').click();
              await page.waitForTimeout(180);
              const afterKeep = await page.evaluate(() => {
                let stored = null;
                try { stored = JSON.parse(localStorage.getItem('drowned_hollow_save_v1') || 'null')?.passport ?? null; } catch { /* ignore */ }
                const layer = document.getElementById('passport-layer');
                return { show: layer.classList.contains('show'), display: getComputedStyle(layer).display, hair: window.__GC_STATE__?.passport?.hairStyle ?? '', seen: window.__GC_STATE__?.passport?.creatorSeen, stored: stored?.hairStyle ?? '' };
              });
              if (afterKeep.show || afterKeep.display !== 'none') mirIssues.push('mirror Keep did not close the creator');
              if (afterKeep.hair !== 'crest' || afterKeep.seen !== true || afterKeep.stored !== 'crest') mirIssues.push(`mirror Keep did not save the new style: ${JSON.stringify(afterKeep)}`);
              // Reopen again: the saved fin crest is the selected chip.
              await page.keyboard.press('e');
              await page.locator('#passport-layer.show').waitFor({ state: 'visible', timeout: 10000 });
              await page.waitForTimeout(700);
              const reopened = await page.evaluate(() => ({ on: document.querySelector('.pp-chip[data-group="hairStyle"].on')?.getAttribute('data-id') ?? '' }));
              if (reopened.on !== 'crest') mirIssues.push(`mirror re-open did not keep the saved style: ${reopened.on}`);
              await uiFonts(page);
            } catch {
              mirIssues.push('Sanctum mirror shot did not render');
            }
            await captureShot(page, errors, `ui-passport-mirror-${vp.label}-${vp.width}x${vp.height}${dtag}.png`, 'ui-passport-mirror', mirIssues);
            await ctx.close();
          }

          // C. Custom-look turnaround (front / three-quarter / profile / back) on the island at this Dread level.
          {
            const turnShots = [];
            const turnIssues = [];
            try {
              const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
              const page = await ctx.newPage();
              const errors = []; wireErrors(page, errors);
              await page.goto(gameTarget({ ...baseQ, x: '30.5', y: '50.5', unlock: 'all', plook: 'wave', tutorial: 'done' }), { waitUntil: 'load' });
              await page.waitForFunction(() => window.__GC_READY__ !== undefined, null, { timeout: 60000 }).catch(() => { turnIssues.push('turnaround page never became ready'); });
              await page.evaluate(() => document.body.classList.add('no-hud'));
              const staged = await page.evaluate(() => ({ hair: window.__GC_STATE__?.passport?.hairStyle ?? '', name: window.__GC_STATE__?.passport?.name ?? '' }));
              if (staged.hair !== 'wave' || staged.name !== 'Wren') turnIssues.push(`staged passport look missing: ${JSON.stringify(staged)}`);
              for (const [angle, yaw] of [['front', 0], ['three-quarter', 40], ['profile', 90], ['back', 180]]) {
                await page.evaluate((cam) => { window.__GC_CHARCAM = cam; }, { target: 'player', yaw });
                await page.waitForTimeout(Math.max(900, args.waitMs * 0.75));
                const png = await page.screenshot();
                const stats = await frameStats(browser, png);
                const shotIssues = [...errors.splice(0)];
                if (stats.distinctColors < 24) shotIssues.push(`passport turnaround looks flat (${stats.distinctColors} colours)`);
                if (stats.nearBlackPct > 60) shotIssues.push(`passport turnaround is ${stats.nearBlackPct}% near-black`);
                if (shotIssues.length) turnIssues.push(`${angle}: ${shotIssues.join('; ')}`);
                const file = `player-${angle}-${vp.label}-${vp.width}x${vp.height}${dtag}.png`;
                await writeFile(path.join(passDir, file), png);
                report.push({ file: path.join(path.basename(args.out), 'passport', file), ...stats, ok: shotIssues.length === 0, kind: 'ui-passport-turn' });
                turnShots.push({ label: angle, b64: png.toString('base64') });
              }
              await ctx.close();
              if (turnShots.length === 4 && turnShots[0].b64 === turnShots[3].b64) turnIssues.push('front and back turnarounds look identical');
            } catch {
              turnIssues.push('passport turnaround shots did not render');
            }
            if (turnShots.length === 4) {
              try {
                const sp = await browser.newPage();
                const sheetB64 = await sp.evaluate(async ({ shots: list, w, h }) => {
                  const cw = Math.round(Math.min(w, h) * 0.62), chh = Math.round(cw * 1.25), lw = 96, pad = 4;
                  const c = document.createElement('canvas'); c.width = lw + list.length * (cw + pad); c.height = 20 + chh + pad;
                  const g = c.getContext('2d'); g.fillStyle = '#1b1d22'; g.fillRect(0, 0, c.width, c.height);
                  g.font = '13px sans-serif'; g.fillStyle = '#efe4c4';
                  list.forEach((s, i) => g.fillText(s.label, lw + i * (cw + pad) + 4, 14));
                  for (let i = 0; i < list.length; i++) {
                    const img = new Image(); img.src = `data:image/png;base64,${list[i].b64}`; await img.decode();
                    const sw = Math.min(w, cw / chh * h), sh = sw * chh / cw;
                    g.drawImage(img, (w - sw) / 2, (h - sh) / 2, sw, sh, lw + i * (cw + pad), 20, cw, chh);
                  }
                  return c.toDataURL('image/png').split(',')[1];
                }, { shots: turnShots, w: vp.width * args.scale, h: vp.height * args.scale });
                await sp.close();
                const sheetName = `turn-${vp.label}-${vp.width}x${vp.height}${dtag}.png`;
                await writeFile(path.join(passDir, sheetName), Buffer.from(sheetB64, 'base64'));
                report.push({ file: path.join(path.basename(args.out), 'passport', sheetName), sheet: true, ok: turnIssues.length === 0 });
              } catch {
                turnIssues.push('passport turnaround sheet did not compose');
              }
            }
            if (turnIssues.length) problems.push(`passport turnaround ${vp.label} dread${dread}: ${turnIssues.join('; ')}`);
          }
        }
      }
    }
    // Pass 21 movement-feel gate: default walk baseline, hold-B sprint ramp, release and reversal skids, stride/rig sync,
    // touch B placement + mapping, and staged skid close-ups at every Dread x viewport.
    for (const dread of dreads.filter((d) => d !== null).length ? dreads.filter((d) => d !== null) : [0]) {
      for (const vp of VIEWPORTS) {
        const dtag = `-dread${String(dread).padStart(3, '0')}`;
        const start = { x: 13.5, y: 46.5 };
        const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
        const page = await ctx.newPage();
        const errors = []; wireErrors(page, errors);
        const mvIssues = [];
        try {
          await page.goto(gameTarget({ autostart: '1', minute: '810', freeze: '1', dread: String(dread), x: String(start.x), y: String(start.y), tutorial: 'done' }), { waitUntil: 'load' });
          await page.waitForFunction(() => !!window.__GC_READY__ && typeof window.__GC_MOVE__ === 'function', null, { timeout: 60000 }).catch(() => { mvIssues.push('movement page never became ready'); });
          await page.waitForTimeout(500);
          const fonts = await uiFonts(page);
          if (fonts.fraunces !== true || fonts.nunito !== true) mvIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
          // Touch B placement: visible with touch emulation, inside the viewport, clear of ACT, joystick, dock and HUD.
          const ui = await page.evaluate(() => {
            const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height }; };
            const b = document.getElementById('touch-sprint');
            const cs = b ? getComputedStyle(b) : null;
            return {
              touchEnabled: document.getElementById('touch-controls')?.classList.contains('enabled') ?? false,
              b: r(b), bText: b?.textContent?.trim() ?? '', bLabel: b?.getAttribute('aria-label') ?? '', bDisplay: cs?.display ?? '', bFont: cs ? parseFloat(cs.fontSize) : 0,
              act: r(document.querySelector('.touch-action-btn')), joy: r(document.querySelector('.joystick-base')), dock: r(document.querySelector('.hud-bottom')),
              pill: r(document.querySelector('.hud-top .hud-pill')), actions: r(document.querySelector('.hud-actions')),
            };
          });
          if (!ui.touchEnabled) mvIssues.push('touch controls not enabled with touch emulation');
          if (!ui.b || ui.bDisplay === 'none' || ui.b.width < 30) mvIssues.push(`touch B button missing or too small: ${JSON.stringify(ui.b)}`);
          else {
            if (ui.bText !== 'B' || !/sprint/i.test(ui.bLabel)) mvIssues.push(`touch B label unexpected: ${ui.bText} / ${ui.bLabel}`);
            if (ui.bFont < 10.2) mvIssues.push(`touch B font below 10.2px: ${ui.bFont}`);
            if (ui.b.left < -1 || ui.b.right > vp.width + 1 || ui.b.top < -1 || ui.b.bottom > vp.height + 1) mvIssues.push('touch B clips outside the viewport');
            for (const [name, rect] of [['ACT', ui.act], ['joystick', ui.joy], ['tool dock', ui.dock], ['HUD pill', ui.pill], ['HUD actions', ui.actions]]) if (overlap(ui.b, rect)) mvIssues.push(`touch B overlaps the ${name}`);
          }
          const snap = () => page.evaluate(() => window.__GC_MOVE__());
          // The sim clamps dt to 0.05 s, so under SwiftShader the game clock runs slower than wall time: every step below
          // waits on the live movement state (window.__GC_MOVE__) instead of fixed sleeps.
          const waitFor = async (pred, ms, keep = false) => {
            const t0 = Date.now();
            const samples = [];
            while (Date.now() - t0 < ms) {
              const m = await snap();
              if (keep) samples.push(m);
              if (pred(m)) return keep ? { m, samples } : m;
              await page.waitForTimeout(25);
            }
            return null;
          };
          const reset = async () => {
            await page.evaluate((p) => { window.__GC_STATE__.playerX = p.x; window.__GC_STATE__.playerY = p.y; }, start);
            await waitFor((m) => m.speed < 0.1 && m.skid === 0, 3000);
          };
          // 1. Default walk: baseline ~4.2 with a visible acceleration ramp (not an instant jump).
          await reset();
          await page.keyboard.down('d');
          const walked = await waitFor((m) => m.speed >= 3.85, 5000, true);
          const walk = await waitFor((m) => m.speed >= 4.05, 2500);
          if (!walk) mvIssues.push(`walk did not reach baseline speed: ${(walked?.m ?? await snap()).speed.toFixed(2)}`);
          else if (!(walk.speed >= 3.7 && walk.speed <= 4.6)) mvIssues.push(`walk speed off baseline: ${walk.speed.toFixed(2)}`);
          if (!walked || !walked.samples.some((s) => s.speed > 0.25 && s.speed < 3.6)) mvIssues.push(`walk has no acceleration ramp (${walked ? walked.samples.map((s) => s.speed.toFixed(1)).slice(0, 8).join(',') : 'no samples'})`);
          if (walk && walk.skid > 0) mvIssues.push('unexpected skid while walking');
          // 2. Hold B: sprint eases up to ~6.6 over the ramp.
          await page.keyboard.down('b');
          const sprinted = await waitFor((m) => m.speed > 6.2, 6000, true);
          if (!sprinted) mvIssues.push(`hold-B did not reach sprint speed: ${(await snap()).speed.toFixed(2)}`);
          else {
            if (!sprinted.m.sprinting) mvIssues.push('sprint flag not set at sprint speed');
            if (!sprinted.samples.some((s) => s.sprint > 0.02 && s.sprint < 0.9)) mvIssues.push('sprint has no speed ramp');
          }
          // 3. Release B at sprint speed: release skid, then clean deceleration back to walk while D stays held, then idle.
          await page.keyboard.up('b');
          const skid = await waitFor((m) => m.skid > 0 && m.skidKind === 1, 1500);
          if (!skid) mvIssues.push('releasing B at sprint speed did not trigger a release skid');
          const afterSkid = await waitFor((m) => m.skid === 0 && m.speed >= 3.6 && m.speed <= 4.7, 6000);
          if (!afterSkid) { const m = await snap(); mvIssues.push(`release skid did not settle into a walk (speed ${m.speed.toFixed(2)}, skid ${m.skid.toFixed(2)})`); }
          await page.keyboard.up('d');
          const stopped = await waitFor((m) => m.speed < 0.3, 5000);
          if (!stopped) mvIssues.push(`walk stop did not settle: ${(await snap()).speed.toFixed(2)}`);
          // 4. Sharp reversal at walk speed: short pivot skid.
          await reset();
          await page.keyboard.down('d');
          const preRev = await waitFor((m) => m.speed > 3.8, 5000);
          const turnsBefore = (await snap()).turnSkids ?? 0;
          await page.keyboard.up('d');
          await page.keyboard.down('a');
          // a pivot skid lasts ~0.2 s of game time (a few SwiftShader frames), so also accept the latched counter
          const rev = await waitFor((m) => (m.skid > 0 && m.skidKind === 2) || (m.turnSkids ?? 0) > turnsBefore, 1500);
          if (!preRev) mvIssues.push('reversal test never reached walk speed');
          if (!rev) mvIssues.push('sharp reversal did not trigger a turn skid');
          await page.keyboard.up('a');
          await waitFor((m) => m.speed < 0.3 && m.skid === 0, 5000);
          // 5. Touch B mapping: holding the touch B button with a direction sprints, releasing it skids.
          await reset();
          await page.keyboard.down('d');
          await waitFor((m) => m.speed > 3.8, 5000);
          const bc = await page.evaluate(() => { const b = document.getElementById('touch-sprint').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
          await page.mouse.move(bc.x, bc.y);
          await page.mouse.down();
          const heldCls = await page.evaluate(() => document.getElementById('touch-sprint').classList.contains('held'));
          const tsp = await waitFor((m) => m.touchSprint && m.speed > 6.0, 6000);
          if (!heldCls) mvIssues.push('touch B does not show its held state');
          if (!tsp) mvIssues.push(`holding touch B did not reach sprint speed: ${(await snap()).speed.toFixed(2)}`);
          await page.mouse.up();
          const tSkid = await waitFor((m) => m.skid > 0 && m.skidKind === 1, 1500);
          if (!tSkid) mvIssues.push('releasing touch B did not trigger a release skid');
          await page.keyboard.up('d');
          const rest = await waitFor((m) => m.speed < 0.3 && m.skid === 0, 5000);
          if (!rest) mvIssues.push(`player did not stop cleanly after touch B: ${(await snap()).speed.toFixed(2)}`);
          if (errors.length) mvIssues.push(...errors.splice(0, 4));
        } catch {
          mvIssues.push('movement-feel checks did not complete');
        }
        await captureShot(page, errors, `ui-move-${vp.label}-${vp.width}x${vp.height}${dtag}.png`, 'ui-move', mvIssues);
        await ctx.close();

        // Staged skid shots: the braking brace + ground puffs held for the camera (normal view with touch B, and a close-up).
        for (const [kind, extra] of [['skid', {}], ['skid', { charcam: 'player:40:4' }]]) {
          const cam = !!extra.charcam;
          const sctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
          const spage = await sctx.newPage();
          const serrors = []; wireErrors(spage, serrors);
          const sIssues = [];
          try {
            await spage.goto(gameTarget({ autostart: '1', minute: '810', freeze: '1', dread: String(dread), x: String(start.x), y: String(start.y), tutorial: 'done', moveshot: kind, ...extra }), { waitUntil: 'load' });
            await spage.waitForFunction(() => !!window.__GC_READY__ && typeof window.__GC_MOVE__ === 'function', null, { timeout: 60000 }).catch(() => { sIssues.push('staged skid page never became ready'); });
            await spage.waitForTimeout(900);
            const m = await spage.evaluate(() => window.__GC_MOVE__());
            if (!(m.skid > 0 && m.skidKind === 1)) sIssues.push(`staged skid pose not active: ${JSON.stringify(m)}`);
            if (!cam) {
              const fonts = await uiFonts(spage);
              if (fonts.fraunces !== true || fonts.nunito !== true) sIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
            }
          } catch {
            sIssues.push('staged skid shot did not render');
          }
          await captureShot(spage, serrors, `ui-move-skid${cam ? '-cam' : ''}-${vp.label}-${vp.width}x${vp.height}${dtag}.png`, cam ? 'ui-move-skid-cam' : 'ui-move-skid', sIssues);
          await sctx.close();
        }
      }
    }
    // Pass B Drowned Lantern Festival gate: dock strings, drifting tide-lanterns and the Reliquary-adjacent approach
    // at every Dread x viewport, staged with the runtime-only debug override (&festival=1 at 20:00, frozen clock).
    const festDreads = dreads.filter((d) => d !== null).length ? dreads.filter((d) => d !== null) : [0];
    for (const dread of festDreads) {
      for (const vp of VIEWPORTS) {
        const dtag = `-dread${String(dread).padStart(3, '0')}`;
        const spots = [
          { name: 'dock', x: 17.5, y: 64.2, zoom: null },
          { name: 'water', x: 17.5, y: 64.4, zoom: 6 },
          { name: 'reliquary', x: 24.5, y: 50.2, zoom: null, unlock: 'all' },
        ];
        for (const spot of spots) {
          const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
          const page = await ctx.newPage();
          const errors = []; wireErrors(page, errors);
          const fIssues = [];
          try {
            const params = { autostart: '1', minute: '1200', freeze: '1', dread: String(dread), festival: '1', tutorial: 'done', x: String(spot.x), y: String(spot.y) };
            if (spot.zoom) params.zoom = String(spot.zoom);
            if (spot.unlock) params.unlock = spot.unlock;
            await page.goto(gameTarget(params), { waitUntil: 'load' });
            await page.waitForFunction(() => !!window.__GC_READY__ && typeof window.__GC_FESTIVAL__ === 'function', null, { timeout: 60000 }).catch(() => { fIssues.push('festival page never became ready'); });
            await page.waitForTimeout(1400);
            const f = await page.evaluate(() => window.__GC_FESTIVAL__());
            if (!f.active) fIssues.push(`festival not active under the debug hook: ${JSON.stringify(f)}`);
            if (f.reason !== 'debug') fIssues.push(`debug hook did not report reason=debug: ${JSON.stringify(f)}`);
            if (!(f.presence > 0.6)) fIssues.push(`lanterns not lit (presence ${Number(f.presence).toFixed(2)})`);
            if (!(f.hanging > 40)) fIssues.push(`too few hanging lanterns (${f.hanging})`);
            if (!(f.drifting >= 12)) fIssues.push(`too few drifting tide-lanterns (${f.drifting})`);
            if (spot.name === 'dock') {
              if (!/Drowned Lantern Festival/.test(f.toast)) fIssues.push(`festival entry toast missing: ${JSON.stringify(f.toast)}`);
              if (f.claimed !== 0) fIssues.push(`debug festival must not claim the keepsake (claimed ${f.claimed})`);
              const stored = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('drowned_hollow_save_v1') || 'null'); } catch { return null; } });
              if (stored && (stored.version !== 13 || (stored.festival?.claimed?.length ?? 0) !== 0)) fIssues.push(`debug festival changed the save: ${JSON.stringify(stored?.festival)}`);
            }
            if (!spot.zoom) {
              const fonts = await uiFonts(page);
              if (fonts.fraunces !== true || fonts.nunito !== true) fIssues.push(`custom fonts not loaded: ${JSON.stringify(fonts)}`);
            }
            if (errors.length) fIssues.push(...errors.splice(0, 4));
          } catch {
            fIssues.push('festival checks did not complete');
          }
          await captureShot(page, errors, `ui-festival-${spot.name}-${vp.label}-${vp.width}x${vp.height}${dtag}.png`, `ui-festival-${spot.name}`, fIssues);
          await ctx.close();
        }
        if (dread === festDreads[0]) {
          // Runtime-only override off switch: &festival=0 reports inactive and the lanterns stay dark.
          const ectx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: args.scale, hasTouch: true });
          const epage = await ectx.newPage();
          const eerrors = []; wireErrors(epage, eerrors);
          const eIssues = [];
          try {
            await epage.goto(gameTarget({ autostart: '1', minute: '1200', freeze: '1', dread: String(dread), festival: '0', tutorial: 'done' }), { waitUntil: 'load' });
            await epage.waitForFunction(() => !!window.__GC_READY__ && typeof window.__GC_FESTIVAL__ === 'function', null, { timeout: 60000 }).catch(() => { eIssues.push('festival-off page never became ready'); });
            await epage.waitForTimeout(1200);
            const off = await epage.evaluate(() => window.__GC_FESTIVAL__());
            if (off.active) eIssues.push(`festival=0 still reports active: ${JSON.stringify(off)}`);
            if (off.presence > 0.1) eIssues.push(`lanterns stay lit under festival=0 (presence ${Number(off.presence).toFixed(2)})`);
            if (eerrors.length) eIssues.push(...eerrors.splice(0, 4));
          } catch {
            eIssues.push('festival-off check did not complete');
          }
          await captureShot(epage, eerrors, `ui-festival-off-${vp.label}-${vp.width}x${vp.height}${dtag}.png`, 'ui-festival-off', eIssues);
          await ectx.close();
        }
      }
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
              await page.evaluate((cam) => { window.__GC_CHARCAM = cam; }, { target: row.target, yaw, ...(row.dist ? { dist: row.dist } : {}) });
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
        for (const which of ['', 'visitors']) {
        const file = `turn-${which ? `${which}-` : ''}${tag}.png`;
        const tp = await browser.newPage();
        const turnB64 = await tp.evaluate(async ({ rows, angles, w, h }) => {
          // crop the centre of each frame (the character) so the grid stays legible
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
        }, { rows: TURN_ROWS.filter((r) => (r.sheet ?? '') === which && turn.has(r.label)).map((r) => [r.label, turn.get(r.label)]), angles: TURN_ANGLES.map((a) => a[0]), w: vp.width * args.scale, h: vp.height * args.scale });
        await tp.close();
        await writeFile(path.join(outDir, file), Buffer.from(turnB64, 'base64'));
        report.push({ file: path.join(path.basename(args.out), 'chars', file), sheet: true, ok: true });
        }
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
