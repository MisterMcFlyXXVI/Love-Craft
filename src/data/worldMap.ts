import type { TileKind } from '../state/gameState';

/**
 * Pass 3 world expansion. The original island keeps its coordinates (x 0..35, y 0..27); everything new lies east and south:
 *
 *   East causeway ──(Vaulting Pole)──> Sea-Stack Shoals A / B / C       (isolated sandbars, tidepools, a sealed grotto)
 *   South pier   ──(Vaulting Pole)──> Wreck Shoal S ──(pole)──> Shoal C
 *   Cliff terraces via the Ladder: Gull Bluff (island west), Drowned Bluffs T1 (elev 1) and T2 (elev 2) north of Shoal B
 *
 * All coordinates are tile units. `channel` tiles are tidal gaps nobody can wade; they are crossed with the Vaulting Pole.
 * Terrace tiles are ordinary tiles with an elevation level; stepping between levels is only possible at LADDER_SPOTS.
 */

export const WORLD_W = 88;
export const WORLD_H = 64;
export const TERRACE_H = 1.0;

export interface LadderSpot { lower: { tx: number; ty: number }; upper: { tx: number; ty: number }; name: string }
export const LADDER_SPOTS: LadderSpot[] = [
  { name: 'Gull Bluff', lower: { tx: 5, ty: 16 }, upper: { tx: 5, ty: 15 } },
  { name: 'Drowned Bluffs', lower: { tx: 47, ty: 9 }, upper: { tx: 47, ty: 8 } },
  { name: "Watcher's Terrace", lower: { tx: 50, ty: 4 }, upper: { tx: 50, ty: 3 } },
];

export interface SectorDef { id: string; name: string; blurb: string; x0: number; y0: number; x1: number; y1: number }
export const SECTORS: SectorDef[] = [
  { id: 'gull_bluff', name: 'Gull Bluff', blurb: 'A ladder-high shelf over the lighthouse. Something watched from here once.', x0: 2, y0: 9, x1: 6, y1: 15 },
  { id: 'east_shoals', name: 'The Sea-Stack Shoals', blurb: 'Sandbars between tidal channels. The stacks lean toward the island, as if listening.', x0: 36, y0: 9, x1: 51, y1: 19 },
  { id: 'drowned_bluffs', name: 'The Drowned Bluffs', blurb: 'Terraced cliffs with ruined arches that no tide has ever reached.', x0: 40, y0: 1, x1: 60, y1: 8 },
  { id: 'wreck_shoal', name: 'Wreck Shoal', blurb: 'A long southern bar strewn with ribs of ships that never sailed here.', x0: 14, y0: 28, x1: 33, y1: 40 },
  { id: 'east_marches', name: 'The Brinegrove Marches', blurb: 'A winding river splits the marches. Orchard land lies east of it, wild and waiting.', x0: 52, y0: 9, x1: 84, y1: 40 },
  { id: 'secret_shore', name: 'The Secret Shore', blurb: 'A cove the charts forgot, hidden behind a tidal inlet. Things wash up here that were never lost.', x0: 60, y0: 43, x1: 86, y1: 59 },
  { id: 'grotto_shoal', name: 'Grotto Shoal', blurb: 'The last sandbar. A sealed stone mouth breathes in time with the tide.', x0: 36, y0: 21, x1: 51, y1: 30 },
];
export const sectorAt = (x: number, y: number): SectorDef | undefined => SECTORS.find((s) => x >= s.x0 && x <= s.x1 + 0.99 && y >= s.y0 && y <= s.y1 + 0.99);

export type LandmarkKind = 'seaStack' | 'ruinArch' | 'cairn' | 'grotto' | 'wreck' | 'signLadder' | 'signVault' | 'signLadderHigh';
export interface Landmark { kind: LandmarkKind; tx: number; ty: number; rot?: number; scale?: number; solid?: boolean }
export const LANDMARKS: Landmark[] = [
  // sea-stacks (solid rock spires; their tiles are 'cliff')
  { kind: 'seaStack', tx: 47, ty: 12, scale: 1.2, solid: true }, { kind: 'seaStack', tx: 48, ty: 13, scale: 0.9, solid: true },
  { kind: 'seaStack', tx: 39, ty: 15, scale: 1.0, solid: true }, { kind: 'seaStack', tx: 44, ty: 26, scale: 1.1, solid: true },
  { kind: 'seaStack', tx: 38, ty: 28, scale: 0.9, solid: true }, { kind: 'seaStack', tx: 22, ty: 34, scale: 1.0, solid: true },
  // bluff ruins
  { kind: 'ruinArch', tx: 44, ty: 6, rot: 0 }, { kind: 'ruinArch', tx: 55, ty: 6, rot: 2 }, { kind: 'ruinArch', tx: 3, ty: 11, rot: 1 },
  { kind: 'cairn', tx: 50, ty: 2, solid: true }, { kind: 'cairn', tx: 4, ty: 14, scale: 0.8, solid: true },
  // sunken wrecks and the sealed grotto
  { kind: 'wreck', tx: 20, ty: 33, rot: 1, solid: true }, { kind: 'wreck', tx: 28, ty: 37, rot: 3, solid: true },
  { kind: 'grotto', tx: 43, ty: 29, solid: true },
  // signposts (decor, not solid): ladder hooks and vault crossings
  { kind: 'signLadder', tx: 6, ty: 16 }, { kind: 'signLadder', tx: 46, ty: 9 }, { kind: 'signLadderHigh', tx: 49, ty: 4 },
  { kind: 'signVault', tx: 33, ty: 14 }, { kind: 'signVault', tx: 36, ty: 14 },
  { kind: 'signVault', tx: 41, ty: 12 }, { kind: 'signVault', tx: 44, ty: 12 },
  { kind: 'signVault', tx: 37, ty: 18 }, { kind: 'signVault', tx: 37, ty: 21 }, { kind: 'signVault', tx: 45, ty: 18 }, { kind: 'signVault', tx: 45, ty: 21 },
  { kind: 'signVault', tx: 24, ty: 24 }, { kind: 'signVault', tx: 25, ty: 28 },
  { kind: 'signVault', tx: 33, ty: 29 }, { kind: 'signVault', tx: 36, ty: 29 },
  // Pass 14: the Brinegrove Marches (ruins on the spit, a cairn in the grove) and the Secret Shore
  { kind: 'ruinArch', tx: 58, ty: 20, rot: 1 }, { kind: 'ruinArch', tx: 72, ty: 13, rot: 0 }, { kind: 'cairn', tx: 80, ty: 30, solid: true },
  { kind: 'ruinArch', tx: 68, ty: 50, rot: 2 }, { kind: 'wreck', tx: 64, ty: 56, rot: 2, solid: true }, { kind: 'cairn', tx: 80, ty: 56, scale: 0.8, solid: true },
  { kind: 'seaStack', tx: 80, ty: 46, scale: 1.1, solid: true },
  { kind: 'signVault', tx: 51, ty: 24 }, { kind: 'signVault', tx: 55, ty: 24 },
  { kind: 'signVault', tx: 73, ty: 40 }, { kind: 'signVault', tx: 73, ty: 43 },
];

export type NodeKind = 'dig' | 'tree' | 'brush' | 'weed' | 'branch' | 'boulder';
/** Pass 14 overgrowth: cleared by hand, gone for good, and counted toward restoring the settlement. */
export const CLUTTER_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>(['weed', 'branch', 'boulder']);
export interface WorldNode { id: string; kind: NodeKind; tx: number; ty: number; /** dig depth class: 0 shore, 1 relic, 2 abyssal */ depth?: 0 | 1 | 2 }
export type PlotId = 'town_hall' | 'store' | 'home_zadok' | 'home_keziah' | 'home_lavinia';
export interface PlotSite {
  id: PlotId; name: string; kind: 'hall' | 'store' | 'home';
  /** footprint (top-left tile + size, in tiles) */
  tx: number; ty: number; w: number; h: number; elev: number;
  /** where the building's front door is (tile-centre units) and where its owner stands */
  door: { x: number; z: number }; post: { x: number; z: number };
  /** shown on the ruin's sign */
  need: string;
}
/** Pass 14: sites on the original island that start as overgrown ruins and are restored as you clean up and grow. */
export const PLOT_SITES: PlotSite[] = [
  { id: 'town_hall', name: 'Town Hall', kind: 'hall', tx: 27, ty: 8, w: 3, h: 2, elev: 0, door: { x: 28.5, z: 10.5 }, post: { x: 31.5, z: 9.4 }, need: 'Clear 6 patches of overgrowth' },
  { id: 'store', name: "Wilbur & Whate's Store", kind: 'store', tx: 20, ty: 17, w: 3, h: 2, elev: 0, door: { x: 21.5, z: 19.4 }, post: { x: 21.5, z: 19.6 }, need: 'Clear 12 patches of overgrowth' },
  { id: 'home_zadok', name: "Zadok's Cottage", kind: 'home', tx: 13, ty: 17, w: 3, h: 2, elev: 0, door: { x: 14.5, z: 19.4 }, post: { x: 14.5, z: 19.7 }, need: 'Clear 8 patches of overgrowth' },
  { id: 'home_keziah', name: "Keziah's Lookout", kind: 'home', tx: 2, ty: 12, w: 2, h: 2, elev: 1, door: { x: 2.5, z: 14.4 }, post: { x: 2.6, z: 14.7 }, need: 'Devotion 30 or a crossing, and 16 patches cleared' },
  { id: 'home_lavinia', name: "Lavinia's Lodging", kind: 'home', tx: 25, ty: 17, w: 2, h: 2, elev: 0, door: { x: 25.9, z: 19.4 }, post: { x: 25.9, z: 19.8 }, need: 'Sanctum tier I and 20 patches cleared' },
];
export const plotAtTile = (tx: number, ty: number): PlotSite | undefined => PLOT_SITES.find((p) => tx >= p.tx && tx < p.tx + p.w && ty >= p.ty && ty < p.ty + p.h);
/** Obediah's overlook post, beside the Town Hall site: where the town head stands from the very first day. */
export const OVERLOOK = { x: 31.5, z: 9.4 };

/** Wild orchard groves in the Brinegrove (species id + centre). The save gets them once (see seedGroves). */
export const GROVES: Array<{ sp: string; x: number; y: number }> = [
  { sp: 'brine_plum', x: 70, y: 17 }, { sp: 'pale_fig', x: 68, y: 29 }, { sp: 'lantern_spore', x: 77, y: 26 }, { sp: 'veil_pomegranate', x: 75, y: 34 },
];
/** Tree offsets around a grove centre. */
export const GROVE_OFFS: Array<[number, number]> = [[0, 0], [2, 0], [-2, 1], [1, 2], [3, 2], [-1, 3], [4, 0]];

/** Static, non-interactive cultivation scenery (flowers, spore patches, reeds, stepping stones, fences, lantern posts). */
export type SceneryKind = 'flower' | 'spore' | 'reed' | 'stepstone' | 'fence' | 'lamp' | 'moss';
export interface Scenery { kind: SceneryKind; x: number; z: number; rot: number; s: number }
export const SCENERY: Scenery[] = [];

const dig = (tx: number, ty: number, depth: 0 | 1 | 2 = 0): WorldNode => ({ id: `dig_${tx}_${ty}`, kind: 'dig', tx, ty, depth });
const tree = (tx: number, ty: number): WorldNode => ({ id: `tree_${tx}_${ty}`, kind: 'tree', tx, ty });
const brush = (tx: number, ty: number): WorldNode => ({ id: `brush_${tx}_${ty}`, kind: 'brush', tx, ty });
export const NODES: WorldNode[] = [
  // island: shore digs + choppable pines (these tile coordinates match the pine gameplay spots in world3d)
  dig(9, 21), dig(13, 21), dig(20, 22), dig(25, 20), dig(29, 13), dig(12, 17, 0), dig(21, 8),
  tree(10, 10), tree(11, 17), tree(15, 19), tree(23, 10), tree(25, 16), tree(8, 16),
  // Gull Bluff (ladder)
  dig(3, 10, 1), dig(5, 13, 1), dig(3, 14, 1), tree(5, 10),
  // east shoals
  dig(37, 13, 1), dig(40, 16, 0), dig(45, 11, 1), dig(50, 16, 1), dig(46, 17, 0), tree(40, 12), tree(49, 10), brush(44, 15), brush(44, 16),
  // Drowned Bluffs
  dig(42, 5, 1), dig(46, 6, 2), dig(57, 5, 1), dig(54, 7, 1), dig(47, 2, 2), dig(53, 3, 2),
  tree(41, 7), tree(58, 6), tree(52, 7), tree(45, 3), tree(56, 2), brush(48, 7), brush(49, 7),
  // grotto shoal
  dig(38, 24, 1), dig(40, 27, 1), dig(47, 24, 2), dig(49, 28, 2), tree(46, 22), brush(42, 28), brush(44, 28), brush(43, 27),
  // wreck shoal
  dig(16, 30, 0), dig(18, 36, 1), dig(24, 31, 1), dig(30, 35, 1), dig(26, 39, 2), dig(31, 30, 0), tree(17, 33), tree(30, 38), brush(22, 31), brush(23, 31),
  // Pass 14: Brinegrove Marches (spit west of the river, orchard land east of it)
  dig(55, 12, 0), dig(57, 24, 1), dig(56, 30, 0), dig(66, 13, 1), dig(70, 19, 0), dig(78, 15, 1), dig(76, 31, 1), dig(69, 35, 0),
  tree(54, 17), tree(58, 27), tree(67, 17), tree(79, 23), tree(72, 36), tree(65, 29), brush(56, 15), brush(57, 15), brush(61, 33), brush(68, 31), brush(75, 11),
  // Secret Shore
  dig(66, 46, 1), dig(70, 56, 2), dig(77, 56, 1), dig(79, 51, 2), dig(68, 53, 1), dig(76, 47, 2), tree(66, 49), tree(81, 55), brush(72, 46), brush(74, 46),
];

// ───────────────────────────── Pass 14: organic shapes ─────────────────────────────
// Deterministic value noise so coasts, coves and headlands are irregular but identical on every load.
const h2 = (x: number, y: number, s: number): number => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const vn = (x: number, y: number, s: number): number => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
/** Rough superellipse membership test (a wobbly oval): the building block for every island, bluff and cove. */
const blobTest = (cx: number, cy: number, rx: number, ry: number, seed: number, rough = 0.34, pow = 2.5) => (x: number, y: number): boolean => {
  const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
  const d = (Math.abs(nx) ** pow + Math.abs(ny) ** pow) ** (1 / pow);
  return d + (vn(x * 0.31, y * 0.31, seed) - 0.5) * rough * 2 < 1;
};
const paint = (g: TileKind[][], test: (x: number, y: number) => boolean, k: TileKind, only?: (t: TileKind) => boolean, x0 = 0, y0 = 0, x1 = WORLD_W - 1, y1 = WORLD_H - 1): void => {
  for (let y = Math.max(0, y0); y <= Math.min(WORLD_H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(WORLD_W - 1, x1); x++) if (test(x, y) && (!only || only(g[y][x]))) g[y][x] = k;
};
const isLandKind = (t: TileKind): boolean => t === 'grass' || t === 'sand' || t === 'cobble' || t === 'cliff' || t === 'plank';
const fill = (g: TileKind[][], x0: number, y0: number, x1: number, y1: number, k: TileKind): void => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g[y]?.[x] !== undefined) g[y][x] = k;
};
/** A sand-rimmed grass island. `inset` is how far in the grass begins. */
const island = (g: TileKind[][], cx: number, cy: number, rx: number, ry: number, seed: number, inset = 1.7, outer: TileKind = 'sand'): void => {
  const out = blobTest(cx, cy, rx, ry, seed), inn = blobTest(cx, cy, Math.max(1, rx - inset), Math.max(1, ry - inset), seed + 7, 0.3);
  paint(g, out, outer, undefined, Math.floor(cx - rx - 2), Math.floor(cy - ry - 2), Math.ceil(cx + rx + 2), Math.ceil(cy + ry + 2));
  paint(g, inn, 'grass', (t) => t === outer || t === 'grass', Math.floor(cx - rx - 2), Math.floor(cy - ry - 2), Math.ceil(cx + rx + 2), Math.ceil(cy + ry + 2));
};
/** Smooth wandering path across land (dirt = sand, flagstone = cobble). Never overwrites water, cliffs or planks. */
const wander = (g: TileKind[][], pts: Array<[number, number]>, kind: TileKind, seed: number, wob = 0.9): void => {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay), steps = Math.ceil(len * 2);
    const nx = -(by - ay) / len, ny = (bx - ax) / len;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, w = (vn(t * len * 0.35 + i * 7, i * 3.1, seed) - 0.5) * 2 * wob * Math.sin(Math.PI * t);
      const x = Math.round(ax + (bx - ax) * t + nx * w - 0.5), y = Math.round(ay + (by - ay) * t + ny * w - 0.5);
      const c = g[y]?.[x];
      if (c === 'grass' || c === 'sand') g[y][x] = kind;
    }
  }
};

const BLUFF_T1 = { x0: 40, x1: 63, y0: 3, y1: 8 }, BLUFF_T2 = { x0: 44, x1: 56, y0: 1, y1: 3 };
/** Plateau elevation of the original rectangular bluff footprints: used to place the guaranteed gameplay tiles. */
const rectElev = (x: number, y: number): number => {
  if (x >= BLUFF_T2.x0 && x <= BLUFF_T2.x1 && y >= BLUFF_T2.y0 && y <= BLUFF_T2.y1) return 2;
  if (x >= BLUFF_T1.x0 && x <= BLUFF_T1.x1 && y >= BLUFF_T1.y0 && y <= BLUFF_T1.y1) return 1;
  if (x >= 2 && x <= 6 && y >= 9 && y <= 15) return 1;
  return 0;
};

/** River centre line (tile units): leaves the north-east terrace by a waterfall at (62.5, 9) and winds south to the sea. */
export const riverX = (y: number): number => 62.4 + 1.9 * Math.sin((y - 9) / 4.6) + 0.7 * Math.sin((y - 9) / 2.1);
export const westX = (y: number): number => 53 + 1.3 * Math.sin((y - 21) / 3.3);
export const RIVER_Y0 = 9, RIVER_Y1 = 42;
/** Rows of the free plank bridge over the river. */
export const BRIDGE_ROWS = [15, 16];
/** Where the terrace waterfall spills into the river head (tile units). */
export const WATERFALL = { x: 62.5, y: 9.0, topH: TERRACE_H };
/** Tile where the main wild orchard grove starts, east of the river (used by the cultivation layer). */
export const GROVE_CENTER = { x: 73, y: 24 };

/** Carve every sector into an existing island grid and return the per-tile elevation levels. */
export function carveSectors(g: TileKind[][]): number[][] {
  const elev: number[][] = Array.from({ length: WORLD_H }, () => Array.from({ length: WORLD_W }, () => 0));

  // Soften the island's two rectangular cliff corners into headlands
  for (let y = 0; y < 7; y++) for (let x = 0; x < ORIG_CLIFF_W; x++) {
    const nw = x < 7 && Math.hypot(x + 0.5 - 7, y + 0.5 - 7) > 6.4;
    const ne = x > 28 && Math.hypot(x + 0.5 - 28.5, y + 0.5 - 7) > 5.6;
    if ((nw || ne) && g[y][x] === 'cliff') g[y][x] = 'deep_water';
  }

  // Bite organic bays and ragged headlands out of the original island's straight coasts (gameplay rows y<=21 are untouched)
  const bite = (cx: number, cy: number, rx: number, ry: number, seed: number): void => {
    const outer = blobTest(cx, cy, rx, ry, seed, 0.26), inner = blobTest(cx, cy, rx - 1.6, ry - 1.4, seed + 3, 0.26);
    for (let y = 0; y < 28; y++) for (let x = 0; x < 36; x++) {
      const t = g[y][x];
      if (t === 'plank' || t === 'bridge_gap' || t === 'cobble' || t === 'incline_gap') continue;
      if (inner(x, y)) g[y][x] = 'deep_water'; else if (outer(x, y) && t !== 'deep_water') g[y][x] = 'shallow_water';
    }
  };
  bite(13.5, 28.2, 6.6, 6.2, 51); bite(36.5, 23.4, 7.2, 5.2, 52); bite(3.5, 25, 5.5, 3.6, 53);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 36; x++) {
    const edge = y <= 1 && x >= 6 && x <= 29 ? vn(x * 0.4, 5, 54) > 0.6 : x <= 3 && g[y][x] === 'cliff' ? vn(x * 0.5 + 9, y * 0.5, 55) > 0.46 : false;
    if (edge && (g[y][x] === 'cliff' || g[y][x] === 'grass')) g[y][x] = 'deep_water';
  }

  // --- East causeway (island sand bar -> channel -> Shoal A)
  fill(g, 31, 14, 33, 16, 'sand');
  // --- Shoals A, B, C: wobbly sandbars with grass crowns
  island(g, 38.9, 14.6, 3.6, 5.0, 11);
  island(g, 48, 13.6, 4.6, 5.0, 12);
  island(g, 54, 14.6, 5.0, 3.8, 13);            // the spit that ties Shoal B to the marches
  island(g, 43, 25.4, 7.4, 5.2, 14);
  island(g, 23.5, 34, 10.2, 6.6, 15);           // Wreck Shoal
  island(g, 68, 24.5, 17, 15.5, 16, 2.4);       // Brinegrove Marches (spit + grove, split by the river)
  island(g, 73, 51, 12.6, 7.4, 17);             // Secret Shore
  // a hidden lagoon inside the secret shore, and two cliff headlands guarding the cove
  paint(g, blobTest(74, 53.2, 4.4, 2.3, 21, 0.25), 'shallow_water', isLandKind);
  paint(g, blobTest(62.5, 50, 3.1, 5.2, 22, 0.3), 'cliff', isLandKind);
  paint(g, blobTest(84.5, 51, 2.7, 4.6, 23, 0.3), 'cliff', isLandKind);

  // --- Drowned Bluffs: curved terraces. T1 (elev 1) on the outside, T2 (elev 2) a smaller crown.
  const t1 = blobTest(51.8, 5.5, 12.2, 3.9, 31, 0.28, 3), t2 = blobTest(50, 2.0, 6.8, 2.2, 32, 0.22, 3);
  paint(g, t1, 'grass', undefined, 38, 0, 66, 9);
  for (let y = 0; y <= 9; y++) for (let x = 38; x <= 66; x++) if (t1(x, y)) elev[y][x] = 1;
  paint(g, t2, 'grass', undefined, 42, 0, 58, 5);
  for (let y = 0; y <= 5; y++) for (let x = 42; x <= 58; x++) if (t2(x, y)) elev[y][x] = 2;
  // the bluff's eastern shoulder reaches the river head, so the waterfall can spill from its lip
  for (let y = 6; y <= 8; y++) for (let x = 58; x <= 63; x++) { g[y][x] = 'grass'; elev[y][x] = 1; }
  // ruined flagstone floors (circular, so they follow the curve)
  for (const [cx, cy, r, e] of [[44.4, 5.8, 2.4, 1], [55.3, 5.8, 2.4, 1], [50, 1.6, 2.4, 2]] as const) {
    paint(g, (x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < r + (vn(x * 0.7, y * 0.7, 33) - 0.5) && elev[y][x] === e, 'cobble', (t) => t === 'grass');
  }
  // --- Gull Bluff (island west, elev 1): a rounded shelf
  const gb = blobTest(4.3, 12.2, 3.4, 4.2, 34, 0.2, 3);
  for (let y = 8; y <= 16; y++) for (let x = 1; x <= 7; x++) if (gb(x, y)) { elev[y][x] = 1; g[y][x] = x <= 3 && y <= 11 ? 'cobble' : 'grass'; }

  // --- Guarantee pass: every gameplay tile (nodes, landmarks, ladders, crossing ends) sits on proper ground at the right elevation
  const force = (x: number, y: number, e = rectElev(x, y), kind?: TileKind): void => {
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
    if (!isLandKind(g[y][x]) || g[y][x] === 'cliff') g[y][x] = kind ?? (e > 0 ? 'grass' : 'sand');
    elev[y][x] = e;
  };
  for (const n of NODES) { const e = rectElev(n.tx, n.ty); force(n.tx, n.ty, e, n.kind === 'dig' || e === 0 ? undefined : 'grass'); if (g[n.ty][n.tx] === 'sand' && n.kind !== 'dig') g[n.ty][n.tx] = 'grass'; }
  for (const l of LANDMARKS) { force(l.tx, l.ty, rectElev(l.tx, l.ty)); if (l.kind !== 'seaStack' && !l.kind.startsWith('sign')) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!isLandKind(g[l.ty + dy][l.tx + dx])) force(l.tx + dx, l.ty + dy, rectElev(l.tx + dx, l.ty + dy)); }
  for (const l of LADDER_SPOTS) { force(l.lower.tx, l.lower.ty, rectElev(l.lower.tx, l.lower.ty), 'sand'); force(l.upper.tx, l.upper.ty, rectElev(l.upper.tx, l.upper.ty), 'grass'); }
  g[9][47] = 'sand'; g[12][7] = 'grass';

  // --- Winding river: a tidal channel 2-3 tiles wide from the waterfall to the sea, cutting the marches in two
  for (let y = RIVER_Y0; y <= RIVER_Y1; y++) {
    const cx = riverX(y);
    for (let x = Math.floor(cx - 2); x <= Math.ceil(cx + 2); x++) if (Math.abs(x + 0.5 - cx) < 1.15 && !(elev[y][x] > 0)) { g[y][x] = BRIDGE_ROWS.includes(y) ? 'plank' : 'channel'; elev[y][x] = 0; }
  }
  // a second tidal channel hugging the marches' west flank, so Grotto Shoal stays a separate (Vaulting Pole) crossing
  for (let y = 19; y <= 41; y++) {
    const cx = westX(y);
    for (let x = Math.floor(cx - 2); x <= Math.ceil(cx + 2); x++) if (Math.abs(x + 0.5 - cx) < 1.15) { g[y][x] = 'channel'; elev[y][x] = 0; }
  }
  // river banks: a rim of sand along the water so the grass does not fall straight in
  for (let y = RIVER_Y0; y <= RIVER_Y1; y++) for (let x = 50; x <= 76; x++) {
    if (g[y][x] !== 'grass') continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy]?.[x + dx] === 'channel')) g[y][x] = 'sand';
  }
  // --- Channels (crossed with the Vaulting Pole). Crossing rows/cols are explicit; the rest are curved, filled by the straits pass below.
  fill(g, 34, 14, 35, 16, 'channel');            // causeway
  fill(g, 42, 12, 43, 12, 'channel');            // A <-> B
  fill(g, 36, 19, 54, 20, 'channel');            // north shoals <-> grotto shoal
  fill(g, 23, 26, 27, 27, 'channel');            // pier <-> wreck shoal
  fill(g, 34, 28, 35, 29, 'channel');            // wreck shoal <-> grotto shoal
  fill(g, 60, 41, 86, 42, 'channel');            // the hidden inlet before the Secret Shore
  for (const [x, y] of [[33, 14], [36, 14], [41, 12], [44, 12], [37, 18], [37, 21], [45, 18], [45, 21], [24, 25], [25, 28], [33, 29], [36, 29], [73, 40], [73, 43], [51, 24], [55, 24]]) force(x, y, 0, 'sand');
  // grotto mouth tucked into a headland
  for (const [x, y] of [[41, 29], [41, 30], [42, 30], [43, 30], [44, 30], [45, 30], [45, 29], [40, 31], [46, 31], [42, 31], [43, 31], [44, 31]]) g[y][x] = 'cliff';
  force(43, 28, 0, 'sand'); force(43, 27, 0, 'grass');

  // --- Rock stacks / solid landmarks block their tile
  for (const l of LANDMARKS) if (l.solid) g[l.ty][l.tx] = 'cliff';

  // --- Winding dirt and flagstone paths over the new land
  wander(g, [[52, 14.5], [58, 15.5], [66, 16.5], [70, 20], [73, 26], [72, 33], [73, 39]], 'sand', 41);
  wander(g, [[73, 43.5], [71, 47], [68, 51], [65, 55]], 'sand', 42);
  wander(g, [[66, 16.5], [72, 13.5], [78, 15]], 'cobble', 43, 0.6);
  wander(g, [[54, 14], [57, 22], [58, 28]], 'sand', 44);

  // --- Straits: organic coasts. Deep water hugging a land mass turns shallow (a wadeable rim). Where two masses face each
  // other across a narrow strait the rims would let you wade across, so those cells become tidal channels instead.
  const tag: number[][] = Array.from({ length: WORLD_H }, () => Array.from({ length: WORLD_W }, () => 0));
  let nextId = 1;
  const stack: Array<[number, number]> = [];
  for (let y0 = 0; y0 < WORLD_H; y0++) for (let x0 = 0; x0 < WORLD_W; x0++) {
    if (!isLandKind(g[y0][x0]) || tag[y0][x0]) continue;
    const id = nextId++; tag[y0][x0] = id; stack.push([x0, y0]);
    while (stack.length) {
      const [x, y] = stack.pop()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < WORLD_W && ny < WORLD_H && !tag[ny][nx] && isLandKind(g[ny][nx])) { tag[ny][nx] = id; stack.push([nx, ny]); }
      }
    }
  }
  const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const islandId = tag[13][17];
  // pre-existing island shallows belong to the island
  for (let y = 0; y < 28; y++) for (let x = 0; x < 36; x++) if (g[y][x] === 'shallow_water') tag[y][x] = islandId;
  const rim: Array<[number, number, number]> = [];
  for (let y = 0; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) {
    if (g[y][x] !== 'deep_water' || (x < 36 && y < 28)) continue;
    for (const [dx, dy] of D4) { const id = isLandKind(g[y + dy]?.[x + dx]) ? tag[y + dy][x + dx] : 0; if (id) { rim.push([x, y, id]); break; } }
  }
  for (const [x, y, id] of rim) { g[y][x] = 'shallow_water'; tag[y][x] = id; }
  const swap: Array<[number, number]> = [];
  for (let y = 0; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) {
    if (g[y][x] !== 'shallow_water' || !tag[y][x] || (x < 31 && y < 28 && tag[y][x] === islandId && false)) continue;
    if (D4.some(([dx, dy]) => { const t = tag[y + dy]?.[x + dx]; return !!t && t !== tag[y][x] && (g[y + dy][x + dx] === 'shallow_water' || isLandKind(g[y + dy][x + dx])); })) swap.push([x, y]);
  }
  for (const [x, y] of swap) g[y][x] = 'channel';

  generateOvergrowth(g, elev);
  return elev;
}

/** Deterministic overgrowth (weeds, branch piles, boulders) and cultivation scenery over the finished terrain. */
function generateOvergrowth(g: TileKind[][], elev: number[][]): void {
  const near = (x: number, y: number, r: number): boolean => {
    for (const n of NODES) if (Math.abs(n.tx - x) <= r && Math.abs(n.ty - y) <= r) return true;
    for (const l of LANDMARKS) if (Math.abs(l.tx - x) <= r && Math.abs(l.ty - y) <= r) return true;
    for (const l of LADDER_SPOTS) if (Math.abs(l.lower.tx - x) <= r && Math.abs(l.lower.ty - y) <= r) return true;
    return false;
  };
  const reserved = (x: number, y: number): boolean => {
    if (PLOT_SITES.some((p) => x >= p.tx - 1 && x <= p.tx + p.w && y >= p.ty - 1 && y <= p.ty + p.h + 1)) return true;
    if (x >= 7 && x <= 11 && y >= 13 && y <= 17) return true;        // atelier plot
    if (x >= 20 && x <= 25 && y >= 10 && y <= 13) return true;       // tent / Reliquary frontage
    if (x >= 14 && x <= 16 && y >= 12 && y <= 14) return true;       // workbench
    if (x >= 26 && x <= 28 && y >= 14 && y <= 18) return true;       // incline rubble
    if (x >= 22 && x <= 31 && y === 11) return true;                 // pier root
    return false;
  };
  const onIsland = (x: number, y: number): boolean => x < 36 && y < 28;
  const wild = (x: number, y: number): boolean => !onIsland(x, y) || y <= 5 || x <= 7 || (y >= 17 && y <= 19) || (x >= 28 && y <= 10);
  const isGrass = (x: number, y: number): boolean => g[y]?.[x] === 'grass';
  const occupied = new Set<string>();
  const place = (kind: NodeKind, x: number, y: number): void => { occupied.add(`${x},${y}`); NODES.push({ id: `${kind}_${x}_${y}`, kind, tx: x, ty: y }); };
  for (let y = 1; y < WORLD_H - 1; y++) for (let x = 1; x < WORLD_W - 1; x++) {
    if (!isGrass(x, y) || !wild(x, y) || reserved(x, y) || near(x, y, 1)) continue;
    const dens = !onIsland(x, y) ? (elev[y][x] > 0 ? 0.05 : x >= 52 ? 0.1 : 0.07) : y <= 5 ? 0.13 : 0.11;
    const r = h2(x, y, 77);
    if (r >= dens) continue;
    const q = h2(x, y, 78);
    let kind: NodeKind = q < 0.52 ? 'weed' : q < 0.84 ? 'branch' : 'boulder';
    if (kind === 'boulder' && (![[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => isGrass(x + dx, y + dy) && !occupied.has(`${x + dx},${y + dy}`)))) kind = 'weed';
    place(kind, x, y);
  }
  // --- scenery (decor only; never blocks a tile)
  const sc = (kind: SceneryKind, x: number, z: number, s = 1): void => { SCENERY.push({ kind, x, z, rot: h2(Math.floor(x * 7), Math.floor(z * 7), 91) * 6.28, s: s * (0.85 + h2(Math.floor(x * 5), Math.floor(z * 5), 92) * 0.35) }); };
  const free = (x: number, y: number): boolean => !occupied.has(`${x},${y}`) && !reserved(x, y) && !near(x, y, 0);
  for (let y = 1; y < WORLD_H - 1; y++) for (let x = 1; x < WORLD_W - 1; x++) {
    const t = g[y][x], r = h2(x, y, 95), jx = h2(x, y, 96), jz = h2(x, y, 97);
    const wet = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const n = g[y + dy]?.[x + dx]; return n === 'channel' || n === 'shallow_water' || n === 'deep_water'; });
    if (t === 'grass' && free(x, y) && wild(x, y)) {
      if (r < 0.05) sc('flower', x + 0.2 + jx * 0.6, y + 0.2 + jz * 0.6);
      else if (r < 0.075 && (x >= 52 || y >= 28 || y <= 5)) sc('spore', x + 0.2 + jx * 0.6, y + 0.2 + jz * 0.6);
      else if (r < 0.085) sc('moss', x + 0.5, y + 0.5);
    }
    if ((t === 'sand' || t === 'grass') && wet && free(x, y) && r > 0.55 && r < 0.72) sc('reed', x + 0.2 + jx * 0.6, y + 0.2 + jz * 0.6);
    if (t === 'sand' && wet && free(x, y) && r < 0.06 && onIsland(x, y) === false) sc('stepstone', x + 0.2 + jx * 0.6, y + 0.2 + jz * 0.6);
  }
  // lantern posts along the new dirt roads, driftwood fences around the groves
  let lampN = 0;
  for (let y = 9; y < 58; y++) for (let x = 52; x < 86; x++) {
    if (g[y][x] === 'sand' && h2(x, y, 98) < 0.045 && lampN < 26 && free(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy][x + dx] === 'grass')) { sc('lamp', x + 0.5, y + 0.5); lampN++; }
  }
  for (const gr of GROVES) {
    for (let a = -4.5; a <= 4.5; a += 1) for (const dz of [-3.0, 5.6]) { const fx = gr.x + a + 0.5, fz = gr.y + dz, ft = g[Math.floor(fz)]?.[Math.floor(fx)]; if (ft === 'grass' || ft === 'sand') sc('fence', fx, fz); }
  }
}
const ORIG_CLIFF_W = 36;
