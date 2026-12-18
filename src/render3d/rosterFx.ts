import * as THREE from 'three';
import { FINISH_BY_ID, MOTE_SPOTS, wispNight } from '../data/roster';
import type { SaveState } from '../types';
import { applyGcShader } from './gcShader';
import { finishTexture } from './finishTextures';
import { Kit, Tone } from './proceduralModels';
import { capMesh } from './charHeads';
import { smoothNormals } from './charRig';

/**
 * Pass 6 visuals that sit beside the main world: market stalls, the Hollow Wisp, wearables, rugs,
 * the Sanctum's shifting-eye / weeping finishes, and the five Soul-Motes. Everything goes through applyGcShader.
 */

const basic = (color: string, extra: Partial<THREE.MeshBasicMaterialParameters> = {}): THREE.MeshBasicMaterial =>
  applyGcShader(new THREE.MeshBasicMaterial({ color, ...extra })) as THREE.MeshBasicMaterial;

// ---------------------------------------------------------------- stalls
const AWNING: Record<string, [string, string]> = {
  wares: ['#c9722a', '#efe4c4'], cloth: ['#a8447a', '#f0d0e0'], rugs: ['#3f6470', '#d9b64a'], bugs: ['#6a8a2e', '#efe4c4'], fish: ['#2a5a7a', '#efe4c4'],
};
export function buildStall(kind: 'wares' | 'cloth' | 'rugs' | 'bugs' | 'fish'): THREE.Object3D {
  const [a, b] = AWNING[kind];
  const k = new Kit();
  k.box([1.9, 0.5, 0.55], [0, 0.35, 0], '#6b4528').box([2.0, 0.06, 0.65], [0, 0.62, 0], '#8c6a3d');
  k.box([0.08, 1.6, 0.08], [-0.95, 0.8, -0.28], '#4a3220').box([0.08, 1.6, 0.08], [0.95, 0.8, -0.28], '#4a3220');
  for (let i = 0; i < 6; i++) k.box([0.33, 0.07, 0.95], [-0.83 + i * 0.33, 1.62 - (i % 2) * 0.0, -0.12], (i % 2 ? a : b) as Tone, [0.25, 0, 0]);
  k.box([2.0, 0.55, 0.05], [0, 1.0, -0.42], '#3a2a20');
  switch (kind) {
    case 'wares': for (let i = 0; i < 4; i++) k.box([0.2, 0.2 + (i % 2) * 0.1, 0.2], [-0.6 + i * 0.4, 0.75, 0.0], ['#d9b64a', '#8fb8a8', '#c0705a', '#9e8647'][i] as Tone); break;
    case 'cloth': for (let i = 0; i < 3; i++) k.box([0.5, 0.6, 0.06], [-0.6 + i * 0.6, 1.1, -0.35], ['#d6a82e', '#2e3f7a', '#4b2a5c'][i] as Tone); break;
    case 'rugs': k.cyl(0.2, 1.6, [-0.2, 0.9, -0.3], '#3f6470', 8, 0.2, [0, 0, Math.PI / 2]).cyl(0.2, 1.4, [0.1, 0.72, -0.26], '#9a3a3a', 8, 0.2, [0, 0, Math.PI / 2]); break;
    case 'bugs': for (let i = 0; i < 4; i++) k.blob(0.1, [-0.6 + i * 0.4, 0.78, 0], ['#6a8a2e', '#c98a4a', '#2a2a30', '#9fd6d8'][i] as Tone, [1.2, 0.6, 1], 0); break;
    case 'fish': for (let i = 0; i < 3; i++) k.blob(0.13, [-0.5 + i * 0.5, 0.78, 0], ['#8fb8d8', '#c9b79c', '#6a8aa0'][i] as Tone, [1.9, 0.6, 0.8], 0); break;
  }
  const g = k.build();
  g.position.set(0, 0, -1.45);
  g.scale.setScalar(1.45);
  return g;
}

// ---------------------------------------------------------------- the Hollow Wisp
export function buildWisp(): THREE.Object3D {
  const g = new THREE.Group();
  const k = new Kit();
  k.cyl(0.38, 0.9, [0, 0.55, 0], '#cfe8ff', 8, 0.08).blob(0.3, [0, 1.15, 0], '#e8f4ff', [1, 1.15, 1], 1).blob(0.045, [-0.1, 1.2, 0.26], '#1a2030', [1, 1.4, 0.6], 0).blob(0.045, [0.1, 1.2, 0.26], '#1a2030', [1, 1.4, 0.6], 0);
  const body = k.build();
  body.material = applyGcShader(new THREE.MeshBasicMaterial({ vertexColors: true })); // self-lit: the gc vertex material is shared, so never edit it
  g.add(body);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.02, 4, 12), basic('#fff6c8', { transparent: true, opacity: 0.8 }));
  halo.position.y = 1.62; halo.rotation.x = Math.PI / 2;
  g.add(halo);
  g.userData.wisp = true;
  return g;
}

// ---------------------------------------------------------------- Stitch-Sister garments on the player
export interface WearDef { color: string; accent: string; style: string }
type Ring = [number, number, number, number, number];
/** A garment shell that follows the sculpted torso (villager recipe: nipped waist, rounded shoulders), from the hem up to the collar.
 *  `g` is how far it stands off the tunic (tops 0.018, cloaks 0.04); `flare` widens skirts below the belt. No more cylinder plugs. */
function bodice(k: Kit, hem: number, flare: number, g: number, c: Tone): Kit {
  const r: Ring[] = [];
  if (hem < 0.3) r.push([hem, 0.24 + flare + g, 0.2 + flare * 0.85 + g, 0, 0.004], [0.33, 0.212 + flare * 0.3 + g, 0.17 + flare * 0.25 + g, 0, 0.005]);
  else r.push([hem, 0.207 + g, 0.167 + g, 0, 0.005]);
  r.push([0.42, 0.198 + g, 0.159 + g, 0, 0.005], [0.49, 0.173 + g, 0.141 + g, 0, 0], [0.575, 0.195 + g, 0.153 + g, 0, -0.004],
    [0.635, 0.188 + g, 0.146 + g, 0, -0.004], [0.69, 0.124 + g, 0.11 + g, 0, 0], [0.735, 0.086 + g * 0.6, 0.084 + g * 0.6, 0, 0.004]);
  return k.loft(r, c, 9, [4, 0.03]);
}
/** Sleeves as separate shells named sleeveN/sleeveP: World3D moves them onto the arm pivots so they swing with the arms. */
function sleeves(out: THREE.Group, c: Tone, cuff: Tone, g = 0, wide = 0): void {
  for (const s of [-1, 1]) {
    const sk = new Kit();
    sk.lump(0.09 + g, [s * 0.235, 0.648, 0], c, 6 + s, [1, 0.95, 1], 0.05, 0)
      .tube([[s * 0.24, 0.65, 0, 0.083 + g], [s * 0.272, 0.5, 0.015, 0.073 + g], [s * 0.28, 0.42, 0.036, 0.068 + g + wide]], c, 6)
      .tube([[s * 0.28, 0.43, 0.034, 0.073 + g + wide], [s * 0.281, 0.393, 0.04, 0.074 + g + wide]], cuff, 6);
    const m = sk.build(); smoothNormals(m.geometry); m.name = s < 0 ? 'sleeveN' : 'sleeveP'; out.add(m);
  }
}
/** A cape hanging from the shoulders down the back (arms stay free), like the Groundskeeper's own. */
function backCape(k: Kit, c: Tone, hem: number, w = 1): Kit {
  return k.loft([[hem, 0.25 * w, 0.045, 0, -0.232], [0.36, 0.228 * w, 0.042, 0, -0.208], [0.52, 0.205 * w, 0.042, 0, -0.192], [0.64, 0.182 * w, 0.05, 0, -0.17], [0.71, 0.135, 0.06, 0, -0.128]], c, 9, [5, 0.05]);
}
const BRASS = '#d9b45a' as Tone;
const lighten = (hex: string, f: number): Tone => { const col = new THREE.Color(hex); col.offsetHSL(0, 0, f); return `#${col.getHexString()}` as Tone; };
function finish(k: Kit, out: THREE.Group): THREE.Group { const m = k.build(); smoothNormals(m.geometry); out.add(m); return out; }

export function buildCloak(w: WearDef): THREE.Object3D {
  const k = new Kit(false); const c = w.color as Tone, a = w.accent as Tone, out = new THREE.Group();
  switch (w.style) {
    case 'slicker':
      bodice(k, 0.24, 0.04, 0.04, c).lump(0.16, [0, 0.74, -0.15], c, 5, [1.2, 0.6, 0.8], 0.12, 1);
      for (const y of [0.44, 0.53, 0.62]) k.lump(0.022, [0, y, 0.2], a, 2, [1, 1, 0.6], 0, 0);
      sleeves(out, c, a, 0.014); break;
    case 'mantle':
      backCape(k, c, 0.12, 1.05).loft([[0.5, 0.3, 0.25, 0, 0], [0.58, 0.29, 0.24, 0, 0], [0.66, 0.23, 0.19, 0, 0], [0.72, 0.13, 0.12, 0, 0]], c, 10, [6, 0.05])
        .loft([[0.49, 0.305, 0.255, 0, 0], [0.52, 0.305, 0.255, 0, 0]], a, 10, [6, 0.05]).lump(0.035, [0, 0.69, 0.13], BRASS, 2, [1, 1, 0.6], 0, 0); break;
    case 'poncho':
      k.loft([[0.42, 0.38, 0.32, 0, 0], [0.52, 0.35, 0.29, 0, 0], [0.62, 0.28, 0.23, 0, 0], [0.7, 0.16, 0.14, 0, 0], [0.745, 0.095, 0.095, 0, 0]], c, 8, [4, 0.03])
        .loft([[0.415, 0.385, 0.325, 0, 0], [0.455, 0.375, 0.316, 0, 0]], a, 8, [4, 0.03]); break;
    case 'coat':
      bodice(k, 0.2, 0.05, 0.04, c).loft([[0.415, 0.24, 0.2, 0, 0.006], [0.45, 0.232, 0.194, 0, 0.006]], a, 9);
      for (const s of [-1, 1]) k.tube([[s * 0.07, 0.73, 0.12, 0.026], [s * 0.11, 0.6, 0.19, 0.028], [s * 0.055, 0.47, 0.198, 0.022]], lighten(w.color, 0.12), 4);
      for (const y of [0.36, 0.54]) k.lump(0.022, [0, y, 0.2], BRASS, 2, [1, 1, 0.6], 0, 0);
      sleeves(out, c, a, 0.016); break;
    case 'shawl':
      k.loft([[0.54, 0.25, 0.205, 0, -0.008], [0.61, 0.25, 0.2, 0, -0.008], [0.67, 0.2, 0.165, 0, -0.004], [0.725, 0.12, 0.112, 0, 0]], c, 10, [7, 0.04])
        .loft([[0.4, 0.17, 0.04, 0, -0.205], [0.56, 0.2, 0.045, 0, -0.2]], c, 8, [5, 0.04]).lump(0.05, [0.05, 0.58, 0.2], a, 3, [1, 1, 0.7], 0.15, 0); break;
    case 'robe':
      bodice(k, 0.06, 0.1, 0.04, c).tube([[0, 0.72, 0.13, 0.026], [0, 0.5, 0.188, 0.028], [0, 0.07, 0.36, 0.03]], a, 4);
      sleeves(out, c, a, 0.016, 0.02); break;
    default: // 'cape'
      backCape(k, c, 0.2).loft([[0.67, 0.15, 0.13, 0, 0.004], [0.73, 0.13, 0.115, 0, 0.006]], a, 9, [6, 0.05]).lump(0.032, [0.06, 0.7, 0.13], BRASS, 2, [1, 1, 0.6], 0, 0); break;
  }
  return finish(k, out);
}
/** Wearable hats are authored on the smooth ACNH head (`charHeads.ts`, centre HEAD_C y 1.11, hair crown ~1.47): cloth crowns are
 *  skull-hugging shells (`capMesh`) whose front rim stays above the brows (y > 1.3), and nothing hangs in front of the eyes,
 *  so the 36 degree game camera always sees the face. Brims/peaks are kept short enough that the eye-to-camera ray clears them. */
export function buildHat(w: WearDef): THREE.Object3D {
  const k = new Kit(); const c = w.color as Tone, a = w.accent as Tone;
  const g = new THREE.Group();
  const top = (p: number): number => 1.11 + 0.335 * p;          // crown height of a shell with puff p
  switch (w.style) {
    case 'hood':
      g.add(capMesh({ front: 1.0, side: 2.35, back: 2.75, puff: 1.2, droop: 0.2 }, w.color), capMesh({ front: 1.0, side: 2.35, back: 2.75, puff: 1.23, band: 0.14, droop: 0.2 }, w.accent));
      break;
    case 'souwester':
      g.add(capMesh({ front: 0.88, side: 1.45, back: 1.75, puff: 1.13 }, w.color));
      k.cyl(0.5, 0.05, [0, 1.33, -0.07], c, 12, 0.46).cyl(0.4, 0.05, [0, 1.25, -0.2], c, 10, 0.5); break;
    case 'cap':
      g.add(capMesh({ front: 0.86, side: 1.3, back: 1.55, puff: 1.12 }, w.color));
      k.blob(1, [0, 1.355, 0.39], c, [0.25, 0.028, 0.15], 1).blob(0.035, [0, top(1.12) + 0.01, 0.02], a, [1, 0.6, 1], 1); break;
    case 'crown':
      k.cyl(0.29, 0.12, [0, 1.43, 0.02], c, 10, 0.31);
      for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; k.cyl(0.055, 0.14 + (i % 2) * 0.06, [Math.sin(t) * 0.28, 1.56 + (i % 2) * 0.03, 0.02 + Math.cos(t) * 0.28], a, 4, 0.01); }
      k.blob(0.04, [0, 1.44, 0.33], '#c8384a', [1, 1, 0.6], 1); break;
    case 'wool':
      g.add(capMesh({ front: 0.95, side: 1.4, back: 1.55, puff: 1.14 }, w.color), capMesh({ front: 0.95, side: 1.4, back: 1.55, puff: 1.19, band: 0.24 }, w.accent));
      k.blob(0.085, [0, top(1.14) + 0.06, -0.02], a, [1, 1, 1], 1); break;
    case 'beret':
      g.add(capMesh({ front: 0.86, side: 1.2, back: 1.3, puff: 1.12, band: 0.18 }, w.color));
      k.blob(1, [0.06, 1.45, -0.01], c, [0.44, 0.12, 0.42], 1).cyl(0.018, 0.07, [0.06, 1.58, -0.01], a, 5, 0.012); break;
    case 'tricorn':
      g.add(capMesh({ front: 0.82, side: 1.12, back: 1.25, puff: 1.12 }, w.color));
      k.cyl(0.44, 0.09, [0, 1.37, -0.02], c, 3, 0.6, [0, Math.PI, 0]).cyl(0.03, 0.06, [0, 1.42, 0.32], a, 6, 0.03, [Math.PI / 2, 0, 0]); break;
    case 'flat':
      g.add(capMesh({ front: 0.85, side: 1.28, back: 1.5, puff: 1.12 }, w.color));
      k.blob(1, [0, 1.43, 0.12], c, [0.38, 0.09, 0.34], 1).blob(1, [0, 1.355, 0.38], a, [0.23, 0.025, 0.13], 1); break;
    case 'bandana':
      g.add(capMesh({ front: 0.93, side: 1.5, back: 1.75, puff: 1.105 }, w.color));
      k.blob(0.07, [0, 1.2, -0.39], a, [1.2, 0.9, 0.8], 1).blob(1, [0.06, 1.08, -0.4], c, [0.04, 0.11, 0.025], 1).blob(1, [-0.06, 1.08, -0.4], c, [0.04, 0.11, 0.025], 1); break;
    case 'bonnet':
      g.add(capMesh({ front: 1.0, side: 2.15, back: 2.4, puff: 1.17 }, w.color), capMesh({ front: 1.0, side: 2.15, back: 2.4, puff: 1.27, band: 0.2 }, w.accent));
      k.blob(0.05, [0.27, 0.86, 0.17], a, [1, 1, 1], 1).blob(0.05, [-0.27, 0.86, 0.17], a, [1, 1, 1], 1); break;
    case 'mitre':
      g.add(capMesh({ front: 0.82, side: 1.12, back: 1.25, puff: 1.12, band: 0.2 }, w.accent));
      k.cyl(0.3, 0.5, [0, 1.66, -0.02], c, 4, 0.13, [0, Math.PI / 4, 0]).box([0.05, 0.42, 0.04], [0, 1.64, 0.2], a, [-0.22, 0, 0]).blob(0.05, [0, 1.93, -0.02], a, [1, 1, 1], 1); break;
    case 'cultist':
      g.add(capMesh({ front: 1.02, side: 2.4, back: 2.85, puff: 1.22, droop: 0.25 }, w.color, '#2a1e26'));
      k.cyl(0.2, 0.5, [0, top(1.22) + 0.14, -0.12], c, 8, 0.01, [-0.45, 0, 0]).blob(0.035, [0, 1.42, 0.4], a, [1, 1, 0.5], 1); break;
    default:
      g.add(capMesh({ front: 0.9, side: 1.35, back: 1.55, puff: 1.12 }, w.color)); break;
  }
  if (!k.empty) { const km = k.build(); smoothNormals(km.geometry); g.add(km); }
  return g;
}
export function buildTop(w: WearDef): THREE.Object3D {
  const k = new Kit(false); const c = w.color as Tone, a = w.accent as Tone, out = new THREE.Group();
  switch (w.style) {
    case 'vest':
      bodice(k, 0.36, 0, 0.022, c).tube([[0, 0.69, 0.12, 0.018], [0, 0.55, 0.172, 0.02], [0, 0.37, 0.19, 0.018]], a, 4);
      for (let i = 0; i < 3; i++) k.lump(0.02, [0.035, 0.42 + i * 0.08, 0.18], BRASS, 2, [1, 1, 0.6], 0, 0);
      break;
    case 'tunic':
      bodice(k, 0.26, 0.03, 0.02, c).loft([[0.41, 0.225, 0.185, 0, 0.006], [0.445, 0.218, 0.18, 0, 0.006]], a, 9);
      sleeves(out, c, a); break;
    case 'smock':
      bodice(k, 0.27, 0.06, 0.02, c).lump(0.1, [0, 0.42, 0.172], a, 2, [1.25, 1.7, 0.32], 0.05, 0);
      sleeves(out, c, a); break;
    case 'jerkin':
      bodice(k, 0.34, 0, 0.024, c);
      for (let i = 0; i < 4; i++) k.tube([[-0.035, 0.4 + i * 0.075, 0.176, 0.008], [0.035, 0.43 + i * 0.075, 0.176, 0.008]], a, 4);
      break;
    case 'habit':
      bodice(k, 0.07, 0.08, 0.022, c).loft([[0.12, 0.075, 0.012, 0, 0.29], [0.4, 0.07, 0.012, 0, 0.19], [0.6, 0.064, 0.012, 0, 0.17], [0.7, 0.06, 0.012, 0, 0.125]], a, 6)
        .lump(0.03, [0, 0.55, 0.185], '#ffd877' as Tone, 2, [1, 1.4, 0.5], 0, 0);
      sleeves(out, c, a, 0, 0.02); break;
    default: // 'sweater'
      bodice(k, 0.34, 0, 0.022, c).loft([[0.33, 0.215, 0.175, 0, 0.005], [0.375, 0.211, 0.172, 0, 0.005]], a, 9, [9, 0.01])
        .loft([[0.69, 0.15, 0.135, 0, 0.002], [0.745, 0.11, 0.105, 0, 0.004]], a, 9, [9, 0.01]);
      sleeves(out, c, a); break;
  }
  return finish(k, out);
}
export function buildAccessory(w: WearDef): THREE.Object3D {
  const k = new Kit(); const c = w.color as Tone, a = w.accent as Tone;
  switch (w.style) {
    case 'scarf': k.cyl(0.27, 0.12, [0, 0.84, 0], c, 7, 0.25).box([0.1, 0.4, 0.05], [0.14, 0.6, 0.27], c).box([0.1, 0.05, 0.055], [0.14, 0.5, 0.27], a).box([0.1, 0.05, 0.055], [0.14, 0.66, 0.27], a); break;
    case 'pendant': k.box([0.2, 0.02, 0.02], [0, 0.82, 0.25], '#2a2018', [0, 0, 0.5]).box([0.2, 0.02, 0.02], [0, 0.82, 0.25], '#2a2018', [0, 0, -0.5]).blob(0.07, [0, 0.7, 0.3], c, [1, 1.1, 0.6], 0).blob(0.03, [0, 0.7, 0.34], a, [1, 1, 1], 0); break;
    // face pieces sit on the ACNH face shell (charHeads: eyes at x +-0.116, y 1.16, surface z ~0.36): seated, never floating
    case 'eyepatch':
      k.lump(0.085, [0.118, 1.16, 0.355], '#14100c', 2, [1.05, 0.95, 0.45], 0.04, 1)
        .loft([[1.205, 0.405, 0.38, 0, 0.02], [1.235, 0.405, 0.38, 0, 0.02]], a, 16); break;
    case 'spectacles':
      for (const s of [-1, 1]) { const pts: Array<[number, number, number, number]> = []; for (let i = 0; i <= 12; i++) { const an = (i / 12) * Math.PI * 2; pts.push([s * 0.118 + Math.cos(an) * 0.078, 1.16 + Math.sin(an) * 0.072, 0.385, 0.012]); } k.tube(pts, a, 4); }
      k.tube([[-0.045, 1.17, 0.39, 0.011], [0, 1.185, 0.4, 0.011], [0.045, 1.17, 0.39, 0.011]], a, 4); break;
    case 'charm': k.cyl(0.05, 0.1, [0.34, 0.36, 0.1], a, 5, 0.05).box([0.1, 0.12, 0.1], [0.34, 0.27, 0.1], c).blob(0.045, [0.34, 0.27, 0.1], '#ffd877', [1, 1, 1], 0).box([0.015, 0.14, 0.015], [0.3, 0.4, 0.1], '#2a2018'); break;
    case 'mask':   // a domino mask hugging the face, eye holes over the painted eyes
      k.lump(0.2, [0, 1.165, 0.29], c, 3, [1.45, 0.55, 0.55], 0.03, 1)
        .lump(0.05, [-0.118, 1.165, 0.385], '#0e0c12', 1, [1.1, 0.9, 0.3], 0, 0).lump(0.05, [0.118, 1.165, 0.385], '#0e0c12', 1, [1.1, 0.9, 0.3], 0, 0)
        .tube([[-0.29, 1.2, 0.24, 0.016], [0, 1.255, 0.355, 0.018], [0.29, 1.2, 0.24, 0.016]], a, 4); break;
    default: k.blob(0.07, [0, 0.7, 0.3], c, [1, 1, 1], 0); break;
  }
  return k.build();
}

// ---------------------------------------------------------------- rugs
export function buildRug(kind: 'woven' | 'braid' | 'eye' | 'weeping' | 'stripe' | 'diamond' | 'round', color: string, trim: string): THREE.Object3D {
  const g = new THREE.Group();
  const k = new Kit();
  if (kind !== 'round') k.box([0.98, 0.03, 0.98], [0, 0.02, 0], trim as Tone).box([0.86, 0.04, 0.86], [0, 0.03, 0], color as Tone);
  if (kind === 'woven') for (let i = -1; i <= 1; i++) k.box([0.7, 0.045, 0.08], [0, 0.04, i * 0.24], trim as Tone);
  if (kind === 'stripe') for (let i = -2; i <= 2; i++) k.box([0.1, 0.045, 0.82], [i * 0.17, 0.04, 0], i % 2 ? trim as Tone : color as Tone);
  if (kind === 'diamond') { k.box([0.5, 0.045, 0.5], [0, 0.04, 0], trim as Tone, [0, Math.PI / 4, 0]); k.box([0.26, 0.05, 0.26], [0, 0.045, 0], color as Tone, [0, Math.PI / 4, 0]); }
  if (kind === 'round') k.cyl(0.46, 0.04, [0, 0.025, 0], trim as Tone, 14, 0.46).cyl(0.4, 0.05, [0, 0.03, 0], color as Tone, 14, 0.4).cyl(0.24, 0.055, [0, 0.035, 0], trim as Tone, 14, 0.24).cyl(0.18, 0.06, [0, 0.04, 0], color as Tone, 14, 0.18);
  if (kind === 'braid') k.cyl(0.3, 0.05, [0, 0.03, 0], trim as Tone, 10, 0.3).cyl(0.18, 0.06, [0, 0.03, 0], color as Tone, 10, 0.18);
  g.add(k.build());
  if (kind === 'eye') {
    const sc = new THREE.Mesh(new THREE.CircleGeometry(0.34, 12), basic('#efe4c4'));
    sc.rotation.x = -Math.PI / 2; sc.position.y = 0.062; sc.scale.set(1, 0.7, 1);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.18, 10), basic('#c9a24a'));
    iris.rotation.x = -Math.PI / 2; iris.position.y = 0.066;
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.09, 8), basic('#14100c'));
    pupil.rotation.x = -Math.PI / 2; pupil.position.y = 0.07;
    iris.userData.eyeLook = true; pupil.userData.eyeLook = true;
    g.add(sc, iris, pupil);
    g.userData.eye = [iris, pupil];
  }
  if (kind === 'weeping') {
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.06, 6), basic('#9fb8d8', { transparent: true, opacity: 0.8 }));
      d.rotation.x = -Math.PI / 2; d.position.set(-0.25 + i * 0.25, 0.062, 0.1);
      d.userData.tear = i;
      g.add(d);
    }
  }
  return g;
}
export function animateRug(rug: THREE.Object3D, t: number, px: number, pz: number, rx: number, rz: number): void {
  const eye = rug.userData.eye as THREE.Mesh[] | undefined;
  if (eye) {
    const dx = px - rx, dz = pz - rz;
    const L = Math.min(0.14, Math.hypot(dx, dz) * 0.05) / (Math.hypot(dx, dz) || 1);
    eye[0].position.x = dx * L; eye[0].position.z = dz * L;
    eye[1].position.x = dx * L * 1.5; eye[1].position.z = dz * L * 1.5;
  }
  rug.traverse((o) => { if (o.userData.tear !== undefined) { const i = o.userData.tear as number; const f = (t * 0.25 + i * 0.33) % 1; o.position.z = 0.1 + f * 0.3; (o as THREE.Mesh).scale.setScalar(1 - f * 0.4); } });
}

// ---------------------------------------------------------------- Sanctum finishes (floor / wall tints, shifting eyes, weeping streaks)
interface EyeBit { sc: THREE.Mesh; iris: THREE.Mesh; pupil: THREE.Mesh; g: THREE.Group; base: THREE.Vector3; seed: number; wall: boolean }
export class SanctumFinishFx {
  private overlay = new THREE.Group();
  private eyes: EyeBit[] = [];
  private streaks: THREE.Mesh[] = [];
  private sig = '';
  private floor: THREE.Mesh | null = null;
  private walls: THREE.Mesh | null = null;
  private floorDefault = new THREE.Color('#ffffff');
  private x0 = 1; private w = 12; private yBack = 2; private y0 = 3; private h = 9;
  private floorMap: THREE.Texture | null = null;
  private wallMap: THREE.Texture | null = null;
  private puddles: THREE.Mesh[] = [];
  private wallDefault = new THREE.Color('#c8a07a');
  /** One instance per Sanctum room: `rect` is the room's floor rectangle, `look` its default floor / wall tints. */
  constructor(private root: THREE.Group, private room: string, rect: { x0: number; y0: number; x1: number; y1: number }, look: { floor: string; wall: string }) {
    this.x0 = rect.x0; this.w = rect.x1 - rect.x0 + 1; this.yBack = rect.y0; this.y0 = rect.y0 + 1; this.h = rect.y1 - rect.y0;
    this.floorDefault.set(look.floor); this.wallDefault.set(look.wall);
    root.add(this.overlay);
  }
  private fx(i: number, mul: number, salt: number): number { return this.x0 + 1.2 + (((i * salt) % 17) / 16) * (this.w - 2.4) * mul; }
  private fz(i: number, salt: number): number { return this.y0 + 0.4 + (((i * salt) % 11) / 10) * (this.h - 1.6); }

  private eye(x: number, y: number, z: number, wall: boolean, seed: number, s: number): void {
    const g = new THREE.Group();
    const sc = new THREE.Mesh(new THREE.CircleGeometry(0.22 * s, 10), basic('#efe4c4', { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.12 * s, 8), basic('#c9a24a', { polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.06 * s, 8), basic('#14100c', { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    iris.position.z = 0.002; pupil.position.z = 0.004;
    g.add(sc, iris, pupil);
    if (wall) g.position.set(x, y, z); else { g.position.set(x, 0.02, z); g.rotation.x = -Math.PI / 2; }
    this.overlay.add(g);
    this.eyes.push({ sc, iris, pupil, g, base: g.position.clone(), seed, wall });
  }

  apply(finish: { floor: string; wall: string }): void {
    const sig = `${finish.floor}|${finish.wall}`;
    if (sig === this.sig) return;
    this.sig = sig;
    if (!this.floor) { this.floor = this.root.getObjectByName(`sanctum-floor-${this.room}`) as THREE.Mesh | null; this.walls = this.root.getObjectByName(`sanctum-walls-${this.room}`) as THREE.Mesh | null; }
    const fd = FINISH_BY_ID[finish.floor], wd = FINISH_BY_ID[finish.wall];
    const fm = this.floor?.material as THREE.MeshLambertMaterial | undefined;
    const wm = this.walls?.material as THREE.MeshLambertMaterial | undefined;
    if (fm && !this.floorMap) this.floorMap = fm.map;
    if (wm && !this.wallMap) this.wallMap = wm.map;
    // Pass 7: finishes bring their own 64x64 pattern; no finish restores the original plank / cliff texture and tint
    if (fm) { fm.map = fd ? finishTexture(fd) : this.floorMap; fm.color.copy(fd ? new THREE.Color('#ffffff') : this.floorDefault); fm.needsUpdate = true; }
    if (wm) { wm.map = wd ? finishTexture(wd) : this.wallMap; wm.color.copy(wd ? new THREE.Color('#ffffff') : this.wallDefault); wm.needsUpdate = true; }
    this.overlay.clear(); this.eyes = []; this.streaks = []; this.puddles = [];
    if (fd?.kind === 'weeping') {
      for (let i = 0; i < 12; i++) {
        const m = new THREE.Mesh(new THREE.CircleGeometry(0.2 + (i % 3) * 0.1, 8), basic('#9fb8d8', { transparent: true, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
        m.rotation.x = -Math.PI / 2; m.position.set(this.x0 + 1.2 + (((i * 41) % 19) / 18) * (this.w - 2.6), 0.03, this.fz(i, 29)); m.userData.seed = i;
        this.overlay.add(m); this.puddles.push(m);
      }
    }
    if (fd?.kind === 'eyes') for (let i = 0; i < 14; i++) this.eye(this.fx(i, 1, 37), 0, this.fz(i, 53), false, i, 1);
    if (wd?.kind === 'eyes') for (let i = 0; i < 12; i++) this.eye(this.x0 + 0.6 + i * ((this.w - 1.2) / 11), 0.75 + ((i * 7) % 5) * 0.2, this.yBack + 0.02, true, i + 20, 0.85);
    if (wd?.kind === 'weeping') {
      for (let i = 0; i < 16; i++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 1), basic('#2a3a5a', { transparent: true, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
        m.position.set(this.x0 + 0.4 + i * ((this.w - 0.8) / 15), 1.5, this.yBack + 0.02);
        m.userData.seed = i;
        this.overlay.add(m); this.streaks.push(m);
      }
    }
  }

  update(t: number, px: number, pz: number, visible: boolean): void {
    this.overlay.visible = visible;
    if (!visible) return;
    for (const e of this.eyes) {
      const wob = Math.sin(t * 0.35 + e.seed) * 0.12;
      e.g.position.x = e.base.x + wob;
      if (!e.wall) e.g.position.z = e.base.z + Math.cos(t * 0.3 + e.seed) * 0.1;
      const blink = Math.max(0.12, Math.abs(Math.sin(t * 0.4 + e.seed * 1.7)) ** 0.3);
      e.sc.scale.y = e.iris.scale.y = e.pupil.scale.y = blink > 0.97 ? 0.15 : 1;
      const dx = px - e.g.position.x, dz = e.wall ? 6 : pz - e.g.position.z;
      const len = Math.hypot(dx, dz) || 1;
      const ox = (dx / len) * 0.06;
      const oy = e.wall ? -0.01 : -(dz / len) * 0.06;
      e.iris.position.x = ox; e.iris.position.y = oy;
      e.pupil.position.x = ox * 1.4; e.pupil.position.y = oy * 1.4;
    }
    for (const pd of this.puddles) { const s = 0.8 + Math.sin(t * 0.6 + (pd.userData.seed as number) * 1.3) * 0.25; pd.scale.set(s, s, 1); }
    for (const s of this.streaks) {
      const f = (t * 0.07 + (s.userData.seed as number) * 0.173) % 1;
      s.scale.y = 0.3 + f * 1.1;
      s.position.y = 1.85 - s.scale.y * 0.5;
    }
  }
}

// ---------------------------------------------------------------- Soul-Motes
export class MoteFx {
  readonly group = new THREE.Group();
  private motes: Array<{ core: THREE.Mesh; halo: THREE.Mesh }> = [];
  constructor() {
    for (let i = 0; i < MOTE_SPOTS.length; i++) {
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), basic('#f6ffd8'));
      const halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), basic('#9fe0c0', { transparent: true, opacity: 0.4, depthWrite: false }));
      core.position.set(MOTE_SPOTS[i].x, 0.9, MOTE_SPOTS[i].z);
      halo.position.copy(core.position);
      this.group.add(core, halo);
      this.motes.push({ core, halo });
    }
    this.group.visible = false;
  }
  update(state: SaveState, t: number, onPeninsula: boolean): void {
    const n = wispNight(state.day, state.minuteOfDay);
    const w = state.roster.wisp;
    const active = n >= 0 && onPeninsula && !(w.night === n && w.choice !== '');
    this.group.visible = active;
    if (!active) return;
    const got = w.night === n ? w.got : [];
    this.motes.forEach((m, i) => {
      const on = !got.includes(i);
      m.core.visible = m.halo.visible = on;
      const bob = Math.sin(t * 1.6 + i * 1.3) * 0.16;
      m.core.position.y = 0.95 + bob; m.halo.position.y = 0.95 + bob;
      m.halo.scale.setScalar(1 + Math.sin(t * 2.4 + i) * 0.18);
      m.core.rotation.y = t * 1.5;
    });
  }
}
