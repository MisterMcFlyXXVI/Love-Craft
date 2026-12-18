import { PIP_FULL_SOLD, pipFull } from '../data/unlocks';
import { COSTS, fmtT } from '../data/economy';
import { finishOf, finishTarget, ROOM_BY_ID, setFinish, unlockedRooms } from '../data/sanctumRooms';
import type { SfxKind } from '../audio/soundEngine';
import { soundEngine } from '../audio/soundEngine';
import { SLOT_LABEL, WEAR_SLOTS } from '../data/wardrobe';
import { SEA_ALL_IDS } from '../data/contentFauna';
import { ITEMS } from '../data/catalog';
import { BUG_DEFS, FISH_DEFS } from '../data/fishCatalog';
import { trophyId } from '../data/craftCatalog';
import {
  BUY_RATE, celestialNight, commissionPrice, critterBuyPrice, curatorReaction, draperStock, FINISH_BY_ID, genuineOf, isForged, LESSONS, malakorNag, malakorPlan, MALAKOR_BUY_REPLIES, MOTE_SPOTS, ownedMarks, pieceSvg, pipStock,
  performanceOn, rareStock, SELENE_LORE, SELENE_UNLOCKS, ShopEntry, stitchStock, syncWisp, TITHE_INSTALMENT, tangentFor, Track, TRACKS, trackOn, wispNight, WISP_CHOICES, WISP_LINES, motesLeft,
} from '../data/roster';
import { GARMENTS, PIECE_BY_ID, parsePieceItem, pieceItemId } from '../data/rosterItems';
import { renderSellCounter, renderStorage } from './storageUi';
import { VISITOR_BY_ID } from '../data/visitors';
import { addItem, removeItem, saveState } from '../state/gameState';
import type { SaveState } from '../types';

/**
 * Pass 6 UI: the shop modal for every specialist, their dialogue buttons, the Armitage / Obediah Marsh / Keziah / Lavinia extensions,
 * the Hollow Wisp and the Ledger sections. Everything reads and writes the one save object through `Ui`.
 */
export interface Ui {
  st(): SaveState;
  toast(msg: string): void;
  say(npcId: string, text?: string): void;
  rerender(): void;
  openShop(id: string): void;
  openLedger(): void;
  openMuseum(): void;
  flash(v: number): void;
}
type MkBtn = (label: string, fn: () => void, primary?: boolean) => void;
type Inspect = { pieceId: string; differs: boolean[]; itemId?: string; offer?: number } | null;

let shopId = '';
let inspect: Inspect = null;
let pipTab: 'buy' | 'sell' = 'buy';
export const setPipTab = (t: 'buy' | 'sell'): void => { pipTab = t; };
export const currentShop = (): string => shopId;
export function setShop(id: string, ins: Inspect = null): void { shopId = id; inspect = ins; }
let curatorLine = '';
export const setCuratorLine = (s: string): void => { curatorLine = s; };
export const curatorLineNow = (): string => curatorLine;

const sfx = (k: SfxKind): void => soundEngine.playSfx(k);
const nm = (id: string): string => ITEMS[id]?.name ?? id;

// ---------------------------------------------------------------- dialogue greetings (visitors) and extensions
export function visitorGreeting(npcId: string, st: SaveState): string | null {
  const dr = st.dread;
  switch (npcId) {
    case 'pip_pym': return dr < 40
      ? "Wilbur: Welcome, welcome, Groundskeeper! Whate: ...to the Tide-Clerks' stall! Wilbur: Everything is priced fairly. Whate: Fairly... whatever the sea decides fair is."
      : "Wilbur: Do not mind the damp. Whate: It is not damp. Wilbur: It is... breathing. Whate: Anyway! Today's wares are on the plank!";
    case 'maren_selene': {
      const r = st.roster.selene;
      return `Asenath: Cloaks, slickers, hoods! Everything for the discerning haunted. ${r >= 6 ? 'Waite: ...Welcome back. I kept the good thread for you.' : r >= 3 ? 'Waite: ...hello.' : r >= 1 ? 'Waite glances up for half a second.' : 'Waite: ...'}`;
    }
    case 'salt_draper': return dr < 50
      ? 'The Delapore unrolls a sample without a word. It is, honestly, lovely. "Rugs. Papers. Boards. Take your time. Everything I weave is a little bit awake."'
      : 'The Delapore unrolls a sample. The pattern has an eye in it. "It was not there when I wove it. It likes you. Ask for the rest."';
    case 'vex': return 'Tillinghast: LEGS! WINGS! CARAPACE! Bring me what you netted: I pay one and a half times what the sea thinks it is worth. And I make mounts. Jars. Little glass coffins for beautiful things.';
    case 'orin': return 'Wilcox leans on his oar. "Fish, friend. Show me what the tide gave you. One and a half times the dock rate. And I can have the best of it mounted on a plank, if you want a keepsake."';
    case 'wisp': {
      const w = st.roster.wisp;
      const got = w.night === wispNight(st.day, st.minuteOfDay) ? w.got.length : 0;
      return got >= MOTE_SPOTS.length ? 'The Wisp trembles. "All five. All five of us, together. Choose, Groundskeeper, and I will make it so."' : `${WISP_LINES[got % WISP_LINES.length]} (${got}/${MOTE_SPOTS.length} Soul-Motes gathered.)`;
    }
    default: return null;
  }
}

export function rosterChoices(npcId: string, mk: MkBtn, ui: Ui): void {
  const st = ui.st();
  switch (npcId) {
    case 'quillon': mk('Rare pieces: genuine... and otherwise', () => ui.openShop('quillon'), true); break;
    case 'pip_pym': mk("Browse the Tide-Clerks' wares", () => ui.openShop('pip_pym'), true); break;
    case 'maren_selene':
      mk('Browse the garments', () => ui.openShop('maren_selene'), true);
      mk('Open my Wardrobe', () => ui.openShop('wardrobe'), false);
      mk(st.roster.seleneDay === st.day ? 'Waite has said all she will today' : 'Sit with Waite a while', () => seleneChat(ui));
      break;
    case 'salt_draper': mk('See rugs, papers and boards', () => ui.openShop('salt_draper'), true); break;
    case 'vex': mk('Sell critters (1.5x) and commission jars', () => ui.openShop('vex'), true); break;
    case 'orin': mk('Sell fish (1.5x) and commission mounts', () => ui.openShop('orin'), true); break;
    case 'wisp': {
      syncWisp(st);
      const w = st.roster.wisp;
      if (w.night === wispNight(st.day, st.minuteOfDay) && w.got.length >= MOTE_SPOTS.length && !w.choice) {
        for (const c of ['new', 'unsettling'] as const) mk(`${WISP_CHOICES[c].label}: ${WISP_CHOICES[c].blurb}`, () => chooseWisp(c, ui), c === 'new');
      } else mk(`Motes still scattered: ${motesLeft(st)}`, () => ui.say('wisp', 'Look for the pale lights bobbing across the peninsula. Walk up to each and press E.'));
      break;
    }
    case 'mordecai': mordecaiChoices(mk, ui); break;
    case 'malakor': malakorChoices(mk, ui); break;
    case 'vespera': vesperaChoices(mk, ui); break;
    case 'gideon': gideonChoices(mk, ui); break;
    default: break;
  }
}

// ---------------------------------------------------------------- Armitage
function mordecaiChoices(mk: MkBtn, ui: Ui): void {
  const st = ui.st();
  mk('Ask about natural history...', () => tangent(0, ui));
  const pieces = Object.keys(st.inventory).filter((id) => parsePieceItem(id) && (st.inventory[id] ?? 0) > 0);
  for (const id of pieces) {
    const info = parsePieceItem(id)!;
    mk(`Appraise: ${info.piece.name} (from your satchel${(st.inventory[id] ?? 0) > 1 ? `, x${st.inventory[id]}` : ''})`, () => {
      if (info.fake) {
        if (!st.roster.refused.includes(id)) st.roster.refused.push(id);
        saveState(st);
        ui.say('mordecai', `He lifts the loupe, sets it down, and takes off his spectacles. "No. No, no. Look: ${info.piece.marks.map((m) => `${m.key.toLowerCase()} should be '${m.real}'`).join('; ')}. This is a forgery. A good one, I will grant you. The Reliquary does not accept it. I would not even accept it as a doorstop. You may sell it to Pickman: he will say it belonged to a duke."`);
      } else {
        if (!st.roster.appraised.includes(id)) st.roster.appraised.push(id);
        saveState(st);
        ui.say('mordecai', `He holds it by the corners and goes quiet for a full ten seconds. "Genuine. Genuine! Every mark matches the catalogue. Donate it from the Donate tab and I shall letter its plaque in gold." (Open Donate Specimens to place it.)`);
      }
    }, !info.fake);
  }
}
function tangent(page: number, ui: Ui): void {
  const st = ui.st();
  const tg = tangentFor(st);
  const container = document.getElementById('dlg-choices')!;
  void container;
  const text = tg.pages[page];
  ui.say('mordecai', `${page === 0 ? `[${tg.title}] ` : ''}${text}`);
  // Replace the choices with Next / Skip (the dialogue renders its normal buttons first; we swap them).
  window.setTimeout(() => {
    const c = document.getElementById('dlg-choices');
    if (!c) return;
    c.innerHTML = '';
    const mk = (label: string, fn: () => void, primary: boolean): void => { const b = document.createElement('button'); b.className = `eldritch-btn${primary ? ' primary' : ''}`; b.textContent = label; b.addEventListener('click', fn); c.appendChild(b); };
    if (page + 1 < tg.pages.length) mk('Go on...', () => tangent(page + 1, ui), true);
    else mk('Fascinating. Truly.', () => { st.roster.tangents += 1; saveState(st); ui.say('mordecai', 'Oh! You stayed for all of it. Most people do not. Take a pearl from the dish. It is not a gift. It is a bribe to make you come back.'); st.pearls += 1; saveState(st); }, true);
    mk('Skip the tangent', () => ui.say('mordecai', 'Ah. Right. Yes. Back to the point, then. (He writes "skipped" in the margin and underlines it, twice.)'), false);
  }, 0);
}
/** Curator's line for a donation, shown as a banner in the Donate tab. */
export function donationBanner(itemId: string): { line: string; rattled: boolean } {
  const r = curatorReaction(itemId);
  return { line: r.line, rattled: r.mood === 'rattled' };
}

// ---------------------------------------------------------------- Obediah Marsh
function malakorChoices(mk: MkBtn, ui: Ui): void {
  const st = ui.st();
  mk('Review the Plan (milestone checklist)', () => ui.openLedger());
  mk(`Pay a Tithe Instalment (${fmtT(TITHE_INSTALMENT.teeth)} Teeth)`, () => {
    if (st.teeth < TITHE_INSTALMENT.teeth) { ui.say('malakor', `Oh, no trouble at all! Come back when you have ${fmtT(TITHE_INSTALMENT.teeth)} Teeth. I will wait. I am very, very patient. I have the rest of your life.`); return; }
    st.teeth -= TITHE_INSTALMENT.teeth; st.devotion += TITHE_INSTALMENT.devotion; st.sanity = Math.min(100, st.sanity + TITHE_INSTALMENT.sanity); st.roster.instalments += 1;
    saveState(st); sfx('sigil');
    ui.say('malakor', `Wonderful! Instalment number ${st.roster.instalments} logged. Your Devotion is warmer, your debts are tidier, and I feel positively sunlit. ${malakorNag(st)}`);
  });
}
export function malakorReply(st: SaveState): string {
  return `${MALAKOR_BUY_REPLIES[(st.roster.instalments + st.manorTier + st.pearls) % MALAKOR_BUY_REPLIES.length]} ${malakorNag(st)}`;
}

// ---------------------------------------------------------------- Keziah and Lavinia
function vesperaChoices(mk: MkBtn, ui: Ui): void {
  const st = ui.st();
  const n = celestialNight(st.day, st.minuteOfDay);
  if (n < 0) return;
  if (st.roster.lessons >= LESSONS.length) { mk('Thank Keziah for the three lessons', () => ui.say('vespera', 'The stars have taught you what they will. Do not ask for a fourth. The fourth asks for you.')); return; }
  if (st.roster.lessonNight === n) { mk("Tonight's lesson is already learned", () => ui.say('vespera', 'One star per night, darling. They are jealous creatures.')); return; }
  mk("Ask for tonight's celestial lesson", () => {
    const lesson = LESSONS[st.roster.lessons];
    if (!st.blueprints.includes(lesson.id)) st.blueprints.push(lesson.id);
    st.roster.lessons += 1; st.roster.lessonNight = n;
    st.dread = Math.min(100, st.dread + 4);
    saveState(st); sfx('choir'); ui.flash(0.4);
    ui.toast(`Keziah teaches you the ${lesson.name}! Craft it at the Workbench.`);
    ui.say('vespera', lesson.line);
  }, true);
}
let perfListen = 0;
let perfTune = 0;
/** Called every frame; while Lavinia performs and you are within earshot, the set plays and the song is learned. */
/** Pass 7: shanties stomp, hymns drone; every track has its own tempo and root. */
export const playTrack = (t: Track): void => soundEngine.playTune(t.notes, t.tempo, { bass: t.bass, stomp: t.kind === 'shanty' });
/** Gramophone: which track the Sanctum horn is playing (for the Now Playing bar, Stop and Skip). */
let gramoNow: string | null = null;
export function tickPerformance(dt: number, st: SaveState, gx: number, gz: number, ui: Ui): void {
  if (!performanceOn(st.minuteOfDay) || st.location !== 'peninsula') { perfListen = 0; perfTune = 0; return; }
  const d = Math.hypot(st.playerX - gx, st.playerY - gz);
  if (d > 7) return;
  const tr = trackOn(st.day);
  perfTune -= dt;
  if (perfTune <= 0) { playTrack(tr); perfTune = tr.notes.length * tr.tempo + 2.5; }
  perfListen += dt;
  if (perfListen > 14 && st.roster.setDay !== st.day) {
    st.roster.setDay = st.day;
    st.sanity = Math.min(100, st.sanity + 6); st.dread = Math.max(0, st.dread - 4);
    if (!st.roster.tracks.includes(tr.id)) { st.roster.tracks.push(tr.id); ui.toast(`Lavinia's set: you learned "${tr.name}"! (${st.roster.tracks.length}/${TRACKS.length}) +6 Sanity`); sfx('fanfare'); }
    else ui.toast(`Lavinia finishes "${tr.name}". You know it already, but it still helps. +6 Sanity`);
    saveState(st);
  }
}
function gideonChoices(mk: MkBtn, ui: Ui): void {
  const st = ui.st();
  const tr = trackOn(st.day);
  if (performanceOn(st.minuteOfDay)) mk(`Listen to tonight's set: "${tr.name}"`, () => ui.say('gideon', `He lifts both hands. "Come, stand a little closer to the plaza, darling. The finale is a little... tidal." (Stay within earshot for a few seconds to learn it.)`), true);
  for (const id of st.roster.tracks) {
    const t = TRACKS.find((x) => x.id === id);
    if (t) mk(`Request: ${t.name}`, () => { playTrack(t); ui.say('gideon', `"${t.name}! ${t.blurb}" He plays it, delighted to be asked.`); });
  }
  if ((st.inventory.gramophone ?? 0) < 1) mk(`Buy a Sanctum gramophone (${fmtT(COSTS.gramophone)} Teeth)`, () => { if (st.teeth < COSTS.gramophone) { ui.say('gideon', `"${fmtT(COSTS.gramophone)} Teeth, darling. Music is cheap; brass is not."`); return; } st.teeth -= COSTS.gramophone; addItem(st, 'gramophone', 1); saveState(st); ui.say('gideon', '"Place it in your Sanctum, wind it, and let it play me. A little." He weeps, and dabs with a silk handkerchief.'); });
  if (!st.roster.tracks.length) mk('Ask about the evening set', () => ui.say('gideon', 'Every evening from seven to nine I take the plaza, darling! Each night a different song: shanty or hymn. Stand near. Listen. It will teach itself.'));
}

// ---------------------------------------------------------------- Waite, Wisp
function seleneChat(ui: Ui): void {
  const st = ui.st();
  if (st.roster.seleneDay === st.day) { ui.say('maren_selene', 'Asenath: She has said everything she is going to say today! Waite: ...'); return; }
  st.roster.seleneDay = st.day;
  st.roster.selene += 1;
  const lore = SELENE_LORE[Math.min(st.roster.selene - 1, SELENE_LORE.length - 1)];
  const un = SELENE_UNLOCKS[st.roster.selene];
  if (un) ui.toast(`Waite warms to you: ${un} is now in the garment stall.`);
  saveState(st); sfx('pickup');
  ui.say('maren_selene', `${lore}${un ? ` (Custom vestment unlocked: ${un}.)` : ''}`);
}
function chooseWisp(c: 'new' | 'unsettling', ui: Ui): void {
  const st = ui.st();
  st.roster.wisp.choice = c;
  if (c === 'new') { addItem(st, 'mote_lamp', 1); st.sanity = Math.min(100, st.sanity + 15); st.dread = Math.max(0, st.dread - 10); }
  else { addItem(st, 'mote_jar', 1); st.dread = Math.min(100, st.dread + 12); st.devotion += 10; st.pearls += 2; }
  saveState(st); sfx('choir'); ui.flash(0.6);
  ui.toast(WISP_CHOICES[c].toast);
  ui.say('wisp', c === 'new' ? 'The Wisp brightens until it is nearly a person, and then it is a light, and then it is nothing.' : 'The Wisp does not brighten. It goes out like a thumb pressed on a wick. Something in the jar giggles.');
}
export function nearMote(st: SaveState): number {
  const n = wispNight(st.day, st.minuteOfDay);
  if (n < 0 || st.location !== 'peninsula') return -1;
  const w = st.roster.wisp;
  if (w.night === n && w.choice) return -1;
  const got = w.night === n ? w.got : [];
  let best = -1, bd = 1.6;
  MOTE_SPOTS.forEach((m, i) => { const d = Math.hypot(st.playerX - m.x, st.playerY - m.z); if (!got.includes(i) && d < bd) { bd = d; best = i; } });
  return best;
}
export function gatherMote(st: SaveState, ui: Ui): boolean {
  const i = nearMote(st);
  if (i < 0) return false;
  syncWisp(st);
  st.roster.wisp.got.push(i);
  saveState(st); sfx('pickup');
  const n = st.roster.wisp.got.length;
  ui.toast(n >= MOTE_SPOTS.length ? 'All five Soul-Motes gathered! Return to the Hollow Wisp.' : `Soul-Mote gathered (${n}/${MOTE_SPOTS.length}).`);
  return true;
}

// ---------------------------------------------------------------- shops
const dayStock = (st: SaveState, key: string): number => (st.roster.boughtDay === st.day ? st.roster.bought.filter((k) => k === key).length : 0);
function stockOf(e: ShopEntry): number { const it = e.itemId ? ITEMS[e.itemId] : null; return it && (it.category === 'material' || it.bait || it.prop?.tree) ? 3 : 1; }
function shopTitle(id: string): string {
  switch (id) { case 'quillon': return "Pickman's Rare Pieces"; case 'pip_pym': return "Wilbur & Whate's Tide-Clerk Stall"; case 'maren_selene': return "The Stitch-Sisters' Stall"; case 'salt_draper': return "The Delapore's Looms"; case 'vex': return "Tillinghast's Chitin Tent"; case 'orin': return "Wilcox's Fish Dock"; case 'wardrobe': return 'Wardrobe'; case 'gramophone': return 'Sanctum Gramophone'; case 'storage': return 'Home Inventory · Steamer Trunk'; default: return 'Stall'; }
}
export const hasShopHere = (id: string): boolean => !!VISITOR_BY_ID[id];

export function renderShop(root: HTMLElement, titleEl: HTMLElement, ui: Ui): void {
  const st = ui.st();
  titleEl.textContent = shopTitle(shopId);
  root.innerHTML = '';
  const panelEl = root.closest('.modal-panel');
  if (panelEl) panelEl.classList.toggle('storage-panel', shopId === 'storage');
  const card = (html: string, cls = ''): HTMLDivElement => { const c = document.createElement('div'); c.className = `card-tile craft-card ${cls}`; c.innerHTML = html; root.appendChild(c); return c; };
  const btn = (p: HTMLElement, label: string, fn: () => void, primary = true, disabled = false): void => { const b = document.createElement('button'); b.className = `eldritch-btn${primary ? ' primary' : ''}`; b.textContent = label; b.disabled = disabled; b.addEventListener('click', fn); p.appendChild(b); };
  const note = (t: string): void => { const p = document.createElement('p'); p.className = 'dim shop-note'; p.textContent = t; root.appendChild(p); };
  const purse = (): void => { const p = document.createElement('div'); p.className = 'shop-purse'; p.textContent = `Teeth ${fmtT(st.teeth)} · Pearls ${st.pearls}`; root.appendChild(p); };

  if (inspect) { renderInspect(ui, card, btn); return; }
  purse();
  if ((shopId === 'salt_draper' || shopId === 'pip_pym') && st.manorTier > 0) {
    // finishes go into whichever room is chosen here
    const row = document.createElement('div'); row.className = 'chip-row room-target';
    const lab = document.createElement('span'); lab.className = 'dim'; lab.textContent = 'Decorate:'; row.appendChild(lab);
    for (const r of unlockedRooms(st.manorTier)) {
      const b = document.createElement('button'); b.className = `chip-btn${finishTarget(st) === r.id ? ' on' : ''}`; b.textContent = r.name;
      b.addEventListener('click', () => { st.sanctum.target = r.id; saveState(st); ui.rerender(); });
      row.appendChild(b);
    }
    root.appendChild(row);
  }

  const buyEntry = (e: ShopEntry, quip: string): void => {
    if (st.roster.boughtDay !== st.day) { st.roster.boughtDay = st.day; st.roster.bought = []; }
    if (dayStock(st, e.key) >= stockOf(e)) { ui.toast('Sold out for today.'); return; }
    if (st.teeth < e.price) { ui.toast(`Need ${fmtT(e.price)} Teeth.`); return; }
    st.teeth -= e.price;
    if (e.itemId?.startsWith('wear_')) st.unlocks.clothesBought++;
    if (e.itemId) addItem(st, e.itemId, 1);
    if (e.finishId && !st.roster.finishesOwned.includes(e.finishId)) st.roster.finishesOwned.push(e.finishId);
    st.roster.bought.push(e.key);
    saveState(st); sfx('pickup');
    ui.toast(quip);
    ui.rerender();
  };
  const entryCard = (e: ShopEntry, quip: string): void => {
    const fin = e.finishId ? FINISH_BY_ID[e.finishId] : null;
    const it = e.itemId ? ITEMS[e.itemId] : null;
    const left = stockOf(e) - dayStock(st, e.key);
    const owned = fin ? st.roster.finishesOwned.includes(fin.id) : false;
    const wornNow = it?.wear ? st.roster.worn[it.wear.slot] === it.id : false;
    const title = fin ? `${fin.name} <span class="dim">(${fin.slot === 'floor' ? 'Sanctum floor' : 'Sanctum wall'})</span>` : `${it?.name ?? e.itemId}`;
    const desc = fin ? fin.blurb : it?.description ?? '';
    const swatch = fin ? `<span class="swatch" style="background:${fin.color}"></span>` : '';
    const c = card(`<div>${swatch}<strong>${title}</strong>${e.note ? ` <span class="dim">${e.note}</span>` : ''}<div class="dim">${desc}</div><div>${fmtT(e.price)} Teeth${!fin ? ` · ${left > 0 ? `${left} left` : 'sold out'}` : ''}</div></div>`, left <= 0 && !fin ? 'locked' : '');
    const tgt = finishTarget(st), tgtName = ROOM_BY_ID[tgt].name;
    if (fin && owned) btn(c, finishOf(st, tgt)[fin.slot] === fin.id ? `Applied (${tgtName})` : `Apply to ${tgtName}`, () => { setFinish(st, tgt, fin.slot, fin.id); saveState(st); ui.toast(`${fin.name} applied to the ${tgtName}. Step into your Sanctum to see it.`); ui.rerender(); }, true, finishOf(st, tgt)[fin.slot] === fin.id);
    else btn(c, 'Buy', () => buyEntry(e, quip), true, (!fin && left <= 0) || st.teeth < e.price);
    if (it?.wear && (st.inventory[it.id] ?? 0) > 0) btn(c, wornNow ? 'Take off' : 'Wear', () => { toggleWear(st, it.id); saveState(st); ui.rerender(); }, false);
  };

  switch (shopId) {
    case 'quillon': {
      note("Armitage's catalogue is pinned to the stall: every genuine piece has three marks. Compare them against the piece under the loupe. Pickman swears everything is genuine. Pickman swears a lot.");
      for (const o of rareStock(st.day)) {
        const p = PIECE_BY_ID[o.pieceId];
        const c = card(`<div class="piece-row">${pieceSvg(o.pieceId, o.differs, 112)}<div><strong>${p.name}</strong><div class="dim">${p.blurb}</div><div>${fmtT(o.price)} Teeth</div></div></div>`);
        btn(c, 'Inspect with loupe', () => { inspect = { pieceId: o.pieceId, differs: o.differs, offer: o.price }; ui.rerender(); }, false);
        const key = `rare:${o.pieceId}`;
        const sold = dayStock(st, key) > 0;
        btn(c, sold ? 'Sold' : 'Buy', () => {
          if (st.roster.boughtDay !== st.day) { st.roster.boughtDay = st.day; st.roster.bought = []; }
          if (dayStock(st, key) > 0) return;
          if (st.teeth < o.price) { ui.toast(`Need ${fmtT(o.price)} Teeth.`); return; }
          st.teeth -= o.price; addItem(st, pieceItemId(o.pieceId, o.fake), 1); st.roster.bought.push(key);
          saveState(st); sfx('craft');
          ui.toast(`Pickman wraps ${p.name} in velvet. "Provenance beyond question. Do not take it to Armitage."`);
          ui.rerender();
        }, true, sold || st.teeth < o.price);
      }
      break;
    }
    case 'storage': { renderStorage(root, st, ui); break; }
    case 'pip_pym': {
      const tabRow = document.createElement('div'); tabRow.className = 'chip-row';
      for (const [v, text] of [['buy', 'Buy'], ['sell', 'Sell Items']] as const) {
        const b = document.createElement('button'); b.className = `chip-btn${pipTab === v ? ' on' : ''}`; b.textContent = text;
        b.addEventListener('click', () => { pipTab = v; ui.rerender(); });
        tabRow.appendChild(b);
      }
      root.appendChild(tabRow);
      if (pipTab === 'sell') { renderSellCounter(root, st, ui); break; }
      note('Wilbur: Today\'s wares! Whate: ...are as follows! Wilbur: Limited stock. Whate: Extremely limited! Wilbur: And the plank is made of stock.');
      const full = pipFull(st);
      if (!full) note(`A modest early stall: staples and saplings only. Sell ${fmtT(PIP_FULL_SOLD - st.unlocks.sold)} more Teeth of goods at the Sell counter (or raise the Sanctum to a Cottage) and the full shop opens.`);
      for (const e of full ? pipStock(st.day) : pipStock(st.day).filter((x) => !x.finishId && !x.itemId?.startsWith('furn_') && !x.itemId?.startsWith('wear_')).slice(0, 5)) entryCard(e, 'Wilbur: Sold! Whate: ...to the very fine person! Wilbur: Please come again. Whate: Not tomorrow. Wilbur: We are not here tomorrow.');
      break;
    }
    case 'gramophone': {
      note(`The horn hums when you lean close. It plays any song you have learned from Lavinia's evening sets (${st.roster.tracks.length}/${TRACKS.length}).`);
      const known = TRACKS.filter((t) => st.roster.tracks.includes(t.id));
      const playing = gramoNow && soundEngine.tuneRemaining() > 0 ? TRACKS.find((t) => t.id === gramoNow) : undefined;
      if (!playing) gramoNow = null;
      const bar = card(`<div><strong>${playing ? `Now playing: ${playing.name}` : 'Silent'}</strong> <span class="dim">${playing ? `${Math.ceil(soundEngine.tuneRemaining())}s left` : 'Pick a song below'}</span></div>`, playing ? 'ready' : '');
      const go = (t: Track): void => { gramoNow = t.id; playTrack(t); st.sanity = Math.min(100, st.sanity + 1); saveState(st); ui.toast(`Playing "${t.name}"...`); ui.rerender(); };
      if (playing) btn(bar, 'Stop', () => { soundEngine.stopTune(); gramoNow = null; ui.rerender(); }, false);
      if (known.length > 1) btn(bar, 'Skip ▸', () => { const i = known.findIndex((t) => t.id === gramoNow); go(known[(i + 1) % known.length]); }, true);
      for (const t of TRACKS) {
        const isKnown = st.roster.tracks.includes(t.id);
        const c = card(`<div><strong>${isKnown ? t.name : '???'}</strong> <span class="dim">${isKnown ? (t.kind === 'hymn' ? 'hymn' : 'shanty') : 'unlearned'}</span><div class="dim">${isKnown ? t.blurb : 'Stand near Lavinia on the plaza from 19:00 to 21:00 and listen.'}</div></div>`, gramoNow === t.id ? 'ready' : '');
        if (isKnown) btn(c, gramoNow === t.id ? 'Replay' : 'Play', () => go(t), true);
      }
      break;
    }
    case 'wardrobe': {
      note('Everything you own that can be worn. One piece per slot; the Groundskeeper shows it.');
      const worn = st.roster.worn;
      const row = document.createElement('div'); row.className = 'btn-row';
      btn(row, 'Take everything off', () => { worn.hat = worn.top = worn.cloak = worn.accessory = ''; saveState(st); ui.rerender(); }, false);
      btn(row, "Visit the Stitch-Sisters' stall", () => ui.openShop('maren_selene'), false);
      root.appendChild(row);
      for (const slot of WEAR_SLOTS) {
        const owned = Object.keys(st.inventory).filter((id) => (st.inventory[id] ?? 0) > 0 && ITEMS[id]?.wear?.slot === slot).sort((a, b) => nm(a).localeCompare(nm(b)));
        const h = document.createElement('h3'); h.className = 'ledger-h'; h.textContent = `${SLOT_LABEL[slot]} (${owned.length})`; root.appendChild(h);
        const cur = ITEMS[worn[slot]];
        note(cur ? `Wearing: ${cur.name}` : 'Nothing worn.');
        for (const id of owned) {
          const w = ITEMS[id].wear!;
          const on = worn[slot] === id;
          const c = card(`<div><span class="swatch" style="background:${w.color}"></span><span class="swatch" style="background:${w.accent}"></span><strong>${ITEMS[id].name}</strong>${on ? ' <span class="dim">(worn)</span>' : ''}<div class="dim">${ITEMS[id].description}</div></div>`);
          btn(c, on ? 'Take off' : 'Wear', () => { toggleWear(st, id); saveState(st); sfx('pickup'); ui.rerender(); }, !on);
        }
      }
      break;
    }
    case 'maren_selene': {
      note(`Waite's regard: ${st.roster.selene} (${st.roster.selene >= 6 ? 'she hums while she sews' : st.roster.selene >= 3 ? 'she nods when you arrive' : 'she keeps her eyes on the hem'}). Chat with her in dialogue to warm her up.`);
      for (const e of stitchStock(st.day, st.roster.selene)) entryCard(e, 'Asenath: A splendid choice! Waite: ...it will suit you.');
      const locked = GARMENTS.filter((g) => g.rapport > st.roster.selene);
      if (locked.length) note(`Waite is still working on ${locked.length} custom vestment${locked.length > 1 ? 's' : ''} for you.`);
      break;
    }
    case 'salt_draper': {
      note('The Delapore does not haggle. The prices are what the pattern costs.');
      for (const e of draperStock(st.day, st.roster.finishesOwned)) entryCard(e, 'The Delapore nods once. Behind you, something on the loom shifts to face you.');
      break;
    }
    case 'vex':
    case 'orin': {
      const bug = shopId === 'vex';
      note(bug ? `Tillinghast pays ${BUY_RATE}x for any critter you netted. Sell below.` : `Wilcox pays ${BUY_RATE}x for any fish you landed. Sell below.`);
      const sellable = Object.keys(st.inventory).filter((id) => (st.inventory[id] ?? 0) > 0 && ITEMS[id]?.category === (bug ? 'bug' : 'fish'));
      if (sellable.length) {
        const total = sellable.reduce((s, id) => s + critterBuyPrice(id) * (st.inventory[id] ?? 0), 0);
        const c = card(`<div><strong>Sell everything</strong><div class="dim">${sellable.length} kind${sellable.length > 1 ? 's' : ''} for ${fmtT(total)} Teeth.</div></div>`);
        btn(c, `Sell All (+${fmtT(total)})`, () => { for (const id of sellable) { const q = st.inventory[id] ?? 0; for (let i = 0; i < q; i++) removeItem(st, id, 1); } st.teeth += total; saveState(st); sfx('pickup'); ui.toast(`${bug ? 'Tillinghast' : 'Wilcox'} pays ${total} Teeth (x${BUY_RATE}).`); ui.rerender(); });
        for (const id of sellable) {
          const price = critterBuyPrice(id);
          const c2 = card(`<div><strong>${nm(id)}</strong> ×${st.inventory[id]} <span class="dim">base ${fmtT(ITEMS[id].valueTeeth)}T → <b class="ok">${fmtT(price)}T</b></span></div>`);
          btn(c2, `Sell 1 (+${fmtT(price)})`, () => { if (!removeItem(st, id, 1)) return; st.teeth += price; saveState(st); sfx('pickup'); ui.rerender(); }, false);
        }
      } else note(`You carry no ${bug ? 'netted critters' : 'fish'} to sell.`);
      const speciesIds = bug ? [...BUG_DEFS.map((d) => d.id), ...SEA_ALL_IDS] : FISH_DEFS.map((d) => d.id);
      const caught = speciesIds.filter((id) => st.records[id] || st.donations.includes(id) || (st.inventory[id] ?? 0) > 0).sort((x, y) => nm(x).localeCompare(nm(y)));
      const h = document.createElement('h3'); h.className = 'ledger-h'; h.textContent = bug ? 'Commissions: Specimen Jars & Figurines' : 'Commissions: Mounted Trophies & Figurines'; root.appendChild(h);
      if (!caught.length) note('Catch something first: you can only commission species in your Field Guide.');
      else note(`${caught.length} species in your Field Guide. A figurine is a little painted model on a plinth.`);
      for (const sid of caught) {
        const kinds: Array<'mount' | 'jar' | 'model'> = bug ? ['jar', 'model'] : ['mount', 'model'];
        const price = commissionPrice(sid);
        const c = card(`<div><strong>${nm(sid)}</strong><div class="dim">${fmtT(price)} Teeth each · ${kinds.map((k) => `${k === 'model' ? 'figurine' : k === 'jar' ? 'jar' : 'mount'} ×${st.inventory[trophyId(k, sid)] ?? 0}`).join(' · ')}</div></div>`);
        for (const k of kinds) {
          const item = trophyId(k, sid);
          if (!ITEMS[item]) continue;
          const pr = k === 'model' ? Math.round(price * 0.8) : price;
          btn(c, k === 'model' ? `Figurine ${fmtT(pr)}T` : k === 'jar' ? `Jar ${fmtT(pr)}T` : `Mount ${fmtT(pr)}T`, () => { if (st.teeth < pr) { ui.toast(`Need ${fmtT(pr)} Teeth.`); return; } st.teeth -= pr; addItem(st, item, 1); if (!st.roster.commissioned.includes(sid)) st.roster.commissioned.push(sid); saveState(st); sfx('craft'); ui.toast(`${ITEMS[item].name} commissioned!`); ui.rerender(); }, k !== 'model', st.teeth < pr);
        }
      }
      break;
    }
    default: break;
  }
}

function renderInspect(ui: Ui, card: (h: string, c?: string) => HTMLDivElement, btn: (p: HTMLElement, l: string, f: () => void, pr?: boolean, d?: boolean) => void): void {
  const ins = inspect!;
  const p = PIECE_BY_ID[ins.pieceId];
  const c = card(`<div class="piece-row">${pieceSvg(ins.pieceId, ins.differs, 150)}<div><strong>${p.name}</strong><div class="dim">Under the loupe:</div>${p.marks.map((m, i) => `<div class="mark"><b>${m.key}:</b> ${ins.differs[i] ? m.fake : m.real}</div>`).join('')}</div></div>`);
  const ref = document.createElement('div');
  ref.className = 'catalogue';
  ref.innerHTML = `<b>Armitage's catalogue (genuine):</b> ${p.marks.map((m) => `${m.key}: ${m.real}`).join(' · ')}`;
  c.appendChild(ref);
  btn(c, 'Put the loupe down', () => { inspect = null; ui.rerender(); }, false);
}
export function openInspectOwned(itemId: string, ui: Ui): void {
  const o = ownedMarks(itemId);
  if (!o) return;
  inspect = { pieceId: o.pieceId, differs: o.differs, itemId };
  shopId = 'quillon';
  ui.rerender();
}

export function toggleWear(st: SaveState, id: string): void {
  const w = ITEMS[id]?.wear;
  if (!w) return;
  st.roster.worn[w.slot] = st.roster.worn[w.slot] === id ? '' : id;
}
export function loadBait(st: SaveState, id: string, ui: Ui): boolean {
  const b = ITEMS[id]?.bait;
  if (!b || !removeItem(st, id, 1)) return false;
  st.roster.bait = { boost: b.boost, casts: b.casts };
  saveState(st); sfx('craft');
  ui.toast(`${nm(id)} loaded: ${b.casts} casts at ${b.boost}x draw.`);
  return true;
}
export const forgeryCount = (st: SaveState): number => Object.keys(st.inventory).filter((id) => isForged(id) && (st.inventory[id] ?? 0) > 0).length;
export const genuineBaseId = genuineOf;

// ---------------------------------------------------------------- Ledger sections
export function renderLedgerRoster(root: HTMLElement, st: SaveState): void {
  const h = (t: string): void => { const e = document.createElement('h3'); e.className = 'ledger-h'; e.textContent = t; root.appendChild(e); };
  const card = (html: string, cls = ''): void => { const c = document.createElement('div'); c.className = `card-tile craft-card ${cls}`; c.innerHTML = html; root.appendChild(c); };
  const plan = malakorPlan(st);
  h("Obediah Marsh's Plan");
  card(`<div><strong>${plan.filter((m) => m.done).length}/${plan.length} milestones</strong><div class="plan">${plan.map((m) => `<div class="${m.done ? 'ok' : 'miss'}">${m.done ? '☑' : '☐'} ${m.label}${m.done ? '' : ` <span class="dim">· ${m.hint}</span>`}</div>`).join('')}</div><div class="dim">${malakorNag(st)}</div></div>`);
  h('Evenings & Celestial Nights');
  const tr = trackOn(st.day);
  const next = (() => { for (let i = 0; i < 14; i++) if (celestialNight(st.day + i, 1260) >= 0) return i; return -1; })();
  card(`<div><strong>Lavinia's Evening Set</strong> <span class="dim">19:00-21:00 · today: "${tr.name}" (${tr.kind})</span><div class="dim">Songbook: ${st.roster.tracks.length}/${TRACKS.length} learned${st.roster.tracks.length ? ' — ' + st.roster.tracks.map((id) => TRACKS.find((t) => t.id === id)?.name).join(', ') : ''}</div></div>`, performanceOn(st.minuteOfDay) ? 'ready' : '');
  card(`<div><strong>Keziah's Celestial Nights</strong> <span class="dim">every 7th night, 19:30 to 05:00</span><div class="dim">Lessons learned ${st.roster.lessons}/${LESSONS.length}. ${celestialNight(st.day, st.minuteOfDay) >= 0 ? '<b class="ok">The stars are aligned tonight.</b>' : next === 0 ? 'Tonight.' : `Next in ${next} day${next === 1 ? '' : 's'}.`}</div></div>`);
}
