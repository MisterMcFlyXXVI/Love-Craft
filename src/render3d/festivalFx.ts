import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyGcShader } from './gcShader';
import { getPoolTex } from './gcMaterial';
import { Kit } from './proceduralModels';
import { PENINSULA_GRID, tileHeight } from '../state/gameState';
import { setSway } from './sway';
import { festivalLanternTint, type LanternKind } from '../data/festival';

/**
 * Pass B: the Drowned Lantern Festival lights.
 *
 *  - Strung paper lanterns on timber poles across the plaza, along the pier and the sanctuary approaches
 *    (dipping catenary wires with amber and crimson lanterns hanging under them).
 *  - Floating tide-lanterns drifting in slow bounded loops on open water near the docks and the strand.
 *  - Warm additive light pools on the ground under the main posts, and a soft glow on the water under each
 *    floating lantern.
 *
 * Everything runs through the rolling-log shader. Lantern paper and glow are unlit `MeshBasicMaterial`s tinted
 * each frame from `festivalLanternTint(kind, dread01)`, so Pass A's Dread hue shift (amber -> copper -> crimson)
 * keeps the festival readable and never washes it out. No new lights are added: a few main posts register
 * festival light sources (`lights`) with World3D's pooled point lights, and their strength follows `presence`.
 */

interface Post { x: number; z: number; h: number; y: number }

const baseY = (x: number, z: number): number => {
  const t = PENINSULA_GRID[Math.floor(z)]?.[Math.floor(x)];
  return t === 'plank' ? 0.12 : tileHeight(Math.floor(x), Math.floor(z));
};

/** Pole positions: plaza (0-5), sanctuary approaches (6-9), dock + path poles (10-17). */
const POST_POS: Array<[number, number, number]> = [
  [12.4, 46.4, 2.6], [17.5, 46.4, 2.6], [21.6, 46.4, 2.6],
  [12.4, 49.6, 2.6], [17.5, 49.6, 2.6], [21.6, 49.6, 2.6],
  [8.4, 52.6, 2.5], [10.6, 52.6, 2.5],
  [23.4, 49.8, 2.5], [25.6, 49.8, 2.5],
  [16.86, 57.6, 2.4], [18.14, 57.6, 2.4],
  [17.12, 60.4, 2.0], [17.88, 60.4, 2.0],
  [17.12, 64.3, 2.4], [17.88, 64.3, 2.4],
  [16.6, 53.4, 2.4], [18.4, 53.4, 2.4],
];

/** Lantern strings: [postA, postB, sag] in tiles. Cross-plaza diagonals use a deeper sag so the wires never meet. */
const SPANS: Array<[number, number, number]> = [
  [0, 1, 0.4], [1, 2, 0.4], [3, 4, 0.4], [4, 5, 0.4],
  [0, 3, 0.42], [2, 5, 0.42], [0, 5, 0.7], [2, 3, 0.55],
  [3, 6, 0.38], [6, 7, 0.32],
  [5, 8, 0.38], [8, 9, 0.32],
  [4, 16, 0.42], [16, 10, 0.4], [16, 17, 0.34], [17, 11, 0.4],
  [10, 12, 0.32], [12, 14, 0.36], [11, 13, 0.32], [13, 15, 0.36], [14, 15, 0.28], [10, 11, 0.3],
];

/** Ground light pools under the main hubs: [x, z, radius, kind]. */
const POOLS: Array<[number, number, number, LanternKind]> = [
  [17.5, 48.0, 2.8, 'amber'], [13.4, 48.0, 1.9, 'crimson'], [20.8, 48.0, 1.9, 'crimson'],
  [9.5, 53.2, 1.9, 'amber'], [24.5, 49.0, 1.9, 'crimson'],
  [17.5, 58.2, 1.7, 'amber'], [17.5, 63.6, 1.7, 'crimson'], [9.9, 48.6, 1.8, 'amber'],
];

/** Festival light sources registered with World3D's pooled point lights (seeds < 100 so placed-prop sync keeps them). */
const LIGHT_SPOTS: Array<[number, number, number, LanternKind]> = [
  [17.5, 48.0, 1.25, 'amber'], [9.5, 53.2, 1.0, 'amber'], [24.5, 49.0, 1.0, 'crimson'], [17.5, 63.0, 1.1, 'amber'],
];

function waterAnchorList(): Array<{ x: number; z: number; shallow: boolean }> {
  const out: Array<{ x: number; z: number; shallow: boolean }> = [];
  const regions: Array<[number, number, number, number]> = [[13, 58, 22, 67], [4, 55, 12, 63], [22, 55, 30, 63]];
  const hash = (x: number, y: number): number => { const v = Math.sin(x * 127.1 + y * 311.7 + 5.3) * 43758.5453; return v - Math.floor(v); };
  const sea = (n: string | undefined): boolean => n === 'shallow_water' || n === 'deep_water' || n === 'plank' || n === 'bridge_gap';
  for (const [x0, y0, x1, y1] of regions) {
    const cand: Array<[number, number, number]> = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const t = PENINSULA_GRID[y]?.[x];
      if (t !== 'shallow_water' && t !== 'deep_water') continue;
      let ok = true;
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (!sea(PENINSULA_GRID[y + dy]?.[x + dx])) { ok = false; break; }
      if (ok) cand.push([x, y, hash(x, y)]);
    }
    cand.sort((a, b) => a[2] - b[2]);
    let taken = 0;
    for (const [x, y] of cand) {
      if (taken >= 7) break;
      if (out.some((o) => Math.hypot(o.x - (x + 0.5), o.z - (y + 0.5)) < 1.5)) continue;
      out.push({ x: x + 0.5, z: y + 0.5, shallow: PENINSULA_GRID[y][x] === 'shallow_water' });
      taken++;
    }
  }
  return out;
}

export class FestivalFx {
  readonly group = new THREE.Group();
  /** Pooled-light sources for the main festival hubs; `i` follows `presence` (see World3D.render). */
  readonly lights: Array<{ x: number; z: number; loc: 'peninsula'; base: number; i: number; seed: number; color?: string; flick?: number }> = [];
  readonly hangingCount: number;
  readonly waterCount: number;
  private presence = 0;
  private matAmber: THREE.MeshBasicMaterial;
  private matCrimson: THREE.MeshBasicMaterial;
  private matGlowAmber: THREE.MeshBasicMaterial;
  private matGlowCrimson: THREE.MeshBasicMaterial;
  private pools: Array<{ mesh: THREE.Mesh; seed: number }> = [];
  private water: Array<{ obj: THREE.Object3D; ax: number; az: number; shallow: boolean; speed: number; phase: number }> = [];

  constructor() {
    this.group.name = 'festival-lanterns';
    const posts: Post[] = POST_POS.map(([x, z, h]) => ({ x, z, h, y: baseY(x, z) }));

    // --- poles (Lambert vertex colours, shared gc material)
    const postKit = new Kit();
    for (const p of posts) {
      postKit.cyl(0.045, p.h, [p.x, p.y + p.h / 2, p.z], 'timberDark', 5, 0.032);
      postKit.box([0.1, 0.05, 0.1], [p.x, p.y + p.h + 0.02, p.z], 'brass');
      postKit.blob(0.04, [p.x, p.y + p.h + 0.09, p.z], 'flame', [1, 1.2, 1], 0);
    }
    this.group.add(postKit.build());

    // --- wires + hanging lanterns
    const amberGeo: THREE.BufferGeometry[] = [];
    const crimsonGeo: THREE.BufferGeometry[] = [];
    const capGeo: THREE.BufferGeometry[] = [];
    const wirePts: number[] = [];
    const paper = new THREE.OctahedronGeometry(0.12, 0);
    paper.scale(0.95, 1.2, 0.95);
    let hanging = 0;
    const mix = new THREE.Matrix4();
    const tmpV = new THREE.Vector3();
    for (const [ia, ib, sag] of SPANS) {
      const a = posts[ia], b = posts[ib];
      if (!a || !b) continue;
      const ya = a.y + a.h - 0.12, yb = b.y + b.h - 0.12;
      const curve = (u: number): [number, number, number] => [a.x + (b.x - a.x) * u, ya + (yb - ya) * u - sag * 4 * u * (1 - u), a.z + (b.z - a.z) * u];
      const SEG = 12;
      let prev = curve(0);
      for (let s = 1; s <= SEG; s++) {
        const pt = curve(s / SEG);
        wirePts.push(prev[0], prev[1], prev[2], pt[0], pt[1], pt[2]);
        prev = pt;
      }
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const n = Math.max(1, Math.floor(len / 0.62));
      for (let k = 1; k <= n; k++) {
        const u = k / (n + 1);
        const [x, y, z] = curve(u);
        const kind: LanternKind = (k + hanging) % 3 === 0 ? 'crimson' : 'amber';
        tmpV.set(x, y - 0.17, z);
        mix.makeTranslation(tmpV.x, tmpV.y, tmpV.z);
        const body = paper.clone();
        body.applyMatrix4(mix);
        setSway(body, () => 0.05); // Pass 22: hangs from the wire and swings on the breeze; the shader phases it by world position
        (kind === 'amber' ? amberGeo : crimsonGeo).push(body);
        for (const dy of [0.13, -0.13]) {
          const cap = new THREE.BoxGeometry(0.1, 0.035, 0.1);
          cap.translate(x, y - 0.17 + dy, z);
          setSway(cap, () => 0.05);
          capGeo.push(cap);
        }
        hanging++;
      }
    }
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3));
    this.group.add(new THREE.LineSegments(wireGeo, applyGcShader(new THREE.LineBasicMaterial({ color: '#2e241c' }))));

    this.matAmber = applyGcShader(new THREE.MeshBasicMaterial({ color: '#ffc76a' }));
    this.matCrimson = applyGcShader(new THREE.MeshBasicMaterial({ color: '#ff6f57' }));
    if (amberGeo.length) this.group.add(new THREE.Mesh(mergeGeometries(amberGeo, false)!, this.matAmber));
    if (crimsonGeo.length) this.group.add(new THREE.Mesh(mergeGeometries(crimsonGeo, false)!, this.matCrimson));
    if (capGeo.length) this.group.add(new THREE.Mesh(mergeGeometries(capGeo, false)!, applyGcShader(new THREE.MeshLambertMaterial({ color: '#3a2a20' }))));
    this.hangingCount = hanging;

    // --- ground light pools under the main hubs
    for (const [x, z, r, kind] of POOLS) {
      const mat = applyGcShader(new THREE.MeshBasicMaterial({
        map: getPoolTex(), color: kind === 'amber' ? '#ffbb62' : '#ff6f57', transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      }));
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 22), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, baseY(x, z) + 0.045, z);
      m.renderOrder = 2;
      this.group.add(m);
      this.pools.push({ mesh: m, seed: x * 1.7 + z * 2.3 });
    }

    // --- pooled-light sources
    LIGHT_SPOTS.forEach(([x, z, base, kind], i) => {
      this.lights.push({ x, z, loc: 'peninsula', base, i: 0, seed: 60 + i, color: kind === 'amber' ? '#ffb866' : '#ff7a5a', flick: 0.09 });
    });

    // --- drifting tide-lanterns on open water
    this.matGlowAmber = applyGcShader(new THREE.MeshBasicMaterial({
      map: getPoolTex(), color: '#ffbb62', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    this.matGlowCrimson = applyGcShader(new THREE.MeshBasicMaterial({
      map: getPoolTex(), color: '#ff6f57', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    const waterBody = new THREE.CylinderGeometry(0.085, 0.07, 0.2, 6);
    const waterCap = new THREE.BoxGeometry(0.13, 0.03, 0.13);
    const darkMat = applyGcShader(new THREE.MeshLambertMaterial({ color: '#3a2a20' }));
    const anchors = waterAnchorList();
    anchors.forEach((a, i) => {
      const kind: LanternKind = i % 2 === 0 ? 'amber' : 'crimson';
      const obj = new THREE.Group();
      const body = new THREE.Mesh(waterBody, kind === 'amber' ? this.matAmber : this.matCrimson);
      body.position.y = 0.12;
      const cap = new THREE.Mesh(waterCap, darkMat);
      cap.position.y = 0.235;
      const glow = new THREE.Mesh(new THREE.CircleGeometry(0.44, 18), kind === 'amber' ? this.matGlowAmber : this.matGlowCrimson);
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = -0.02;
      glow.renderOrder = 3;
      obj.add(body, cap, glow);
      obj.position.set(a.x, -0.08, a.z);
      this.group.add(obj);
      const h = Math.sin(a.x * 91.7 + a.z * 37.3) * 43758.5453;
      this.water.push({ obj, ax: a.x, az: a.z, shallow: a.shallow, speed: 0.26 + (h - Math.floor(h)) * 0.22, phase: (a.x * 1.3 + a.z * 2.1) % 6.283 });
    });
    this.waterCount = this.water.length;
  }

  /** 0..1 eased festival presence (how strongly the lanterns are lit right now). */
  get lit(): number { return this.presence; }

  /**
   * `active`: the festival is on and the player is outdoors. `night` 0..1, `tide01` 0..1 (water lift),
   * `dread01` 0..1 (Pass A hue pairing).
   */
  update(dt: number, t: number, active: boolean, night: number, tide01: number, dread01: number): void {
    const target = active ? 1 : 0;
    this.presence += (target - this.presence) * (1 - Math.exp(-dt * 2.4));
    if (target === 0 && this.presence < 0.01) this.presence = 0;
    const on = this.presence > 0.02;
    this.group.visible = on;
    if (!on) return;

    const amber = festivalLanternTint('amber', dread01), crimson = festivalLanternTint('crimson', dread01);
    const glow = 0.62 + 0.38 * Math.max(night, 0.35);
    const shimA = 0.9 + 0.1 * Math.sin(t * 2.7), shimC = 0.9 + 0.1 * Math.sin(t * 3.3 + 1.4);
    const p = this.presence;
    this.matAmber.color.setRGB(amber[0] * glow * shimA * p, amber[1] * glow * shimA * p, amber[2] * glow * shimA * p);
    this.matCrimson.color.setRGB(crimson[0] * glow * shimC * p, crimson[1] * glow * shimC * p, crimson[2] * glow * shimC * p);
    // glow discs keep their hue; only the opacity fades in and flickers
    this.matGlowAmber.color.setRGB(amber[0], amber[1], amber[2]);
    this.matGlowCrimson.color.setRGB(crimson[0], crimson[1], crimson[2]);
    const glowOp = p * (0.32 + night * 0.4) * (0.9 + 0.1 * Math.sin(t * 5.1));
    this.matGlowAmber.opacity = glowOp;
    this.matGlowCrimson.opacity = glowOp * 0.94;

    for (const pool of this.pools) {
      const mat = pool.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = p * (0.12 + night * 0.34) * (0.88 + 0.12 * Math.sin(t * 8 + pool.seed));
    }

    const lift = -0.02 + tide01 * 0.15;
    for (const w of this.water) {
      const a = t * w.speed + w.phase;
      const x = w.ax + Math.cos(a) * 0.33;
      const z = w.az + Math.sin(a * 0.82 + w.phase * 1.7) * 0.27;
      const y = (w.shallow ? lift : -0.14) + 0.06 + Math.sin(t * 1.8 + w.phase) * 0.025;
      w.obj.position.set(x, y, z);
      w.obj.rotation.y = a * 0.6;
    }
  }
}
