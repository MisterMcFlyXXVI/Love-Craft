import * as THREE from 'three';
import rig from './recipes/rig.json';
import { gcActorMaterial } from './gcMaterial';
import { smoothNormals, toLimb, type Limbs } from './charRig';
import { KIN_SKIN, type HeadLook } from './charHeads';
import type { ModelName } from './proceduralModels';

/**
 * Pass 25: lineage anatomy. The shapes are recipes (`scripts/recipes/kin.mjs` -> `recipes/kin.json`), baked by Blender with real AO
 * and mirrored by the procedural twin; this module only decides WHICH parts a character wears, on which socket, in which colours.
 * `kinPlan()` is pure data (tested in tests/kin.test.mjs); `buildKin()` instantiates it.
 *
 * Tint masks: a kin GLB stores R = hide, G = accent, B = trim (linear brightness x baked AO), so
 * colour = R * hide + G * accent + B * trim. One mesh serves every villager of the lineage.
 */
export type Kin = 'deep' | 'cephalopod' | 'carapace' | 'dream';
export type KinModel = Extract<ModelName, `kin_${string}`>;
export type Socket = keyof typeof rig.sockets;
export interface KinTraits { kin?: Kin; coat: string; hat?: string; beard?: boolean; gills?: boolean; horns?: 'curl' | 'antler'; tendrils?: number; glow?: string }
export interface KinPalette { hide: string; accent: string; trim: string }
export interface KinPart { model: KinModel; socket: Socket; palette: KinPalette; mount: 'core' | 'arms'; offset: [number, number, number]; scale: [number, number, number] }

const rgb = (hex: string): number[] => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** sRGB blend of two hex colours. */
export const mixHex = (a: string, b: string, t: number): string => { const p = rgb(a), q = rgb(b); return `#${p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };

/** The hide of each lineage at its lightest (recipes shade down from it). */
export const KIN_PALETTE: Record<Kin, KinPalette> = {
  deep: { hide: '#7cc8ba', accent: '#a6e6d6', trim: '#d9b14a' },
  cephalopod: { hide: '#b48ad2', accent: '#f0dcf8', trim: '#d9b14a' },
  carapace: { hide: '#c8a05c', accent: '#7a5630', trim: '#d9b14a' },
  dream: { hide: '#8fa2d6', accent: '#e4ebf7', trim: '#e0b04c' },
};
const BONE: KinPalette = { hide: '#e6dcc4', accent: '#cdbfa0', trim: '#d9b14a' };

/** Every part a character needs. `look` supplies the skin and hair the anatomy must agree with (the twin's own, never its sibling's). */
export function kinPlan(d: KinTraits, look: HeadLook): KinPart[] {
  const out: KinPart[] = [];
  const add = (model: KinModel, socket: Socket, palette: KinPalette, o: Partial<KinPart> = {}): void => { out.push({ model, socket, palette, mount: 'core', offset: [0, 0, 0], scale: [1, 1, 1], ...o }); };
  const base = d.kin ? KIN_PALETTE[d.kin] : undefined;
  const jaw = rig.jaw[d.kin ?? 'human'] / rig.jaw.deep;        // gills and beards are sculpted on the broad deep-one jaw
  if (d.kin === 'deep' && base) {
    const pal = { ...base, accent: d.glow ? mixHex(base.accent, d.glow, 0.35) : base.accent };
    add('kin_deep', 'nape', pal);
    if (look.hairStyle === 'bald') add('kin_deep_nape', 'crownBack', pal);   // never through a head of hair
  } else if (d.kin === 'cephalopod' && base) add('kin_cephalopod', 'crownBack', { ...base, hide: mixHex(base.hide, look.hair, 0.28), accent: d.glow ? mixHex(base.accent, d.glow, 0.3) : base.accent });
  else if (d.kin === 'carapace' && base) { add('kin_carapace', 'yoke', base); add('kin_pauldrons', 'shoulders', base, { mount: 'arms' }); }
  else if (d.kin === 'dream' && base) add('kin_dream', 'yoke', { ...base, hide: mixHex(base.hide, d.coat, 0.25) });
  if (d.gills || d.kin === 'deep') add('kin_gills', 'cheeks', { ...BONE, hide: look.skin }, { scale: [jaw, 1, 1] });
  if (d.beard) add('kin_beard', 'jaw', { ...BONE, hide: '#f6ecd2' }, { scale: [jaw, 1, 1] });
  if (d.horns) add(d.horns === 'curl' ? 'kin_horn_curl' : 'kin_horn_antler', 'temples', BONE, { offset: hornSeat(d.hat) });
  if (d.tendrils && d.kin !== 'cephalopod') add('kin_tendrils', 'hem', { ...BONE, hide: base ? base.hide : d.coat });   // cephalopods already trail their own
  return out;
}
/** Where horns root for each hat: at the temple under a soft hat, up through the crown of a brimmed one (dx is outward, mirrored). */
export function hornSeat(hat?: string): [number, number, number] {
  return ((rig.hornSeat as Record<string, number[]>)[hat ?? 'none'] ?? rig.hornSeat.none) as [number, number, number];
}

const tinted = new Map<string, THREE.BufferGeometry>();
/** Decode a mask mesh into real vertex colours (AO kept) and smooth its normals. Cached: geometry is shared by everyone with the same look. */
export function tintKin(src: THREE.BufferGeometry, pal: KinPalette, m = new THREE.Matrix4(), side = 0): THREE.BufferGeometry {
  const key = `${src.uuid}|${pal.hide}|${pal.accent}|${pal.trim}|${side}|${m.elements.map((e) => e.toFixed(3)).join()}`;
  const hit = tinted.get(key);
  if (hit) return hit;
  let g = (src.index ? src.toNonIndexed() : src.clone()).applyMatrix4(m);
  if (side) g = keepSide(g, side);
  const col = g.attributes.color, n = col.count, rgbOut = new Float32Array(n * 3);
  const slots = [pal.hide, pal.accent, pal.trim].map((h) => new THREE.Color(h));
  for (let i = 0; i < n; i++) {
    const w = [col.getX(i), col.getY(i), col.getZ(i)];
    for (let k = 0; k < 3; k++) rgbOut[i * 3 + k] = w[0] * slots[0].toArray()[k] + w[1] * slots[1].toArray()[k] + w[2] * slots[2].toArray()[k];
  }
  g.setAttribute('color', new THREE.BufferAttribute(rgbOut, 3));
  smoothNormals(g);
  g.userData.smooth = true;
  tinted.set(key, g);
  return g;
}
/** Triangles whose centre lies on one side of the body (-1 = -X, 1 = +X). */
function keepSide(g: THREE.BufferGeometry, side: number): THREE.BufferGeometry {
  const p = g.attributes.position, keep: number[] = [];
  for (let t = 0; t < p.count; t += 3) if ((p.getX(t) + p.getX(t + 1) + p.getX(t + 2)) * side > 0) keep.push(t, t + 1, t + 2);
  const o = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const arr = new Float32Array(keep.length * a.itemSize);
    keep.forEach((v, i) => { for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = a.getComponent(v, c); });
    o.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  return o;
}
const mirrored = (p: KinPart): boolean => p.offset[0] !== 0;

/** Instantiate a plan in body space. Shoulder plates hang on the arm pivots, so they swing with the arms; everything else is rigid to the core. */
export function buildKin(plan: KinPart[], inst: (n: ModelName) => THREE.Object3D, limbs?: Limbs): THREE.Group {
  const root = new THREE.Group(); root.name = 'kin';
  for (const part of plan) {
    const src = inst(part.model);
    src.updateMatrixWorld(true);
    src.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const side of part.mount === 'arms' || mirrored(part) ? [-1, 1] : [0]) {
        const m = new THREE.Matrix4().makeScale(...part.scale).setPosition(part.offset[0] * (side || 1), part.offset[1], part.offset[2]).multiply(mesh.matrixWorld);
        const piece = new THREE.Mesh(tintKin(mesh.geometry, part.palette, m, side), gcActorMaterial());
        piece.name = side ? `${part.model}${side < 0 ? 'N' : 'P'}` : part.model;
        if (part.mount === 'arms' && limbs) toLimb(limbs, side < 0 ? 'armN' : 'armP', piece); else root.add(piece);
      }
    });
  }
  return root;
}
/** Neutral colours for the dev gallery, so masks never show as raw red / green / blue. */
export function galleryPalette(name: string): KinPalette {
  const kin = (['deep', 'cephalopod', 'carapace', 'dream'] as Kin[]).find((k) => name.startsWith(`kin_${k}`));
  return kin ? KIN_PALETTE[kin] : name === 'kin_pauldrons' ? KIN_PALETTE.carapace : name === 'kin_gills' ? { ...BONE, hide: KIN_SKIN.deep } : BONE;
}
