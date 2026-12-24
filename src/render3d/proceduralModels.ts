import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { gcVertexMaterial } from './gcMaterial';
import villagerRecipe from './recipes/villager.json';
import pineRecipe from './recipes/pine_tree.json';
import kinRecipes from './recipes/kin.json';
import heroRecipes from './recipes/heroes.json';

/**
 * Procedural low-poly fallbacks for every baked .glb in public/models/.
 * They mirror scripts/bpy/bake_eldritch_props.py (same palette, same proportions,
 * 1 unit == 1 tile, origin at footprint centre on the ground) so the game looks
 * right before CI has baked - or if a .glb fails to load.
 *
 * Three.js is Y-up and the prop "front" faces +Z. (Blender: Z-up, front = -Y.)
 */
const PALETTE = {
  timber: '#9a6a3e', timberDark: '#6b4528', plank: '#b58650',
  stone: '#9a9a8c', stoneDark: '#6d6e66',
  roofTin: '#b8553c', roofTinHi: '#d0694a',
  door: '#7c3f2b', glow: '#ffd877',
  leafDark: '#2f7a45', leafMid: '#3f9a53', leafHi: '#63b865', bark: '#6e4a2f',
  skin: '#f3c9a1', cheek: '#f08c7c', eyeWhite: '#fffdf2', eyeDark: '#2a1f2d', hair: '#5a3a26',
  tunic: '#3f7fb5', trim: '#f2e3a4', boots: '#4a3326',
  bone: '#efe4c4', slate: '#7b8da3', rust: '#a8532f', flame: '#ffcf5a', wax: '#f5ecd2', rope: '#c8b07a',
  iron: '#3c4347', ember: '#ff7a2e', brass: '#b8963f', glass: '#9fd6d8', moss: '#5f8a45', soil: '#5a4430',
} as const;
export type Tone = keyof typeof PALETTE | `#${string}`;

export class Kit {
  private parts: THREE.BufferGeometry[] = [];
  private tmp = new THREE.Color();
  /** Pass 12: chamfer every chunky box (min side >= 0.1) so furniture, shrines and stalls never read as raw cubes. Baked-twin models pass false. */
  constructor(private bevel = true) {}
  get empty(): boolean { return this.parts.length === 0; }

  private add(geo: THREE.BufferGeometry, tone: Tone, m: THREE.Matrix4): void {
    const g = geo.index ? geo.toNonIndexed() : geo; // faceted: no shared vertices
    g.applyMatrix4(m);
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    this.tmp.set(tone in PALETTE ? PALETTE[tone as keyof typeof PALETTE] : tone); // sRGB hex -> linear working space
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([this.tmp.r, this.tmp.g, this.tmp.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
  }
  private static m(p: [number, number, number], r: [number, number, number] = [0, 0, 0]): THREE.Matrix4 {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1));
  }
  box(size: [number, number, number], p: [number, number, number], tone: Tone, r: [number, number, number] = [0, 0, 0]): this {
    const mn = Math.min(...size);
    if (this.bevel && mn >= 0.1) return this.bevbox(size, p, tone, Math.min(0.045, mn * 0.2), r);
    this.add(new THREE.BoxGeometry(...size), tone, Kit.m(p, r)); return this;
  }
  cyl(radius: number, h: number, p: [number, number, number], tone: Tone, segs = 6, top = radius, r: [number, number, number] = [0, 0, 0]): this {
    this.add(new THREE.CylinderGeometry(top, radius, h, segs), tone, Kit.m(p, r)); return this;
  }
  blob(radius: number, p: [number, number, number], tone: Tone, scale: [number, number, number] = [1, 1, 1], detail = 1): this {
    const g = new THREE.IcosahedronGeometry(radius, detail);
    g.scale(...scale);
    this.add(g, tone, Kit.m(p)); return this;
  }
  /**
   * Organic primitives (Pass 12). Every one is deterministic and mirrored line for line by the baker's `Kit`
   * (scripts/bpy/bake_eldritch_props.py), so a GLB and its procedural twin agree.
   *
   * tube: a swept ring along a polyline. pts = [x, y, z, radius] (Three space), `segs` facets, closed ends.
   */
  tube(pts: Array<[number, number, number, number]>, tone: Tone, segs = 5): this {
    const rings: THREE.Vector3[][] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const h = Math.abs(t.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
      const u = new THREE.Vector3().crossVectors(h, t).normalize();
      const v = new THREE.Vector3().crossVectors(u, t);
      const ring: THREE.Vector3[] = [];
      for (let j = 0; j < segs; j++) {
        const an = (j / segs) * Math.PI * 2;
        ring.push(new THREE.Vector3(pts[i][0], pts[i][1], pts[i][2]).addScaledVector(u, Math.cos(an) * pts[i][3]).addScaledVector(v, Math.sin(an) * pts[i][3]));
      }
      rings.push(ring);
    }
    this.sweep(rings, tone, pts[0], pts[pts.length - 1]);
    return this;
  }
  /**
   * loft: stacked elliptical rings, bottom to top. ring = [y, rx, rz, ox, oz]. `fold` ripples the radius around the
   * ring (robe folds, tree bark ridges, gill slits): amp as a fraction of the radius, n lobes.
   */
  loft(rings: Array<[number, number, number, number, number]>, tone: Tone, segs = 7, fold: [number, number] = [0, 0], phase = 0): this {
    const rs: THREE.Vector3[][] = rings.map((r) => {
      const ring: THREE.Vector3[] = [];
      for (let j = 0; j < segs; j++) {
        const an = (j / segs) * Math.PI * 2;
        const f = 1 + fold[1] * Math.sin(an * fold[0] + phase);
        ring.push(new THREE.Vector3(r[3] + Math.cos(an) * r[1] * f, r[0], r[4] + Math.sin(an) * r[2] * f));
      }
      return ring;
    });
    const first = rings[0], last = rings[rings.length - 1];
    this.sweep(rs, tone, [first[3], first[0], first[4], 0], [last[3], last[0], last[4], 0]);
    return this;
  }
  /** rings: a closed shell from explicit cross-sections (Pass 25 kin anatomy: fins, plates, capes, tentacles are computed once in kin.mjs). */
  rings(rs: Array<Array<[number, number, number]>>, tone: Tone): this {
    const mid = (r: Array<[number, number, number]>): number[] => [0, 1, 2].map((k) => r.reduce((s, p) => s + p[k], 0) / r.length);
    this.sweep(rs.map((r) => r.map((p) => new THREE.Vector3(...p))), tone, mid(rs[0]), mid(rs[rs.length - 1]));
    return this;
  }
  private sweep(rings: THREE.Vector3[][], tone: Tone, c0: number[], c1: number[]): void {
    const pos: number[] = [];
    const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void => { pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); };
    const n = rings[0].length;
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
      const a = rings[i][j], b = rings[i][(j + 1) % n], c = rings[i + 1][(j + 1) % n], d = rings[i + 1][j];
      tri(a, c, b); tri(a, d, c);
    }
    const e0 = new THREE.Vector3(c0[0], c0[1], c0[2]), e1 = new THREE.Vector3(c1[0], c1[1], c1[2]);
    for (let j = 0; j < n; j++) {
      tri(e0, rings[0][j], rings[0][(j + 1) % n]);
      const L = rings[rings.length - 1];
      tri(e1, L[(j + 1) % n], L[j]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.add(g, tone, new THREE.Matrix4());
  }
  /** lump: a faceted icosphere pushed in and out by a smooth position-keyed wobble: bushes, canopies, rocks, glass. */
  lump(radius: number, p: [number, number, number], tone: Tone, seed = 0, scale: [number, number, number] = [1, 1, 1], amp = 0.22, detail = 1): this {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
      const w = 1 + amp * (Math.sin(7.1 * x + seed) + Math.sin(5.3 * y + seed * 1.7) + Math.sin(6.7 * z + seed * 2.3)) / 3;
      pa.setXYZ(i, x * w * radius * scale[0], y * w * radius * scale[1], z * w * radius * scale[2]);
    }
    this.add(g, tone, Kit.m(p)); return this;
  }
  /** bevbox: a box with chamfered edges (a convex hull of the cut corners). Never a raw cube. */
  bevbox(size: [number, number, number], p: [number, number, number], tone: Tone, bevel = 0.03, r: [number, number, number] = [0, 0, 0]): this {
    const b = Math.min(bevel, Math.min(...size) * 0.3);
    const hx = size[0] / 2, hy = size[1] / 2, hz = size[2] / 2;
    const pts: THREE.Vector3[] = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      for (const [ax, ay, az] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const) {
        // each corner becomes three points pulled in along one axis: the chamfer
        pts.push(new THREE.Vector3(sx * (hx - (ax ? 0 : b)), sy * (hy - (ay ? 0 : b)), sz * (hz - (az ? 0 : b))));
      }
    }
    this.add(new ConvexGeometry(pts), tone, Kit.m(p, r)); return this;
  }
  /** Triangular prism, ridge along Z. */
  gable(w: number, d: number, h: number, p: [number, number, number], tone: Tone): this {
    const a = w / 2, b = d / 2;
    const v = [[-a, 0, b], [a, 0, b], [0, h, b], [-a, 0, -b], [a, 0, -b], [0, h, -b]];
    const tris = [[0, 1, 2], [3, 5, 4], [0, 2, 5], [0, 5, 3], [1, 4, 5], [1, 5, 2], [0, 3, 4], [0, 4, 1]];
    const pos: number[] = [];
    for (const t of tris) for (const i of t) pos.push(...v[i]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.add(g, tone, Kit.m(p)); return this;
  }

  /** Merge, then bake cheap vertex AO: ground-contact shade + darker undersides. */
  build(): THREE.Mesh {
    const geo = mergeGeometries(this.parts, false)!;
    geo.computeBoundingBox();
    const yMin = geo.boundingBox!.min.y, span = Math.max(1e-3, geo.boundingBox!.max.y - yMin);
    const pos = geo.attributes.position, nor = geo.attributes.normal, col = geo.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const low = Math.max(0, 1 - (pos.getY(i) - yMin) / (span * 0.2));
      let ao = 1 - 0.18 * low;
      if (nor.getY(i) < -0.5) ao *= 0.6; // undersides: eaves, canopy bottoms
      col.setXYZ(i, col.getX(i) * ao, col.getY(i) * ao, col.getZ(i) * ao);
    }
    const mesh = new THREE.Mesh(geo, gcVertexMaterial());
    mesh.castShadow = false; // blob shadows only; no real-time shadow maps (GC-authentic + cheap)
    return mesh;
  }
}

function cottage(): THREE.Mesh {
  const k = new Kit(false);
  k.box([1.9, 0.28, 1.5], [0, 0.14, 0], 'stoneDark').box([1.7, 0.95, 1.3], [0, 0.755, 0], 'timber');
  for (let i = -3; i <= 3; i++) k.box([0.05, 0.95, 1.34], [i * 0.24, 0.755, 0], 'timberDark');
  k.box([0.36, 0.62, 0.06], [-0.45, 0.78, 0.67], 'door').box([0.34, 0.3, 0.06], [0.42, 0.88, 0.67], 'glow');
  k.gable(2.1, 1.7, 0.78, [0, 1.23, 0], 'roofTin');
  const slope = Math.atan2(0.78, 1.05), len = Math.hypot(1.05, 0.78) + 0.04;
  for (const s of [-1, 1]) for (let j = -4; j <= 4; j++) {
    k.box([len, 0.05, 0.1], [s * 0.525, 1.65, j * 0.2], j % 2 ? 'roofTin' : 'roofTinHi', [0, 0, -s * slope]);
  }
  k.box([0.3, 0.55, 0.3], [0.55, 1.9, -0.35], 'stone').box([0.38, 0.08, 0.38], [0.55, 2.2, -0.35], 'stoneDark');
  return k.build();
}
function reliquary(): THREE.Mesh {
  const k = new Kit(false);
  k.box([1.5, 0.12, 1.5], [0, 0.06, 0], 'stoneDark').box([1.2, 0.12, 1.2], [0, 0.18, 0], 'stone').box([0.95, 1.1, 0.95], [0, 0.79, 0], 'stone');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box([0.14, 1.14, 0.14], [sx * 0.5, 0.8, sz * 0.5], 'stoneDark');
  k.box([0.36, 0.62, 0.06], [0, 0.72, 0.49], 'glow').box([0.2, 0.18, 0.06], [0, 0.36, 0.5], 'bone');
  k.box([0.7, 0.1, 0.7], [0, 1.39, 0], 'slate').cyl(0.78, 0.9, [0, 1.79, 0], 'slate', 4, 0, [0, Math.PI / 4, 0]);
  k.blob(0.1, [0, 2.3, 0], 'glow');
  return k.build();
}
function villager(): THREE.Mesh { return playRecipe(new Kit(false), villagerRecipe.ops as RecipeOp[]).build(); }
function pineTree(): THREE.Mesh { return playRecipe(new Kit(false), pineRecipe.ops as RecipeOp[]).build(); }
function altar(): THREE.Mesh {
  const k = new Kit(false);
  k.cyl(0.95, 0.22, [0, 0.11, 0], 'stoneDark', 8).cyl(0.62, 0.62, [0, 0.53, 0], 'stone', 8, 0.52);
  k.cyl(0.9, 0.18, [0, 0.93, 0], 'stoneDark', 8).cyl(0.46, 0.1, [0, 1.07, 0], 'rust', 8, 0.5);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2, h = 0.24 + (i % 2) * 0.1;
    const x = 0.68 * Math.cos(a), z = 0.68 * Math.sin(a);
    k.cyl(0.06, h, [x, 1.02 + h / 2, z], 'wax', 5).blob(0.06, [x, 1.09 + h, z], 'flame', [0.8, 1.5, 0.8]);
  }
  return k.build();
}
function dock(): THREE.Mesh {
  const k = new Kit(false);
  for (let i = 0; i < 10; i++) k.box([1.2, 0.1, 0.27], [0, 0.55, -1.35 + i * 0.3], i % 2 ? 'timber' : 'plank');
  for (const sx of [-1, 1]) {
    k.box([0.1, 0.12, 3], [sx * 0.5, 0.44, 0], 'timberDark');
    for (const sz of [-1, 0, 1]) k.cyl(0.09, 0.9, [sx * 0.58, 0.3, sz * 1.25], 'bark', 5);
  }
  return k.cyl(0.08, 0.28, [0.52, 0.74, -1.35], 'bark', 5).cyl(0.12, 0.05, [0.52, 0.9, -1.35], 'rope', 6).build();
}

// ---- Pass 2 placeables (twins of model_* in scripts/bpy/bake_eldritch_props.py; same numbers, three-space)
const blob0 = (k: Kit, r: number, p: [number, number, number], tone: Tone, sc: [number, number, number] = [1, 1, 1]): Kit => k.blob(r, p, tone, sc, 0);
function totem(): THREE.Mesh {
  const k = new Kit(false);
  k.box([0.8, 0.14, 0.8], [0, 0.07, 0], 'stoneDark').cyl(0.3, 0.62, [0, 0.45, 0], 'bark', 6, 0.27);
  for (const [x, y, z] of [[0.2, 0.3, 0.2], [-0.22, 0.45, 0.14], [0.05, 0.62, 0.27], [-0.12, 0.24, 0.26], [0.26, 0.55, -0.05]] as const) blob0(k, 0.07, [x, y, z], 'bone', [1.1, 0.8, 1.1]);
  k.cyl(0.3, 0.5, [0, 1.01, 0], 'timber', 6, 0.28);
  for (const sx of [-1, 1]) k.box([0.15, 0.11, 0.06], [sx * 0.13, 1.08, 0.27], 'eyeWhite').box([0.07, 0.07, 0.07], [sx * 0.13, 1.08, 0.3], 'eyeDark');
  k.box([0.26, 0.07, 0.06], [0, 0.9, 0.28], 'rust').cyl(0.27, 0.46, [0, 1.49, 0], 'timberDark', 6, 0.24);
  blob0(k, 0.13, [0, 1.5, 0.2], 'glow', [1, 1, 0.55]); blob0(k, 0.06, [0, 1.5, 0.3], 'eyeDark', [1, 1, 0.5]);
  for (const sx of [-1, 1]) k.cyl(0.08, 0.4, [sx * 0.2, 1.88, 0], 'bone', 5, 0, [0, 0, -sx * 0.4]);
  return k.build();
}
function brazier(): THREE.Mesh {
  const k = new Kit(false);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + 0.4, x = 0.2 * Math.cos(a), z = 0.2 * Math.sin(a);
    k.cyl(0.04, 0.78, [x * 1.25, 0.37, z * 1.25], 'iron', 5, 0.05, [-z * 1.6, 0, x * 1.6]);
  }
  k.cyl(0.2, 0.3, [0, 0.78, 0], 'iron', 7, 0.44).cyl(0.46, 0.06, [0, 0.95, 0], 'rust', 7);
  blob0(k, 0.27, [0, 0.95, 0], 'ember', [1, 0.45, 1]); blob0(k, 0.17, [0.04, 1.14, 0], 'flame', [0.9, 1.9, 0.9]); blob0(k, 0.1, [-0.14, 1.08, 0.06], 'flame', [0.9, 1.7, 0.9]); blob0(k, 0.08, [0.1, 1.04, -0.1], 'ember', [1, 1.4, 1]);
  return k.build();
}
function bench(): THREE.Mesh {
  const k = new Kit(false);
  [-0.15, 0, 0.15].forEach((z, i) => k.box([1.3, 0.07, 0.14], [0, 0.42 + (i === 1 ? 0.01 : 0), z], i % 2 === 0 ? 'plank' : 'timber', [0, 0.025 * (i - 1), 0]));
  for (const sx of [-1, 1]) {
    k.cyl(0.06, 0.46, [sx * 0.52, 0.2, 0], 'bone', 5, 0.05, [0, 0, sx * 0.1]);
    blob0(k, 0.075, [sx * 0.52, 0, 0], 'bone', [1, 0.6, 1]);
    k.cyl(0.045, 0.5, [sx * 0.5, 0.7, -0.2], 'bone', 5, 0.04, [-0.2, 0, sx * 0.05]);
  }
  k.box([1.25, 0.1, 0.05], [0, 0.78, -0.24], 'timberDark', [-0.2, 0, 0.04]).box([0.9, 0.06, 0.05], [0.05, 0.64, -0.22], 'plank', [-0.2, 0, -0.03]);
  return k.build();
}
const rz = (p: [number, number, number], a: number): [number, number, number] => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
function gravestone(): THREE.Mesh {
  const k = new Kit(false), a = 0.11;
  k.box([0.8, 0.12, 1.0], [0, 0.06, 0.05], 'stoneDark'); blob0(k, 0.3, [0, 0.14, 0.42], 'soil', [1, 0.4, 1.1]);
  k.box([0.58, 0.8, 0.14], rz([0, 0.55, 0], a), 'slate', [0, 0, a]).cyl(0.29, 0.14, rz([0, 0.95, 0], a), 'slate', 6, 0.29, [Math.PI / 2, 0, a]);
  k.box([0.14, 0.14, 0.03], rz([0, 0.78, 0.08], a), 'eyeDark', [0, 0, a + Math.PI / 4]);
  blob0(k, 0.045, rz([0, 0.78, 0.1], a), 'rust', [1, 1, 0.5]); k.box([0.3, 0.03, 0.03], rz([0, 0.6, 0.08], a), 'eyeDark', [0, 0, a]);
  blob0(k, 0.13, [-0.2, 0.12, 0.06], 'moss', [1.2, 0.6, 1]); blob0(k, 0.1, rz([0.17, 1.05, 0.05], a), 'moss', [1, 0.55, 0.9]);
  return k.build();
}
function specimenJar(): THREE.Mesh {
  const k = new Kit(false);
  k.cyl(0.3, 0.1, [0, 0.05, 0], 'stoneDark', 8).cyl(0.26, 0.06, [0, 0.13, 0], 'brass', 8);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI * 2 / 6; k.box([0.03, 0.78, 0.13], [0.23 * Math.cos(a), 0.55, 0.23 * Math.sin(a)], 'glass', [0, -a, 0]); }
  k.cyl(0.27, 0.05, [0, 0.38, 0], 'brass', 8).cyl(0.27, 0.06, [0, 0.95, 0], 'brass', 8).cyl(0.16, 0.08, [0, 1.02, 0], 'brass', 6, 0.1);
  blob0(k, 0.04, [0, 1.09, 0], 'brass');
  return k.build();
}
function archway(): THREE.Mesh {
  const k = new Kit(false);
  for (const sx of [-1, 1]) {
    k.box([0.5, 0.18, 0.55], [sx * 0.55, 0.09, 0], 'stoneDark').box([0.34, 1.4, 0.4], [sx * 0.55, 0.88, 0], 'stone').box([0.4, 0.1, 0.46], [sx * 0.55, 1.62, 0], 'stoneDark');
    blob0(k, 0.09, [sx * 0.55, 1.78, 0], 'moss', [1.4, 0.7, 1.2]); k.box([0.12, 0.12, 0.04], [sx * 0.55, 1.1, 0.21], 'bone');
  }
  k.box([0.8, 0.2, 0.42], [-0.27, 1.82, 0], 'stone', [0, 0, -0.28]).box([0.8, 0.2, 0.42], [0.27, 1.82, 0], 'stone', [0, 0, 0.28]).box([0.4, 0.26, 0.44], [0, 1.98, 0], 'stoneDark');
  blob0(k, 0.08, [0, 2.14, 0], 'glow'); k.box([0.1, 0.2, 0.05], [0, 1.98, 0.23], 'rust');
  for (let i = 0; i < 4; i++) blob0(k, 0.045, [-0.55 + (i % 2) * 1.1 + (i > 1 ? 0.06 : -0.06), 0.3 + 0.12 * i, 0.2], 'bone', [1, 0.6, 1]);
  return k.build();
}

/** Decoration pass: hero landmarks and decorations from recipes/heroes.json (scripts/recipes/heroes.mjs), baked by Blender from the same JSON. */
const hero = (name: keyof typeof heroRecipes) => (): THREE.Mesh => playRecipe(new Kit(false), heroRecipes[name].ops as RecipeOp[]).build();
/** Pass 25: lineage anatomy from recipes/kin.json (scripts/recipes/kin.mjs). */
const kin = (name: keyof typeof kinRecipes) => (): THREE.Mesh => playRecipe(new Kit(false), kinRecipes[name].ops as RecipeOp[]).build();

export const PROCEDURAL_MODELS = {
  cottage, reliquary, villager, pine_tree: pineTree, altar, dock, totem, brazier, bench, gravestone, specimen_jar: specimenJar, archway,
  lighthouse: hero('lighthouse'), workbench: hero('workbench'), sea_stack: hero('sea_stack'), ruin_arch: hero('ruin_arch'), cairn: hero('cairn'),
  wreck: hero('wreck'), pole_rack: hero('pole_rack'), trophy_plinth: hero('trophy_plinth'), gramophone: hero('gramophone'),
  tithe_shrine: hero('tithe_shrine'), ritual_lantern: hero('ritual_lantern'), sigil_stone: hero('sigil_stone'),
  // Pass 25 lineage anatomy: tint masks, coloured per villager by kinRig.ts
  kin_deep: kin('kin_deep'), kin_deep_nape: kin('kin_deep_nape'), kin_gills: kin('kin_gills'), kin_cephalopod: kin('kin_cephalopod'), kin_carapace: kin('kin_carapace'),
  kin_pauldrons: kin('kin_pauldrons'), kin_dream: kin('kin_dream'), kin_beard: kin('kin_beard'), kin_horn_curl: kin('kin_horn_curl'), kin_horn_antler: kin('kin_horn_antler'), kin_tendrils: kin('kin_tendrils'),
} as const;
export type ModelName = keyof typeof PROCEDURAL_MODELS;
export const MODEL_NAMES = Object.keys(PROCEDURAL_MODELS) as ModelName[];

/** Pass 12: play a JSON recipe (the shared source for the Blender baker) into a Kit. */
export type RecipeOp =
  | { o: 'tube'; pts: Array<[number, number, number, number]>; c: string; s: number }
  | { o: 'loft'; rings: Array<[number, number, number, number, number]>; c: string; s: number; fold: [number, number]; ph: number }
  | { o: 'lump'; r: number; p: [number, number, number]; c: string; seed: number; sc: [number, number, number]; amp: number; d: number }
  | { o: 'box'; s: [number, number, number]; p: [number, number, number]; c: string; r: [number, number, number] }
  | { o: 'cyl'; r: number; h: number; p: [number, number, number]; c: string; s: number; t: number; rot: [number, number, number] }
  | { o: 'rings'; rings: Array<Array<[number, number, number]>>; c: string }
  | { o: 'blob'; r: number; p: [number, number, number]; c: string; sc: [number, number, number]; d: number };
export function playRecipe(k: Kit, ops: RecipeOp[]): Kit {
  for (const op of ops) {
    if (op.o === 'tube') k.tube(op.pts, op.c as Tone, op.s);
    else if (op.o === 'loft') k.loft(op.rings, op.c as Tone, op.s, op.fold, op.ph);
    else if (op.o === 'lump') k.lump(op.r, op.p, op.c as Tone, op.seed, op.sc, op.amp, op.d);
    else if (op.o === 'rings') k.rings(op.rings, op.c as Tone);
    else if (op.o === 'box') k.box(op.s, op.p, op.c as Tone, op.r);
    else if (op.o === 'cyl') k.cyl(op.r, op.h, op.p, op.c as Tone, op.s, op.t, op.rot);
    else k.blob(op.r, op.p, op.c as Tone, op.sc, op.d);
  }
  return k;
}
