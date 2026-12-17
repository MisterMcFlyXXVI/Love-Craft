import { LADDER_SPOTS } from '../data/worldMap';
import { ownsTool } from '../data/toolCatalog';
import { isTileWalkable, PENINSULA_GRID, tileElev, tileHeight } from './gameState';
import type { SaveState } from '../types';

/** A planned Vaulting Pole jump or Ladder climb; renderer-agnostic (main.ts animates it, world3d draws it). */
export interface TraversePlan {
  kind: 'vault' | 'ladder';
  fromX: number; fromY: number; toX: number; toY: number;
  fromH: number; toH: number;
  dur: number;
  dx: number; dz: number;
  gap: number;
  label: string;
  /** Set when the way is blocked only because the tool is missing. */
  missing?: string;
}

/** Cardinal direction nearest to the aim angle. */
export function snapDir(aim: number): [number, number] {
  const c = Math.cos(aim), s = Math.sin(aim);
  return Math.abs(c) >= Math.abs(s) ? [c >= 0 ? 1 : -1, 0] : [0, s >= 0 ? 1 : -1];
}

export function planTraverse(state: SaveState, aim: number): TraversePlan | null {
  if (state.location !== 'peninsula') return null;
  const px = Math.floor(state.playerX), py = Math.floor(state.playerY);
  const [dx, dz] = snapDir(aim);
  const elev = tileElev(px, py);

  // Ladder: standing on one end of a ladder spot and facing the other
  for (const s of LADDER_SPOTS) {
    for (const [a, b] of [[s.lower, s.upper], [s.upper, s.lower]] as const) {
      if (px === a.tx && py === a.ty && b.tx - a.tx === dx && b.ty - a.ty === dz) {
        const up = tileElev(b.tx, b.ty) > elev;
        const plan: TraversePlan = {
          kind: 'ladder', fromX: state.playerX, fromY: state.playerY, toX: b.tx + 0.5, toY: b.ty + 0.5,
          fromH: tileHeight(a.tx, a.ty), toH: tileHeight(b.tx, b.ty), dur: 1.5 + Math.abs(tileHeight(b.tx, b.ty) - tileHeight(a.tx, a.ty)) * 0.4, dx, dz, gap: 0,
          label: up ? `E: Climb the ladder up to ${s.name}` : `E: Climb down from ${s.name}`,
        };
        if (!ownsTool(state, 'ladder')) plan.missing = 'You need a Portable Ladder for these brackets. Zadok knows the plans.';
        return plan;
      }
    }
  }

  // Vaulting Pole: a run of 1..3 channel tiles with firm ground of the same level beyond
  let n = 0;
  while (n < 4) {
    const t = PENINSULA_GRID[py + dz * (n + 1)]?.[px + dx * (n + 1)];
    if (t === 'channel') n++; else break;
  }
  if (n >= 1 && n <= 3) {
    const lx = px + dx * (n + 1), ly = py + dz * (n + 1);
    if (isTileWalkable(state, 'peninsula', lx, ly) && tileElev(lx, ly) === elev) {
      const plan: TraversePlan = {
        kind: 'vault', fromX: state.playerX, fromY: state.playerY, toX: lx + 0.5, toY: ly + 0.5,
        fromH: tileHeight(px, py), toH: tileHeight(lx, ly), dur: 0.75 + n * 0.2, dx, dz, gap: n,
        label: 'E: Vault across the channel (Vaulting Pole)',
      };
      if (!ownsTool(state, 'vaulting_pole')) plan.missing = 'A tidal channel. Too wide to wade: you need a Vaulting Pole (Obediah Marsh sells the plans).';
      return plan;
    }
  }
  return null;
}
