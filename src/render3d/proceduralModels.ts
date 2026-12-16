import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gcVertexMaterial } from './gcMaterial';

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
  const k = new Kit();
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
  const k = new Kit();
  k.box([1.5, 0.12, 1.5], [0, 0.06, 0], 'stoneDark').box([1.2, 0.12, 1.2], [0, 0.18, 0], 'stone').box([0.95, 1.1, 0.95], [0, 0.79, 0], 'stone');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box([0.14, 1.14, 0.14], [sx * 0.5, 0.8, sz * 0.5], 'stoneDark');
  k.box([0.36, 0.62, 0.06], [0, 0.72, 0.49], 'glow').box([0.2, 0.18, 0.06], [0, 0.36, 0.5], 'bone');
  k.box([0.7, 0.1, 0.7], [0, 1.39, 0], 'slate').cyl(0.78, 0.9, [0, 1.79, 0], 'slate', 4, 0, [0, Math.PI / 4, 0]);
  k.blob(0.1, [0, 2.3, 0], 'glow');
  return k.build();
}
function villager(): THREE.Mesh {
  const k = new Kit();
  k.cyl(0.11, 0.26, [-0.1, 0.13, 0], 'boots', 5).cyl(0.11, 0.26, [0.1, 0.13, 0], 'boots', 5);
  k.cyl(0.26, 0.38, [0, 0.45, 0], 'tunic', 6, 0.2).box([0.5, 0.06, 0.52], [0, 0.3, 0], 'trim');
  k.cyl(0.08, 0.26, [-0.3, 0.45, 0], 'tunic', 5, 0.08, [0, 0, -0.2]).cyl(0.08, 0.26, [0.3, 0.45, 0], 'tunic', 5, 0.08, [0, 0, 0.2]);
  k.blob(0.38, [0, 0.98, 0], 'skin', [1, 0.92, 0.95], 2);
  for (const s of [-1, 1]) {
    k.blob(0.14, [s * 0.16, 1.0, 0.33], 'eyeWhite', [0.9, 1.25, 0.45]).blob(0.085, [s * 0.16, 1.0, 0.395], 'eyeDark', [0.9, 1.25, 0.45]);
    k.blob(0.055, [s * 0.27, 0.86, 0.28], 'cheek', [1, 0.6, 0.4]);
  }
  k.cyl(0.42, 0.17, [0, 1.27, -0.04], 'hair', 7, 0.3).box([0.3, 0.07, 0.08], [0, 1.24, 0.27], 'hair');
  return k.build();
}
function pineTree(): THREE.Mesh {
  const k = new Kit().cyl(0.2, 0.55, [0, 0.275, 0], 'bark', 6, 0.15);
  ([[0.95, 0.85, 0.85, 'leafDark'], [0.74, 0.8, 1.3, 'leafMid'], [0.5, 0.75, 1.75, 'leafHi']] as const)
    .forEach(([r, h, y, c], i) => k.cyl(r, h, [0, y, 0], c, 7, 0, [0, i * 0.35, 0]));
  return k.box([0.08, 0.3, 0.08], [0, 2.28, 0], 'trim').build();
}
function altar(): THREE.Mesh {
  const k = new Kit();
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
  const k = new Kit();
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
  const k = new Kit();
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
  const k = new Kit();
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + 0.4, x = 0.2 * Math.cos(a), z = 0.2 * Math.sin(a);
    k.cyl(0.04, 0.78, [x * 1.25, 0.37, z * 1.25], 'iron', 5, 0.05, [-z * 1.6, 0, x * 1.6]);
  }
  k.cyl(0.2, 0.3, [0, 0.78, 0], 'iron', 7, 0.44).cyl(0.46, 0.06, [0, 0.95, 0], 'rust', 7);
  blob0(k, 0.27, [0, 0.95, 0], 'ember', [1, 0.45, 1]); blob0(k, 0.17, [0.04, 1.14, 0], 'flame', [0.9, 1.9, 0.9]); blob0(k, 0.1, [-0.14, 1.08, 0.06], 'flame', [0.9, 1.7, 0.9]); blob0(k, 0.08, [0.1, 1.04, -0.1], 'ember', [1, 1.4, 1]);
  return k.build();
}
function bench(): THREE.Mesh {
  const k = new Kit();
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
  const k = new Kit(), a = 0.11;
  k.box([0.8, 0.12, 1.0], [0, 0.06, 0.05], 'stoneDark'); blob0(k, 0.3, [0, 0.14, 0.42], 'soil', [1, 0.4, 1.1]);
  k.box([0.58, 0.8, 0.14], rz([0, 0.55, 0], a), 'slate', [0, 0, a]).cyl(0.29, 0.14, rz([0, 0.95, 0], a), 'slate', 6, 0.29, [Math.PI / 2, 0, a]);
  k.box([0.14, 0.14, 0.03], rz([0, 0.78, 0.08], a), 'eyeDark', [0, 0, a + Math.PI / 4]);
  blob0(k, 0.045, rz([0, 0.78, 0.1], a), 'rust', [1, 1, 0.5]); k.box([0.3, 0.03, 0.03], rz([0, 0.6, 0.08], a), 'eyeDark', [0, 0, a]);
  blob0(k, 0.13, [-0.2, 0.12, 0.06], 'moss', [1.2, 0.6, 1]); blob0(k, 0.1, rz([0.17, 1.05, 0.05], a), 'moss', [1, 0.55, 0.9]);
  return k.build();
}
function specimenJar(): THREE.Mesh {
  const k = new Kit();
  k.cyl(0.3, 0.1, [0, 0.05, 0], 'stoneDark', 8).cyl(0.26, 0.06, [0, 0.13, 0], 'brass', 8);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI * 2 / 6; k.box([0.03, 0.78, 0.13], [0.23 * Math.cos(a), 0.55, 0.23 * Math.sin(a)], 'glass', [0, -a, 0]); }
  k.cyl(0.27, 0.05, [0, 0.38, 0], 'brass', 8).cyl(0.27, 0.06, [0, 0.95, 0], 'brass', 8).cyl(0.16, 0.08, [0, 1.02, 0], 'brass', 6, 0.1);
  blob0(k, 0.04, [0, 1.09, 0], 'brass');
  return k.build();
}
function archway(): THREE.Mesh {
  const k = new Kit();
  for (const sx of [-1, 1]) {
    k.box([0.5, 0.18, 0.55], [sx * 0.55, 0.09, 0], 'stoneDark').box([0.34, 1.4, 0.4], [sx * 0.55, 0.88, 0], 'stone').box([0.4, 0.1, 0.46], [sx * 0.55, 1.62, 0], 'stoneDark');
    blob0(k, 0.09, [sx * 0.55, 1.78, 0], 'moss', [1.4, 0.7, 1.2]); k.box([0.12, 0.12, 0.04], [sx * 0.55, 1.1, 0.21], 'bone');
  }
  k.box([0.8, 0.2, 0.42], [-0.27, 1.82, 0], 'stone', [0, 0, -0.28]).box([0.8, 0.2, 0.42], [0.27, 1.82, 0], 'stone', [0, 0, 0.28]).box([0.4, 0.26, 0.44], [0, 1.98, 0], 'stoneDark');
  blob0(k, 0.08, [0, 2.14, 0], 'glow'); k.box([0.1, 0.2, 0.05], [0, 1.98, 0.23], 'rust');
  for (let i = 0; i < 4; i++) blob0(k, 0.045, [-0.55 + (i % 2) * 1.1 + (i > 1 ? 0.06 : -0.06), 0.3 + 0.12 * i, 0.2], 'bone', [1, 0.6, 1]);
  return k.build();
}

export const PROCEDURAL_MODELS = { cottage, reliquary, villager, pine_tree: pineTree, altar, dock, totem, brazier, bench, gravestone, specimen_jar: specimenJar, archway } as const;
export type ModelName = keyof typeof PROCEDURAL_MODELS;
export const MODEL_NAMES = Object.keys(PROCEDURAL_MODELS) as ModelName[];
