import { ITEMS, NPCS } from '../data/catalog';
import { buildIsland, CULT_AT, CLUTTER_KINDS, GROVES, LANDMARKS, GROVE_OFFS, LAYOUT, NODES, plotAtTile, rampAt, rampHeight, REACH, sectorAt, TERRACE_H, WORLD_H, WORLD_W, WorldNode } from '../data/worldMap';
import { isGrottoWalkable } from '../data/grotto';
import { defaultRoster, normalizeRoster } from '../data/roster';
import { START_TEETH, TEETH_MIGRATION_X } from '../data/economy';
import { isTreeProp, starterTreeProps, WILD_AGE } from '../data/orchard';
import { ATELIER_POS, atelierBuilt, defaultUnlocks, normalizeUnlocks, plotBuilt, reliquaryStage } from '../data/unlocks';
import { defaultSanctum, doorAt, doorOpen, HALL_EXIT_TILE, isFixture, normalizeSanctum, roomAt, roomUnlocked, DOORS } from '../data/sanctumRooms';
import { BUG_DEFS, DAYS_PER_SEASON, SEASON_ORDER } from '../data/fishCatalog';
import { SEA_SHORE_DEFS } from '../data/contentFauna';
import { getTideLevel, shoreWashupKeep, tideIn, weatherAt } from '../data/weather';
import { defaultClock, gameNowMs, minuteOf, normalizeClock, stampClock } from './clock';
import { defaultTutorial, normalizeTutorial } from '../data/tutorial';
import { defaultPassport, normalizePassport, refreshPassportUnlocks } from '../data/passport';
import { defaultFestival, normalizeFestival } from '../data/festival';
import {
  ChoreType,
  NpcRuntime,
  PlacedProp,
  SaveState,
  Season,
  SceneLocation,
  TimePhase,
  WorldPickup,
} from '../types';

export const SAVE_KEY = 'drowned_hollow_save_v1';
/** Raw copy of the active save before loadState resets a pre-v13 or unreadable save. */
export const SAVE_BACKUP_KEY = 'drowned_hollow_save_backup_v1';
/**
 * Current save format. v2 adds seasons, rod tiers and Field Guide records; v3 adds the Recipe Book; v4 adds world nodes,
 * blueprints and sector discovery; v8 adds the real-time clock anchor; v13 is the Pass 15 island rework.
 */
export const SAVE_VERSION = 13;
/**
 * Saves older than this were made on the pre-rework map. loadState backs up their raw data and starts fresh,
 * then reports the reset through `saveResetNotice`.
 */
export const MAP_REWORK_VERSION = 13;
export { getTideLevel };

export type TileKind =
  | 'grass'
  | 'cobble'
  | 'sand'
  | 'shallow_water'
  | 'deep_water'
  | 'plank'
  | 'cliff'
  | 'bridge_gap'
  | 'channel'
  | 'wood_floor'
  | 'stone_floor'
  | 'wall';

export const PENINSULA_W = WORLD_W;
export const PENINSULA_H = WORLD_H;
export const INTERIOR_W = 14;
export const INTERIOR_H = 12;

export const SANCTUM_DOOR = { tx: LAYOUT.sanctum.tx, ty: LAYOUT.sanctum.ty };
export const RELIQUARY_DOOR = { tx: LAYOUT.reliquary.tx, ty: LAYOUT.reliquary.ty };
export const WORKBENCH_POS = { tx: LAYOUT.workbench.tx, ty: LAYOUT.workbench.ty };
export const LIGHTHOUSE_POS = { tx: LAYOUT.lighthouse.tx, ty: LAYOUT.lighthouse.ty };
export const SUNKEN_BOAT_POS = { tx: LAYOUT.sunkenBoat.tx, ty: LAYOUT.sunkenBoat.ty };
export const SANCTUM_MIRROR_POS = { tx: 7, ty: 2 };
export const SANCTUM_REST_POS = { tx: 3, ty: 3 };
export const INTERIOR_EXIT_POS = { tx: 7, ty: 10 };

/** Rain puddles on the Area 1 plaza. */
export const PUDDLES: Array<{ tx: number; ty: number }> = [
  { tx: LAYOUT.plaza.x0 + 2, ty: LAYOUT.plaza.y0 + 1 },
  { tx: LAYOUT.plaza.x1 - 2, ty: LAYOUT.plaza.y0 + 2 },
  { tx: LAYOUT.plaza.x0 + 5, ty: LAYOUT.plaza.y1 },
];

/** Oil-slick tidepools on Area 1's west beach (also fishable by tiny shadows). */
export const TIDEPOOLS: Array<{ x: number; z: number; r: number }> = [
  { x: 4.0, z: 47.6, r: 0.9 },
  { x: 4.3, z: 54.4, r: 0.8 },
];

export function buildPeninsulaGrid(): TileKind[][] {
  const b = buildIsland();
  elevBuilt = b.elev;
  return b.grid;
}
let elevBuilt: number[][] = [];

export function buildInteriorGrid(kind: 'sanctum' | 'reliquary'): TileKind[][] {
  const floor: TileKind = kind === 'sanctum' ? 'wood_floor' : 'stone_floor';
  const g: TileKind[][] = Array.from({ length: INTERIOR_H }, () =>
    Array.from({ length: INTERIOR_W }, () => floor)
  );
  for (let y = 0; y < INTERIOR_H; y++) {
    for (let x = 0; x < INTERIOR_W; x++) {
      if (y <= 1 || y === INTERIOR_H - 1 || x === 0 || x === INTERIOR_W - 1) {
        g[y][x] = 'wall';
      }
    }
  }
  g[INTERIOR_H - 1][INTERIOR_EXIT_POS.tx] = floor;
  return g;
}

export const PENINSULA_GRID = buildPeninsulaGrid();
/**
 * Tier per tile: 0 sea level, 1 mid level, 2 upper terraces, 3 summit. For water tiles it is the water surface level.
 * Stepping between tiers needs a Ladder at a LADDER_SPOT (exactly one tier) or the Stairs (a ramp).
 */
export const PENINSULA_ELEV = elevBuilt;
export const tileElev = (tx: number, ty: number): number => PENINSULA_ELEV[Math.floor(ty)]?.[Math.floor(tx)] ?? 0;
/** Ground height of a tile (a ramp tile reports its middle). */
export const tileHeight = (tx: number, ty: number): number => {
  const r = rampAt(Math.floor(tx), Math.floor(ty));
  return r ? rampHeight(r, Math.floor(tx) + 0.5, Math.floor(ty) + 0.5) : tileElev(tx, ty) * TERRACE_H;
};
/** Continuous ground height at a world point (follows the slope of the Stairs). */
export const groundHeight = (x: number, y: number): number => {
  const r = rampAt(Math.floor(x), Math.floor(y));
  return r ? rampHeight(r, x, y) : tileElev(x, y) * TERRACE_H;
};
/** Height of the water surface at a point: sea and the lower river at 0, ponds and upper rivers at their tier. */
export const waterLevelAt = (x: number, y: number): number => {
  const t = PENINSULA_GRID[Math.floor(y)]?.[Math.floor(x)];
  return t === 'channel' ? tileElev(x, y) * TERRACE_H : 0;
};
/**
 * Rounded corners. A land tile's corner is cut (drawn as a diagonal, the lower ground or water showing through) when its two
 * orthogonal neighbours and the diagonal one all sit lower and are the same thing (all water of one kind and level, or all land at one
 * height). Shared by terrain.ts (what is drawn) and the movement code (where you can stand), so the player never stands on water.
 * Bit i = corner i, in the order NW, NE, SE, SW.
 */
export const CORNER_DIRS: ReadonlyArray<{ cx: number; cz: number; a: [number, number]; b: [number, number]; d: [number, number] }> = [
  { cx: 0, cz: 0, a: [0, -1], b: [-1, 0], d: [-1, -1] },
  { cx: 1, cz: 0, a: [0, -1], b: [1, 0], d: [1, -1] },
  { cx: 1, cz: 1, a: [0, 1], b: [1, 0], d: [1, 1] },
  { cx: 0, cz: 1, a: [0, 1], b: [-1, 0], d: [-1, 1] },
];
const FLAT_SOLID_LM = new Set(LANDMARKS.filter((l) => l.solid && l.kind !== 'seaStack').map((l) => `${l.tx},${l.ty}`));
/** Shape class of a tile: land (top height), water (surface level, a hair lower than land of the same tier) or 'x' (never reshaped). */
export function shapeClass(x: number, y: number): { c: 'land' | 'water' | 'x'; h: number; t: TileKind | undefined } {
  const t = PENINSULA_GRID[y]?.[x];
  if (t === undefined || t === 'deep_water' || t === 'shallow_water') return { c: 'water', h: -0.05, t };
  const h = (PENINSULA_ELEV[y]?.[x] ?? 0) * TERRACE_H;
  if (t === 'channel') return { c: 'water', h: h - 0.05, t };
  if (rampAt(x, y) || t === 'plank' || t === 'bridge_gap') return { c: 'x', h, t };
  if (t === 'cliff' && !FLAT_SOLID_LM.has(`${x},${y}`)) return { c: 'x', h: 0.85, t };
  return { c: 'land', h, t };
}
let cutCache: Uint8Array | null = null;
export function cornerCuts(x: number, y: number): number {
  if (!cutCache) {
    cutCache = new Uint8Array(PENINSULA_W * PENINSULA_H);
    const same = (a: ReturnType<typeof shapeClass>, b: ReturnType<typeof shapeClass>): boolean =>
      a.c === b.c && a.c !== 'x' && Math.abs(a.h - b.h) < 0.01 && (a.c === 'land' || a.t === b.t || ((a.t === undefined || a.t === 'deep_water') && (b.t === undefined || b.t === 'deep_water')));
    for (let ty = 0; ty < PENINSULA_H; ty++) for (let tx = 0; tx < PENINSULA_W; tx++) {
      const me = shapeClass(tx, ty);
      if (me.c !== 'land') continue;
      let m = 0;
      CORNER_DIRS.forEach((k, i) => {
        const A = shapeClass(tx + k.a[0], ty + k.a[1]), B = shapeClass(tx + k.b[0], ty + k.b[1]), D = shapeClass(tx + k.d[0], ty + k.d[1]);
        if (A.h < me.h && B.h < me.h && same(A, B) && same(A, D)) m |= 1 << i;
      });
      cutCache[ty * PENINSULA_W + tx] = m;
    }
  }
  return x < 0 || y < 0 || x >= PENINSULA_W || y >= PENINSULA_H ? 0 : cutCache[y * PENINSULA_W + x];
}
/** Is a point inside (or within `margin` of) a cut-away corner of its tile? */
export function inCutCorner(px: number, py: number, margin = 0): boolean {
  const tx = Math.floor(px), ty = Math.floor(py);
  const m = cornerCuts(tx, ty);
  if (!m) return false;
  const u = px - tx, v = py - ty;
  return CORNER_DIRS.some((k, i) => (m & (1 << i)) !== 0 && Math.abs(u - k.cx) + Math.abs(v - k.cz) < 0.5 + margin);
}

/** Height of a tile's edge as seen from the tile, walking toward (dx, dy). NaN for the walled sides of a ramp. */
function edgeHeight(tx: number, ty: number, dx: number, dy: number): number {
  const r = rampAt(tx, ty);
  if (!r) return tileElev(tx, ty) * TERRACE_H;
  if (dx !== 0 && r.dx === 0) return NaN;
  if (dy !== 0 && r.dy === 0) return NaN;
  return rampHeight(r, tx + 0.5 + dx * 0.5, ty + 0.5 + dy * 0.5);
}

// ---- world nodes: dig spots, choppable trees and blighted brush (regrow on their own)
export const NODE_REGROW: Record<WorldNode['kind'], number> = { dig: 1, tree: 3, brush: 6, weed: 99999, branch: 99999, boulder: 99999 };
export const NODE_BY_ID: Record<string, WorldNode> = Object.fromEntries(NODES.map((n) => [n.id, n]));
const BRUSH_AT = new Map<string, WorldNode>(NODES.filter((n) => n.kind === 'brush' || n.kind === 'boulder').map((n) => [`${n.tx},${n.ty}`, n]));
/** Is the node currently standing (not harvested within its regrow window)? */
export function nodeUp(state: Pick<SaveState, 'day' | 'nodeDay'>, n: WorldNode): boolean {
  const d = state.nodeDay?.[n.id];
  return d === undefined || state.day >= d + NODE_REGROW[n.kind];
}
export function nodeAt(state: Pick<SaveState, 'day' | 'nodeDay'>, tx: number, ty: number, kinds?: WorldNode['kind'][]): WorldNode | null {
  for (const n of NODES) if (n.tx === tx && n.ty === ty && (!kinds || kinds.includes(n.kind)) && nodeUp(state, n)) return n;
  return null;
}
/** Step between two adjacent tiles: no climbing terraces on foot, and the target must be walkable. */
export function canStep(state: SaveState, loc: SceneLocation, fx: number, fy: number, tx: number, ty: number): boolean {
  if (loc === 'peninsula' && (fx !== tx || fy !== ty)) {
    const dx = Math.sign(tx - fx), dy = Math.sign(ty - fy);
    const ra = rampAt(fx, fy), rb = rampAt(tx, ty);
    if (ra && rb && ra === rb) return isTileWalkable(state, loc, tx, ty);
    const a = edgeHeight(fx, fy, dx, dy), b = edgeHeight(tx, ty, -dx, -dy);
    if (!(Math.abs(a - b) < 0.01)) return false;
  }
  return isTileWalkable(state, loc, tx, ty);
}
export const SANCTUM_GRID = buildInteriorGrid('sanctum');
export const RELIQUARY_GRID = buildInteriorGrid('reliquary');

/** 4-season cycle, DAYS_PER_SEASON days each. `seasonShift` is the dev fast-forward offset. */
export function getSeasonIndex(state: Pick<SaveState, 'day' | 'seasonShift'>): number {
  const raw = Math.floor((Math.max(1, state.day) - 1) / DAYS_PER_SEASON) + (state.seasonShift ?? 0);
  return ((raw % 4) + 4) % 4;
}
export function getSeason(state: Pick<SaveState, 'day' | 'seasonShift'>): Season {
  return SEASON_ORDER[getSeasonIndex(state)];
}
/** 1-based day within the current season. */
export function getSeasonDay(state: Pick<SaveState, 'day'>): number {
  return ((Math.max(1, state.day) - 1) % DAYS_PER_SEASON) + 1;
}
/** Dev: jump to a given season (keeps the day). */
export function setSeason(state: SaveState, season: Season): void {
  const cur = getSeasonIndex(state);
  state.seasonShift = (((state.seasonShift ?? 0) + SEASON_ORDER.indexOf(season) - cur) % 4 + 4) % 4;
}

export function getTimePhase(minuteOfDay: number): TimePhase {
  if (minuteOfDay >= 300 && minuteOfDay < 600) return 'dawn';
  if (minuteOfDay >= 600 && minuteOfDay < 1020) return 'afternoon';
  if (minuteOfDay >= 1020 && minuteOfDay < 1260) return 'dusk';
  return 'witching';
}

export function getPhaseLabel(phase: TimePhase): string {
  switch (phase) {
    case 'dawn':
      return 'Salt Dawn';
    case 'afternoon':
      return 'Foggy Afternoon';
    case 'dusk':
      return 'Blood Dusk';
    case 'witching':
      return 'Witching Hour';
  }
}

export function isTileWalkable(
  state: SaveState,
  loc: SceneLocation,
  tx: number,
  ty: number
): boolean {
  if (loc === 'grotto') return isGrottoWalkable(state, tx, ty);
  if (loc === 'sanctum') {
    if (tx === HALL_EXIT_TILE.tx && ty === HALL_EXIT_TILE.ty) return true;
    const door = doorAt(tx, ty);
    if (door) return doorOpen(state.manorTier, door);
    const room = roomAt(tx, ty);
    if (!room || !roomUnlocked(state.manorTier, room) || isFixture(tx, ty)) return false;
    const blockedByProp = state.placedProps.some(
      (p) => p.location === 'sanctum' && p.tx === tx && p.ty === ty && !ITEMS[p.itemId]?.prop?.rug
    );
    return !blockedByProp;
  }
  if (loc === 'reliquary') {
    if (tx < 1 || tx >= INTERIOR_W - 1 || ty < 2 || ty >= INTERIOR_H) return false;
    if (ty === INTERIOR_H - 1 && tx !== INTERIOR_EXIT_POS.tx) return false;
    // Museum display zones: the coastal tank (west), abyssal tank (east), pelagic tank (centre) and the relic pedestal row
    if (tx >= 1 && tx <= 3 && ty >= 3 && ty <= 7) return false;
    if (tx >= 10 && tx <= 12 && ty >= 3 && ty <= 7) return false;
    if (tx >= 5 && tx <= 8 && ty >= 5 && ty <= 7) return false;
    if (tx >= 5 && tx <= 8 && ty === 3) return false;
    return true;
  }

  if (tx < 0 || tx >= PENINSULA_W || ty < 0 || ty >= PENINSULA_H) return false;
  const tile = PENINSULA_GRID[ty][tx];
  // No wading: shallows, rivers, ponds and the sea are all water (rivers are crossed with the Vaulting Pole)
  if (tile === 'deep_water' || tile === 'shallow_water' || tile === 'cliff' || tile === 'channel') return false;
  const brush = BRUSH_AT.get(`${tx},${ty}`);
  if (brush && nodeUp(state, brush)) return false;
  if (state.placedProps.some((p) => p.location === 'peninsula' && p.tx === tx && p.ty === ty && isTreeProp(p))) return false;
  if (tile === 'bridge_gap' && !state.bridgeUnlocked) return false;

  // Building footprints: the Sanctum (player shack) and the Reliquary sit two rows above their doors
  if (tx >= SANCTUM_DOOR.tx - 1 && tx <= SANCTUM_DOOR.tx + 1 && ty >= SANCTUM_DOOR.ty - 2 && ty <= SANCTUM_DOOR.ty - 1) return false;
  if (tx === LIGHTHOUSE_POS.tx && ty === LIGHTHOUSE_POS.ty) return false;
  if (tx >= RELIQUARY_DOOR.tx - 1 && tx <= RELIQUARY_DOOR.tx + 1 && ty >= RELIQUARY_DOOR.ty - 2 && ty <= RELIQUARY_DOOR.ty - 1 && reliquaryStage(state) >= 2) return false;
  if (tx >= RELIQUARY_DOOR.tx - 1 && tx <= RELIQUARY_DOOR.tx + 1 && ty === RELIQUARY_DOOR.ty - 1 && reliquaryStage(state) < 2) return false; // the tent's table row
  if (atelierBuilt(state) && tx >= ATELIER_POS.tx - 1 && tx <= ATELIER_POS.tx + 1 && ty >= ATELIER_POS.ty - 1 && ty <= ATELIER_POS.ty) return false;
  if (tx === WORKBENCH_POS.tx && ty === WORKBENCH_POS.ty) return false;
  if (CULT_AT.has(`${tx},${ty}`)) return false; // tithe shrine, ritual lanterns, sigil stones
  const plot = plotAtTile(tx, ty);
  if (plot && plotBuilt(state, plot.id)) return false; // a restored building is solid (its ruin is walkable rubble)

  const blockedByProp = state.placedProps.some(
    (p) => p.location === 'peninsula' && p.tx === tx && p.ty === ty && !ITEMS[p.itemId]?.prop?.rug
  );
  return !blockedByProp;
}

/**
 * Can a placeable prop go on this tile? Stricter than walkable: never on water or a pier, never on the
 * door / exit / workbench approach (it would trap the player), and never on top of an NPC, pickup or the player.
 */
export function canPlaceProp(state: SaveState, loc: SceneLocation, tx: number, ty: number): boolean {
  if (loc === 'reliquary' || loc === 'grotto') return false;
  if (!isTileWalkable(state, loc, tx, ty)) return false;
  if (Math.floor(state.playerX) === tx && Math.floor(state.playerY) === ty) return false;
  if (loc === 'peninsula' && tileElev(tx, ty) !== tileElev(state.playerX, state.playerY)) return false; // no placing across a cliff face
  for (const id of Object.keys(state.npcs)) {
    const n = state.npcs[id];
    if (NPCS.find((d) => d.id === id)?.homeLocation === loc && n.tx === tx && n.ty === ty) return false;
  }
  if (loc === 'sanctum') {
    // keep the front door, every doorway and the tiles either side of them clear
    if (tx === INTERIOR_EXIT_POS.tx && ty >= INTERIOR_EXIT_POS.ty - 1) return false;
    return !DOORS.some((d) => (d.axis === 'x' ? Math.abs(tx - d.tx) <= 1 && ty === d.ty : Math.abs(ty - d.ty) <= 1 && tx === d.tx));
  }
  const tile = PENINSULA_GRID[ty][tx];
  if (state.placedProps.some((p) => p.location === 'peninsula' && p.tx === tx && p.ty === ty && isTreeProp(p))) return false;
  if (tile === 'shallow_water' || tile === 'channel' || tile === 'plank' || tile === 'bridge_gap') return false;
  const nearDoor = (d: { tx: number; ty: number }): boolean => Math.abs(tx - d.tx) <= 1 && ty >= d.ty && ty <= d.ty + 1;
  if (nearDoor(SANCTUM_DOOR) || nearDoor(RELIQUARY_DOOR)) return false;
  if (Math.abs(tx - WORKBENCH_POS.tx) <= 1 && Math.abs(ty - WORKBENCH_POS.ty) <= 1) return false;
  return true;
}

export function isNearWater(tx: number, ty: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = Math.round(tx) + dx;
      const ny = Math.round(ty) + dy;
      if (nx >= 0 && nx < PENINSULA_W && ny >= 0 && ny < PENINSULA_H) {
        const t = PENINSULA_GRID[ny][nx];
        if (t === 'deep_water' || t === 'shallow_water' || t === 'channel') return true;
      }
    }
  }
  return false;
}

export function createInitialState(): SaveState {
  const npcs: Record<string, NpcRuntime> = {};
  for (const n of NPCS) {
    npcs[n.id] = {
      id: n.id,
      affinity: 1,
      fulfilledToday: false,
      chore: 'none',
      tx: n.tx,
      ty: n.ty,
      facing: 0,
      blinkSeed: Math.random() * 10,
    };
  }

  const starterProps: PlacedProp[] = [
    { uid: 'init_lantern_1', itemId: 'sunken_lantern', location: 'peninsula', tx: LAYOUT.plaza.x0, ty: LAYOUT.plaza.y0 + 1, rotation: 0 },
    { uid: 'init_lantern_2', itemId: 'sunken_lantern', location: 'peninsula', tx: LAYOUT.plaza.x1, ty: LAYOUT.plaza.y1 - 1, rotation: 0 },
    { uid: 'init_idol_1', itemId: 'sunken_idol', location: 'peninsula', tx: 9, ty: 36, rotation: 0 },
    ...seedGroves(starterTreeProps()),
    { uid: 'init_chair_1', itemId: 'warped_armchair', location: 'sanctum', tx: 4, ty: 5, rotation: 1, room: 'hall' },
  ];

  return {
    version: SAVE_VERSION,
    day: 1,
    minuteOfDay: minuteOf(gameNowMs()), // the real local time
    sanity: 88,
    dread: 16,
    devotion: 12,
    teeth: START_TEETH,
    pearls: 1,
    manorTier: 0,
    bridgeUnlocked: false,
    location: 'peninsula',
    playerX: LAYOUT.spawn.x,
    playerY: LAYOUT.spawn.y,
    activeTool: 'hand',
    inventory: {
      driftwood: 3,
      sea_glass: 2,
      whalebone: 1,
      sunken_lantern: 1,
      sapling_brine_plum: 1,
    },
    donations: [],
    placedProps: starterProps,
    npcs,
    muted: false,
    seasonShift: 0,
    rodTier: 0,
    records: {},
    craftedRecipes: [],
    nodeDay: {},
    blueprints: [],
    installedLadders: [],
    discovered: [],
    giftDay: {},
    errandDone: {},
    milestones: [],
    visitors: {},
    projects: {},
    grottoVisits: 0,
    roster: defaultRoster(),
    sanctum: defaultSanctum(),
    storage: {},
    unlocks: { ...defaultUnlocks(false), groves: true },
    clock: defaultClock(1),
    tutorial: defaultTutorial(),
    passport: defaultPassport(),
    festival: defaultFestival(),
  };
}

/** Mark the `n` overgrowth patches nearest the Town Hall as cleared (v11 migration and the &clear= debug hook). */
export function clearNearest(st: Pick<SaveState, 'nodeDay'>, n: number): void {
  NODES.filter((x) => CLUTTER_KINDS.has(x.kind) && st.nodeDay[x.id] === undefined)
    .sort((a, b) => Math.hypot(a.tx - 17, a.ty - 44) - Math.hypot(b.tx - 17, b.ty - 44)).slice(0, n).forEach((x) => { st.nodeDay[x.id] = 1; });
}
/** Pass 14: wild orchard groves in the Brinegrove: grouped Brine-Plum, Pale Fig, Lantern-Spore and Veil-Pomegranate trees (always mature, never counted toward the planting cap). */
export function seedGroves(props: PlacedProp[]): PlacedProp[] {
  const taken = new Set(props.filter((p) => p.location === 'peninsula').map((p) => `${p.tx},${p.ty}`));
  const out = [...props];
  GROVES.forEach((gr, gi) => GROVE_OFFS.forEach(([dx, dy], i) => {
    const tx = gr.x + dx, ty = gr.y + dy;
    if (PENINSULA_GRID[ty]?.[tx] !== 'grass' || taken.has(`${tx},${ty}`) || NODES.some((n) => n.tx === tx && n.ty === ty)) return;
    taken.add(`${tx},${ty}`);
    out.push({ uid: `grove_${gi}_${i}`, itemId: `sapling_${gr.sp}`, location: 'peninsula', tx, ty, rotation: 0, plantedDay: WILD_AGE });
  }));
  return out;
}
/** If the saved position is no longer standable (the shoreline was reshaped), put the player back on the plaza. */
export function rescuePlayer(st: SaveState): SaveState {
  if (st.location !== 'peninsula') return st;
  const tx = Math.floor(st.playerX), ty = Math.floor(st.playerY);
  if (isTileWalkable(st, 'peninsula', tx, ty)) {
    if (inCutCorner(st.playerX, st.playerY, 0.12)) { st.playerX = tx + 0.5; st.playerY = ty + 0.5; }
    return st;
  }
  for (let r = 1; r < 40; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const nx = tx + dx, ny = ty + dy;
    if (isTileWalkable(st, 'peninsula', nx, ny) && PENINSULA_GRID[ny][nx] !== 'shallow_water' && tileElev(nx, ny) === tileElev(tx, ty)) { st.playerX = nx + 0.5; st.playerY = ny + 0.5; return st; }
  }
  st.playerX = LAYOUT.spawn.x; st.playerY = LAYOUT.spawn.y;
  return st;
}

function stampRoom(p: PlacedProp): PlacedProp {
  if (p.location !== 'sanctum') return p;
  return { ...p, room: p.room ?? roomAt(p.tx, p.ty) ?? 'hall' };
}

/** v9 -> v10: islands without any fruit trees are given the three wild starters (never over a prop or the player). */
function addWildTrees(props: PlacedProp[], migrating: boolean): PlacedProp[] {
  if (!migrating || props.some(isTreeProp)) return props;
  const taken = new Set(props.filter((p) => p.location === 'peninsula').map((p) => `${p.tx},${p.ty}`));
  return [...props, ...starterTreeProps().filter((t) => !taken.has(`${t.tx},${t.ty}`))];
}
function normalizeStorage(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (raw && typeof raw === 'object') for (const [id, n] of Object.entries(raw as Record<string, unknown>)) if (ITEMS[id] && typeof n === 'number' && n >= 1) out[id] = Math.floor(n);
  return out;
}

export type SaveResetReason = 'pre-v13' | 'corrupt';

export interface SaveResetNotice {
  /** Why a fresh game was started. */
  reason: SaveResetReason;
  /** Exact raw localStorage value that was replaced. */
  raw: string;
  /** True when the raw save was copied to SAVE_BACKUP_KEY. */
  backedUp: boolean;
  /** Set when the browser refused to store the backup (for example, quota exceeded). */
  backupError: string | null;
}

/** Set by loadState after it resets an old-map or unreadable save. main.ts shows this as a notice. */
export let saveResetNotice: SaveResetNotice | null = null;
/** True once when loadState discarded an old-map or unreadable save. */
export let saveWasReset = false;
/** Last save, backup or restore write error, or null after a successful save. */
export let saveWriteError: string | null = null;

let saveWriteErrorHandler: ((message: string | null) => void) | null = null;

/** Register a callback for save write errors and recovery. Pass null to remove it. */
export function setSaveWriteErrorHandler(handler: ((message: string | null) => void) | null): void {
  saveWriteErrorHandler = handler;
}

/** Clear the reset notice after the player dismisses or restores it. */
export function clearSaveResetNotice(): void {
  saveResetNotice = null;
}

/** Raw backup of the last reset save, or null when none was stored or storage is blocked. */
export function readSaveBackup(): string | null {
  try {
    return localStorage.getItem(SAVE_BACKUP_KEY);
  } catch {
    return null;
  }
}

/** Put a backed-up raw save (or the stored backup) back into the active save slot. */
export function restoreSaveBackup(raw?: string): boolean {
  let data = raw;
  if (data === undefined) {
    try {
      data = localStorage.getItem(SAVE_BACKUP_KEY) ?? undefined;
    } catch (err) {
      reportSaveWriteError(storageErrorMessage(err, 'restore'));
      return false;
    }
  }
  if (typeof data !== 'string') return false;
  try {
    localStorage.setItem(SAVE_KEY, data);
    clearSaveWriteError();
    return true;
  } catch (err) {
    reportSaveWriteError(storageErrorMessage(err, 'restore'));
    return false;
  }
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: unknown; code?: unknown };
  return e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014;
}

function storageErrorMessage(err: unknown, action: 'save' | 'backup' | 'restore'): string {
  const full = isQuotaError(err);
  if (action === 'backup') {
    return full
      ? 'Browser storage is full. The old save could not be backed up; export it from the notice before closing.'
      : 'The browser blocked the backup. Export the original save from the notice before closing.';
  }
  if (action === 'restore') {
    return full
      ? 'Browser storage is full. The backup could not be restored to the active save slot.'
      : 'The browser blocked restoring the backup. Check storage permissions and try again.';
  }
  return full
    ? 'Browser storage is full. Your latest progress was not saved. Free some space, then press Save again.'
    : 'Your browser blocked saving. Your latest progress was not saved. Check storage permissions, then press Save again.';
}

function reportSaveWriteError(message: string): void {
  if (saveWriteError === message) return;
  saveWriteError = message;
  saveWriteErrorHandler?.(message);
}

function clearSaveWriteError(): void {
  if (saveWriteError === null) return;
  saveWriteError = null;
  saveWriteErrorHandler?.(null);
}

/** Back up raw save data, then return a fresh state and keep the notice data for the UI. */
function resetWithNotice(raw: string, reason: SaveResetReason): SaveState {
  saveWasReset = true;
  let backedUp = false;
  let backupError: string | null = null;
  try {
    localStorage.setItem(SAVE_BACKUP_KEY, raw);
    backedUp = true;
  } catch (err) {
    backupError = storageErrorMessage(err, 'backup');
    reportSaveWriteError(backupError);
  }
  saveResetNotice = { reason, raw, backedUp, backupError };
  return createInitialState();
}

export function loadState(): SaveState {
  saveWasReset = false;
  saveResetNotice = null;
  clearSaveWriteError();

  let raw: string | null;
  try {
    raw = localStorage.getItem(SAVE_KEY);
  } catch (err) {
    reportSaveWriteError(storageErrorMessage(err, 'save'));
    return createInitialState();
  }
  if (!raw) return createInitialState();

  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    return resetWithNotice(raw, 'corrupt');
  }
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) return resetWithNotice(raw, 'corrupt');
  const parsed = decoded as Partial<SaveState>;
  const version = typeof parsed.version === 'number' && Number.isFinite(parsed.version) ? parsed.version : 1;
  // Pass 15: the island was rebuilt from the ground up; a save from the old map would stand in the sea, so it starts over.
  // Keep the raw save first so the player can export or restore it from the reset notice.
  if (version < MAP_REWORK_VERSION) return resetWithNotice(raw, 'pre-v13');

  try {
    const base = createInitialState();
    const loaded: SaveState = {
      ...base,
      ...parsed,
      inventory: { ...base.inventory, ...(parsed.inventory && typeof parsed.inventory === 'object' && !Array.isArray(parsed.inventory) ? parsed.inventory : {}) },
      npcs: { ...base.npcs, ...(parsed.npcs && typeof parsed.npcs === 'object' && !Array.isArray(parsed.npcs) ? parsed.npcs : {}) },
      // v8 -> v9: every prop already in the single-room Sanctum now belongs to the Main Hall
      placedProps: Array.isArray(parsed.placedProps) ? addWildTrees(parsed.placedProps.map(stampRoom), (parsed.version ?? 1) < 10) : base.placedProps,
      storage: normalizeStorage(parsed.storage),
      // v10 -> v11: an older save keeps every NPC and building it already had
      unlocks: normalizeUnlocks(parsed.unlocks, (parsed.version ?? 1) < 11),
      donations: Array.isArray(parsed.donations) ? parsed.donations : base.donations,
      // v1 -> v2 migration: new fields fall back to their defaults
      version: SAVE_VERSION,
      // v9 -> v10 migration: Teeth are Bell-scaled (see data/economy.ts), so an older balance is multiplied once
      teeth: Number.isFinite(parsed.teeth) ? Math.max(0, Math.round((parsed.teeth as number) * ((parsed.version ?? 1) < 10 ? TEETH_MIGRATION_X : 1))) : base.teeth,
      seasonShift: Number.isFinite(parsed.seasonShift) ? (parsed.seasonShift as number) : 0,
      rodTier: parsed.rodTier === 1 || parsed.rodTier === 2 ? parsed.rodTier : 0,
      records: parsed.records && typeof parsed.records === 'object' ? { ...parsed.records } : {},
      craftedRecipes: Array.isArray(parsed.craftedRecipes) ? parsed.craftedRecipes.filter((x): x is string => typeof x === 'string') : [],
      nodeDay: parsed.nodeDay && typeof parsed.nodeDay === 'object' ? { ...parsed.nodeDay } : {},
      blueprints: Array.isArray(parsed.blueprints) ? parsed.blueprints.filter((x): x is string => typeof x === 'string') : [],
      installedLadders: Array.isArray(parsed.installedLadders) ? parsed.installedLadders.filter((x): x is string => typeof x === 'string') : [],
      discovered: Array.isArray(parsed.discovered) ? parsed.discovered.filter((x): x is string => typeof x === 'string') : [],
      giftDay: parsed.giftDay && typeof parsed.giftDay === 'object' ? { ...parsed.giftDay } : {},
      errandDone: parsed.errandDone && typeof parsed.errandDone === 'object' ? { ...parsed.errandDone } : {},
      milestones: Array.isArray(parsed.milestones) ? parsed.milestones.filter((x): x is string => typeof x === 'string') : [],
      visitors: parsed.visitors && typeof parsed.visitors === 'object' ? { ...parsed.visitors } : {},
      projects: parsed.projects && typeof parsed.projects === 'object' ? { ...parsed.projects } : {},
      grottoVisits: typeof parsed.grottoVisits === 'number' ? parsed.grottoVisits : 0,
      // v6 -> v7 migration: the special-NPC roster block
      roster: normalizeRoster(parsed.roster),
      // v8 -> v9 migration: per-room Sanctum block (the old single room is the Main Hall)
      sanctum: normalizeSanctum(parsed.sanctum),
      // v7 -> v8 migration: real-time clock anchor (an old save continues from its own day, on today's date)
      clock: normalizeClock(parsed.clock, typeof parsed.day === 'number' ? parsed.day : 1),
      // Pass 20: arrival intro + shoreline guide. Existing v13 saves have no tutorial block and stay hidden/completed.
      tutorial: normalizeTutorial(parsed.tutorial),
      // Pass 21: Arrival Passport look. Existing v13 saves have no passport block and keep the legacy player head.
      passport: normalizePassport(parsed.passport),
      // Pass B: Drowned Lantern Festival keepsake records (stays v13; older saves have no block and default to empty).
      festival: normalizeFestival(parsed.festival),
    };
    // Pass 21: re-earn any unlockable Passport packs this save has already qualified for (Devotion, tithes, milestones).
    refreshPassportUnlocks(loaded.passport, loaded, loaded.devotion);
    // v11 -> v12: the wild orchard groves are planted once, and a player left standing in what is now sea is moved to dry land
    // v11 -> v12: a gated v11 game keeps the villagers and shops it already met (their plots count as restored)
    if ((parsed.version ?? 1) === 11 && !loaded.unlocks.legacy) clearNearest(loaded, loaded.manorTier >= 1 || loaded.devotion >= 30 || loaded.bridgeUnlocked ? 20 : 12);
    if (!loaded.unlocks.groves) { loaded.placedProps = seedGroves(loaded.placedProps); loaded.unlocks.groves = true; }
    return rescuePlayer(loaded);
  } catch {
    return resetWithNotice(raw, 'corrupt');
  }
}

/** Save the active state. Returns false and reports the failure when the browser refuses the write (for example, storage is full). */
export function saveState(state: SaveState): boolean {
  try {
    stampClock(state.clock, state.day);
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    clearSaveWriteError();
    return true;
  } catch (err) {
    reportSaveWriteError(storageErrorMessage(err, 'save'));
    return false;
  }
}

export function addItem(state: SaveState, itemId: string, qty = 1): void {
  if (!ITEMS[itemId]) return;
  state.inventory[itemId] = (state.inventory[itemId] ?? 0) + qty;
  if (state.inventory[itemId] <= 0) delete state.inventory[itemId];
}

export function removeItem(state: SaveState, itemId: string, qty = 1): boolean {
  const cur = state.inventory[itemId] ?? 0;
  if (cur < qty) return false;
  if (cur === qty) delete state.inventory[itemId];
  else state.inventory[itemId] = cur - qty;
  return true;
}

export function computeCompoundDevotion(state: SaveState): number {
  let propBonus = 0;
  for (const p of state.placedProps) {
    propBonus += ITEMS[p.itemId]?.devotionBonus ?? 0;
  }
  return state.devotion + propBonus;
}

/** Area 2 pickups only appear once the Broken Bridge is repaired (nobody could reach them before). */
function spotOpen(state: SaveState, tx: number, ty: number): boolean {
  return sectorAt(tx, ty)?.id !== 'area2' || state.bridgeUnlocked;
}
interface PickupSpots { shore: Array<[number, number, string]>; storm: Array<[number, number]>; bugs: Array<[number, number]>; wetBugs: Array<[number, number]>; sea: Array<[number, number]> }
let pickupSpots: PickupSpots | null = null;
/** Forage / critter / wash-up spots, picked deterministically from the finished map (spread out, on clear ground). */
function PICKUP_SPOTS(): PickupSpots {
  if (pickupSpots) return pickupSpots;
  const hash = (x: number, y: number, s: number): number => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  // Pass 23 pacing: every category draws from ONE shared pool of taken tiles, so a wash-up never lands on top of a forage spot and
  // silhouettes stay readable. Same-category spots keep their own (wide) gap; across categories a pickup keeps CROSS_GAP tiles of air,
  // and none sits on a tile touching a door, ramp or plot. Order matters: the most valuable categories claim their tiles first.
  const CROSS_GAP = 2.4;
  const taken: Array<[number, number]> = [];
  const pick = (ok: (x: number, y: number) => boolean, n: number, gap: number, seed: number): Array<[number, number]> => {
    const cand: Array<[number, number, number]> = [];
    for (let y = 1; y < PENINSULA_H - 1; y++) for (let x = 1; x < PENINSULA_W - 1; x++) if (REACH[y]?.[x] && ok(x, y) && !NODES.some((nd) => nd.tx === x && nd.ty === y) && !plotAtTile(x, y) && !rampAt(x, y)) cand.push([x, y, hash(x, y, seed)]);
    cand.sort((a, b) => a[2] - b[2]);
    const out: Array<[number, number]> = [];
    for (const [x, y] of cand) {
      if (out.length >= n) break;
      if (!out.every(([ox, oy]) => Math.hypot(ox - x, oy - y) >= gap)) continue;
      if (!taken.every(([ox, oy]) => Math.hypot(ox - x, oy - y) >= CROSS_GAP)) continue;
      out.push([x, y]);
    }
    taken.push(...out);
    return out;
  };
  const wetSand = (x: number, y: number): boolean => PENINSULA_GRID[y][x] === 'sand' && tileElev(x, y) === 0 && isNearWater(x, y);
  const grass = (x: number, y: number): boolean => PENINSULA_GRID[y][x] === 'grass';
  const forage = ['driftwood', 'whalebone', 'sea_glass', 'rusted_relic', 'sea_glass', 'void_egg', 'driftwood'];
  const shore = pick(wetSand, 12, 7, 1).map(([x, y], i): [number, number, string] => [x, y, forage[i % forage.length]]);
  const high = pick((x, y) => grass(x, y) && tileElev(x, y) >= 1, 8, 9, 2).map(([x, y], i): [number, number, string] => [x, y, ['rusted_relic', 'void_egg', 'whalebone', 'sea_glass'][i % 4]]);
  pickupSpots = {
    shore: [...shore, ...high],
    storm: pick(wetSand, 6, 5, 3),
    bugs: pick(grass, 16, 8, 4),
    wetBugs: pick(grass, 4, 10, 5),
    sea: pick(wetSand, 8, 6, 6),
  };
  return pickupSpots;
}

export function spawnPickups(state: SaveState): WorldPickup[] {
  const phase = getTimePhase(state.minuteOfDay);
  const tide = getTideLevel(state.day, state.minuteOfDay);
  const wx = weatherAt(state.day, state.minuteOfDay, getSeason(state), state.dread).kind;
  const list: WorldPickup[] = [];
  const shoreSpots = PICKUP_SPOTS().shore;

  shoreSpots.forEach(([tx, ty, itemId], idx) => {
    if (itemId === 'void_egg' && phase !== 'witching' && phase !== 'dusk' && tide !== 'low' && wx !== 'fog' && wx !== 'storm') {
      return;
    }
    if (tide === 'high' && isNearWater(tx, ty) && tileElev(tx, ty) === 0 && idx % 2 === 0) return;
    if (!spotOpen(state, tx, ty)) return;
    list.push({
      uid: `forage_${idx}_${itemId}`,
      itemId,
      kind: 'forage',
      tx,
      ty,
      vx: 0,
      vy: 0,
      bobSeed: idx * 1.3,
    });
  });

  // Storm Tide: the surf throws things up the strand (even at high tide) that a calm sea keeps.
  if (wx === 'storm') {
    const junk = ['driftwood', 'sea_glass', 'whalebone', 'rusted_relic', 'sea_glass'];
    PICKUP_SPOTS().storm.forEach(([tx, ty], i) => {
      const itemId = junk[(i * 3 + state.day) % junk.length];
      if (ITEMS[itemId]) list.push({ uid: `storm_${i}_${itemId}`, itemId, kind: 'forage', tx, ty, vx: 0, vy: 0, bobSeed: i * 1.7 });
    });
  }

  // Critters: every spot rolls a species that is in season, in this phase and in this tide.
  const season = getSeason(state);
  const eligible = BUG_DEFS.filter(
    (b) => b.seasons.includes(season) && b.phases.includes(phase) && tideIn(b.tides, tide) && ITEMS[b.id]
  );
  const pool = eligible.length ? eligible : BUG_DEFS.filter((b) => b.seasons.includes(season) && ITEMS[b.id]);
  const total = pool.reduce((a, b) => a + b.weight, 0);
  const pickBug = (): string => {
    let r = Math.random() * total;
    for (const b of pool) { r -= b.weight; if (r <= 0) return b.id; }
    return pool[0].id;
  };
  const bugSpots = [...PICKUP_SPOTS().bugs];
  // Rain and fog drive the crawlers out of their holes: a few extra spots
  if (wx === 'rain' || wx === 'fog') bugSpots.push(...PICKUP_SPOTS().wetBugs);
  bugSpots.forEach(([tx, ty], idx) => {
    if (!spotOpen(state, tx, ty)) return;
    const itemId = pickBug();
    list.push({
      uid: `bug_${idx}_${itemId}`,
      itemId,
      kind: 'bug',
      tx,
      ty,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      bobSeed: idx * 2.1,
    });
  });

  // Pass 7: sea creatures wash up at the waterline (tidepool cove, strand, shoals). Low and rising tides bring the most.
  const seaPool = SEA_SHORE_DEFS.filter((b) => b.seasons.includes(season) && b.phases.includes(phase) && tideIn(b.tides, tide) && ITEMS[b.id]);
  const seaTotal = seaPool.reduce((a, b) => a + b.weight, 0);
  const seaSpots = PICKUP_SPOTS().sea;
  // The tide decides how much the strand gives back: low shows everything, falling most, rising some, high nothing.
  if (seaPool.length) {
    seaSpots.forEach(([tx, ty], idx) => {
      if (!shoreWashupKeep(tide, idx)) return;
      if (!spotOpen(state, tx, ty)) return;
      let r = Math.random() * seaTotal;
      let itemId = seaPool[0].id;
      for (const b of seaPool) { r -= b.weight; if (r <= 0) { itemId = b.id; break; } }
      list.push({ uid: `sea_${idx}_${itemId}`, itemId, kind: 'bug', tx, ty, vx: (Math.random() - 0.5) * 0.2, vy: (Math.random() - 0.5) * 0.2, bobSeed: idx * 1.9 + 0.7 });
    });
  }

  return list;
}

export function assignChoreEffect(state: SaveState, chore: ChoreType): void {
  if (chore === 'forage') {
    addItem(state, 'driftwood', 1);
    addItem(state, 'sea_glass', 1);
  } else if (chore === 'fish') {
    addItem(state, 'codling', 1);
  } else if (chore === 'tend_shrines') {
    state.devotion += 3;
    state.sanity = Math.min(100, state.sanity + 4);
  }
}
