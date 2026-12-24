import * as THREE from 'three';
import rig from './recipes/rig.json';

/**
 * Character rig: splits the shared villager body (baked GLB or its procedural twin, one merged mesh either way) into a core
 * and four limbs that swing about a shoulder / hip pivot. No skinning and no extra bake data: every recipe op is its own
 * closed shell, so triangles are grouped into shells by shared vertex positions and each shell is classified by its centre.
 * Arms are shells at |x| > ARM_X between hip and collar height; legs are shells whose centre sits below LEG_Y.
 * Pivots, bands and attachment sockets live in `recipes/rig.json`, shared with the recipe scripts.
 * Keep `scripts/recipes/gen.mjs` within these bands (see the villager notes there).
 */
export type Limb = 'armN' | 'armP' | 'legN' | 'legP';
type Part = Limb | 'core';
/** Pivots in body space (body origin on the ground, front +Z). N = the -X side (the character's right hand), P = +X. */
export const PIVOT = rig.limbs.pivot as Record<Limb, [number, number, number]>;
const ARM_X = rig.limbs.armX, LEG_Y = rig.limbs.legY, [ARM_Y0, ARM_Y1] = rig.limbs.armY;
export type Limbs = Record<Limb, THREE.Group>;

const cache = new Map<string, Record<Part, THREE.BufferGeometry | null>>();

function classify(cx: number, cy: number): Part {
  if (cy < LEG_Y && Math.abs(cx) > 0.02) return cx < 0 ? 'legN' : 'legP';
  if (Math.abs(cx) > ARM_X && cy > ARM_Y0 && cy < ARM_Y1) return cx < 0 ? 'armN' : 'armP';
  return 'core';
}

function split(src: THREE.BufferGeometry, m: THREE.Matrix4): Record<Part, THREE.BufferGeometry | null> {
  const key = `${src.uuid}:${m.elements.map((e) => e.toFixed(4)).join(',')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const g = (src.index ? src.toNonIndexed() : src.clone()).applyMatrix4(m);
  const pos = g.attributes.position;
  const n = pos.count, tris = n / 3;
  // union-find over quantised positions: one shell per recipe op
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const join = (a: number, b: number): void => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
  const seen = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
    const j = seen.get(k);
    if (j === undefined) seen.set(k, i); else join(i, j);
  }
  for (let t = 0; t < tris; t++) { join(t * 3, t * 3 + 1); join(t * 3, t * 3 + 2); }
  const sum = new Map<number, [number, number, number, number]>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    const s = sum.get(r) ?? [0, 0, 0, 0];
    s[0] += pos.getX(i); s[1] += pos.getY(i); s[2] += pos.getZ(i); s[3]++;
    sum.set(r, s);
  }
  const partOf = new Map<number, Part>();
  for (const [r, s] of sum) partOf.set(r, classify(s[0] / s[3], s[1] / s[3]));
  const buckets: Record<Part, number[]> = { core: [], armN: [], armP: [], legN: [], legP: [] };
  for (let t = 0; t < tris; t++) buckets[partOf.get(find(t * 3))!].push(t);
  const out = {} as Record<Part, THREE.BufferGeometry | null>;
  for (const part of Object.keys(buckets) as Part[]) {
    const list = buckets[part];
    if (!list.length) { out[part] = null; continue; }
    const geo = new THREE.BufferGeometry();
    for (const name of Object.keys(g.attributes)) {
      const a = g.attributes[name] as THREE.BufferAttribute, sz = a.itemSize;
      const arr = new Float32Array(list.length * 3 * sz);
      list.forEach((t, k) => { for (let v = 0; v < 3; v++) for (let c = 0; c < sz; c++) arr[(k * 3 + v) * sz + c] = a.getComponent(t * 3 + v, c); });
      geo.setAttribute(name, new THREE.BufferAttribute(arr, sz, a.normalized));
    }
    if (part !== 'core') { const p = PIVOT[part]; geo.translate(-p[0], -p[1], -p[2]); }
    // ACNH reset: characters are smooth-shaded (props stay faceted). Weld each shell by position + colour and average its normals.
    smoothNormals(geo);
    geo.computeBoundingSphere();
    out[part] = geo;
  }
  cache.set(key, out);
  return out;
}

/**
 * Replace a villager body instance with a rigged group: `core` + four pivot groups. Anything later added to a limb pivot
 * in body space should be offset with `toLimb()`.
 */
export function rigBody(base: THREE.Object3D): { root: THREE.Group; limbs: Limbs } {
  const root = new THREE.Group(); root.name = 'rig';
  const limbs = {} as Limbs;
  for (const l of Object.keys(PIVOT) as Limb[]) {
    const g = new THREE.Group(); g.name = l; g.position.set(...PIVOT[l]);
    root.add(g); limbs[l] = g;
  }
  base.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(base.matrixWorld).invert();
  base.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    const parts = split(mesh.geometry, m);
    for (const part of Object.keys(parts) as Part[]) {
      const geo = parts[part];
      if (!geo) continue;
      const piece = new THREE.Mesh(geo, mesh.material);
      piece.name = `body-${part}`;
      (part === 'core' ? root : limbs[part]).add(piece);
    }
  });
  return { root, limbs };
}

/** Attach a body-space object (sleeve, held tool, lantern) to a limb so it swings with it. */
export function toLimb(limbs: Limbs, l: Limb, o: THREE.Object3D): THREE.Object3D {
  const p = PIVOT[l];
  o.position.x -= p[0]; o.position.y -= p[1]; o.position.z -= p[2];
  limbs[l].add(o);
  return o;
}

export interface Pose {
  /** forward swing (+ = hand/foot forward), radians */
  armN?: number; armP?: number; legN?: number; legP?: number;
  /** outward lift of each arm (+ = away from the body) */
  spreadN?: number; spreadP?: number;
}
/** Pass 21: stride cadence (rad/s) from real ground speed (tiles/s): walk ≈ 4.2 is ~11.5, sprint ≈ 6.6 is ~15.8. */
export function strideCadence(speed: number, sprint01 = 0): number {
  return speed < 0.05 ? 0 : 4.2 + speed * 1.75 + sprint01 * 0.8;
}
/** Pass 21: blend a stride pose toward the braking skid brace — feet planted and sliding, the free arm flies out for balance,
 *  the tool arm stays steady. `turn` is a sharp reversal pivot (knees turned, arms wider) rather than a straight-line brake. */
export function skidPose(base: Pose, skid: number, turn = false): Pose {
  const k = Math.max(0, Math.min(1, skid));
  if (k <= 0.001) return base;
  const brace: Required<Pose> = {
    legN: turn ? 0.34 : 0.72, legP: turn ? -0.24 : -0.58,
    armN: turn ? 0.06 : -0.28, armP: turn ? 0.24 : 0.34,
    spreadN: turn ? 0.50 : 0.46, spreadP: turn ? 0.70 : 0.58,
  };
  const mix = (a: number | undefined, b: number): number => (a ?? 0) + (b - (a ?? 0)) * k;
  return {
    ...base,
    armN: mix(base.armN, brace.armN), armP: mix(base.armP, brace.armP),
    legN: mix(base.legN, brace.legN), legP: mix(base.legP, brace.legP),
    spreadN: mix(base.spreadN, brace.spreadN), spreadP: mix(base.spreadP, brace.spreadP),
  };
}
/** Apply a pose. Front is +Z: a negative X rotation swings a hanging limb forward. */
export function pose(limbs: Limbs, p: Pose, ease = 1): void {
  const set = (g: THREE.Group, fwd: number, spread: number, side: number): void => {
    g.rotation.order = 'ZXY';
    g.rotation.x += (-fwd - g.rotation.x) * ease;
    g.rotation.z += (side * spread - g.rotation.z) * ease;
  };
  set(limbs.armN, p.armN ?? 0, (p.spreadN ?? 0) + 0.06, -1);
  set(limbs.armP, p.armP ?? 0, (p.spreadP ?? 0) + 0.06, 1);
  set(limbs.legN, p.legN ?? 0, 0, -1);
  set(limbs.legP, p.legP ?? 0, 0, 1);
}

/**
 * ACNH reset: soft shading for characters. Area-weighted face normals are averaged per welded position (colours and baked AO
 * are left alone, so this works on the GLB and the procedural twin alike). Edges sharper than ~70 degrees stay crisp.
 */
export function smoothNormals(geo: THREE.BufferGeometry, crease = 1.2): void {
  const g = geo.index ? null : geo;
  if (!g) { geo.computeVertexNormals(); return; }
  const pos = g.attributes.position, n = pos.count;
  const fn: THREE.Vector3[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < n / 3; t++) {
    a.fromBufferAttribute(pos, t * 3); b.fromBufferAttribute(pos, t * 3 + 1); c.fromBufferAttribute(pos, t * 3 + 2);
    fn.push(new THREE.Vector3().crossVectors(b.sub(a), c.sub(a)));   // length = 2 * area
  }
  const key = (i: number): string => `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
  const groups = new Map<string, number[]>();
  for (let i = 0; i < n; i++) { const k = key(i); const l = groups.get(k); if (l) l.push(i); else groups.set(k, [i]); }
  const out = new Float32Array(n * 3), cosC = Math.cos(crease), mine = new THREE.Vector3(), acc = new THREE.Vector3(), un = new THREE.Vector3(), uo = new THREE.Vector3();
  for (const list of groups.values()) for (const i of list) {
    mine.copy(fn[Math.floor(i / 3)]); un.copy(mine).normalize(); acc.set(0, 0, 0);
    for (const j of list) { const o = fn[Math.floor(j / 3)]; uo.copy(o).normalize(); if (un.dot(uo) >= cosC) acc.add(o); }
    if (acc.lengthSq() < 1e-12) acc.copy(un);
    acc.normalize(); out[i * 3] = acc.x; out[i * 3 + 1] = acc.y; out[i * 3 + 2] = acc.z;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
}
