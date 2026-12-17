import { ITEMS, NPCS } from '../data/catalog';
import { carveSectors, CLUTTER_KINDS, GROVES, GROVE_OFFS, NODES, plotAtTile, TERRACE_H, WORLD_H, WORLD_W, WorldNode } from '../data/worldMap';
import { isGrottoWalkable } from '../data/grotto';
import { defaultRoster, normalizeRoster } from '../data/roster';
import { START_TEETH, TEETH_MIGRATION_X } from '../data/economy';
import { isTreeProp, starterTreeProps, WILD_AGE } from '../data/orchard';
import { ATELIER_POS, atelierBuilt, defaultUnlocks, normalizeUnlocks, plotBuilt, reliquaryStage } from '../data/unlocks';
import { defaultSanctum, doorAt, doorOpen, HALL_EXIT_TILE, isFixture, normalizeSanctum, roomAt, roomUnlocked, DOORS } from '../data/sanctumRooms';
import { BUG_DEFS, DAYS_PER_SEASON, SEASON_ORDER } from '../data/fishCatalog';
import { SEA_SHORE_DEFS } from '../data/contentFauna';
import { getTideLevel, tideIn, weatherAt } from '../data/weather';
import { defaultClock, gameNowMs, minuteOf, normalizeClock, stampClock } from './clock';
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
/** v2 adds seasons, rod tiers and Field Guide records; v3 adds the Recipe Book, v4 adds world nodes, blueprints and sector discovery; v8 adds the real-time clock anchor. Older saves load fine: every new field has a default. */
export const SAVE_VERSION = 12;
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
  | 'incline_gap'
  | 'wood_floor'
  | 'stone_floor'
  | 'wall';

export const PENINSULA_W = WORLD_W;
export const PENINSULA_H = WORLD_H;
/** The original island occupies the top-left of the expanded world and keeps its coordinates. */
const ORIG_W = 36;
const ORIG_H = 28;
export const INTERIOR_W = 14;
export const INTERIOR_H = 12;

export const SANCTUM_DOOR = { tx: 13, ty: 12 };
export const RELIQUARY_DOOR = { tx: 21, ty: 12 };
export const WORKBENCH_POS = { tx: 15, ty: 13 };
export const LIGHTHOUSE_POS = { tx: 7, ty: 8 };
export const SUNKEN_BOAT_POS = { tx: 10, ty: 22 };
export const SANCTUM_MIRROR_POS = { tx: 7, ty: 2 };
export const SANCTUM_REST_POS = { tx: 3, ty: 3 };
export const INTERIOR_EXIT_POS = { tx: 7, ty: 10 };

export const PUDDLES: Array<{ tx: number; ty: number }> = [
  { tx: 14, ty: 15 },
  { tx: 18, ty: 15 },
  { tx: 11, ty: 19 },
  { tx: 22, ty: 19 },
];

/** Oil-slick tidepools on the west cove sand (also fishable by tiny shadows). */
export const TIDEPOOLS: Array<{ x: number; z: number; r: number }> = [
  { x: 4.8, z: 18.7, r: 1.0 },
  { x: 5.7, z: 20.3, r: 0.8 },
];

export function buildPeninsulaGrid(): TileKind[][] {
  const g: TileKind[][] = Array.from({ length: PENINSULA_H }, () =>
    Array.from({ length: PENINSULA_W }, () => 'deep_water' as TileKind)
  );

  for (let y = 0; y < ORIG_H; y++) {
    for (let x = 0; x < ORIG_W; x++) {
      g[y][x] = 'grass';
      // Perimeter ocean
      if (x <= 1 || x >= ORIG_W - 2 || y >= ORIG_H - 3) {
        g[y][x] = 'deep_water';
        continue;
      }
      // South & East shoreline sand
      if (y >= 20 || (x >= 28 && y >= 10)) {
        g[y][x] = y >= 23 || x >= 31 ? 'shallow_water' : 'sand';
      }
      // West tidepool cove
      if (x >= 2 && x <= 6 && y >= 17 && y <= 22) {
        g[y][x] = x <= 3 || y >= 21 ? 'shallow_water' : 'sand';
      }
      // North chasm & Eldritch Ridge
      if (y === 6 || y === 7) {
        g[y][x] = x === 17 || x === 18 ? 'bridge_gap' : 'deep_water';
      } else if (y < 6) {
        g[y][x] = x >= 6 && x <= 29 && y >= 1 ? 'grass' : 'cliff';
      }
    }
  }

  // Cobblestone Village Plaza & Roads
  for (let y = 11; y <= 16; y++) {
    for (let x = 11; x <= 23; x++) {
      g[y][x] = 'cobble';
    }
  }
  for (let y = 8; y <= 19; y++) {
    g[y][17] = 'cobble';
    g[y][18] = 'cobble';
  }
  for (let x = 8; x <= 25; x++) {
    g[13][x] = 'cobble';
    g[14][x] = 'cobble';
  }

  // East Tidepool Incline cliff step
  for (let y = 15; y <= 19; y++) {
    g[y][27] = y === 16 ? 'incline_gap' : 'cliff';
  }

  // Fishing Pier & Broker Dock
  for (let x = 24; x <= 29; x++) {
    g[11][x] = 'plank';
  }
  for (let y = 21; y <= 25; y++) {
    g[y][24] = 'plank';
  }
  g[25][25] = 'plank';

  // Lighthouse headland path
  for (let y = 8; y <= 13; y++) {
    g[y][8] = 'cobble';
  }
  g[8][7] = 'cliff';
  g[9][7] = 'cliff';

  // Pass 3: cliff terraces, tidal channels and the outer shoals
  elevBuilt = carveSectors(g);
  return g;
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
/** Terrace level per tile (0 ground, 1 bluff, 2 upper terrace). Stepping between levels needs a Ladder at a LADDER_SPOT. */
export const PENINSULA_ELEV = elevBuilt;
export const tileElev = (tx: number, ty: number): number => PENINSULA_ELEV[Math.floor(ty)]?.[Math.floor(tx)] ?? 0;
export const tileHeight = (tx: number, ty: number): number => tileElev(tx, ty) * TERRACE_H;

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
  if (loc === 'peninsula' && tileElev(fx, fy) !== tileElev(tx, ty)) return false;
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
    // Museum display zones: the two grand tanks and the pedestal row (the critter cases hang on the wall)
    if (tx >= 1 && tx <= 3 && ty >= 3 && ty <= 7) return false;
    if (tx >= 10 && tx <= 12 && ty >= 3 && ty <= 7) return false;
    if (tx >= 5 && tx <= 8 && ty === 3) return false;
    return true;
  }

  if (tx < 0 || tx >= PENINSULA_W || ty < 0 || ty >= PENINSULA_H) return false;
  const tile = PENINSULA_GRID[ty][tx];
  if (tile === 'deep_water' || tile === 'cliff' || tile === 'channel') return false;
  const brush = BRUSH_AT.get(`${tx},${ty}`);
  if (brush && nodeUp(state, brush)) return false;
  if (state.placedProps.some((p) => p.location === 'peninsula' && p.tx === tx && p.ty === ty && isTreeProp(p))) return false;
  if (tile === 'bridge_gap' && !state.bridgeUnlocked) return false;
  if (tile === 'incline_gap' && !state.inclineUnlocked) return false;
  if (tile === 'shallow_water' && getTideLevel(state.day, state.minuteOfDay) === 'high') {
    return false;
  }

  // Building footprints (Sanctum at 12..14, 10..11; Reliquary at 19..21, 10..11)
  if (tx >= 12 && tx <= 14 && ty >= 10 && ty <= 11) return false;
  if (tx >= RELIQUARY_DOOR.tx - 1 && tx <= RELIQUARY_DOOR.tx + 1 && ty >= 10 && ty <= 11 && reliquaryStage(state) >= 2) return false;
  if (tx >= RELIQUARY_DOOR.tx - 1 && tx <= RELIQUARY_DOOR.tx + 1 && ty === 11 && reliquaryStage(state) < 2) return false; // the tent's table row
  if (atelierBuilt(state) && tx >= ATELIER_POS.tx - 1 && tx <= ATELIER_POS.tx + 1 && ty >= ATELIER_POS.ty - 1 && ty <= ATELIER_POS.ty) return false;
  if (tx === WORKBENCH_POS.tx && ty === WORKBENCH_POS.ty) return false;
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
  if (tile === 'shallow_water' || tile === 'channel' || tile === 'plank' || tile === 'bridge_gap' || tile === 'incline_gap') return false;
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
    { uid: 'init_lantern_1', itemId: 'sunken_lantern', location: 'peninsula', tx: 16, ty: 12, rotation: 0 },
    { uid: 'init_lantern_2', itemId: 'sunken_lantern', location: 'peninsula', tx: 19, ty: 14, rotation: 0 },
    { uid: 'init_idol_1', itemId: 'sunken_idol', location: 'peninsula', tx: 17, ty: 3, rotation: 0 },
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
    inclineUnlocked: false,
    location: 'peninsula',
    playerX: 16.5,
    playerY: 14.5,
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
  };
}

/** Mark the `n` overgrowth patches nearest the Town Hall as cleared (v11 migration and the &clear= debug hook). */
export function clearNearest(st: Pick<SaveState, 'nodeDay'>, n: number): void {
  NODES.filter((x) => CLUTTER_KINDS.has(x.kind) && st.nodeDay[x.id] === undefined)
    .sort((a, b) => Math.hypot(a.tx - 28, a.ty - 10) - Math.hypot(b.tx - 28, b.ty - 10)).slice(0, n).forEach((x) => { st.nodeDay[x.id] = 1; });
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
function rescuePlayer(st: SaveState): SaveState {
  if (st.location !== 'peninsula') return st;
  const tx = Math.floor(st.playerX), ty = Math.floor(st.playerY);
  if (isTileWalkable(st, 'peninsula', tx, ty)) return st;
  for (let r = 1; r < 40; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const nx = tx + dx, ny = ty + dy;
    if (isTileWalkable(st, 'peninsula', nx, ny) && PENINSULA_GRID[ny][nx] !== 'shallow_water' && tileElev(nx, ny) === tileElev(tx, ty)) { st.playerX = nx + 0.5; st.playerY = ny + 0.5; return st; }
  }
  st.playerX = 17.5; st.playerY = 14.5;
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

export function loadState(): SaveState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const base = createInitialState();
    const loaded: SaveState = {
      ...base,
      ...parsed,
      inventory: { ...base.inventory, ...(parsed.inventory ?? {}) },
      npcs: { ...base.npcs, ...(parsed.npcs ?? {}) },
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
    };
    // v11 -> v12: the wild orchard groves are planted once, and a player left standing in what is now sea is moved to dry land
    // v11 -> v12: a gated v11 game keeps the villagers and shops it already met (their plots count as restored)
    if ((parsed.version ?? 1) === 11 && !loaded.unlocks.legacy) clearNearest(loaded, loaded.manorTier >= 1 || loaded.devotion >= 30 || loaded.bridgeUnlocked || loaded.inclineUnlocked ? 20 : 12);
    if (!loaded.unlocks.groves) { loaded.placedProps = seedGroves(loaded.placedProps); loaded.unlocks.groves = true; }
    return rescuePlayer(loaded);
  } catch {
    return createInitialState();
  }
}

export function saveState(state: SaveState): void {
  try {
    stampClock(state.clock, state.day);
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota failures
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

export function spawnPickups(state: SaveState): WorldPickup[] {
  const phase = getTimePhase(state.minuteOfDay);
  const tide = getTideLevel(state.day, state.minuteOfDay);
  const wx = weatherAt(state.day, state.minuteOfDay, getSeason(state), state.dread).kind;
  const list: WorldPickup[] = [];
  const shoreSpots: Array<[number, number, string]> = [
    // Pass 12: a sparse, readable strand (one find per stretch of beach) instead of a wall of clutter
    [9, 21, 'driftwood'],
    [15, 21, 'whalebone'],
    [22, 21, 'sea_glass'],
    [26, 21, 'rusted_relic'],
    [4, 19, 'sea_glass'],
    [13, 23, 'void_egg'],
    [17, 2, 'void_egg'],
    [21, 3, 'rusted_relic'],
    [29, 17, 'void_egg'],
    // Pass 3: shoals, bluffs and the wreck shoal (reachable with the Vaulting Pole / Ladder)
    [38, 12, 'sea_glass'], [40, 17, 'driftwood'], [46, 11, 'rusted_relic'], [49, 17, 'whalebone'], [39, 24, 'driftwood'],
    [46, 28, 'sea_glass'], [44, 23, 'void_egg'], [20, 30, 'whalebone'], [27, 36, 'rusted_relic'], [17, 38, 'sea_glass'],
    [50, 6, 'rusted_relic'], [46, 2, 'void_egg'], [3, 13, 'whalebone'],
  ];

  shoreSpots.forEach(([tx, ty, itemId], idx) => {
    if (itemId === 'void_egg' && phase !== 'witching' && phase !== 'dusk' && tide !== 'low' && wx !== 'fog' && wx !== 'storm') {
      return;
    }
    if (ty === 23 && tide === 'high') return;
    if (tx < 36 && ty <= 4 && !state.bridgeUnlocked) return;
    if (tx >= 28 && tx < 36 && ty < 28 && !state.inclineUnlocked) return;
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
    [[7, 22], [10, 22], [16, 22], [25, 21], [28, 21], [9, 20]].forEach(([tx, ty], i) => {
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
  const bugSpots: Array<[number, number]> = [
    [11, 9], [23, 15], [7, 14], [16, 4], [26, 13], [5, 18],
    [38, 14], [47, 15], [40, 26], [22, 31], [30, 38], [44, 6], [52, 3], [4, 10],
  ];
  // Rain and fog drive the crawlers out of their holes: a few extra spots
  if (wx === 'rain' || wx === 'fog') bugSpots.push([12, 13], [18, 18], [6, 16], [24, 19]);
  bugSpots.forEach(([tx, ty], idx) => {
    if (tx < 36 && ty <= 5 && !state.bridgeUnlocked) return;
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
  const seaSpots: Array<[number, number]> = [[5, 20], [11, 22], [18, 22], [3, 17], [39, 18], [47, 29], [21, 31], [18, 37]];
  // The tide decides how much the strand gives back: low shows everything, falling most, rising some, high nothing.
  const seaKeep = (idx: number): boolean => (tide === 'low' ? true : tide === 'falling' ? idx % 3 !== 2 : tide === 'rising' ? idx % 2 === 0 : false);
  if (seaPool.length) {
    seaSpots.forEach(([tx, ty], idx) => {
      if (!seaKeep(idx)) return;
      if (tx >= 28 && tx < 36 && ty < 28 && !state.inclineUnlocked) return;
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
