import { CULT_SITES, LANDMARKS, NODES, OVERLOOK, PLOT_SITES, SCENERY, CULT_AT, plotAtTile } from '../data/worldMap';
import { ITEMS } from '../data/catalog';
import { tideEffect, tideInfo, weatherAt } from '../data/weather';
import { canStep, getSeason, isTileWalkable, PENINSULA_ELEV, PENINSULA_GRID, PENINSULA_H, PENINSULA_W } from './gameState';
import type { SaveState } from '../types';

/**
 * Visual Pass 2: villagers actually DO things around the island. On top of their home hobbies (villagers.ts), each
 * islander takes short "outings" to nearby spots: sitting on a driftwood log or a bench you placed, sniffing a flower
 * bed, watering it, knocking on bark, crouching at a tide-pool, sweeping the cobbles, and, for the devout at dusk or
 * when Dread runs high, lighting the ritual lanterns, kneeling at the tithe shrine or chanting at a sigil stone.
 *
 * Everything is a pure function of (save, day, minute, weather, Dread): no save fields, so saves stay backward-compatible.
 * Sites are found with a BFS over walkable tiles from the villager's home, so every outing is reachable on foot
 * (the renderer walks them there along a BFS path; talk range follows the same spot through `villagerOuting`).
 */
export type OutingKind = 'sit' | 'sniff' | 'water' | 'bark' | 'pool' | 'sweep' | 'kneel' | 'lamp' | 'chant';
export interface OutingSite { kind: OutingKind; x: number; z: number; face: number; dist: number }
export interface Outing { kind: OutingKind; x: number; z: number; face: number }

export const OUTING_LABEL: Record<OutingKind, string> = {
  sit: 'taking a seat', sniff: 'smelling the flowers', water: 'watering the beds', bark: 'inspecting the bark', pool: 'peering into a tide-pool',
  sweep: 'sweeping the cobbles', kneel: 'kneeling at the tithe shrine', lamp: 'tending the ritual lanterns', chant: 'murmuring at a sigil stone',
};
export const CULT_OUTINGS: ReadonlySet<OutingKind> = new Set(['kneel', 'lamp', 'chant']);

// FNV-1a + a murmur3 finaliser (plain FNV barely changes for consecutive slot numbers)
const hash = (s: string): number => {
  let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
const isWater = (t: string | undefined): boolean => t === 'shallow_water' || t === 'deep_water' || t === 'channel';
const N4: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const face = (fx: number, fz: number, tx: number, tz: number): number => Math.atan2(tz - fz, tx - fx);

// ---------------------------------------------------------------- driftwood rest logs (static scenery, never solid)
const staticOpen = (x: number, z: number, elev: number): boolean => {
  const t = PENINSULA_GRID[z]?.[x];
  if (!t || (t !== 'grass' && t !== 'sand') || (PENINSULA_ELEV[z]?.[x] ?? -1) !== elev) return false;
  if (plotAtTile(x, z) || CULT_AT.has(`${x},${z}`)) return false;
  if (NODES.some((n) => n.tx === x && n.ty === z) || LANDMARKS.some((l) => l.tx === x && l.ty === z)) return false;
  return true;
};
/** One log bench a few steps from each home / the Town Hall / Obediah's overlook, facing back toward it. */
export const REST_LOGS: Array<{ x: number; z: number; face: number }> = (() => {
  const out: Array<{ x: number; z: number; face: number }> = [];
  const posts = [...PLOT_SITES.map((p) => p.post), OVERLOOK];
  for (const p of posts) {
    const sx = Math.floor(p.x), sz = Math.floor(p.z), elev = PENINSULA_ELEV[sz]?.[sx] ?? 0;
    const seen = new Map<string, number>([[`${sx},${sz}`, 0]]);
    const q: Array<[number, number]> = [[sx, sz]];
    let pick: [number, number] | null = null;
    while (q.length && !pick) {
      const [x, z] = q.shift()!; const d = seen.get(`${x},${z}`)!;
      if (d >= 2 && d <= 4 && PENINSULA_GRID[z][x] === 'grass' && N4.every(([dx, dz]) => staticOpen(x + dx, z + dz, elev))
        && !SCENERY.some((s) => Math.floor(s.x) === x && Math.floor(s.z) === z) && !out.some((o) => Math.hypot(o.x - x - 0.5, o.z - z - 0.5) < 3)) pick = [x, z];
      if (d >= 5) continue;
      for (const [dx, dz] of N4) { const k = `${x + dx},${z + dz}`; if (!seen.has(k) && staticOpen(x + dx, z + dz, elev)) { seen.set(k, d + 1); q.push([x + dx, z + dz]); } }
    }
    if (pick) out.push({ x: pick[0] + 0.5, z: pick[1] + 0.5, face: face(pick[0] + 0.5, pick[1] + 0.5, p.x, p.z) });
  }
  return out;
})();

// ---------------------------------------------------------------- per-villager reachable sites
const siteCache = new Map<string, OutingSite[]>();

function buildSites(state: SaveState, hx: number, hz: number): OutingSite[] {
  const MAX = 16;
  const dist = new Map<string, number>([[`${hx},${hz}`, 0]]);
  const q: Array<[number, number]> = [[hx, hz]];
  while (q.length) {
    const [x, z] = q.shift()!; const d = dist.get(`${x},${z}`)!;
    if (d >= MAX) continue;
    for (const [dx, dz] of N4) {
      const nx = x + dx, nz = z + dz, k = `${nx},${nz}`;
      if (dist.has(k) || !isTileWalkable(state, 'peninsula', nx, nz) || !canStep(state, 'peninsula', x, z, nx, nz)) continue;
      dist.set(k, d + 1); q.push([nx, nz]);
    }
  }
  const at = (x: number, z: number): number | undefined => dist.get(`${x},${z}`);
  const sites: OutingSite[] = [];
  // stand on the nearest reachable neighbour of a target tile, facing it
  const beside = (kind: OutingKind, tx: number, tz: number, cx = tx + 0.5, cz = tz + 0.5, reach = 10): void => {
    let best: [number, number, number] | null = null;
    for (const [dx, dz] of N4) { const d = at(tx + dx, tz + dz); if (d !== undefined && d <= reach && (!best || d < best[2])) best = [tx + dx, tz + dz, d]; }
    if (!best) return;
    // step a little toward the target so they look engaged with it, not parked a tile away
    const sx = best[0] + 0.5 + (cx - best[0] - 0.5) * 0.28, sz = best[1] + 0.5 + (cz - best[1] - 0.5) * 0.28;
    sites.push({ kind, x: sx, z: sz, face: face(sx, sz, cx, cz), dist: best[2] });
  };
  for (const l of REST_LOGS) { const d = at(Math.floor(l.x), Math.floor(l.z)); if (d !== undefined && d <= 10) sites.push({ kind: 'sit', x: l.x, z: l.z + 0.04, face: l.face, dist: d }); }
  for (const p of state.placedProps) {
    if (p.location !== 'peninsula' || !ITEMS[p.itemId]?.prop?.seat) continue;
    const th = p.rotation * Math.PI / 2;
    if (N4.some(([dx, dz]) => (at(p.tx + dx, p.ty + dz) ?? 99) <= 10)) sites.push({ kind: 'sit', x: p.tx + 0.5, z: p.ty + 0.5, face: Math.atan2(Math.cos(th), Math.sin(th)), dist: 5 });
  }
  for (const s of SCENERY) {
    if (s.kind !== 'flower' && s.kind !== 'spore') continue;
    const tx = Math.floor(s.x), tz = Math.floor(s.z);
    if (at(tx, tz) !== undefined && at(tx, tz)! <= 10) {
      // flowers are walkable scenery: stand just off the bed
      const sx = s.x + 0.42, sz = s.z + 0.3;
      sites.push({ kind: 'sniff', x: sx, z: sz, face: face(sx, sz, s.x, s.z), dist: at(tx, tz)! });
      sites.push({ kind: 'water', x: s.x - 0.45, z: s.z + 0.25, face: face(s.x - 0.45, s.z + 0.25, s.x, s.z), dist: at(tx, tz)! });
    }
  }
  for (const n of NODES) if (n.kind === 'tree') beside('bark', n.tx, n.ty);
  for (const [k, d] of dist) {
    if (d > 10) continue;
    const [x, z] = k.split(',').map(Number);
    const t = PENINSULA_GRID[z][x];
    if (t === 'cobble' && (x * 7 + z * 3) % 4 === 0) sites.push({ kind: 'sweep', x: x + 0.5, z: z + 0.5, face: ((x + z) % 4) * 1.57, dist: d });
    const wn = N4.find(([dx, dz]) => isWater(PENINSULA_GRID[z + dz]?.[x + dx]));
    if (wn && (x + z) % 3 === 0) sites.push({ kind: 'pool', x: x + 0.5 + wn[0] * 0.22, z: z + 0.5 + wn[1] * 0.22, face: Math.atan2(wn[1], wn[0]), dist: d });
  }
  for (const c of CULT_SITES) {
    if (c.kind === 'tithe_shrine') beside('kneel', c.tx, c.ty, c.tx + 0.5, c.ty + 0.5, MAX);
    else if (c.kind === 'ritual_lantern') beside('lamp', c.tx, c.ty, c.tx + 0.5, c.ty + 0.5, MAX);
    else beside('chant', c.tx, c.ty, c.tx + 0.5, c.ty + 0.5, MAX);
  }
  return sites;
}

function sitesFor(state: SaveState, hx: number, hz: number): OutingSite[] {
  const sig = `${hx},${hz}|${state.placedProps.length}|${state.bridgeUnlocked}|${PLOT_SITES.map((p) => (isTileWalkable(state, 'peninsula', p.tx, p.ty) ? 0 : 1)).join('')}|${Object.keys(state.nodeDay).length}`;
  let s = siteCache.get(sig);
  if (!s) { s = buildSites(state, hx, hz); if (siteCache.size > 24) siteCache.clear(); siteCache.set(sig, s); }
  return s;
}

/** What each islander likes to do when out and about (repeats weight the pick). Visitors and the curator stay at their posts. */
const PREFS: Record<string, OutingKind[]> = {
  barnaby: ['sit', 'sit', 'pool', 'bark', 'sniff', 'pool'],
  vespera: ['sniff', 'water', 'water', 'pool', 'chant', 'sit'],
  gideon: ['sit', 'sniff', 'pool', 'sit', 'sweep'],
  malakor: ['sweep', 'sweep', 'bark', 'sit', 'pool'],
};
/** The devout: who tends the blood-cult fixtures at dusk. */
const DEVOUT: Record<string, OutingKind[]> = { malakor: ['lamp', 'kneel'], vespera: ['chant', 'kneel'] };

const SLOT = 30;                        // an outing lasts half an hour of the (real-time) clock
const DAY_FROM = 510, DAY_TO = 1050;    // 08:30 - 17:30
const DUSK_FROM = 1050, DUSK_TO = 1135; // 17:30 - 18:55 (Lavinia's evening set starts at 19:00)

/** Where (if anywhere) this villager is on an outing right now. `hx,hz` = home tile. */
const memo = new Map<string, Outing | null>();
export function villagerOuting(state: SaveState, id: string, hx: number, hz: number): Outing | null {
  if (!PREFS[id]) return null;
  // the answer only changes with the minute (and Dread band / placed props): memoise per frame-burst
  const wxi = weatherAt(state.day, state.minuteOfDay, getSeason(state), state.dread);
  const tide = tideInfo(state.day, state.minuteOfDay).level;
  const key = `${id}|${hx},${hz}|${state.day}|${state.minuteOfDay}|${state.dread >= 65}|${state.placedProps.length}|${wxi.kind}|${tide}`;
  if (memo.has(key)) return memo.get(key)!;
  if (memo.size > 64) memo.clear();
  const out = computeOuting(state, id, hx, hz);
  memo.set(key, out);
  return out;
}
function computeOuting(state: SaveState, id: string, hx: number, hz: number): Outing | null {
  const prefs = PREFS[id];
  const m = state.minuteOfDay, day = state.day;
  const wx = weatherAt(day, m, getSeason(state), state.dread).kind;
  const wet = wx === 'rain' || wx === 'storm';
  const tide = tideInfo(day, m).level;
  const tideFx = tideEffect(tide);
  const dread = state.dread;
  let kinds: OutingKind[] | null = null;
  const slot = Math.floor(m / SLOT);
  const r = hash(`${id}:${day}:${slot}`);
  const lowTide = tide === 'low' && !wet && hash(`${id}:${day}:${slot}:tide`) < 0.4;
  if (m >= DUSK_FROM && m < DUSK_TO && DEVOUT[id]) kinds = [DEVOUT[id][m < DUSK_FROM + 40 ? 0 : 1], DEVOUT[id][1]];
  else if (m >= DAY_FROM && m < DAY_TO) {
    if (dread >= 65 && r < 0.6) kinds = ['kneel', 'chant'];            // high Dread: the whole village drifts to the shrine
    else if (!wet && lowTide && prefs.includes('pool')) kinds = ['pool', ...prefs]; // the ebb bares the tidepools: go and look
    else if (!wet && r < 0.62) kinds = [prefs[Math.floor(hash(`${id}:${day}:${slot}:k`) * prefs.length)], ...prefs];
    else if (wet && DEVOUT[id] && r < 0.3) kinds = [...DEVOUT[id]];    // only the zealous kneel in the rain
  }
  if (!kinds) return null;
  const sites = sitesFor(state, hx, hz);
  for (const k of kinds) {
    if (wet && !CULT_OUTINGS.has(k)) continue;
    if (k === 'pool' && !tideFx.tidepools) continue;                  // tidepools are only exposed at low / falling tide
    const list = sites.filter((s) => s.kind === k);
    if (!list.length) continue;
    // prefer nearby spots: a weighted pick that favours short walks
    list.sort((a, b) => a.dist - b.dist);
    const pick = list[Math.floor(hash(`${id}:${day}:${slot}:s`) ** 1.6 * list.length)];
    return { kind: k, x: pick.x, z: pick.z, face: pick.face };
  }
  return null;
}

/** BFS route (tile centres) between two points on the peninsula, for the renderer to walk villagers along. */
export function walkRoute(state: SaveState, fx: number, fz: number, tx: number, tz: number, maxNodes = 900): Array<[number, number]> | null {
  const sx = Math.floor(fx), sz = Math.floor(fz), gx = Math.floor(tx), gz = Math.floor(tz);
  if (sx === gx && sz === gz) return [];
  const prev = new Map<string, string>(); const start = `${sx},${sz}`, goal = `${gx},${gz}`;
  const q: Array<[number, number]> = [[sx, sz]]; prev.set(start, '');
  let n = 0;
  while (q.length && n++ < maxNodes) {
    const [x, z] = q.shift()!;
    if (`${x},${z}` === goal) break;
    for (const [dx, dz] of N4) {
      const nx = x + dx, nz = z + dz, k = `${nx},${nz}`;
      if (prev.has(k) || nx < 0 || nz < 0 || nx >= PENINSULA_W || nz >= PENINSULA_H) continue;
      // the goal may be a seat/prop tile that is not walkable itself
      if (k !== goal && (!isTileWalkable(state, 'peninsula', nx, nz) || !canStep(state, 'peninsula', x, z, nx, nz))) continue;
      prev.set(k, `${x},${z}`); q.push([nx, nz]);
    }
  }
  if (!prev.has(goal)) return null;
  const path: Array<[number, number]> = [];
  for (let k = goal; k && k !== start; k = prev.get(k)!) { const [x, z] = k.split(',').map(Number); path.unshift([x + 0.5, z + 0.5]); }
  return path;
}
