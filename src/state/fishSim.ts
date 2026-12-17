import { FISH_BY_ID, FISH_DEFS, ROD_STATS } from '../data/fishCatalog';
import { CatchResult, FishDef, FishingState, FishShape, FishZone, Season, ShadowSize, TideLevel, TimePhase, WeatherKind } from '../types';
import { biteWaitMul, fishWeatherWeight, tideIn } from '../data/weather';
import { GROTTO_H, GROTTO_W, isGrottoWater } from '../data/grotto';
import { PENINSULA_GRID, PENINSULA_H, PENINSULA_W, TIDEPOOLS, tileElev } from './gameState';

/**
 * Renderer-agnostic fishing simulation: ACNH-style swimming fish shadows plus the
 * cast -> float -> nibble(s) -> bite -> hook state machine. World3D only draws what is in here.
 * Coordinates are tile space (x, y == three.js x, z).
 */

export interface FishShadow {
  id: number;
  fishId: string;
  size: ShadowSize;
  shape: FishShape;
  x: number;
  y: number;
  heading: number;
  targetHeading: number;
  speed: number;
  len: number;
  zone: FishZone;
  /** Index into TIDEPOOLS when this shadow lives in a pool on the sand (-1 otherwise). */
  pool: number;
  mode: 'idle' | 'patrol' | 'approach' | 'nibble' | 'bite' | 'flee' | 'leave';
  timer: number;
  wx: number;
  wy: number;
  alpha: number;
  seed: number;
  dead: boolean;
}

export type SimEventKind = 'land' | 'nibble' | 'bite' | 'scare' | 'tooSoon' | 'miss' | 'retrieve' | 'nothing' | 'catch' | 'cast';
export interface SimEvent { kind: SimEventKind; x: number; y: number; fishId?: string; result?: CatchResult }

export interface SimEnv {
  px: number;
  py: number;
  moving: boolean;
  sprint: boolean;
  dread: number;
  season: Season;
  phase: TimePhase;
  tide: TideLevel;
  /** Current weather (Clear / Sea Fog / Rain / Storm Tide); shifts who shows up and how fast they bite. */
  weather: WeatherKind;
  rodTier: 0 | 1 | 2;
  /** Which water map the player is fishing in, or null when the scene has none (interiors). */
  arena: 'peninsula' | 'grotto' | null;
}

const SIZE_SPEED: Record<ShadowSize, number> = { tiny: 1.0, small: 0.85, medium: 0.7, large: 0.6, huge: 0.5, anomaly: 0.42 };
const SIZE_LEN: Record<ShadowSize, number> = { tiny: 0.42, small: 0.7, medium: 1.0, large: 1.45, huge: 2.1, anomaly: 2.5 };
const LEN_BOOST: Record<string, number> = { drowned_herald: 1.35, giant_oarfish: 1.45, six_jawed_trench_eel: 1.0 };
const MAX_SHADOWS = 9;
const SPAWN_MIN = 2.5;
const SPAWN_MAX = 13;
const DESPAWN = 17;

// ---------------------------------------------------------------- water maps (one per fishable scene)
interface Spot { x: number; y: number; zone: FishZone; pool: number }
interface Arena {
  w: number; h: number;
  isWater: (tx: number, ty: number) => boolean;
  landDist: number[][];
  spots: Spot[];
  zoneAt: (x: number, y: number) => FishZone;
  tidepools: boolean;
}

/** Tile distance from every water tile to the nearest land (BFS), so shadows stay near the shore. */
function landDistance(w: number, h: number, isWater: (x: number, y: number) => boolean): number[][] {
  const d: number[][] = Array.from({ length: h }, () => Array.from({ length: w }, () => 99));
  const q: Array<[number, number]> = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!isWater(x, y)) { d[y][x] = 0; q.push([x, y]); }
  }
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (d[ny][nx] > d[y][x] + 1) { d[ny][nx] = d[y][x] + 1; q.push([nx, ny]); }
    }
  }
  return d;
}

const penWater = (tx: number, ty: number): boolean => {
  if (tx < 0 || ty < 0 || tx >= PENINSULA_W || ty >= PENINSULA_H) return false;
  const t = PENINSULA_GRID[ty][tx];
  return t === 'deep_water' || t === 'shallow_water' || t === 'channel';
};
const PIER: Array<[number, number]> = [];
for (let y = 0; y < PENINSULA_H; y++) for (let x = 0; x < PENINSULA_W; x++) {
  if (PENINSULA_GRID[y][x] === 'plank') PIER.push([x + 0.5, y + 0.5]);
}
/** Ponds and the upper rivers fish like the clifftop pools / brackish ponds; the Lower River and the sea are surf; the pier is dock. */
function penZone(x: number, y: number): FishZone {
  if (TIDEPOOLS.some((p) => Math.hypot(p.x - x, p.z - y) < p.r + 1.2)) return 'tidepool';
  if (PENINSULA_GRID[Math.floor(y)]?.[Math.floor(x)] === 'channel' && tileElev(x, y) > 0) return 'tidepool';
  for (const [px, py] of PIER) if (Math.hypot(px - x, py - y) < 2.6) return 'dock';
  return 'surf';
}
const PEN: Arena = (() => {
  const landDist = landDistance(PENINSULA_W, PENINSULA_H, penWater);
  const spots: Spot[] = [];
  for (let y = 0; y < PENINSULA_H; y++) for (let x = 0; x < PENINSULA_W; x++) {
    if (penWater(x, y) && landDist[y][x] <= 5) spots.push({ x: x + 0.5, y: y + 0.5, zone: penZone(x + 0.5, y + 0.5), pool: -1 });
  }
  TIDEPOOLS.forEach((p, i) => spots.push({ x: p.x, y: p.z, zone: 'tidepool', pool: i }));
  return { w: PENINSULA_W, h: PENINSULA_H, isWater: penWater, landDist, spots, zoneAt: penZone, tidepools: true };
})();
/** Pass 5: the Abyssal Grotto's deep pool. Every shadow in it is an 'abyss' species. */
const GROT: Arena = (() => {
  const landDist = landDistance(GROTTO_W, GROTTO_H, isGrottoWater);
  const spots: Spot[] = [];
  for (let y = 0; y < GROTTO_H; y++) for (let x = 0; x < GROTTO_W; x++) if (isGrottoWater(x, y)) spots.push({ x: x + 0.5, y: y + 0.5, zone: 'abyss', pool: -1 });
  return { w: GROTTO_W, h: GROTTO_H, isWater: isGrottoWater, landDist, spots, zoneAt: () => 'abyss', tidepools: false };
})();

let ARENA: Arena = PEN;
const isWaterTile = (tx: number, ty: number): boolean => ARENA.isWater(tx, ty);
const zoneAt = (x: number, y: number): FishZone => ARENA.zoneAt(x, y);
const swimmable = (x: number, y: number): boolean => {
  const tx = Math.floor(x), ty = Math.floor(y);
  return ARENA.isWater(tx, ty) && ARENA.landDist[ty][tx] <= 5.5;
};
/** True where a bobber can land: any water tile, or one of the sand tidepools. */
export function isFishableWater(x: number, y: number): boolean {
  if (isWaterTile(Math.floor(x), Math.floor(y))) return true;
  return ARENA.tidepools && TIDEPOOLS.some((p) => Math.hypot(p.x - x, p.z - y) < p.r * 0.85);
}

const wrapAngle = (a: number): number => { let d = a % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

export function eligibleFish(def: FishDef, env: Pick<SimEnv, 'season' | 'phase' | 'tide' | 'dread'>, zone: FishZone): boolean {
  return def.seasons.includes(env.season) && def.phases.includes(env.phase) && tideIn(def.tides, env.tide) && def.zones.includes(zone) && env.dread >= (def.minDread ?? 0);
}
/** Is the species out at all right now (any zone)? Used for the Field Guide "available now" flag. */
export function fishAvailableNow(def: FishDef, env: Pick<SimEnv, 'season' | 'phase' | 'tide' | 'dread'>): boolean {
  return def.zones.some((z) => eligibleFish(def, env, z));
}

export function newFishingState(): FishingState {
  return {
    active: false, phase: 'casting', startX: 0, startY: 0, bobX: 0, bobY: 0, castT: 0, floatT: 0, shadowId: -1,
    nibblesLeft: 0, nibbleTimer: 0, biteLeft: 0, biteWindow: 0.55, shake: 0, result: null,
  };
}

export class FishSim {
  /** Pass 6: loaded bait multiplies how fast a shadow swims toward the float (1 = none). */
  baitBoost = 1;
  /** Weather + tide: <1 means fish take the bait sooner (fed by update()). */
  private biteMul = 1;
  shadows: FishShadow[] = [];
  readonly fishing: FishingState = newFishingState();
  private events: SimEvent[] = [];
  private nextId = 1;
  private spawnTimer = 0;
  private noticeTimer = 0;
  private eligTimer = 0;
  private scareSound = 0;

  drain(): SimEvent[] { const e = this.events; this.events = []; return e; }
  private emit(kind: SimEventKind, x: number, y: number, extra: Partial<SimEvent> = {}): void { this.events.push({ kind, x, y, ...extra }); }

  /** Switch water maps when the player moves between the surface and the grotto (shadows never carry over). */
  private useArena(env: Pick<SimEnv, 'arena'>): void {
    const want = env.arena === 'grotto' ? GROT : PEN;
    if (want === ARENA) return;
    ARENA = want;
    this.shadows = [];
    if (this.fishing.active) this.cancel();
  }

  /** Dev/verification: populate shadows right away instead of waiting for the spawn timer. */
  prime(env: SimEnv): void {
    this.useArena(env);
    for (let i = 0; i < MAX_SHADOWS * 3 && this.shadows.length < MAX_SHADOWS; i++) this.trySpawn(env, true);
  }

  /** Dev/verification: drop a specific species at a position (used by the ?shadowdemo URL hook). */
  spawnAt(fishId: string, x: number, y: number, heading = 0): FishShadow | null {
    const def = FISH_BY_ID[fishId];
    if (!def) return null;
    const sh: FishShadow = {
      id: this.nextId++, fishId, size: def.shadow, shape: def.shape, x, y, heading, targetHeading: heading,
      speed: SIZE_SPEED[def.shadow], len: SIZE_LEN[def.shadow] * (LEN_BOOST[fishId] ?? 1), zone: zoneAt(x, y), pool: -1,
      mode: 'idle', timer: 99, wx: x, wy: y, alpha: 1, seed: Math.random() * 10, dead: false,
    };
    this.shadows.push(sh);
    return sh;
  }

  get engaged(): FishShadow | undefined { return this.shadows.find((s) => s.id === this.fishing.shadowId); }

  /** Start a cast along `aim` (tile-space angle). Returns false when there is no water in reach. */
  cast(env: SimEnv, aim: number): boolean {
    if (!env.arena) return false;
    this.useArena(env);
    const f = this.fishing;
    let landing: [number, number] | null = null;
    for (const d of [3.7, 3.3, 2.9, 2.5, 2.1, 1.7]) {
      const lx = env.px + Math.cos(aim) * d, ly = env.py + Math.sin(aim) * d;
      if (isFishableWater(lx, ly)) { landing = [lx, ly]; break; }
    }
    if (!landing) return false;
    Object.assign(f, newFishingState(), {
      active: true, phase: 'casting', startX: env.px, startY: env.py, bobX: landing[0], bobY: landing[1],
      biteWindow: ROD_STATS[env.rodTier].window,
    });
    this.emit('cast', env.px, env.py);
    return true;
  }

  /** Reel in without penalty. */
  cancel(): void {
    const f = this.fishing;
    if (!f.active) return;
    const s = this.engaged;
    if (s && !s.dead && s.mode !== 'flee') s.mode = 'patrol';
    f.active = false;
    f.result = null;
    f.shadowId = -1;
  }

  /** Player pressed ACT / Space / click while fishing. */
  act(env: SimEnv): 'ignored' | 'hook' | 'tooSoon' | 'retrieve' | 'dismiss' {
    const f = this.fishing;
    if (!f.active) return 'ignored';
    if (f.phase === 'casting') return 'ignored';
    if (f.phase === 'result') {
      if ((f.result?.t ?? 0) < 0.9) return 'ignored';
      this.finish();
      return 'dismiss';
    }
    if (f.phase === 'bite') {
      this.hook();
      return 'hook';
    }
    // floating / nibbling: pulling now (with a fish interested) spooks it, and its neighbours
    const s = this.engaged;
    if (s && !s.dead) {
      this.scare(s, f.bobX, f.bobY, true);
      this.emit('tooSoon', f.bobX, f.bobY);
      f.active = false;
      f.shadowId = -1;
      return 'tooSoon';
    }
    this.emit('retrieve', f.bobX, f.bobY);
    f.active = false;
    f.shadowId = -1;
    void env;
    return 'retrieve';
  }

  private finish(): void {
    const f = this.fishing;
    f.active = false;
    f.result = null;
    f.shadowId = -1;
  }

  private hook(): void {
    const f = this.fishing;
    const s = this.engaged;
    const def = s ? FISH_BY_ID[s.fishId] : undefined;
    if (!s || !def) { f.active = false; return; }
    const t = Math.min(1, (Math.random() + Math.random()) / 2 + (Math.random() < 0.08 ? 0.3 : 0));
    const cm = Math.round((def.cm[0] + (def.cm[1] - def.cm[0]) * t) * 10) / 10;
    const kg = Math.round((def.kg[0] + (def.kg[1] - def.kg[0]) * t) * 100) / 100;
    const result: CatchResult = { fishId: def.id, cm, kg, isNew: false, isRecord: false, quip: def.quip, t: 0 };
    s.dead = true;
    f.phase = 'result';
    f.result = result;
    f.shadowId = -1;
    this.emit('catch', f.bobX, f.bobY, { fishId: def.id, result });
  }

  private scare(s: FishShadow, fromX: number, fromY: number, neighbours = false): void {
    s.mode = 'flee';
    s.timer = rnd(1.0, 1.7);
    s.targetHeading = Math.atan2(s.y - fromY, s.x - fromX) + rnd(-0.5, 0.5);
    this.emit('scare', s.x, s.y);
    if (!neighbours) return;
    for (const o of this.shadows) {
      if (o === s || o.dead || o.mode === 'flee') continue;
      if (Math.hypot(o.x - s.x, o.y - s.y) < 3.4) { o.mode = 'flee'; o.timer = rnd(0.9, 1.5); o.targetHeading = Math.atan2(o.y - fromY, o.x - fromX) + rnd(-0.6, 0.6); }
    }
  }

  // ---------------------------------------------------------------- spawning
  private pickSpecies(env: SimEnv, zone: FishZone): FishDef | null {
    const horrors = this.shadows.filter((s) => FISH_BY_ID[s.fishId]?.horror).length;
    const anomalies = this.shadows.filter((s) => s.size === 'anomaly').length;
    const pool = FISH_DEFS.filter((d) => eligibleFish(d, env, zone) && !(d.shadow === 'anomaly' && anomalies >= 1) && !(d.horror && horrors >= 3));
    if (!pool.length) return null;
    // high Dread and the Witching Hour pull the horrors up the list
    const w = (d: FishDef): number => d.weight * (d.horror ? 1 + env.dread / 55 : 1) * fishWeatherWeight(d, env.weather, zone, env.tide);
    const total = pool.reduce((a, d) => a + w(d), 0);
    let r = Math.random() * total;
    for (const d of pool) { r -= w(d); if (r <= 0) return d; }
    return pool[0];
  }

  private trySpawn(env: SimEnv, anywhere = false): boolean {
    const near = ARENA.spots.filter((sp) => {
      const d = Math.hypot(sp.x - env.px, sp.y - env.py);
      return anywhere ? d < SPAWN_MAX : d > SPAWN_MIN && d < SPAWN_MAX;
    });
    if (!near.length) return false;
    for (let attempt = 0; attempt < 8; attempt++) {
      const sp = near[Math.floor(Math.random() * near.length)];
      const x = sp.x + (sp.pool >= 0 ? rnd(-0.3, 0.3) : rnd(-0.4, 0.4));
      const y = sp.y + (sp.pool >= 0 ? rnd(-0.3, 0.3) : rnd(-0.4, 0.4));
      if (sp.pool < 0 && !swimmable(x, y)) continue;
      if (this.shadows.some((o) => Math.hypot(o.x - x, o.y - y) < 1.4)) continue;
      const def = this.pickSpecies(env, sp.zone);
      if (!def) continue;
      if (sp.pool >= 0 && (def.shadow !== 'tiny' && def.shadow !== 'small')) continue;
      const len = SIZE_LEN[def.shadow] * (LEN_BOOST[def.id] ?? 1);
      this.shadows.push({
        id: this.nextId++, fishId: def.id, size: def.shadow, shape: def.shape, x, y,
        heading: rnd(-Math.PI, Math.PI), targetHeading: rnd(-Math.PI, Math.PI), speed: SIZE_SPEED[def.shadow], len,
        zone: sp.zone, pool: sp.pool, mode: 'idle', timer: rnd(0.5, 2.5), wx: x, wy: y, alpha: anywhere ? 1 : 0, seed: Math.random() * 10, dead: false,
      });
      return true;
    }
    return false;
  }

  private pickWaypoint(s: FishShadow): void {
    if (s.pool >= 0) {
      const p = TIDEPOOLS[s.pool];
      const a = rnd(0, Math.PI * 2), r = rnd(0.1, p.r * 0.55);
      s.wx = p.x + Math.cos(a) * r; s.wy = p.z + Math.sin(a) * r;
      return;
    }
    for (let i = 0; i < 10; i++) {
      const a = rnd(0, Math.PI * 2), r = rnd(1.2, 4.0);
      const x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r;
      if (swimmable(x, y)) { s.wx = x; s.wy = y; return; }
    }
    s.wx = s.x; s.wy = s.y;
  }

  // ---------------------------------------------------------------- per-frame
  update(dt: number, env: SimEnv): void {
    this.biteMul = biteWaitMul(env.weather, env.tide);
    const f = this.fishing;
    f.shake = Math.max(0, f.shake - dt * 2.8);
    this.scareSound = Math.max(0, this.scareSound - dt);
    if (!env.arena) { this.shadows = []; if (f.active) this.cancel(); return; }
    this.useArena(env);

    // spawn / despawn
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = rnd(0.35, 0.9);
      if (this.shadows.filter((s) => !s.dead && s.mode !== 'leave').length < MAX_SHADOWS) this.trySpawn(env);
    }
    // species that are out of season / out of phase swim away (never one the line is engaged with)
    this.eligTimer -= dt;
    if (this.eligTimer <= 0) {
      this.eligTimer = 2.5;
      for (const s of this.shadows) {
        const def = FISH_BY_ID[s.fishId];
        if (def && s.mode !== 'leave' && s.id !== f.shadowId && !eligibleFish(def, env, s.zone)) { s.mode = 'leave'; s.targetHeading = Math.atan2(s.y - env.py, s.x - env.px); }
      }
    }

    // bobber floating: shadows notice it
    if (f.active && f.phase === 'casting') {
      f.castT = Math.min(1, f.castT + dt / 0.55);
      if (f.castT >= 1) {
        f.phase = 'floating';
        f.floatT = 0;
        this.noticeTimer = 0.2;
        this.emit('land', f.bobX, f.bobY);
      }
    } else if (f.active && f.phase === 'floating') {
      f.floatT += dt;
      this.noticeTimer -= dt;
      if (this.noticeTimer <= 0) { this.noticeTimer = 0.4; this.notice(env); }
      if (f.floatT > 13) {
        this.emit('nothing', f.bobX, f.bobY);
        f.active = false;
      }
    }

    const player = { x: env.px, y: env.py };
    for (const s of this.shadows) {
      s.alpha = Math.min(s.mode === 'leave' ? 0.0 : 1, s.alpha + dt * (s.mode === 'leave' ? -0.6 : 0.8));
      if (s.mode === 'leave') s.alpha = Math.max(0, s.alpha);
      const dPlayer = Math.hypot(s.x - player.x, s.y - player.y);
      if (dPlayer > DESPAWN) s.dead = true;
      if (s.mode === 'leave' && s.alpha <= 0.02) s.dead = true;

      // players spook fish: sprinting from far, walking nearby
      if (env.moving && (s.mode === 'idle' || s.mode === 'patrol') && !f.active) {
        const r = env.sprint ? 4.8 : 2.2;
        if (dPlayer < r) {
          this.scare(s, player.x, player.y);
          if (this.scareSound <= 0) { this.scareSound = 1.4; }
        }
      }

      switch (s.mode) {
        case 'idle':
          s.timer -= dt;
          this.swim(s, dt, 0.18);
          if (s.timer <= 0) { this.pickWaypoint(s); s.mode = 'patrol'; s.timer = rnd(3, 6); }
          break;
        case 'patrol': {
          s.timer -= dt;
          s.targetHeading = Math.atan2(s.wy - s.y, s.wx - s.x);
          this.swim(s, dt, 1);
          if (Math.hypot(s.wx - s.x, s.wy - s.y) < 0.45 || s.timer <= 0) { s.mode = 'idle'; s.timer = rnd(0.8, 3); if (Math.random() < 0.4) s.targetHeading = rnd(-Math.PI, Math.PI); }
          break;
        }
        case 'flee':
          s.timer -= dt;
          this.swim(s, dt, 4.2);
          if (s.timer <= 0) { s.mode = 'patrol'; s.timer = rnd(2, 4); this.pickWaypoint(s); }
          break;
        case 'leave':
          this.swim(s, dt, 1.6);
          break;
        case 'approach': {
          if (!f.active || f.shadowId !== s.id) { s.mode = 'patrol'; break; }
          s.targetHeading = Math.atan2(f.bobY - s.y, f.bobX - s.x);
          this.swim(s, dt, (1.5 * this.baitBoost) / this.biteMul, true);
          if (Math.hypot(f.bobX - s.x, f.bobY - s.y) < 0.4) {
            s.mode = 'nibble';
            f.phase = 'nibbling';
            f.nibblesLeft = 1 + Math.floor(Math.random() * 4);
            f.nibbleTimer = rnd(0.55, 0.9) * this.biteMul;
          }
          break;
        }
        case 'nibble':
        case 'bite':
          s.x += (f.bobX - s.x) * Math.min(1, dt * 2.2);
          s.y += (f.bobY - s.y) * Math.min(1, dt * 2.2);
          s.targetHeading += dt * 0.9;
          s.heading += wrapAngle(s.targetHeading - s.heading) * Math.min(1, dt * 3);
          break;
      }
    }

    // nibble / bite state machine
    if (f.active && f.phase === 'nibbling') {
      f.nibbleTimer -= dt;
      if (f.nibbleTimer <= 0) {
        if (f.nibblesLeft > 0) {
          f.nibblesLeft--;
          this.emit('nibble', f.bobX, f.bobY);
          f.nibbleTimer = (f.nibblesLeft > 0 ? rnd(0.55, 1.4) : rnd(0.55, 1.1)) * this.biteMul;
        } else {
          f.phase = 'bite';
          f.biteLeft = f.biteWindow;
          f.shake = 1;
          const s = this.engaged;
          if (s) s.mode = 'bite';
          this.emit('bite', f.bobX, f.bobY);
        }
      }
    } else if (f.active && f.phase === 'bite') {
      f.biteLeft -= dt;
      if (f.biteLeft <= 0) {
        const s = this.engaged;
        if (s) this.scare(s, f.bobX, f.bobY);
        this.emit('miss', f.bobX, f.bobY);
        f.active = false;
        f.shadowId = -1;
      }
    } else if (f.active && f.phase === 'result' && f.result) {
      f.result.t += dt;
      if (f.result.t > 4.2) this.finish();
    }
    // the engaged fish vanished (despawned): the line just floats again
    if (f.active && (f.phase === 'nibbling' || f.phase === 'bite') && !this.engaged) { f.phase = 'floating'; f.shadowId = -1; }

    this.shadows = this.shadows.filter((s) => !s.dead);
  }

  private swim(s: FishShadow, dt: number, speedMul: number, ignoreBounds = false): void {
    s.heading += Math.max(-2.6 * dt, Math.min(2.6 * dt, wrapAngle(s.targetHeading - s.heading)));
    const v = s.speed * speedMul;
    const nx = s.x + Math.cos(s.heading) * v * dt;
    const ny = s.y + Math.sin(s.heading) * v * dt;
    if (s.pool >= 0) {
      const p = TIDEPOOLS[s.pool];
      if (Math.hypot(nx - p.x, ny - p.z) < p.r * 0.72) { s.x = nx; s.y = ny; } else s.targetHeading = Math.atan2(p.z - s.y, p.x - s.x);
      return;
    }
    if (swimmable(nx, ny) || (ignoreBounds && isFishableWater(nx, ny))) { s.x = nx; s.y = ny; }
    else if (s.mode !== 'leave') { s.targetHeading = s.heading + (Math.random() < 0.5 ? 1 : -1) * rnd(1.4, 2.6); if (s.mode === 'patrol') s.timer = 0; }
    else { s.x = nx; s.y = ny; } // leaving fish may drift out of bounds; they fade first
  }

  /** Does any shadow see the bobber? The nearest one that is willing turns and approaches. */
  private notice(env: SimEnv): void {
    const f = this.fishing;
    if (f.shadowId >= 0) return;
    const R = ROD_STATS[env.rodTier].lure;
    let best: FishShadow | null = null, bd = Infinity;
    for (const s of this.shadows) {
      if (s.dead || (s.mode !== 'idle' && s.mode !== 'patrol')) continue;
      const def = FISH_BY_ID[s.fishId];
      if (!def || def.rodMin > env.rodTier) continue;
      const dx = f.bobX - s.x, dy = f.bobY - s.y;
      const d = Math.hypot(dx, dy);
      if (d > R) continue;
      const inCone = Math.abs(wrapAngle(Math.atan2(dy, dx) - s.heading)) < 1.25; // ~72 degrees either side of its nose
      if (!inCone && d > 1.5) continue;
      const interest = def.horror || def.shadow === 'huge' || def.shadow === 'anomaly' ? 0.45 : 0.7;
      if (Math.random() > interest) continue;
      if (d < bd) { bd = d; best = s; }
    }
    if (best) {
      best.mode = 'approach';
      f.shadowId = best.id;
    }
  }
}
