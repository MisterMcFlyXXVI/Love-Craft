import * as THREE from 'three';
import { CULT_SITES, GROVES, GROVE_OFFS, NODES, SCENERY } from '../data/worldMap';
import { PENINSULA_GRID, PENINSULA_H, PENINSULA_W, tileHeight } from '../state/gameState';
import { applyGcShader } from './gcShader';
import { Kit } from './proceduralModels';

/**
 * Visual Pass 2 "living island": butterflies, moths, fireflies, drifting spores and little tentacle-wisps.
 *
 * Every kind is a fixed pool drawn with ONE instanced mesh (or one Points cloud), so the whole layer is ~8 draw calls
 * whatever happens. Each agent is tied to an anchor (a flower bed, a tree, a lantern, a stretch of shore, a sigil stone)
 * near the player and roams a small, bounded loop around it; when the player walks away, the agent fades out and is
 * re-seeded at an anchor near them. How many of each kind are awake is a pure function of time of day, season,
 * weather and Dread, so the island changes mood without any save data.
 */

type Kind = 'fly' | 'moth' | 'firefly' | 'spore' | 'wisp';
interface Anchor { x: number; z: number; y: number; r: number }
interface Agent { a: Anchor | null; ph: number; sp: number; vis: number; x: number; y: number; z: number; hd: number }

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const isWaterT = (t: string | undefined): boolean => t === 'shallow_water' || t === 'deep_water' || t === 'channel';
const hash = (n: number): number => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Anchor lists, built once from static world data (deterministic). */
function buildAnchors(): Record<Kind, Anchor[]> {
  const flowers: Anchor[] = [], spores: Anchor[] = [], lamps: Anchor[] = [], trees: Anchor[] = [], shore: Anchor[] = [], sea: Anchor[] = [], dread: Anchor[] = [];
  for (const s of SCENERY) {
    const y = tileHeight(Math.floor(s.x), Math.floor(s.z));
    if (s.kind === 'flower') flowers.push({ x: s.x, z: s.z, y, r: 0.9 });
    else if (s.kind === 'spore') { spores.push({ x: s.x, z: s.z, y, r: 0.7 }); flowers.push({ x: s.x, z: s.z, y, r: 0.8 }); }
    else if (s.kind === 'lamp') lamps.push({ x: s.x, z: s.z, y: y + 0.9, r: 0.38 });
    else if (s.kind === 'reed') shore.push({ x: s.x, z: s.z, y, r: 1.1 });
  }
  for (const n of NODES) if (n.kind === 'tree') trees.push({ x: n.tx + 0.5, z: n.ty + 0.5, y: tileHeight(n.tx, n.ty), r: 1.1 });
  for (const g of GROVES) for (const [ox, oz] of GROVE_OFFS) {
    const tx = g.x + ox, tz = g.y + oz, y = tileHeight(tx, tz);
    trees.push({ x: tx + 0.5, z: tz + 0.5, y, r: 1.2 });
    if (g.sp === 'lantern_spore') spores.push({ x: tx + 0.5, z: tz + 0.5, y: y + 0.4, r: 1.1 });
  }
  for (const c of CULT_SITES) {
    const y = tileHeight(c.tx, c.ty);
    dread.push({ x: c.tx + 0.5, z: c.ty + 0.5, y, r: 1.2 });
    if (c.kind === 'ritual_lantern') lamps.push({ x: c.tx + 0.84, z: c.ty + 0.52, y: y + 1.05, r: 0.32 });
  }
  // shoreline: land tiles beside fresh or tidal water (every 3rd one, so the list stays small)
  let k = 0;
  for (let z = 1; z < PENINSULA_H - 1; z++) for (let x = 1; x < PENINSULA_W - 1; x++) {
    const t = PENINSULA_GRID[z][x];
    if (isWaterT(t) || t === 'cliff') continue;
    let wn: [number, number] | null = null;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (isWaterT(PENINSULA_GRID[z + dz][x + dx])) wn = [dx, dz];
    if (!wn || (k++ % 3)) continue;
    const y = tileHeight(x, z);
    shore.push({ x: x + 0.5, z: z + 0.5, y, r: 1.0 });
    if (PENINSULA_GRID[z + wn[1]][x + wn[0]] !== 'channel') sea.push({ x: x + 0.5 + wn[0] * 0.9, z: z + 0.5 + wn[1] * 0.9, y: 0, r: 0.8 });
  }
  return {
    fly: [...flowers, ...flowers, ...trees],          // flower beds count double: butterflies love them
    moth: lamps,
    firefly: [...trees, ...shore],
    spore: [...spores, ...spores, ...trees.filter((_, i) => i % 3 === 0)],
    wisp: [...sea, ...dread, ...dread],
  };
}

const POOL: Record<Kind, number> = { fly: 16, moth: 12, firefly: 36, spore: 28, wisp: 12 };
// day palette of butterfly wings (cheerful), moth wings (dusty) - one per agent, set once
const FLY_COL = ['#f2c14a', '#f08aa6', '#8ec8f2', '#f4f0e6', '#f29a4a', '#c8a2f0', '#9be08a'];
const MOTH_COL = ['#d8cdb0', '#bfb59a', '#e6dcc8', '#a89c86', '#cfe0c0'];

function wingGeo(len: number, wid: number): THREE.BufferGeometry {
  // a rounded wing fan from the hinge (origin) out along +x, lying in the xz plane; forewing + hindwing lobes
  // vertex shade multiplies the per-instance wing colour: a darker root, bright panels, dark-tipped forewing
  const pts: number[] = [], col: number[] = [];
  const out: Array<[number, number, number]> = [[0.15, -0.55, 0.8], [0.55, -0.95, 0.5], [0.95, -0.7, 0.42], [1.0, -0.15, 1], [0.8, 0.2, 0.9], [0.85, 0.55, 1], [0.5, 0.75, 0.75], [0.15, 0.45, 0.85]];
  for (let i = 0; i < out.length - 1; i++) {
    pts.push(0, 0, 0, out[i + 1][0] * len, 0, out[i + 1][1] * wid, out[i][0] * len, 0, out[i][1] * wid);
    col.push(0.55, 0.55, 0.55, out[i + 1][2], out[i + 1][2], out[i + 1][2], out[i][2], out[i][2], out[i][2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export interface LifeEnv {
  t: number; dt: number; px: number; pz: number;
  /** 0 noon .. 1 deep night (World3D's lantern factor). */
  night: number;
  season: 'spring' | 'summer' | 'autumn' | 'winter';
  rain: number; grey: number; wind: number; dread: number;
  visible: boolean;
}

export class AmbientLife {
  readonly group = new THREE.Group();
  private anchors = buildAnchors();
  private agents: Record<Kind, Agent[]>;
  private wingL: THREE.InstancedMesh;
  private wingR: THREE.InstancedMesh;
  private body: THREE.InstancedMesh;
  private wisps: THREE.InstancedMesh;
  private lights: THREE.Points;
  private lpos: Float32Array;
  private lcol: Float32Array;
  private dust: THREE.Points;
  private dpos: Float32Array;
  private dcol: Float32Array;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  private q3 = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  private c2 = new THREE.Color();
  private cHigh = new THREE.Color('#c8ff7a');
  private cViolet = new THREE.Color('#c77af2');
  /** Debug snapshot (read by the verify tooling through window.__GC_LIFE__). */
  stats: { want: Record<string, number>; live: Record<string, number> } = { want: {}, live: {} };

  constructor() {
    this.group.name = 'ambient-life';
    const mk = (k: Kind): Agent[] => Array.from({ length: POOL[k] }, (_, i) => ({ a: null, ph: hash(i * 7.3 + k.length) * 100, sp: 0.75 + hash(i * 3.1 + k.length * 2) * 0.5, vis: 0, x: 0, y: -9, z: 0, hd: 0 }));
    this.agents = { fly: mk('fly'), moth: mk('moth'), firefly: mk('firefly'), spore: mk('spore'), wisp: mk('wisp') };

    // butterflies + moths share one wing pool: [0, fly) are butterflies, [fly, fly+moth) moths
    const nW = POOL.fly + POOL.moth;
    const wingMat = applyGcShader(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true }));
    const wg = wingGeo(0.14, 0.11);
    this.wingL = new THREE.InstancedMesh(wg, wingMat, nW);
    this.wingR = new THREE.InstancedMesh(wg, wingMat, nW);
    const bk = new Kit(false); bk.cyl(0.018, 0.12, [0, 0, 0], '#3a2a2a', 4, 0.012, [Math.PI / 2, 0, 0]);
    const bodyMesh = bk.build();
    this.body = new THREE.InstancedMesh(bodyMesh.geometry, bodyMesh.material as THREE.Material, nW);
    for (let i = 0; i < nW; i++) {
      const col = i < POOL.fly ? FLY_COL[i % FLY_COL.length] : MOTH_COL[i % MOTH_COL.length];
      this.wingL.setColorAt(i, this.c.set(col)); this.wingR.setColorAt(i, this.c.set(col).multiplyScalar(0.92));
    }

    // tentacle-wisps: a little curled violet arm with a pale tip, glowing faintly (unlit, like the grotto glow)
    const tk = new Kit(false);
    tk.tube([[0, 0, 0, 0.05], [0.05, 0.14, 0.02, 0.038], [0.0, 0.27, 0.05, 0.026], [-0.08, 0.33, 0.03, 0.016], [-0.11, 0.28, 0.0, 0.008]], '#9a6ad0', 5);
    tk.blob(0.03, [-0.1, 0.29, 0.0], '#f0d6f4', [1, 1, 1], 0);
    const tm = tk.build();
    this.wisps = new THREE.InstancedMesh(tm.geometry, applyGcShader(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9 })), POOL.wisp);

    for (const im of [this.wingL, this.wingR, this.body, this.wisps]) { im.frustumCulled = false; im.count = 0; this.group.add(im); }

    // fireflies (additive) and spores (soft) as point clouds: crisp square points, like the water glints
    const pts = (n: number, add: boolean, size: number): [THREE.Points, Float32Array, Float32Array] => {
      const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = applyGcShader(new THREE.PointsMaterial({ size, vertexColors: true, transparent: true, opacity: add ? 1 : 0.85, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true }));
      const p = new THREE.Points(g, mat); p.frustumCulled = false; p.renderOrder = 6; this.group.add(p);
      return [p, pos, col];
    };
    [this.lights, this.lpos, this.lcol] = pts(POOL.firefly, true, 0.34);
    [this.dust, this.dpos, this.dcol] = pts(POOL.spore, false, 0.09);
  }

  /** How many of each kind are awake now (0..pool). */
  private want(env: LifeEnv): Record<Kind, number> {
    const n = env.night, d = env.dread;
    const day = THREE.MathUtils.clamp((0.62 - n) / 0.3, 0, 1);                  // 1 by day, 0 from dusk
    const dusk = THREE.MathUtils.clamp((n - 0.35) / 0.3, 0, 1);
    const fair = THREE.MathUtils.clamp(1 - env.rain * 1.25 - env.grey * 0.5 - Math.max(0, env.wind - 0.6), 0, 1);
    const seasonFly = { spring: 1, summer: 1, autumn: 0.55, winter: 0 }[env.season];
    const seasonGlow = { spring: 0.7, summer: 1, autumn: 0.6, winter: 0.12 }[env.season];
    return {
      fly: POOL.fly * day * seasonFly * fair * (1 - d * 0.75),
      moth: POOL.moth * Math.max(dusk, d * 0.5) * (1 - env.rain * 0.8),
      firefly: POOL.firefly * dusk * seasonGlow * (0.25 + 0.75 * fair),
      spore: POOL.spore * (0.3 + dusk * 0.45 + d * 0.25) * (env.season === 'winter' ? 0.4 : 1),
      wisp: POOL.wisp * THREE.MathUtils.clamp(dusk * 0.35 + (d - 0.15) * 1.15, 0, 1),
    };
  }

  private reseat(k: Kind, ag: Agent, list: Anchor[], px: number, pz: number, i: number, t: number): void {
    // anchors inside the camera's view (ahead of the player rather than behind), picked by a stable hash
    const near = list.filter((a) => Math.abs(a.x - px) < 5.5 && a.z - pz < 5 && a.z - pz > -9);
    const h = hash(i * 13.7 + Math.floor(t * 0.37) * 0.71 + k.length);
    if (near.length && (k !== 'fly' || h < 0.7)) { ag.a = near[Math.floor(h * near.length) % near.length]; }
    else if (k === 'fly' || k === 'firefly') {
      // open meadow fallback: any grass tile near the player, so the island is alive away from flower beds too
      ag.a = null;
      for (let n = 0; n < 8; n++) {
        const tx = Math.floor(px + (hash(i * 3.1 + n * 7.7 + t) * 2 - 1) * 5), tz = Math.floor(pz + hash(i * 5.3 + n * 2.9 + t) * 14 - 9.5);
        if (PENINSULA_GRID[tz]?.[tx] === 'grass') { ag.a = { x: tx + 0.5, z: tz + 0.5, y: tileHeight(tx, tz), r: 1.3 }; break; }
      }
    } else ag.a = null;
    ag.vis = 0; ag.y = -9;
  }

  update(env: LifeEnv): void {
    this.group.visible = env.visible;
    if (!env.visible) return;
    const { t, dt, px, pz } = env;
    const want = this.want(env);
    this.stats = { want, live: {} as Record<string, number> };
    const fade = 1 - Math.exp(-dt * 1.6);

    // drive one kind: seat/fade agents, then call `pose` for every visible one
    const drive = (k: Kind, pose: (ag: Agent, i: number, w: number) => void): void => {
      const list = this.anchors[k];
      this.agents[k].forEach((ag, i) => {
        const on = i < want[k];
        const far = !ag.a || Math.abs(ag.a.x - px) > 11 || Math.abs(ag.a.z - pz) > 13;
        if (on && far && ag.vis < 0.05) this.reseat(k, ag, list, px, pz, i, t);
        const target = on && ag.a && !(Math.abs(ag.a.x - px) > 11 || Math.abs(ag.a.z - pz) > 13) ? 1 : 0;
        ag.vis += (target - ag.vis) * fade;
        if (ag.a && ag.vis > 0.02) { pose(ag, i, ag.vis); this.stats.live[k] = (this.stats.live[k] ?? 0) + 1; }
      });
    };

    // ---- butterflies & moths (wings flap about the body's long axis)
    let wi = 0;
    const wing = (ag: Agent, w: number, open: number, scale: number): void => {
      const s = w * scale;
      this.e.set(0, ag.hd, 0, 'YXZ');
      this.q.setFromEuler(this.e);
      for (const side of [1, -1]) {
        // each wing hinges about the body's long axis (local z); the right one is the left one mirrored in x
        this.q2.setFromAxisAngle(Z_AXIS, side * open);
        this.m.compose(this.v.set(ag.x, ag.y, ag.z), this.q3.copy(this.q).multiply(this.q2), this.s.set(side * s, s, s));
        (side > 0 ? this.wingL : this.wingR).setMatrixAt(wi, this.m);
      }
      this.m.compose(this.v.set(ag.x, ag.y, ag.z), this.q, this.s.set(s, s, s));
      this.body.setMatrixAt(wi, this.m);
      wi++;
    };
    const avoid = (ag: Agent): void => {
      const dx = ag.x - px, dz = ag.z - pz, d = Math.hypot(dx, dz);
      if (d < 1.15) { const k = (1.15 - d) / 1.15; ag.x += (dx / (d || 1)) * k * 0.7; ag.z += (dz / (d || 1)) * k * 0.7; ag.y += k * 0.45; }
    };
    drive('fly', (ag, i, w) => {
      const a = ag.a!, tt = t * ag.sp + ag.ph;
      // most of the time a lazy figure-eight around the bed; now and then it settles on a bloom and fans its wings
      const rest = Math.sin(tt * 0.21) > 0.82;
      const r = a.r * (rest ? 0.25 : 1);
      const nx = a.x + Math.sin(tt * 0.9) * r, nz = a.z + Math.sin(tt * 0.45 + 1.3) * r * 0.8;
      const ny = a.y + (rest ? 0.3 : 0.42 + Math.sin(tt * 1.3) * 0.16 + Math.abs(Math.sin(tt * 7.0)) * 0.05);
      const k = 1 - Math.exp(-dt * (rest ? 2 : 5));
      const ox = ag.x, oz = ag.z;
      if (ag.y < -5) { ag.x = nx; ag.z = nz; ag.y = ny; } else { ag.x += (nx - ag.x) * k; ag.z += (nz - ag.z) * k; ag.y += (ny - ag.y) * k; }
      avoid(ag);
      if (Math.hypot(ag.x - ox, ag.z - oz) > 1e-4) ag.hd = Math.atan2(ag.x - ox, ag.z - oz);
      const flap = rest ? 0.2 + 0.5 * (0.5 + 0.5 * Math.sin(tt * 1.6)) : 0.12 + 0.85 * Math.abs(Math.sin(tt * 16 + i));
      wing(ag, w, flap, 2.4 + env.dread * 0.3);
    });
    drive('moth', (ag, i, w) => {
      const a = ag.a!, tt = t * ag.sp * 1.4 + ag.ph;
      // erratic orbits of a lamp: radius and height jitter, never quite settling
      const r = a.r * (0.7 + 0.5 * Math.sin(tt * 2.3));
      const ox = ag.x, oz = ag.z;
      ag.x = a.x + Math.cos(tt * 1.7) * r; ag.z = a.z + Math.sin(tt * 1.7) * r;
      ag.y = a.y + Math.sin(tt * 3.1) * 0.16 + Math.sin(tt * 7.3) * 0.04;
      ag.hd = Math.atan2(ag.x - ox, ag.z - oz);
      wing(ag, w, 0.2 + 0.8 * Math.abs(Math.sin(tt * 19 + i)), 2.2);
    });
    for (const im of [this.wingL, this.wingR, this.body]) { im.count = wi; im.instanceMatrix.needsUpdate = true; }
    // instance slots are packed (only live agents get one), so re-tint the live slots each frame (cheap: <= 28 writes).
    // Pass A: at rising Dread the wings keep their hue and glow toward chartreuse/violet instead of going grey.
    {
      const dzT = env.dread;
      const high = this.cHigh, violet = this.cViolet;
      let j = 0;
      this.agents.fly.forEach((ag, i) => {
        if (ag.a && ag.vis > 0.02) {
          this.c.set(FLY_COL[i % FLY_COL.length]).lerp(dzT > 0.4 ? violet : high, dzT * 0.35);
          this.wingL.setColorAt(j, this.c); this.wingR.setColorAt(j, this.c2.copy(this.c).multiplyScalar(0.9)); j++;
        }
      });
      this.agents.moth.forEach((ag, i) => {
        if (ag.a && ag.vis > 0.02) {
          this.c.set(MOTH_COL[i % MOTH_COL.length]).lerp(high, dzT * 0.55);
          this.wingL.setColorAt(j, this.c); this.wingR.setColorAt(j, this.c2.copy(this.c).multiplyScalar(0.9)); j++;
        }
      });
      for (const im of [this.wingL, this.wingR]) if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }

    // ---- fireflies: slow drifting loops, each blinking on its own beat; Dread sours them toward a sickly green
    const dz = env.dread;
    let fi = 0;
    this.lpos.fill(0); this.lcol.fill(0);
    drive('firefly', (ag, _i, w) => {
      const a = ag.a!, tt = t * ag.sp * 0.5 + ag.ph;
      this.lpos[fi * 3] = a.x + Math.sin(tt * 0.7) * a.r * 1.3;
      this.lpos[fi * 3 + 1] = a.y + 0.45 + Math.sin(tt * 1.1) * 0.3 + 0.25 * (0.5 + 0.5 * Math.sin(tt * 0.31));
      this.lpos[fi * 3 + 2] = a.z + Math.cos(tt * 0.53) * a.r * 1.3;
      const blink = (0.22 + 0.78 * Math.max(0, Math.sin(t * (1.4 + ag.sp) + ag.ph)) ** 2) * w;
      this.c.setRGB(1.0 - dz * 0.35, 0.95, 0.45 - dz * 0.25);
      this.lcol[fi * 3] = this.c.r * blink; this.lcol[fi * 3 + 1] = this.c.g * blink; this.lcol[fi * 3 + 2] = this.c.b * blink;
      fi++;
    });
    (this.lights.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.lights.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    this.lights.geometry.setDrawRange(0, fi);

    // ---- spores: pale motes rising slowly from spore beds and groves, drifting downwind, then fading at the top
    let si = 0;
    drive('spore', (ag, _i, w) => {
      const a = ag.a!, life = ((t * 0.09 * ag.sp + ag.ph) % 1 + 1) % 1;
      this.dpos[si * 3] = a.x + Math.sin(ag.ph * 3.7) * a.r * 0.8 + life * env.wind * 1.4 + Math.sin(t * 0.8 + ag.ph) * 0.12;
      this.dpos[si * 3 + 1] = a.y + 0.15 + life * 1.6;
      this.dpos[si * 3 + 2] = a.z + Math.cos(ag.ph * 2.9) * a.r * 0.8 + life * env.wind * 0.9;
      const f = Math.min(1, life * 5) * Math.min(1, (1 - life) * 3) * w;
      // pale mint by day, faintly luminous at dusk, a bruised lilac at high Dread
      this.c.setRGB(0.86, 0.97, 0.9).lerp(this.c.clone().setRGB(0.85, 0.7, 0.95), dz);
      this.dcol[si * 3] = this.c.r * f; this.dcol[si * 3 + 1] = this.c.g * f; this.dcol[si * 3 + 2] = this.c.b * f;
      si++;
    });
    (this.dust.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.dust.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    this.dust.geometry.setDrawRange(0, si);

    // ---- tentacle-wisps: tiny curling arms that surface from the shallows / sigil stones, sway, then sink again
    let ti = 0;
    drive('wisp', (ag, _i, w) => {
      const a = ag.a!, tt = t * ag.sp * 0.6 + ag.ph;
      const bob = 0.5 + 0.5 * Math.sin(tt * 0.5);                                      // surfaces and sinks on a slow cycle
      const x = a.x + Math.sin(tt * 0.37) * a.r * 0.5, z = a.z + Math.cos(tt * 0.29) * a.r * 0.5;
      const s = w * (0.75 + bob * 0.55) * (1 + env.dread * 0.6);
      this.e.set(Math.sin(tt * 1.3) * 0.35, tt * 0.8, Math.sin(tt * 0.9 + 1) * 0.3, 'YXZ');
      this.m.compose(this.v.set(x, a.y - 0.12 + bob * 0.12, z), this.q.setFromEuler(this.e), this.s.set(s, s, s));
      this.wisps.setMatrixAt(ti++, this.m);
    });
    this.wisps.count = ti;
    this.wisps.instanceMatrix.needsUpdate = true;
  }
}
