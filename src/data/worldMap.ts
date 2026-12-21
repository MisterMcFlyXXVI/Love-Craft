import type { TileKind } from '../state/gameState';

/**
 * Map rework (Pass 15): Drowned Hollow rebuilt from the ground up as one organic island with four height tiers.
 *
 *   0 ht  sea level      Area 1 (south-west start), Area 2 (south / south-east expansion), the lower river valley
 *   1 ht  mid level      Mid-Ledge (above Area 1, wrapping Area 5's east flank), Area 4 Hardwood Forest, Area 3 High Meadow
 *   2 ht  upper terraces Area 5 Cliff Terraces, the 2 ht Pond ledge on Area 3's north-east peak
 *   3 ht  summit         the Summit plateau and Summit Pond (far north-west)
 *
 * Rivers carry water down the tiers: Summit Pond spills west over the Western Falls into the sea and east into the West River (1 ht),
 * the 2 ht Pond spills over the North-Central Falls into the Main River (1 ht) between Area 4 and Area 3, both drop into the
 * Lower River (0 ht) by the Mid-Island Falls, and the Lower River runs south under the Broken Bridge to the sea. The Fish Pond
 * (1 ht) feeds the east branch, which leaves by the River Outlet falls in the south-east corner.
 *
 * Every water tile stores its surface level in the elevation grid; land tiles store their tier. Stepping between tiers needs a
 * Ladder at a LADDER_SPOT (|dh| = 1 only) or the free Stairs (RAMPS). Rivers (`channel` tiles, 1-3 wide) are crossed with the
 * Vaulting Pole onto a bank of the same tier. All coordinates are tile units (x east, y south).
 */

export const WORLD_W = 92;
export const WORLD_H = 68;
export const TERRACE_H = 1.35;

// ───────────────────────────── deterministic noise ─────────────────────────────
export const h2 = (x: number, y: number, s: number): number => {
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
/** Smooth wobble in -1..1 along a line (two octaves). */
const wob = (t: number, s: number): number => (vn(t * 0.23, 0.5, s) - 0.5) * 1.6 + (vn(t * 0.55, 3.5, s + 1) - 0.5) * 0.8;
const sstep = (a: number, b: number, t: number): number => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Rough superellipse membership value (<1 inside): the building block for the coast, the summit and the ponds. */
const blobD = (x: number, y: number, cx: number, cy: number, rx: number, ry: number, seed: number, rough: number, pow = 2.4): number => {
  const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
  return (Math.abs(nx) ** pow + Math.abs(ny) ** pow) ** (1 / pow) + (vn(x * 0.27, y * 0.27, seed) - 0.5) * rough * 2;
};

// ───────────────────────────── the shape of the land ─────────────────────────────
/** Area 1 (0) | Mid-Ledge (1) cliff line, west massif. */
const cA1 = (x: number): number => 41.6 + 1.3 * Math.sin(x / 3.4 + 0.6) + wob(x, 11) * 0.8;
/** Mid-Ledge (1) | Area 5 (2) cliff line. */
const cML = (x: number): number => 34.2 + 1.2 * Math.sin(x / 4.1 + 2.0) + wob(x, 12) * 0.7;
/** Area 5 (2) | east ledge (1): the ledge that borders the river fork. */
const cE5 = (y: number): number => 25.6 + 1.1 * Math.sin(y / 3.3) + wob(y, 13) * 0.6;
/** West River centre (1 ht) between the east ledge and Area 4. */
export const westRiverX = (y: number): number => 30.6 + 1.1 * Math.sin(y / 4.0 + 1.0);
/** Lower River south branch centre (0 ht) between Area 1 and Area 2, out to the sea under the Broken Bridge. */
export const southRiverX = (y: number): number => 33.6 + 1.3 * Math.sin(y / 3.6 + 0.4);
/** Main River centre (1 ht) between Area 4 and Area 3. */
export const mainRiverX = (y: number): number => 51.6 + 1.5 * Math.sin((y - 11) / 4.4) + 0.5 * Math.sin(y / 1.9);
/** North edge of the lowland (0) east of the south branch: Area 4's south cliff, blending into Area 3's south cliff. */
const cLow = (x: number): number => {
  const a = 36.4 + 0.7 * Math.sin(x / 2.9) + wob(x, 14) * 0.5;
  const b = 40.6 + 1.2 * Math.sin(x / 3.6 + 1.2) + wob(x, 15) * 0.6;
  return a + (b - a) * sstep(52, 58, x);
};
/** West edge of the south-east 1 ht terrace (Area 3's southern rim) that Area 2 climbs onto by the Stairs. */
const cTer = (y: number): number => 65.2 + 1.4 * Math.sin(y / 3.1) + wob(y, 16) * 0.6;

// Pond and plateau blobs
const SUMMIT = { cx: 12.6, cy: 10.6, rx: 9.6, ry: 7.0 };
const SUMMIT_POND = { cx: 12.4, cy: 9.6, rx: 3.3, ry: 2.2 };
const POND2_LEDGE = { cx: 73.6, cy: 9.2, rx: 10.2, ry: 5.8 };
const POND2 = { cx: 74.2, cy: 8.6, rx: 3.6, ry: 2.2 };
const FISH_POND = { cx: 68.0, cy: 24.6, rx: 4.3, ry: 3.0 };

export interface RiverPath { id: string; pts: Array<[number, number]>; w: number; cap: number }
/** Streams painted as polylines (half-width `w`). The tier of the ground they are cut into becomes their water level. */
export const STREAMS: RiverPath[] = [
  // Summit Pond -> west: the Western Falls (3 -> 2 -> sea)
  { id: 'west_falls', pts: [[10.5, 10.4], [7.6, 12.2], [5.2, 14.6], [2.4, 16.8]], w: 0.95, cap: 3 },
  // Summit Pond -> east across Area 5 into the West River head
  { id: 'summit_run', pts: [[21.6, 12.0], [22.6, 12.0], [25.6, 12.8], [29.8, 13.6]], w: 0.9, cap: 3 },
  // 2 ht Pond -> west: the North-Central Falls into the Main River head
  { id: 'north_falls', pts: [[72.0, 8.8], [67.0, 9.6], [62.0, 10.6], [57.0, 10.4], [53.2, 11.6]], w: 1.05, cap: 2 },
  // Main River -> Fish Pond
  { id: 'pond_run', pts: [[53.0, 19.0], [57.0, 20.6], [61.0, 22.6], [64.6, 24.0]], w: 0.85, cap: 1 },
  // Fish Pond -> south-east: the east branch and the River Outlet falls
  { id: 'east_branch', pts: [[71.4, 25.4], [75.0, 29.0], [77.6, 33.4], [78.8, 38.6], [79.4, 44.0], [80.6, 49.6], [81.6, 55.0]], w: 1.0, cap: 1 },
  // Lower River: the fork basin under the two Mid-Island Falls, west to the south branch
  { id: 'lower_river', pts: [[53.0, 38.4], [47.0, 38.6], [41.0, 38.2], [36.0, 38.0], [32.8, 37.6]], w: 1.4, cap: 0 },
];

/** River centre line samples for the two long rivers (West / Main / south branch) built from the functions above. */
const RIVERS_Y: Array<{ id: string; x: (y: number) => number; y0: number; y1: number; w: number; cap: number }> = [
  { id: 'west_river', x: westRiverX, y0: 12, y1: 38.4, w: 1.2, cap: 1 },
  { id: 'main_river', x: mainRiverX, y0: 11, y1: 38.8, w: 1.35, cap: 1 },
  { id: 'south_river', x: southRiverX, y0: 37, y1: 66, w: 1.4, cap: 0 },
];

// ───────────────────────────── gameplay anchors (one table, every system reads from it) ─────────────────────────────
export const LAYOUT = {
  /** Area 1 start: the busted lighthouse and the player's shack on the far west edge */
  lighthouse: { tx: 5, ty: 50 },
  sanctum: { tx: 9, ty: 52, bx: 9.5, bz: 51.0 },        // door tile + building centre (footprint 8..10 x 50..51)
  reliquary: { tx: 24, ty: 47 },                          // door tile (footprint 23..25 x 45..46)
  workbench: { tx: 15, ty: 48 },
  sunkenBoat: { tx: 12, ty: 59 },
  atelier: { tx: 20, ty: 52 },                            // footprint 19..21 x 51..52
  pier: { x: 17, y0: 58, y1: 64 },
  plaza: { x0: 12, y0: 46, x1: 21, y1: 49 },
  bridge: { y0: 50, y1: 51 },                             // rows of the Broken Bridge over the south branch
  stairs: { x0: 62, x1: 63, y0: 46, y1: 47 },             // tiles of the Area 2 -> Area 3 stairs (rising east)
  poleRack: { tx: 46, ty: 47 },                           // Area 2: the Vaulting Pole unlock zone
  grotto: { tx: 57, ty: 41 },                             // sealed grotto mouth under Area 3's south cliff (snapped, see GROTTO_TILE)
  spawn: { x: 14.5, y: 50.5 },
} as const;

/** The grotto mouth after snapping to the cliff foot. */
export const GROTTO_TILE = { tx: 57, ty: 41 };
export interface LadderSpot { lower: { tx: number; ty: number }; upper: { tx: number; ty: number }; name: string }
/** Stable id of a ladder spot (its lower tile), used for installed Fixed Ladders in the save. */
export const ladderKey = (s: LadderSpot): string => `${s.lower.tx},${s.lower.ty}`;
/**
 * Ladder sites: an approximate tile, the two tiers it joins (always one apart) and the side the upper tier lies on.
 * buildIsland snaps each to the nearest straight stretch of that cliff, so a ladder always spans exactly one tier.
 */
const LADDER_DEFS: Array<{ name: string; x: number; y: number; lo: number; up: 'n' | 'w' | 'e' | 's' }> = [
  { name: 'the Mid-Ledge', x: 13, y: 42, lo: 0, up: 'n' },              // Ladder 1: Area 1 (0) <-> Mid-Ledge (1)
  { name: 'the Cliff Terraces', x: 20, y: 35, lo: 1, up: 'n' },         // Ladder 2: Mid-Ledge (1) <-> Area 5 (2)
  { name: 'the Summit', x: 15, y: 17, lo: 2, up: 'n' },                 // Ladder 3: Area 5 (2) <-> Summit (3)
  { name: 'the Cliff Terraces (east)', x: 26, y: 22, lo: 1, up: 'w' },  // east ledge (1) <-> Area 5 (2)
  { name: 'the 2 ht Pond', x: 72, y: 15, lo: 1, up: 'n' },              // Ladder 4: Area 3 (1) <-> 2 ht Pond ledge (2)
];
export const LADDER_SPOTS: LadderSpot[] = [];

/** Free Stairs / Ramp tiles: `lo` at the start, `hi` at the end, rising along (dx, dy). */
export interface Ramp { x0: number; y0: number; x1: number; y1: number; dx: number; dy: number; lo: number; hi: number }
export const RAMPS: Ramp[] = [
  { x0: LAYOUT.stairs.x0, x1: LAYOUT.stairs.x1, y0: LAYOUT.stairs.y0, y1: LAYOUT.stairs.y1, dx: 1, dy: 0, lo: 0, hi: 1 },
];
export const rampAt = (tx: number, ty: number): Ramp | undefined => RAMPS.find((r) => tx >= r.x0 && tx <= r.x1 && ty >= r.y0 && ty <= r.y1);
/** Continuous ground height on a ramp tile at (x, y) (tile units, fractional). */
export function rampHeight(r: Ramp, x: number, y: number): number {
  const t = r.dx !== 0
    ? (r.dx > 0 ? (x - r.x0) / (r.x1 + 1 - r.x0) : (r.x1 + 1 - x) / (r.x1 + 1 - r.x0))
    : (r.dy > 0 ? (y - r.y0) / (r.y1 + 1 - r.y0) : (r.y1 + 1 - y) / (r.y1 + 1 - r.y0));
  return (r.lo + (r.hi - r.lo) * Math.min(1, Math.max(0, t))) * TERRACE_H;
}

export interface SectorDef { id: string; name: string; blurb: string; tier: number }
export const SECTORS: SectorDef[] = [
  { id: 'area1', name: 'Area 1 · The Lighthouse Shore', blurb: 'Where you washed up. A busted lighthouse, a shack, and room for a town.', tier: 0 },
  { id: 'area2', name: 'Area 2 · The Expansion Flats', blurb: 'A long sea-level strand past the Broken Bridge. Someone left a Vaulting Pole in the rack.', tier: 0 },
  { id: 'mid_ledge', name: 'The Mid-Ledge', blurb: 'A one-ladder shelf over the shore. Gulls nest in the cliff and watch the shack.', tier: 1 },
  { id: 'area5', name: 'Area 5 · The Cliff Terraces', blurb: 'Two ladders up. Old terraces that no farmer remembers cutting.', tier: 2 },
  { id: 'summit', name: 'The Summit', blurb: 'The highest ground in Drowned Hollow. The pond up here is never still.', tier: 3 },
  { id: 'area4', name: 'Area 4 · The Hardwood Forest', blurb: 'Dense hardwood between two rivers. Its timber is strong enough for a ladder.', tier: 1 },
  { id: 'area3', name: 'Area 3 · The High Meadow', blurb: 'Rolling meadow terraces around a fish pond. The river sings in the wrong key.', tier: 1 },
  { id: 'pond2', name: 'The 2 ht Pond', blurb: 'A cold pond on the north-east peak. Its overflow is the North-Central Falls.', tier: 2 },
];
const SECTOR_BY_ID: Record<string, SectorDef> = Object.fromEntries(SECTORS.map((s) => [s.id, s]));

export type LandmarkKind = 'seaStack' | 'ruinArch' | 'cairn' | 'grotto' | 'wreck' | 'signLadder' | 'signVault' | 'signLadderHigh' | 'poleRack' | 'signStairs';
export interface Landmark { kind: LandmarkKind; tx: number; ty: number; rot?: number; scale?: number; solid?: boolean }
export const LANDMARKS: Landmark[] = [
  // sea-stacks off the coast
  { kind: 'seaStack', tx: 2, ty: 56, scale: 1.1, solid: true }, { kind: 'seaStack', tx: 86, ty: 30, scale: 1.2, solid: true },
  { kind: 'seaStack', tx: 44, ty: 62, scale: 1.0, solid: true }, { kind: 'seaStack', tx: 40, ty: 2, scale: 0.9, solid: true },
  // ruins on the high ground
  { kind: 'ruinArch', tx: 11, ty: 27, rot: 0 }, { kind: 'ruinArch', tx: 8, ty: 37, rot: 1 }, { kind: 'ruinArch', tx: 79, ty: 20, rot: 2 },
  { kind: 'cairn', tx: 15, ty: 6, solid: true }, { kind: 'cairn', tx: 79, ty: 6, scale: 0.8, solid: true }, { kind: 'cairn', tx: 40, ty: 20, solid: true },
  { kind: 'wreck', tx: 38, ty: 57, rot: 1, solid: true }, { kind: 'wreck', tx: 70, ty: 58, rot: 3, solid: true },
  { kind: 'grotto', tx: GROTTO_TILE.tx, ty: GROTTO_TILE.ty, solid: true },
  { kind: 'poleRack', tx: LAYOUT.poleRack.tx, ty: LAYOUT.poleRack.ty, solid: true },
  // ladder hook signs, the stairs sign and the teal vault pennants are added by buildIsland once the cliffs and rivers exist
];

/** Where the vault pennants go: scan along `axis` between from..to near line `at` for a vaultable crossing of `tier`. */
const VAULT_SIGNS: Array<{ id: string; axis: 'x' | 'y'; at: number; from: number; to: number; tier: number }> = [
  { id: 'area4_area3', axis: 'x', at: 26, from: 44, to: 52, tier: 1 },      // Area 4 <-> Area 3 across the Main River
  { id: 'ledge_area4', axis: 'x', at: 29, from: 24, to: 31, tier: 1 },      // east ledge <-> Area 4 across the West River
  { id: 'terrace_meadow', axis: 'x', at: 36, from: 70, to: 79, tier: 1 },   // south terrace <-> High Meadow across the east branch
  { id: 'meadow_run', axis: 'y', at: 57, from: 15, to: 22, tier: 1 },       // over the pond run (terrace side <-> north meadow)
  { id: 'area1_area2', axis: 'x', at: 45, from: 28, to: 34, tier: 0 },      // Area 1 <-> Area 2 across the south branch (after the bridge)
];
export const VAULT_CROSSINGS: Array<{ id: string; a: { tx: number; ty: number }; b: { tx: number; ty: number } }> = [];

export type NodeKind = 'dig' | 'tree' | 'brush' | 'weed' | 'branch' | 'boulder';
/** Overgrowth: cleared by hand, gone for good, and counted toward restoring the settlement. */
export const CLUTTER_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>(['weed', 'branch', 'boulder']);
export interface WorldNode { id: string; kind: NodeKind; tx: number; ty: number; /** dig depth class: 0 shore, 1 relic, 2 abyssal */ depth?: 0 | 1 | 2; /** hardwood tree (Area 4): yields Hardwood */ hard?: boolean }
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
/** Reserved Area 1 sites: they start as overgrown ruins (dashed plots on the plan) and are restored as you clean up and grow. */
export const PLOT_SITES: PlotSite[] = [
  { id: 'town_hall', name: 'Town Hall', kind: 'hall', tx: 16, ty: 43, w: 3, h: 2, elev: 0, door: { x: 17.5, z: 45.5 }, post: { x: 20.5, z: 44.6 }, need: 'Clear 6 patches of overgrowth' },
  { id: 'store', name: "Wilbur & Whate's Store", kind: 'store', tx: 25, ty: 52, w: 3, h: 2, elev: 0, door: { x: 26.5, z: 54.4 }, post: { x: 26.5, z: 54.6 }, need: 'Clear 12 patches of overgrowth' },
  { id: 'home_zadok', name: "Zadok's Cottage", kind: 'home', tx: 5, ty: 45, w: 2, h: 2, elev: 0, door: { x: 5.9, z: 47.4 }, post: { x: 6.0, z: 47.7 }, need: 'Clear 8 patches of overgrowth' },
  { id: 'home_keziah', name: "Keziah's Lookout", kind: 'home', tx: 9, ty: 44, w: 2, h: 2, elev: 0, door: { x: 9.9, z: 46.4 }, post: { x: 10.0, z: 46.7 }, need: 'Devotion 30 or a crossing, and 16 patches cleared' },
  { id: 'home_lavinia', name: "Lavinia's Lodging", kind: 'home', tx: 22, ty: 55, w: 2, h: 2, elev: 0, door: { x: 22.9, z: 57.4 }, post: { x: 23.0, z: 57.6 }, need: 'Sanctum tier I and 20 patches cleared' },
];
export const plotAtTile = (tx: number, ty: number): PlotSite | undefined => PLOT_SITES.find((p) => tx >= p.tx && tx < p.tx + p.w && ty >= p.ty && ty < p.ty + p.h);
/**
 * Pass 1 (visual): the blood cult's standing fixtures. Kept OUT of the generated grid (no RNG or save change): fixed tiles chosen on
 * open, reachable ground, made solid by `isTileWalkable` and drawn by WorldDecor. rot = quarter turns (0 faces +Z / south).
 */
export type CultKind = 'tithe_shrine' | 'ritual_lantern' | 'sigil_stone';
export const CULT_SITES: Array<{ kind: CultKind; tx: number; ty: number; rot: number }> = [
  { kind: 'tithe_shrine', tx: 28, ty: 43, rot: 0 },          // on the river meadow east of the Reliquary, under the ledge
  { kind: 'ritual_lantern', tx: 27, ty: 44, rot: 0 },
  { kind: 'ritual_lantern', tx: 29, ty: 44, rot: 2 },
  { kind: 'sigil_stone', tx: 10, ty: 58, rot: 0 },           // the strand south of the shack
  { kind: 'sigil_stone', tx: 27, ty: 41, rot: 0 },           // up on the ledge, seen from the plaza
];
export const CULT_AT: ReadonlySet<string> = new Set(CULT_SITES.map((c) => `${c.tx},${c.ty}`));

/** Obediah's overlook post, beside the Town Hall site: where the town head stands from the very first day. */
export const OVERLOOK = { x: 20.5, z: 44.6 };

/** Wild orchard groves (species id + centre). The save gets them once (see seedGroves). */
export const GROVES: Array<{ sp: string; x: number; y: number }> = [
  { sp: 'brine_plum', x: 41, y: 52 }, { sp: 'pale_fig', x: 60, y: 31 }, { sp: 'lantern_spore', x: 79, y: 25 }, { sp: 'veil_pomegranate', x: 63, y: 15 },
];
/** Tree offsets around a grove centre. */
export const GROVE_OFFS: Array<[number, number]> = [[0, 0], [2, 0], [-2, 1], [1, 2], [3, 2], [-1, 3], [4, 0]];

/** Static, non-interactive cultivation scenery (flowers, spore patches, reeds, stepping stones, fences, lantern posts). */
export type SceneryKind = 'flower' | 'spore' | 'reed' | 'stepstone' | 'fence' | 'lamp' | 'moss';
export interface Scenery { kind: SceneryKind; x: number; z: number; rot: number; s: number }
export const SCENERY: Scenery[] = [];

const dig = (tx: number, ty: number, depth: 0 | 1 | 2 = 0): WorldNode => ({ id: `dig_${tx}_${ty}`, kind: 'dig', tx, ty, depth });
const tree = (tx: number, ty: number, hard = false): WorldNode => ({ id: `${hard ? 'hard' : 'tree'}_${tx}_${ty}`, kind: 'tree', tx, ty, hard });
const brush = (tx: number, ty: number): WorldNode => ({ id: `brush_${tx}_${ty}`, kind: 'brush', tx, ty });
/** Hand-placed nodes; the generator adds more (hardwood grove, overgrowth) once the terrain exists. */
export const NODES: WorldNode[] = [
  // Area 1
  dig(8, 57), dig(15, 56), dig(28, 57), dig(4, 53), tree(11, 47), tree(23, 50), tree(32, 46), tree(7, 55), tree(19, 55),
  // Mid-Ledge
  dig(6, 39, 1), dig(16, 38, 1), dig(26, 37, 1), tree(10, 38), tree(23, 38), brush(18, 39), brush(19, 39),
  // Area 5 + east ledge
  dig(8, 21, 1), dig(14, 29, 1), dig(22, 25, 2), dig(28, 15, 1), tree(6, 25), tree(20, 21), tree(12, 32), tree(24, 15), brush(16, 24), brush(17, 24),
  // Summit
  dig(9, 6, 2), dig(17, 12, 2), dig(7, 14, 2), tree(16, 8),
  // Area 2
  dig(40, 45), dig(52, 50), dig(58, 55), dig(47, 57, 1), dig(62, 50), tree(37, 44), tree(55, 47), tree(50, 54), tree(60, 57), brush(43, 42), brush(44, 42),
  // Area 3 + south terrace + 2 ht pond ledge
  dig(58, 16, 1), dig(66, 30, 1), dig(76, 22, 1), dig(70, 41, 1), dig(82, 36, 1), dig(68, 6, 2), dig(80, 11, 2),
  tree(59, 27), tree(73, 36), tree(83, 17), tree(69, 18), tree(66, 44), brush(62, 35), brush(63, 35), brush(78, 12),
];

// ───────────────────────────── the generator ─────────────────────────────
export interface IslandBuild { grid: TileKind[][]; elev: number[][]; area: string[][] }
/** Sector id per tile ('' for open sea), filled by buildIsland. */
let AREA: string[][] = [];
export const sectorAt = (x: number, y: number): SectorDef | undefined => SECTOR_BY_ID[AREA[Math.floor(y)]?.[Math.floor(x)] ?? ''];
/** Every waterfall edge: the upper water tile and the direction it spills (to a lower water tile). */
export interface FallEdge { tx: number; ty: number; dx: number; dy: number; top: number; bottom: number }
export const FALLS: FallEdge[] = [];

const D4: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number): number => {
  const vx = bx - ax, vy = by - ay, L = vx * vx + vy * vy;
  const t = L ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / L)) : 0;
  return Math.hypot(px - ax - vx * t, py - ay - vy * t);
};

/** Island coastline: one big wobbly superellipse bitten by bays, and the land/sea test for every tile. */
function isLandShape(x: number, y: number): boolean {
  // lobes: west massif + summit, Area 1, Area 4, Area 3, Area 2, the south-east terrace
  const lobes: Array<[number, number, number, number, number]> = [
    [15.8, 27.5, 14.2, 24.0, 101], [18.6, 50.5, 15.4, 10.6, 102], [40.5, 21, 11.5, 18.5, 103],
    [69.5, 23.5, 17.0, 20.0, 104], [47.5, 50.5, 17.5, 11.0, 105], [72.5, 50, 11.0, 9.0, 106],
    [33, 40, 7.5, 8.0, 107], [51.5, 36.5, 7.0, 6.5, 108], [25, 39, 8, 6, 109],
    [28.5, 25.5, 4.5, 12.5, 110], [41, 41, 7, 4.5, 111], [60, 42, 5, 4.5, 112], [62, 56, 6, 5, 113],
  ];
  if (!lobes.some(([cx, cy, rx, ry, s]) => blobD(x, y, cx, cy, rx, ry, s, 0.13, 2.5) < 1)) return false;
  // bays: the south-branch mouth, a cove under the Western Falls, the north bights that keep the rivers' heads on the coast,
  // the south-east outlet cove and a cove in Area 2
  for (const [cx, cy, rx, ry, s] of [[34, 64, 3.4, 4.2, 3], [0, 21.5, 2.6, 2.6, 4], [29.6, 4.0, 4.4, 8.2, 5], [57, 3.0, 4.6, 7.4, 6],
    [62, 65, 4.0, 3.6, 7], [84, 58.5, 3.4, 4.0, 8]] as const) {
    if (blobD(x, y, cx, cy, rx, ry, s, 0.14, 2) < 1) return false;
  }
  return true;
}

/** Land tier (0..3) at a tile inside the island. */
function landTier(x: number, y: number): number {
  const fx = x + 0.5, fy = y + 0.5;
  if (blobD(x, y, SUMMIT.cx, SUMMIT.cy, SUMMIT.rx, SUMMIT.ry, 21, 0.14, 2.6) < 1) return 3;
  if (blobD(x, y, POND2_LEDGE.cx, POND2_LEDGE.cy, POND2_LEDGE.rx, POND2_LEDGE.ry, 22, 0.13, 2.6) < 1) return 2;
  const west = fy < 37.5 ? fx < westRiverX(fy) : fx < southRiverX(fy);
  if (west) {
    if (fy > cA1(fx)) return 0;
    if (fy > cML(fx)) return 1;
    if (fx > cE5(fy)) return 1;
    return 2;
  }
  // east of the West River / south branch
  if (fx < mainRiverX(fy)) return fy > cLow(fx) ? 0 : 1;      // Area 4 (1) above the lower valley (0)
  if (fy > cLow(fx) && fx < cTer(fy)) return 0;                // Area 2
  return 1;                                                    // Area 3 + its southern terrace
}

function sectorOf(x: number, y: number, tier: number): string {
  const fx = x + 0.5, fy = y + 0.5;
  if (tier === 3) return 'summit';
  const west = fy < 37.5 ? fx < westRiverX(fy) + 0.5 : fx < southRiverX(fy);
  if (west) return tier === 0 ? 'area1' : tier === 1 ? 'mid_ledge' : 'area5';
  if (fx < mainRiverX(fy)) return tier === 0 ? (fy > 40 ? 'area2' : 'area2') : 'area4';
  if (tier === 0) return 'area2';
  if (tier === 2) return 'pond2';
  return 'area3';
}

export function buildIsland(): IslandBuild {
  const W = WORLD_W, H = WORLD_H;
  const grid: TileKind[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => 'deep_water' as TileKind));
  const elev: number[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => 0));
  const area: string[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => ''));
  const water: boolean[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => false));

  // 1. land and tiers
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isLandShape(x, y)) continue;
    const t = landTier(x, y);
    elev[y][x] = t; grid[y][x] = 'grass'; area[y][x] = sectorOf(x, y, t);
  }
  // 2. ponds and rivers: carved into the land. Each carve has a level cap; the surface sits at min(ground tier, cap), and where
  // two waters overlap the lower one wins (that edge becomes a waterfall).
  const wl: number[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => 99));
  const carve = (x: number, y: number, cap: number): void => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const ground = grid[y][x] === 'deep_water' && !water[y][x] ? 0 : elev[y][x];
    water[y][x] = true;
    wl[y][x] = Math.min(wl[y][x], ground, cap);
  };
  const pond = (p: { cx: number; cy: number; rx: number; ry: number }, seed: number, cap: number): void => {
    for (let y = Math.floor(p.cy - p.ry - 2); y <= Math.ceil(p.cy + p.ry + 2); y++) for (let x = Math.floor(p.cx - p.rx - 2); x <= Math.ceil(p.cx + p.rx + 2); x++) {
      if (blobD(x, y, p.cx, p.cy, p.rx, p.ry, seed, 0.12, 2.2) < 1) carve(x, y, cap);
    }
  };
  pond(SUMMIT_POND, 31, 3); pond(POND2, 32, 2); pond(FISH_POND, 33, 1);
  for (const s of STREAMS) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let d = Infinity;
      for (let i = 0; i + 1 < s.pts.length; i++) d = Math.min(d, segDist(x + 0.5, y + 0.5, s.pts[i][0], s.pts[i][1], s.pts[i + 1][0], s.pts[i + 1][1]));
      if (d < s.w + (vn(x * 0.4, y * 0.4, 40) - 0.5) * 0.35) carve(x, y, s.cap);
    }
  }
  for (const r of RIVERS_Y) {
    for (let y = Math.floor(r.y0); y < Math.min(H, Math.ceil(r.y1)); y++) {
      const cx = r.x(y + 0.5);
      for (let x = Math.floor(cx - r.w - 1); x <= Math.ceil(cx + r.w + 1); x++) if (Math.abs(x + 0.5 - cx) < r.w) carve(x, y, r.cap);
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!water[y][x]) continue;
    elev[y][x] = grid[y][x] === 'deep_water' ? 0 : wl[y][x];
    if (grid[y][x] !== 'deep_water') grid[y][x] = 'channel';
  }

  // 3. clean-up: single-tile land specks between waters and lone tier pimples become their neighbours' tier
  for (let pass = 0; pass < 2; pass++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (grid[y][x] === 'deep_water' || grid[y][x] === 'channel') continue;
    const e = elev[y][x];
    const ns = D4.map(([dx, dy]) => ({ t: grid[y + dy][x + dx], e: elev[y + dy][x + dx] }));
    const landN = ns.filter((n) => n.t !== 'deep_water' && n.t !== 'channel');
    if (landN.length <= 1) { // a peninsula of one tile: drown it into its water
      const wn = ns.find((n) => n.t === 'channel');
      if (wn) { grid[y][x] = 'channel'; elev[y][x] = wn.e; } else { grid[y][x] = 'deep_water'; elev[y][x] = 0; }
      continue;
    }
    const same = landN.filter((n) => n.e === e).length;
    if (same === 0) elev[y][x] = landN[0].e;
    else if (same === 1 && landN.length >= 3) { const lo = landN.filter((n) => n.e !== e); if (lo.length >= 3 && lo.every((n) => n.e === lo[0].e)) elev[y][x] = lo[0].e; }
  }
  // one pass: fill one-tile notches of a pond or river bank (water with land on three sides at the same tier) so banks read as smooth curves
  {
    const fill: Array<[number, number, number]> = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (grid[y][x] !== 'channel') continue;
      const land = D4.filter(([dx, dy]) => { const t = grid[y + dy][x + dx]; return t !== 'channel' && t !== 'deep_water' && t !== 'shallow_water'; });
      if (land.length < 3) continue;
      const e0 = elev[y + land[0][1]][x + land[0][0]];
      if (e0 === elev[y][x] && land.every(([dx, dy]) => elev[y + dy][x + dx] === e0)) fill.push([x, y, e0]);
    }
    for (const [x, y, e] of fill) { grid[y][x] = 'grass'; elev[y][x] = e; }
  }
  // land touching the open sea drops to 0 only through cliffs (no sea-level ledge needed); sea level shores get beaches
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (grid[y][x] !== 'grass' || elev[y][x] !== 0) continue;
    if (area[y][x] !== 'area1' && area[y][x] !== 'area2') continue;
    let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2 && !near; dx++) if (Math.abs(dx) + Math.abs(dy) <= 2 + (vn(x * 0.5, y * 0.5, 50) > 0.55 ? 1 : 0) && grid[y + dy]?.[x + dx] === 'deep_water') near = true;
    if (near) grid[y][x] = 'sand';
  }

  // 3b. drown land specks (fewer than 10 tiles) so the coast has no stray pebbles
  {
    const seen: boolean[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => false));
    for (let y0 = 0; y0 < H; y0++) for (let x0 = 0; x0 < W; x0++) {
      if (seen[y0][x0] || grid[y0][x0] === 'deep_water' || grid[y0][x0] === 'channel') continue;
      const cells: Array<[number, number]> = [[x0, y0]]; seen[y0][x0] = true;
      for (let i = 0; i < cells.length; i++) {
        const [x, y] = cells[i];
        for (const [dx, dy] of D4) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && !seen[ny][nx] && grid[ny][nx] !== 'deep_water' && grid[ny][nx] !== 'channel') { seen[ny][nx] = true; cells.push([nx, ny]); } }
      }
      if (cells.length < 10) for (const [x, y] of cells) { grid[y][x] = 'deep_water'; elev[y][x] = 0; area[y][x] = ''; }
    }
  }

  // 4. gameplay guarantees: ladders snap to a straight stretch of the right cliff (exactly one tier apart), then stairs, plots, landmarks
  const forceTier = (x: number, y: number, e: number, kind: TileKind = 'grass'): void => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    if (grid[y][x] === 'deep_water' || grid[y][x] === 'channel' || grid[y][x] === 'cliff') grid[y][x] = kind;
    elev[y][x] = e;
    if (!area[y][x]) area[y][x] = sectorOf(x, y, e);
  };
  const landAt = (x: number, y: number, e: number): boolean => { const t = grid[y]?.[x]; return (t === 'grass' || t === 'sand') && elev[y][x] === e; };
  LADDER_SPOTS.length = 0;
  for (const d of LADDER_DEFS) {
    const [ux, uy] = d.up === 'n' ? [0, -1] : d.up === 's' ? [0, 1] : d.up === 'w' ? [-1, 0] : [1, 0];
    const [sx, sy] = [uy !== 0 ? 1 : 0, ux !== 0 ? 1 : 0];      // along the cliff
    let best: LadderSpot | null = null, bd = Infinity;
    for (let y = d.y - 7; y <= d.y + 7; y++) for (let x = d.x - 7; x <= d.x + 7; x++) {
      let ok = true;
      for (const k of [-1, 0, 1]) {
        if (!landAt(x + sx * k, y + sy * k, d.lo) || !landAt(x + sx * k + ux, y + sy * k + uy, d.lo + 1)) { ok = false; break; }
      }
      if (!ok || !landAt(x - ux, y - uy, d.lo) || !landAt(x + ux * 2, y + uy * 2, d.lo + 1)) continue;
      const dist = Math.hypot(x - d.x, y - d.y);
      if (dist < bd) { bd = dist; best = { name: d.name, lower: { tx: x, ty: y }, upper: { tx: x + ux, ty: y + uy } }; }
    }
    if (best) {
      LADDER_SPOTS.push(best);
      for (const p of [best.lower, best.upper]) if (grid[p.ty][p.tx] === 'sand') grid[p.ty][p.tx] = 'grass';
      const i = LADDER_SPOTS.length - 1;
      LANDMARKS.push({ kind: i === 2 ? 'signLadderHigh' : 'signLadder', tx: best.lower.tx + sx * 2 - ux, ty: best.lower.ty + sy * 2 - uy });
    }
  }
  // the sealed grotto sits in the foot of a cliff: snap it to the nearest sea-level tile with tier-1 rock behind it
  {
    const g = LAYOUT.grotto; let bd = Infinity;
    for (let y = g.ty - 6; y <= g.ty + 6; y++) for (let x = g.tx - 8; x <= g.tx + 8; x++) {
      if (!landAt(x, y, 0) || !landAt(x, y + 1, 0) || ![-1, 0, 1].every((k) => elev[y - 1]?.[x + k] === 1 && grid[y - 1][x + k] === 'grass')) continue;
      const dd = Math.hypot(x - g.tx, y - g.ty);
      if (dd < bd) { bd = dd; GROTTO_TILE.tx = x; GROTTO_TILE.ty = y; }
    }
    const gl = LANDMARKS.find((l) => l.kind === 'grotto'); if (gl) { gl.tx = GROTTO_TILE.tx; gl.ty = GROTTO_TILE.ty; }
  }
  for (const r of RAMPS) {
    for (let y = r.y0; y <= r.y1; y++) {
      for (let x = r.x0; x <= r.x1; x++) { grid[y][x] = 'cobble'; elev[y][x] = r.lo; area[y][x] = 'area2'; }
      forceTier(r.x0 - r.dx, y - r.dy, r.lo, 'sand'); forceTier(r.x1 + r.dx, y + r.dy, r.hi);
      forceTier(r.x1 + r.dx * 2, y + r.dy * 2, r.hi);
    }
  }
  // 5. Area 1 town: plaza, paths, the pier, the Broken Bridge
  const L = LAYOUT;
  for (let y = L.plaza.y0; y <= L.plaza.y1; y++) for (let x = L.plaza.x0; x <= L.plaza.x1; x++) {
    const corner = (x === L.plaza.x0 || x === L.plaza.x1) && (y === L.plaza.y0 || y === L.plaza.y1);
    if (!corner && elev[y][x] === 0 && grid[y][x] !== 'channel') grid[y][x] = 'cobble';
  }
  for (let y = L.pier.y0; y <= L.pier.y1; y++) { grid[y][L.pier.x] = 'plank'; elev[y][L.pier.x] = 0; }
  // the bridge spans the south branch on its rows; elsewhere the river stays water
  for (const y of [L.bridge.y0, L.bridge.y1]) for (let x = 0; x < W; x++) if (grid[y][x] === 'channel' && Math.abs(x + 0.5 - southRiverX(y + 0.5)) < 2.2) { grid[y][x] = 'bridge_gap'; elev[y][x] = 0; }

  // landmarks: solids are rock, ruins and signs need ground
  for (const l of LANDMARKS) {
    const t = grid[l.ty]?.[l.tx];
    if (l.kind === 'seaStack') { grid[l.ty][l.tx] = 'cliff'; elev[l.ty][l.tx] = 0; continue; }
    if (t === 'deep_water' || t === 'channel') forceTier(l.tx, l.ty, landTierNear(elev, grid, l.tx, l.ty), 'sand');
    if (l.solid) grid[l.ty][l.tx] = 'cliff';
  }
  for (const p of PLOT_SITES) for (let y = p.ty - 1; y <= p.ty + p.h; y++) for (let x = p.tx - 1; x <= p.tx + p.w; x++) forceTier(x, y, p.elev, grid[y][x] === 'sand' ? 'sand' : 'grass');

  // 6. sea shallows: a wadeable rim on sea-level beaches only; where rims of two separate land masses would meet, tidal channel
  const comp: number[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => 0));
  let nid = 1;
  const walk = (t: TileKind): boolean => t !== 'deep_water' && t !== 'channel' && t !== 'cliff' && t !== 'bridge_gap' && t !== 'shallow_water';
  for (let y0 = 0; y0 < H; y0++) for (let x0 = 0; x0 < W; x0++) {
    if (!walk(grid[y0][x0]) || comp[y0][x0]) continue;
    const id = nid++; comp[y0][x0] = id;
    const st: Array<[number, number]> = [[x0, y0]];
    while (st.length) {
      const [x, y] = st.pop()!;
      for (const [dx, dy] of D4) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || comp[ny][nx] || !walk(grid[ny][nx]) || elev[ny][nx] !== elev[y][x]) continue;
        comp[ny][nx] = id; st.push([nx, ny]);
      }
    }
  }
  const rim: Array<[number, number, number]> = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (grid[y][x] !== 'deep_water') continue;
    for (const [dx, dy] of D4) {
      const t = grid[y + dy]?.[x + dx];
      if (t === 'sand' && elev[y + dy][x + dx] === 0) { rim.push([x, y, comp[y + dy][x + dx]]); break; }
    }
  }
  for (const [x, y, id] of rim) { grid[y][x] = 'shallow_water'; comp[y][x] = id; }
  const swap: Array<[number, number]> = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (grid[y][x] !== 'shallow_water') continue;
    if (D4.some(([dx, dy]) => { const c = comp[y + dy]?.[x + dx]; const t = grid[y + dy]?.[x + dx]; return !!c && c !== comp[y][x] && (t === 'shallow_water' || (t !== undefined && walk(t))); })) swap.push([x, y]);
    // the river mouths are never wadeable
    if (D4.some(([dx, dy]) => grid[y + dy]?.[x + dx] === 'channel')) swap.push([x, y]);
  }
  for (const [x, y] of swap) grid[y][x] = 'channel';

  // 7. paths (dirt = sand) across the sea-level land and the meadows; never over water, cliffs, planks or plaza
  wander(grid, elev, [[21, 48.5], [27, 49], [31.5, 50.5]], 'sand', 41);                  // plaza -> Broken Bridge
  wander(grid, elev, [[36, 50.5], [42, 49], [46, 48.5], [53, 47.5], [61.5, 46.8]], 'sand', 42); // bridge -> pole rack -> stairs
  wander(grid, elev, [[12, 48], [8, 51], [6, 51]], 'sand', 43);                          // plaza -> shack + lighthouse
  wander(grid, elev, [[17, 49.5], [17, 57.5]], 'sand', 44, 0.4);                          // plaza -> pier
  wander(grid, elev, [[65, 46.5], [68, 40], [66, 33], [60, 29]], 'sand', 45);             // stairs -> terrace
  wander(grid, elev, [[56, 20], [62, 17], [70, 18], [76, 16]], 'sand', 46);               // High Meadow
  wander(grid, elev, [[13, 41.5], [13, 38], [20, 36.5]], 'sand', 47);                    // Mid-Ledge ladder path
  wander(grid, elev, [[20, 33], [18, 26], [17, 19]], 'sand', 48);                        // Area 5 terraces

  // 7b. teal Vaulting Pole pennants at the signature crossings (a 1-3 tile river with banks of the same tier on both sides)
  for (const v of VAULT_SIGNS) {
    let best: [number, number, number, number] | null = null, bd = Infinity;
    for (let off = -6; off <= 6; off++) for (let a0 = v.from; a0 <= v.to; a0++) {
      const at = (k: number): [number, number] => (v.axis === 'x' ? [a0 + k, v.at + off] : [v.at + off, a0 + k]);
      const [bx, by] = at(0);
      if (!landAt(bx, by, v.tier)) continue;
      let n = 0;
      while (n < 4) { const [cx, cy] = at(n + 1); if (grid[cy]?.[cx] === 'channel') n++; else break; }
      if (n < 1 || n > 3) continue;
      const [ex, ey] = at(n + 1);
      if (!landAt(ex, ey, v.tier)) continue;
      const dd = Math.abs(off) * 3 + Math.abs(a0 - (v.from + v.to) / 2) * 0.2;
      if (dd < bd) { bd = dd; best = [bx, by, ex, ey]; }
    }
    if (!best) continue;
    const [bx, by, ex, ey] = best;
    const [px, py] = v.axis === 'x' ? [0, -1] : [-1, 0];
    for (const [x, y] of [[bx, by], [ex, ey]]) LANDMARKS.push({ kind: 'signVault', tx: landAt(x + px, y + py, v.tier) ? x + px : x, ty: landAt(x + px, y + py, v.tier) ? y + py : y });
    VAULT_CROSSINGS.push({ id: v.id, a: { tx: bx, ty: by }, b: { tx: ex, ty: ey } });
  }
  LANDMARKS.push({ kind: 'signStairs', tx: LAYOUT.stairs.x0 - 1, ty: LAYOUT.stairs.y1 + 1 });

  // 8. waterfalls: every edge from a water tile to a lower water tile
  FALLS.length = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = grid[y][x];
    if (t !== 'channel' || elev[y][x] <= 0) continue;
    for (const [dx, dy] of D4) {
      const n = grid[y + dy]?.[x + dx];
      if (n === undefined) continue;
      const isW = n === 'channel' || n === 'deep_water' || n === 'shallow_water';
      if (isW && elev[y + dy][x + dx] < elev[y][x]) FALLS.push({ tx: x, ty: y, dx, dy, top: elev[y][x], bottom: elev[y + dy][x + dx] });
    }
  }

  // 9. hardwood forest + overgrowth + scenery
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    if (area[y][x] !== 'area4' || grid[y][x] !== 'grass' || elev[y][x] !== 1) continue;
    if (!D4.every(([dx, dy]) => grid[y + dy][x + dx] === 'grass' && elev[y + dy][x + dx] === 1)) continue;
    if ((x * 3 + y * 5) % 7 !== 0 || h2(x, y, 60) < 0.42) continue;
    if (NODES.some((n) => Math.abs(n.tx - x) <= 1 && Math.abs(n.ty - y) <= 1) || LANDMARKS.some((l) => Math.abs(l.tx - x) <= 1 && Math.abs(l.ty - y) <= 1)) continue;
    NODES.push(tree(x, y, true));
  }
  for (const n of NODES) { const t = grid[n.ty]?.[n.tx]; if (t === 'channel' || t === 'deep_water' || t === 'shallow_water') { grid[n.ty][n.tx] = 'grass'; elev[n.ty][n.tx] = landTierNear(elev, grid, n.tx, n.ty); } }
  AREA = area;
  generateOvergrowth(grid, elev, area);
  pruneUnreachable(grid, elev);
  return { grid, elev, area };
}

/**
 * Drop nodes that sit in scenic pockets no route reaches (a sliver of meadow cut off by a pond, a ledge behind a waterfall).
 * Reachability: walk on same-height land (bridge counted as repaired), ramps join their two levels, plus every ladder and vault crossing.
 * Solid nodes (brush, boulders, trees) only need a reachable neighbour.
 */
/** Tiles a player can reach on foot plus ladders/vaults/stairs/bridge (filled by buildIsland). */
export const REACH: boolean[][] = [];
function pruneUnreachable(grid: TileKind[][], elev: number[][]): void {
  const H = grid.length, W = grid[0].length;
  const walk = (x: number, y: number): boolean => { const t = grid[y]?.[x]; return t !== undefined && t !== 'deep_water' && t !== 'channel' && t !== 'cliff' && t !== 'shallow_water'; };
  const seen: boolean[][] = Array.from({ length: H }, () => Array(W).fill(false));
  const extra = new Map<string, Array<[number, number]>>();
  const link = (a: { tx: number; ty: number }, b: { tx: number; ty: number }): void => {
    for (const [p, q] of [[a, b], [b, a]]) { const k = `${p.tx},${p.ty}`; if (!extra.has(k)) extra.set(k, []); extra.get(k)!.push([q.tx, q.ty]); }
  };
  LADDER_SPOTS.forEach((l) => link(l.lower, l.upper));
  VAULT_CROSSINGS.forEach((v) => link(v.a, v.b));
  const q: Array<[number, number]> = [[Math.floor(LAYOUT.spawn.x), Math.floor(LAYOUT.spawn.y)]];
  seen[q[0][1]][q[0][0]] = true;
  while (q.length) {
    const [x, y] = q.pop()!;
    const ra = rampAt(x, y);
    const jumps = extra.get(`${x},${y}`) ?? [];
    const next: Array<[number, number, boolean]> = D4.map(([dx, dy]) => [x + dx, y + dy, false] as [number, number, boolean]).concat(jumps.map(([a, b]) => [a, b, true] as [number, number, boolean]));
    for (const [nx, ny, jump] of next) {
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[ny][nx] || !walk(nx, ny)) continue;
      if (!jump && !ra && !rampAt(nx, ny) && elev[ny][nx] !== elev[y][x]) continue;
      seen[ny][nx] = true; q.push([nx, ny]);
    }
  }
  const ok = (n: WorldNode): boolean => seen[n.ty]?.[n.tx] || D4.some(([dx, dy]) => seen[n.ty + dy]?.[n.tx + dx] && elev[n.ty + dy][n.tx + dx] === elev[n.ty][n.tx]);
  for (let i = NODES.length - 1; i >= 0; i--) if (!ok(NODES[i])) NODES.splice(i, 1);
  REACH.length = 0; REACH.push(...seen);
}

function landTierNear(elev: number[][], grid: TileKind[][], x: number, y: number): number {
  for (const [dx, dy] of D4) { const t = grid[y + dy]?.[x + dx]; if (t && t !== 'deep_water' && t !== 'channel' && t !== 'shallow_water') return elev[y + dy][x + dx]; }
  return elev[y]?.[x] ?? 0;
}

/** Smooth wandering path across land (dirt = sand, flagstone = cobble). Only paints grass/sand at a single tier per point. */
function wander(g: TileKind[][], elev: number[][], pts: Array<[number, number]>, kind: TileKind, seed: number, wobble = 0.8): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay), steps = Math.ceil(len * 2);
    const nx = -(by - ay) / len, ny = (bx - ax) / len;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, w = (vn(t * len * 0.35 + i * 7, i * 3.1, seed) - 0.5) * 2 * wobble * Math.sin(Math.PI * t);
      const x = Math.round(ax + (bx - ax) * t + nx * w - 0.5), y = Math.round(ay + (by - ay) * t + ny * w - 0.5);
      const c = g[y]?.[x];
      if (c === 'grass' || (c === 'sand' && kind !== 'sand')) g[y][x] = kind;
      void elev;
    }
  }
}

/** Reserved Area 1 / Area 2 footprints that must stay clear of overgrowth and scenery. */
export function reservedTile(x: number, y: number): boolean {
  const L = LAYOUT;
  const box = (x0: number, y0: number, x1: number, y1: number): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  if (PLOT_SITES.some((p) => box(p.tx - 1, p.ty - 1, p.tx + p.w, p.ty + p.h + 1))) return true;
  return box(L.sanctum.tx - 2, L.sanctum.ty - 3, L.sanctum.tx + 2, L.sanctum.ty + 1)
    || box(L.reliquary.tx - 2, L.reliquary.ty - 3, L.reliquary.tx + 2, L.reliquary.ty + 1)
    || box(L.atelier.tx - 2, L.atelier.ty - 2, L.atelier.tx + 2, L.atelier.ty + 2)
    || box(L.workbench.tx - 1, L.workbench.ty - 1, L.workbench.tx + 1, L.workbench.ty + 1)
    || box(L.lighthouse.tx - 1, L.lighthouse.ty - 1, L.lighthouse.tx + 1, L.lighthouse.ty + 1)
    || box(L.plaza.x0 - 1, L.plaza.y0 - 1, L.plaza.x1 + 1, L.plaza.y1 + 1)
    || box(L.stairs.x0 - 2, L.stairs.y0 - 1, L.stairs.x1 + 3, L.stairs.y1 + 1)
    || box(L.poleRack.tx - 1, L.poleRack.ty - 1, L.poleRack.tx + 1, L.poleRack.ty + 1)
    || box(L.grotto.tx - 1, L.grotto.ty - 1, L.grotto.tx + 1, L.grotto.ty + 2)
    || box(L.pier.x - 1, L.pier.y0 - 2, L.pier.x + 1, L.pier.y1)
    || box(27, 48, 37, 53);                                                        // the bridge approaches
}

/** Deterministic overgrowth (weeds, branch piles, boulders) and cultivation scenery over the finished terrain. */
function generateOvergrowth(g: TileKind[][], elev: number[][], area: string[][]): void {
  const near = (x: number, y: number, r: number): boolean => {
    for (const n of NODES) if (Math.abs(n.tx - x) <= r && Math.abs(n.ty - y) <= r) return true;
    for (const l of LANDMARKS) if (Math.abs(l.tx - x) <= r && Math.abs(l.ty - y) <= r) return true;
    for (const l of LADDER_SPOTS) if ((Math.abs(l.lower.tx - x) <= r && Math.abs(l.lower.ty - y) <= r) || (Math.abs(l.upper.tx - x) <= r && Math.abs(l.upper.ty - y) <= r)) return true;
    return false;
  };
  const isGrass = (x: number, y: number): boolean => g[y]?.[x] === 'grass';
  const occupied = new Set<string>();
  const place = (kind: NodeKind, x: number, y: number): void => { occupied.add(`${x},${y}`); NODES.push({ id: `${kind}_${x}_${y}`, kind, tx: x, ty: y }); };
  for (let y = 1; y < WORLD_H - 1; y++) for (let x = 1; x < WORLD_W - 1; x++) {
    if (!isGrass(x, y) || reservedTile(x, y) || near(x, y, 1)) continue;
    const a = area[y][x];
    const dens = a === 'area1' ? 0.15 : a === 'area2' ? 0.08 : a === 'area4' ? 0.03 : 0.045;
    if (h2(x, y, 77) >= dens) continue;
    const q = h2(x, y, 78);
    let kind: NodeKind = q < 0.52 ? 'weed' : q < 0.84 ? 'branch' : 'boulder';
    if (kind === 'boulder' && !D4.every(([dx, dy]) => isGrass(x + dx, y + dy) && elev[y + dy][x + dx] === elev[y][x] && !occupied.has(`${x + dx},${y + dy}`))) kind = 'weed';
    place(kind, x, y);
  }
  const sc = (kind: SceneryKind, x: number, z: number, s = 1): void => { SCENERY.push({ kind, x, z, rot: h2(Math.floor(x * 7), Math.floor(z * 7), 91) * 6.28, s: s * (0.85 + h2(Math.floor(x * 5), Math.floor(z * 5), 92) * 0.35) }); };
  const free = (x: number, y: number): boolean => !occupied.has(`${x},${y}`) && !reservedTile(x, y) && !near(x, y, 0) && !rampAt(x, y);
  // a tile on the lip of a cliff (a lower neighbour) keeps its edge clean
  const lip = (x: number, y: number): boolean => D4.some(([dx, dy]) => (elev[y + dy]?.[x + dx] ?? 0) < elev[y][x] && g[y + dy]?.[x + dx] !== 'channel');
  for (let y = 1; y < WORLD_H - 1; y++) for (let x = 1; x < WORLD_W - 1; x++) {
    const t = g[y][x], r = h2(x, y, 95), jx = h2(x, y, 96), jz = h2(x, y, 97);
    const wet = D4.some(([dx, dy]) => { const n = g[y + dy]?.[x + dx]; return n === 'channel' || n === 'shallow_water' || n === 'deep_water'; });
    const a = area[y][x];
    if (t === 'grass' && free(x, y) && !lip(x, y)) {
      if (r < 0.06) sc('flower', x + 0.2 + jx * 0.6, y + 0.2 + jz * 0.6);
      else if (r < 0.08 && (a === 'area3' || a === 'summit' || a === 'pond2' || a === 'area5')) sc('spore', x + 0.2 + jx * 0.6, y + 0.2 + jz * 0.6);
      else if (r < 0.095) sc('moss', x + 0.5, y + 0.5);
    }
    if ((t === 'sand' || t === 'grass') && wet && free(x, y) && r > 0.55 && r < 0.7) sc('reed', x + 0.2 + jx * 0.6, y + 0.2 + jz * 0.6);
    if (t === 'sand' && wet && free(x, y) && r < 0.05) sc('stepstone', x + 0.2 + jx * 0.6, y + 0.2 + jz * 0.6);
  }
  // lantern posts along the dirt roads
  let lampN = 0;
  for (let y = 1; y < WORLD_H - 1; y++) for (let x = 1; x < WORLD_W - 1; x++) {
    if (g[y][x] === 'sand' && !D4.some(([dx, dy]) => g[y + dy][x + dx] === 'shallow_water' || g[y + dy][x + dx] === 'deep_water') && h2(x, y, 98) < 0.06 && lampN < 30 && free(x, y) && D4.some(([dx, dy]) => g[y + dy][x + dx] === 'grass')) { sc('lamp', x + 0.5, y + 0.5); lampN++; }
  }
  for (const gr of GROVES) {
    for (let a = -4.5; a <= 4.5; a += 1) for (const dz of [-1.6, 4.6]) {
      const fx = gr.x + a + 0.5, fz = gr.y + dz, ft = g[Math.floor(fz)]?.[Math.floor(fx)];
      if ((ft === 'grass' || ft === 'sand') && elev[Math.floor(fz)][Math.floor(fx)] === elev[gr.y][gr.x] && free(Math.floor(fx), Math.floor(fz))) sc('fence', fx, fz);
    }
  }
}
