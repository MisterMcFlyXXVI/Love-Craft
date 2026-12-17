import type { RoomId, SaveState, SanctumSave } from '../types';

/**
 * Pass 10: the Sanctum is a floorplan of rooms in ONE interior scene (location 'sanctum'). The Main Hall keeps its
 * original coordinates, so props placed in a single-room save simply stay where they were; every other room lies
 * east / south of it. Rooms unlock with the manor tier (Obediah Marsh's tithe milestones).
 *
 *   Hall (x1..12) | Study (x14..21) | Kitchen (x23..30)      y2..10
 *                 | Bedchamber      | Cellar               y12..19
 */
export const SANCTUM_W = 32;
export const SANCTUM_H = 21;
/** The front-door tile in the Main Hall's south wall (the old INTERIOR_EXIT_POS.tx column). */
export const HALL_EXIT_TILE = { tx: 7, ty: 11 };

export interface RoomDef {
  id: RoomId;
  name: string;
  blurb: string;
  /** Inclusive floor rectangle (tiles). */
  x0: number; y0: number; x1: number; y1: number;
  /** Manor tier (0 Shack, 1 Salt-Timber Cottage, 2 Gothic Manor) that opens it. */
  tier: 0 | 1 | 2;
  /** Soft room light (world coords) and colour. */
  light: { x: number; z: number; i: number; color?: string };
  /** Mood while you are inside: light multiplier, warm/cold tint and passive Dread / Sanity drift per second. */
  mood: { sun: number; hemi: number; tint: string; tintMix: number; dread: number; sanity: number; dreadCap?: number };
}

export const ROOMS: RoomDef[] = [
  { id: 'hall', name: 'Main Hall', blurb: 'The hearth, the cot and the mirror. Home.', x0: 1, y0: 2, x1: 12, y1: 10, tier: 0,
    light: { x: 10.5, z: 3.0, i: 1.3 },
    mood: { sun: 1, hemi: 1, tint: '#ffd9a0', tintMix: 0, dread: -0.35, sanity: 0 } },
  { id: 'study', name: 'Study & Archive', blurb: 'Shelves of salt-warped ledgers. Some of them are watching the door.', x0: 14, y0: 2, x1: 21, y1: 10, tier: 1,
    light: { x: 17.6, z: 4.4, i: 1.0, color: '#ffcf86' },
    mood: { sun: 0.92, hemi: 0.95, tint: '#c9a870', tintMix: 0.18, dread: -0.1, sanity: 0.05 } },
  { id: 'kitchen', name: 'Kitchen & Larder', blurb: 'A stove that never quite goes cold, and a larder that hums.', x0: 23, y0: 2, x1: 30, y1: 10, tier: 1,
    light: { x: 27.0, z: 3.6, i: 1.2, color: '#ff9a52' },
    mood: { sun: 1.08, hemi: 1.05, tint: '#ffb070', tintMix: 0.22, dread: -0.55, sanity: 0.12 } },
  { id: 'bedchamber', name: 'Bedchamber', blurb: 'A four-poster that is much larger on the inside. Sleep comes quickly.', x0: 14, y0: 12, x1: 21, y1: 19, tier: 2,
    light: { x: 17.5, z: 14.4, i: 0.9, color: '#ffc58a' },
    mood: { sun: 0.82, hemi: 0.88, tint: '#b8a0c8', tintMix: 0.2, dread: -0.3, sanity: 0.35 } },
  { id: 'cellar', name: 'Ritual Cellar', blurb: 'Cold stone, a chalk circle, and the sense of being counted.', x0: 23, y0: 12, x1: 30, y1: 19, tier: 2,
    light: { x: 26.5, z: 15.4, i: 1.0, color: '#7fe0c0' },
    mood: { sun: 0.6, hemi: 0.72, tint: '#6aa8a0', tintMix: 0.35, dread: 0.18, sanity: -0.02, dreadCap: 48 } },
];
export const ROOM_BY_ID: Record<RoomId, RoomDef> = Object.fromEntries(ROOMS.map((r) => [r.id, r])) as Record<RoomId, RoomDef>;
export const ROOM_IDS: RoomId[] = ROOMS.map((r) => r.id);

export interface DoorDef { id: string; from: RoomId; to: RoomId; tx: number; ty: number; axis: 'x' | 'y' }
/** Doorways are one-tile gaps in the walls between rooms (`axis` = the direction you walk through). */
export const DOORS: DoorDef[] = [
  { id: 'hall-study', from: 'hall', to: 'study', tx: 13, ty: 6, axis: 'x' },
  { id: 'study-kitchen', from: 'study', to: 'kitchen', tx: 22, ty: 6, axis: 'x' },
  { id: 'study-bedchamber', from: 'study', to: 'bedchamber', tx: 17, ty: 11, axis: 'y' },
  { id: 'kitchen-cellar', from: 'kitchen', to: 'cellar', tx: 26, ty: 11, axis: 'y' },
];

export const roomUnlocked = (tier: number, id: RoomId): boolean => tier >= ROOM_BY_ID[id].tier;
export const unlockedRooms = (tier: number): RoomDef[] => ROOMS.filter((r) => roomUnlocked(tier, r.id));
export const doorOpen = (tier: number, d: DoorDef): boolean => roomUnlocked(tier, d.to) && roomUnlocked(tier, d.from);
export const doorAt = (tx: number, ty: number): DoorDef | null => DOORS.find((d) => d.tx === tx && d.ty === ty) ?? null;
export const MANOR_FOR_TIER = ['Shack', 'Salt-Timber Cottage', 'Gothic Manor'];

/** The room a floor tile lies in (null for walls, doorways and the front-door tile). */
export function roomAt(tx: number, ty: number): RoomId | null {
  const x = Math.floor(tx), y = Math.floor(ty);
  for (const r of ROOMS) if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return r.id;
  return null;
}
/** Like roomAt, but a doorway / front-door tile counts as the room it opens from. */
export function roomNear(tx: number, ty: number, fallback: RoomId = 'hall'): RoomId {
  const r = roomAt(tx, ty);
  if (r) return r;
  const d = doorAt(Math.floor(tx), Math.floor(ty));
  if (d) return d.from;
  return fallback;
}

/** Solid fixtures (bookshelves, stove, bed, the ritual lectern...) that block walking and placing. */
export interface Fixture { room: RoomId; x0: number; y0: number; x1: number; y1: number }
export const FIXTURES: Fixture[] = [
  { room: 'hall', x0: 5, y0: 2, x1: 5, y1: 2 },            // Sanctum Storage chest (north wall)
  { room: 'study', x0: 15, y0: 2, x1: 20, y1: 2 },        // bookshelf wall
  { room: 'study', x0: 19, y0: 4, x1: 20, y1: 4 },        // reading desk
  { room: 'kitchen', x0: 24, y0: 2, x1: 26, y1: 2 },      // counters + larder shelves
  { room: 'kitchen', x0: 28, y0: 2, x1: 29, y1: 2 },      // stove
  { room: 'kitchen', x0: 27, y0: 6, x1: 28, y1: 7 },      // butcher-block table
  { room: 'bedchamber', x0: 19, y0: 12, x1: 20, y1: 14 }, // four-poster bed
  { room: 'bedchamber', x0: 15, y0: 12, x1: 16, y1: 12 }, // wardrobe
  { room: 'cellar', x0: 26, y0: 15, x1: 27, y1: 16 },     // ritual pedestal in the chalk circle
  { room: 'cellar', x0: 24, y0: 12, x1: 25, y1: 12 },     // wine racks
];
export const isFixture = (tx: number, ty: number): boolean => FIXTURES.some((f) => tx >= f.x0 && tx <= f.x1 && ty >= f.y0 && ty <= f.y1);

/** One interaction per room (E when close). `daily` ones pay once per (real) day. */
export interface RoomSpot { id: string; room: RoomId; tx: number; ty: number; label: string; prompt: string; daily: boolean }
export const ROOM_SPOTS: RoomSpot[] = [
  { id: 'chest', room: 'hall', tx: 5, ty: 3, label: 'Storage Chest', prompt: 'E: Open the Storage Chest', daily: false },
  { id: 'lectern', room: 'study', tx: 19, ty: 5, label: 'Archive Desk', prompt: 'E: Read the Archive', daily: true },
  { id: 'larder', room: 'kitchen', tx: 28, ty: 3, label: 'Salt Stove', prompt: 'E: Brew brine broth', daily: true },
  { id: 'bed', room: 'bedchamber', tx: 19, ty: 15, label: 'Four-Poster', prompt: 'E: Sleep a while (+Sanity)', daily: false },
  { id: 'circle', room: 'cellar', tx: 26, ty: 17, label: 'Chalk Circle', prompt: 'E: Kneel at the circle', daily: true },
];

export const ARCHIVE_LINES = [
  'A ledger of tides, in your own handwriting. You do not remember writing it.',
  'Salt-warped letters from a Groundskeeper before you. The last one ends mid-word, and the ink is still damp.',
  'A map of the Hollow with one more island drawn in than there should be.',
  'Marginal note, in three hands: "He never leaves the door open. We never close it."',
  'A catalogue of every cultist who ever swept this floor. There is one name too many.',
  'You find a page about you. It is accurate. It is dated tomorrow.',
];
export const CELLAR_LINES = [
  'The chalk is damp. Something below the floor rolls over, politely.',
  'You count the lines in the circle. It is seven. It was five when you came down.',
  'A voice under the flagstones says your name correctly, once, like a clerk.',
  'The candles lean toward you and then, embarrassed, away.',
];

// ---------------------------------------------------------------- save helpers
export function defaultSanctum(): SanctumSave {
  return { finish: {}, target: 'hall', visited: ['hall'], daily: {} };
}
/** v8 -> v9: older saves had a single room; missing / malformed fields fall back to defaults. */
export function normalizeSanctum(raw: unknown): SanctumSave {
  const d = defaultSanctum();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<SanctumSave>;
  const isRoom = (x: unknown): x is RoomId => typeof x === 'string' && (ROOM_IDS as string[]).includes(x);
  const finish: SanctumSave['finish'] = {};
  if (r.finish && typeof r.finish === 'object') {
    for (const id of ROOM_IDS) {
      const f = (r.finish as Record<string, { floor?: unknown; wall?: unknown }>)[id];
      if (id !== 'hall' && f && typeof f === 'object') finish[id] = { floor: typeof f.floor === 'string' ? f.floor : '', wall: typeof f.wall === 'string' ? f.wall : '' };
    }
  }
  const daily: SanctumSave['daily'] = {};
  if (r.daily && typeof r.daily === 'object') for (const id of ROOM_IDS) { const v = (r.daily as Record<string, unknown>)[id]; if (typeof v === 'number' && Number.isFinite(v)) daily[id] = v; }
  const visited = Array.isArray(r.visited) ? r.visited.filter(isRoom) : [];
  if (!visited.includes('hall')) visited.unshift('hall');
  return { finish, target: isRoom(r.target) ? r.target : 'hall', visited, daily };
}
/** A room's current finish ids ('' = the room's own default). The Main Hall keeps the legacy `roster.finish`. */
export function finishOf(s: Pick<SaveState, 'roster' | 'sanctum'>, room: RoomId): { floor: string; wall: string } {
  if (room === 'hall') return s.roster.finish;
  return s.sanctum.finish[room] ?? { floor: '', wall: '' };
}
export function setFinish(s: Pick<SaveState, 'roster' | 'sanctum'>, room: RoomId, slot: 'floor' | 'wall', id: string): void {
  if (room === 'hall') { s.roster.finish[slot] = id; return; }
  const cur = s.sanctum.finish[room] ?? { floor: '', wall: '' };
  cur[slot] = id;
  s.sanctum.finish[room] = cur;
}
/** The room the finishes apply to, falling back to the Hall if that room is not open yet. */
export function finishTarget(s: Pick<SaveState, 'sanctum' | 'manorTier'>): RoomId {
  return roomUnlocked(s.manorTier, s.sanctum.target) ? s.sanctum.target : 'hall';
}
