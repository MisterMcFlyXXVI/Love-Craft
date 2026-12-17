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

export const WORLD_W = 64;
export const WORLD_H = 46;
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
];

export type NodeKind = 'dig' | 'tree' | 'brush';
export interface WorldNode { id: string; kind: NodeKind; tx: number; ty: number; /** dig depth class: 0 shore, 1 relic, 2 abyssal */ depth?: 0 | 1 | 2 }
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
];

const fill = (g: TileKind[][], x0: number, y0: number, x1: number, y1: number, k: TileKind): void => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g[y]?.[x] !== undefined) g[y][x] = k;
};

/** Carve every Pass-3 sector into an existing island grid and return the per-tile elevation levels. */
export function carveSectors(g: TileKind[][]): number[][] {
  const elev: number[][] = Array.from({ length: WORLD_H }, () => Array.from({ length: WORLD_W }, () => 0));

  // --- East causeway (island sand bar -> channel -> Shoal A)
  fill(g, 31, 14, 33, 16, 'sand');
  fill(g, 34, 14, 35, 16, 'channel');
  // --- Shoal A (x36..41, y11..18), Shoal B (x44..51, y9..18), channel 2 between them
  fill(g, 36, 11, 41, 18, 'sand'); fill(g, 44, 9, 51, 18, 'sand');
  fill(g, 42, 12, 43, 18, 'channel');
  for (const [x, y] of [[36, 11], [41, 11], [36, 18], [41, 18], [44, 9], [51, 9], [44, 18], [51, 18]]) g[y][x] = 'shallow_water';
  fill(g, 37, 13, 40, 16, 'grass'); fill(g, 46, 11, 50, 16, 'grass');
  // --- channel 3 (y19..20) between A/B and Shoal C
  fill(g, 36, 19, 51, 20, 'channel');
  fill(g, 36, 21, 50, 30, 'sand'); fill(g, 38, 23, 48, 28, 'grass');
  for (const [x, y] of [[36, 21], [50, 21], [36, 30], [50, 30], [37, 30], [49, 30]]) g[y][x] = 'shallow_water';
  // --- Wreck Shoal S (south) with a short pier channel and a channel to Shoal C
  fill(g, 23, 26, 27, 27, 'channel');
  fill(g, 14, 28, 33, 40, 'sand'); fill(g, 17, 30, 30, 38, 'grass');
  for (const [x, y] of [[14, 28], [33, 28], [14, 40], [33, 40], [15, 40], [32, 40]]) g[y][x] = 'shallow_water';
  fill(g, 34, 28, 35, 32, 'channel'); fill(g, 34, 31, 35, 32, 'channel');
  fill(g, 33, 29, 33, 32, 'sand');
  // --- Drowned Bluffs: T1 (elev 1) over Shoal B, T2 (elev 2) on top
  fill(g, 40, 4, 58, 8, 'grass'); fill(g, 53, 4, 60, 8, 'grass'); fill(g, 44, 1, 56, 3, 'grass');
  fill(g, 40, 4, 60, 8, 'grass'); fill(g, 44, 1, 56, 3, 'grass');
  for (let y = 4; y <= 8; y++) for (let x = 40; x <= 60; x++) elev[y][x] = 1;
  for (let y = 1; y <= 3; y++) for (let x = 44; x <= 56; x++) elev[y][x] = 2;
  // ruined flagstone floors on the terraces
  fill(g, 43, 5, 45, 7, 'cobble'); fill(g, 54, 5, 56, 7, 'cobble'); fill(g, 48, 1, 52, 2, 'cobble');
  // --- Gull Bluff (island west, elev 1)
  for (let y = 9; y <= 15; y++) for (let x = 2; x <= 6; x++) { elev[y][x] = 1; g[y][x] = x <= 3 && y <= 11 ? 'cobble' : 'grass'; }
  // --- Rock stacks / solid landmarks block their tile
  for (const l of LANDMARKS) if (l.solid) g[l.ty][l.tx] = 'cliff';
  // keep sand bars clear where ladders touch the cliff lip
  g[9][47] = 'sand'; g[12][7] = 'grass';
  // shallow rims: deep water touching new land turns shallow so the shoals read as sandbars
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const rim: Array<[number, number]> = [];
  for (let y = 0; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) {
    if (g[y][x] !== 'deep_water' || (x < 36 && y < 28 && !(x >= 31 && y >= 13 && y <= 17))) continue;
    if (dirs.some(([dx, dy]) => { const n = g[y + dy]?.[x + dx]; return n === 'sand' || n === 'grass' || n === 'cobble' || n === 'cliff'; })) rim.push([x, y]);
  }
  for (const [x, y] of rim) g[y][x] = 'shallow_water';
  return elev;
}
