import type { SaveState } from '../types';
import { GROTTO_TILE } from './worldMap';

/**
 * Pass 5: the Abyssal Grotto, a sunken-ruin cavern reached through the unsealed mouth in the foot of Area 3's south cliff (Area 2).
 * It is a fourth scene location (`'grotto'`): its own tile grid, a deep fishing pool, harvest nodes and ruins.
 * Everything here is tile space (x, y == three.js x, z), 1 unit == 1 tile, pure data (no THREE).
 */
export const GROTTO_W = 26;
export const GROTTO_H = 20;
/** Where you arrive from the stairs, and the stairs back up to the surface. */
export const GROTTO_SPAWN = { x: 13.5, y: 16.6 };
export const GROTTO_EXIT = { tx: 13, ty: 18 };
/** Surface side: the grotto mouth in the foot of Area 3's south cliff (snapped by worldMap) and where you stand when you come back up. */
export const GROTTO_SURFACE = { get x(): number { return GROTTO_TILE.tx + 0.5; }, get y(): number { return GROTTO_TILE.ty + 1.9; } };
export const GROTTO_MOUTH_TILE = GROTTO_TILE;

export type GrottoTile = 'wall' | 'floor' | 'pool' | 'pillar' | 'rubble';

const inEllipse = (x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean =>
  ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;

/** Solid ruined pillars and fallen masonry (walls of the sunken temple). */
export const GROTTO_PILLARS: Array<[number, number]> = [[6, 6], [6, 12], [19, 6], [19, 12], [10, 14], [16, 14], [3, 9], [22, 9]];
export const GROTTO_RUBBLE: Array<[number, number]> = [[9, 3], [17, 3], [4, 15], [21, 15], [12, 14], [14, 14]];
/** The carved colossus that sits against the north wall: its plinth tiles are solid. */
export const COLOSSUS_TILES: Array<[number, number]> = [[11, 3], [12, 3], [13, 3], [14, 3], [15, 3]];

function build(): GrottoTile[][] {
  const g: GrottoTile[][] = Array.from({ length: GROTTO_H }, () => Array.from({ length: GROTTO_W }, () => 'wall' as GrottoTile));
  for (let y = 3; y <= 16; y++) for (let x = 2; x <= 23; x++) g[y][x] = 'floor';
  // rocky corners so the hall reads as a cavern, not a box
  for (const [x, y] of [[2, 3], [3, 3], [2, 4], [23, 3], [22, 3], [23, 4], [2, 16], [3, 16], [23, 16], [22, 16], [2, 15], [23, 15]]) g[y][x] = 'wall';
  // the stair corridor
  for (let y = 17; y <= 18; y++) for (let x = 12; x <= 14; x++) g[y][x] = 'floor';
  // the deep pool and a small trench pool
  for (let y = 0; y < GROTTO_H; y++) for (let x = 0; x < GROTTO_W; x++) {
    if (g[y][x] === 'floor' && (inEllipse(x, y, 13, 8.5, 6.6, 3.1) || inEllipse(x, y, 21, 13.2, 1.9, 1.5))) g[y][x] = 'pool';
  }
  for (const [x, y] of GROTTO_PILLARS) g[y][x] = 'pillar';
  for (const [x, y] of GROTTO_RUBBLE) g[y][x] = 'rubble';
  for (const [x, y] of COLOSSUS_TILES) g[y][x] = 'rubble';
  return g;
}
export const GROTTO_GRID: GrottoTile[][] = build();
export const grottoTile = (tx: number, ty: number): GrottoTile => GROTTO_GRID[ty]?.[tx] ?? 'wall';
export const isGrottoWater = (tx: number, ty: number): boolean => grottoTile(tx, ty) === 'pool';

export type GrottoNodeKind = 'crystal' | 'kelp' | 'clam' | 'relic';
export interface GrottoNode { id: string; kind: GrottoNodeKind; tx: number; ty: number }
const n = (kind: GrottoNodeKind, tx: number, ty: number): GrottoNode => ({ id: `g_${kind}_${tx}_${ty}`, kind, tx, ty });
export const GROTTO_NODES: GrottoNode[] = [
  n('crystal', 4, 5), n('crystal', 21, 5), n('crystal', 8, 15), n('crystal', 18, 15),
  n('kelp', 5, 12), n('kelp', 20, 10), n('kelp', 9, 4), n('kelp', 16, 4),
  n('clam', 13, 4), n('clam', 13, 12),
  n('relic', 3, 12), n('relic', 22, 6),
];
export const NODE_REGROW_G: Record<GrottoNodeKind, number> = { crystal: 2, kelp: 1, clam: 3, relic: 4 };
export const NODE_LABEL: Record<GrottoNodeKind, string> = { crystal: 'Pressure Crystal', kelp: 'Glow-Kelp', clam: 'Abyssal Clam', relic: 'Drowned Idol Shard' };
export const nodeUpG = (state: Pick<SaveState, 'day' | 'nodeDay'>, nd: GrottoNode): boolean => {
  const d = state.nodeDay?.[nd.id];
  return d === undefined || state.day >= d + NODE_REGROW_G[nd.kind];
};
export function grottoNodeAt(state: Pick<SaveState, 'day' | 'nodeDay'>, tx: number, ty: number): GrottoNode | null {
  for (const nd of GROTTO_NODES) if (nd.tx === tx && nd.ty === ty && nodeUpG(state, nd)) return nd;
  return null;
}

/** Lumps of bioluminescence that light the cave (tile coords, colour, strength). */
export const GROTTO_GLOWS: Array<{ x: number; z: number; color: string; i: number; r: number }> = [
  { x: 13, z: 8.5, color: '#4fe0c8', i: 1.2, r: 5.5 },
  { x: 4.5, z: 5.5, color: '#58c8ff', i: 0.8, r: 3.2 },
  { x: 21.5, z: 5.5, color: '#9a7cff', i: 0.8, r: 3.2 },
  { x: 8.5, z: 15, color: '#4fe0c8', i: 0.7, r: 3.0 },
  { x: 18, z: 15, color: '#58c8ff', i: 0.7, r: 3.0 },
  { x: 13, z: 17.5, color: '#ffd877', i: 0.8, r: 3.0 },
];

/** Dread creeps up while you linger below; it eases off at the stairs. */
export const PRESSURE = { dreadPerSec: 0.11, cap: 72, vigilSecs: 75 };

export function isGrottoWalkable(state: Pick<SaveState, 'day' | 'nodeDay'>, tx: number, ty: number): boolean {
  const t = grottoTile(tx, ty);
  if (t !== 'floor') return false;
  return !GROTTO_NODES.some((nd) => nd.tx === tx && nd.ty === ty && nodeUpG(state, nd));
}

/** Lore plates read off the sunken ruins (E beside the altar). */
export const GROTTO_WHISPERS = [
  'THE WATER ABOVE IS ONLY A LID.',
  'WE BUILT THIS TO KEEP IT DOWN. WE WERE ASKED TO BUILD IT DEEPER.',
  'LISTEN. THE TIDE IS NOT RISING. YOU ARE DESCENDING.',
  'THE SLEEPER BELOW ADMIRES YOUR PATIENCE.',
];
export const GROTTO_ALTAR = { tx: 13, ty: 3 };
/** Stand within this of the plinth (E) to read the plates. */
export const ALTAR_READ_R = 2.3;
