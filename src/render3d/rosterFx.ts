import * as THREE from 'three';
import { FINISH_BY_ID, MOTE_SPOTS, wispNight } from '../data/roster';
import type { SaveState } from '../types';
import { applyGcShader } from './gcShader';
import { finishTexture } from './finishTextures';
import { Kit, Tone } from './proceduralModels';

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
export function buildCloak(w: WearDef): THREE.Object3D {
  const k = new Kit();
  switch (w.style) {
    case 'slicker': k.cyl(0.34, 0.6, [0, 0.46, -0.01], w.color as Tone, 6, 0.24).box([0.56, 0.5, 0.06], [0, 0.5, -0.28], w.color as Tone, [0.16, 0, 0]).box([0.5, 0.05, 0.05], [0, 0.82, 0.24], w.accent as Tone).blob(0.04, [0, 0.62, 0.3], w.accent as Tone, [1, 1, 1], 0); break;
    case 'mantle': k.cyl(0.36, 0.6, [0, 0.45, -0.01], w.color as Tone, 6, 0.22).cyl(0.4, 0.07, [0, 0.12, -0.02], w.accent as Tone, 6, 0.4).box([0.14, 0.62, 0.06], [0, 0.5, 0.26], w.accent as Tone).box([0.6, 0.55, 0.06], [0, 0.5, -0.29], w.color as Tone, [0.18, 0, 0]); break;
    case 'cape': k.cyl(0.36, 0.3, [0, 0.7, -0.02], w.color as Tone, 7, 0.25).box([0.56, 0.34, 0.05], [0, 0.6, -0.3], w.color as Tone, [0.14, 0, 0]).cyl(0.28, 0.07, [0, 0.86, -0.01], w.accent as Tone, 7, 0.27); break;
    case 'poncho': k.cyl(0.46, 0.5, [0, 0.55, 0], w.color as Tone, 4, 0.15, [0, Math.PI / 4, 0]).cyl(0.47, 0.06, [0, 0.31, 0], w.accent as Tone, 4, 0.47, [0, Math.PI / 4, 0]); break;
    case 'coat': k.cyl(0.38, 0.66, [0, 0.42, 0], w.color as Tone, 6, 0.3).box([0.54, 0.18, 0.1], [0, 0.78, 0.2], w.accent as Tone).box([0.54, 0.52, 0.06], [0, 0.5, -0.3], w.color as Tone, [0.14, 0, 0]); for (let i = 0; i < 3; i++) k.blob(0.03, [0.05, 0.45 + i * 0.1, 0.29], '#d8b45a', [1, 1, 1], 0); break;
    case 'shawl': k.cyl(0.32, 0.26, [0, 0.76, -0.02], w.color as Tone, 7, 0.23).cyl(0.34, 0.05, [0, 0.62, -0.02], w.accent as Tone, 7, 0.34).box([0.5, 0.4, 0.05], [0, 0.55, -0.29], w.color as Tone, [0.12, 0, 0]); break;
    case 'robe': k.cyl(0.43, 0.84, [0, 0.42, -0.01], w.color as Tone, 7, 0.26).cyl(0.44, 0.07, [0, 0.06, -0.01], w.accent as Tone, 7, 0.44).box([0.07, 0.8, 0.04], [0, 0.46, 0.27], w.accent as Tone).box([0.6, 0.7, 0.06], [0, 0.46, -0.3], w.color as Tone, [0.14, 0, 0]); break;
    default: k.cyl(0.33, 0.55, [0, 0.46, -0.01], w.color as Tone, 6, 0.22).cyl(0.37, 0.12, [0, 0.14, -0.03], w.accent as Tone, 6, 0.33).box([0.54, 0.54, 0.06], [0, 0.5, -0.28], w.color as Tone, [0.18, 0, 0]); break;
  }
  return k.build();
}
export function buildHat(w: WearDef): THREE.Object3D {
  const k = new Kit();
  switch (w.style) {
    case 'hood': k.cyl(0.46, 0.4, [0, 1.2, -0.03], w.color as Tone, 6, 0.1).box([0.4, 0.3, 0.05], [0, 1.0, 0.36], w.accent as Tone).cyl(0.44, 0.16, [0, 1.06, -0.1], w.color as Tone, 7, 0.38); break;
    case 'souwester': k.cyl(0.5, 0.06, [0, 1.19, -0.04], w.color as Tone, 8).cyl(0.34, 0.2, [0, 1.28, -0.02], w.color as Tone, 7, 0.28).box([0.5, 0.05, 0.5], [0, 1.15, -0.34], w.color as Tone, [-0.4, 0, 0]); break;
    case 'cap': k.cyl(0.41, 0.18, [0, 1.27, -0.02], w.color as Tone, 7, 0.34).box([0.34, 0.04, 0.22], [0, 1.2, 0.34], w.color as Tone).box([0.1, 0.06, 0.04], [0, 1.28, 0.4], w.accent as Tone); break;
    case 'crown': k.cyl(0.4, 0.14, [0, 1.3, 0], w.color as Tone, 8, 0.38); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.cyl(0.07, 0.2 + (i % 2) * 0.08, [Math.cos(a) * 0.33, 1.46, Math.sin(a) * 0.33], w.accent as Tone, 4, 0.01); } break;
    case 'wool': k.cyl(0.4, 0.22, [0, 1.27, -0.02], w.color as Tone, 7, 0.32).cyl(0.42, 0.08, [0, 1.17, -0.02], w.accent as Tone, 7, 0.42).blob(0.08, [0, 1.46, -0.02], w.accent as Tone, [1, 1, 1], 0); break;
    case 'beret': k.blob(0.32, [0.06, 1.28, -0.02], w.color as Tone, [1.35, 0.38, 1.35], 0).cyl(0.4, 0.05, [0, 1.17, -0.02], w.color as Tone, 8, 0.4).box([0.04, 0.07, 0.04], [0.06, 1.4, -0.02], w.accent as Tone); break;
    case 'tricorn': k.cyl(0.3, 0.12, [0, 1.28, -0.02], w.color as Tone, 7, 0.27).cyl(0.62, 0.04, [0, 1.2, -0.02], w.color as Tone, 3, 0.62, [0, 0.52, 0]).box([0.5, 0.04, 0.05], [0, 1.2, 0.3], w.accent as Tone).box([0.04, 0.2, 0.04], [0.22, 1.42, -0.02], w.accent as Tone, [0, 0, -0.5]); break;
    case 'flat': k.cyl(0.42, 0.1, [0, 1.24, -0.02], w.color as Tone, 8, 0.4).box([0.34, 0.04, 0.2], [0, 1.2, 0.33], w.accent as Tone); break;
    case 'bandana': k.cyl(0.41, 0.1, [0, 1.17, -0.02], w.color as Tone, 8, 0.41).cyl(0.37, 0.12, [0, 1.25, -0.02], w.color as Tone, 8, 0.3).box([0.12, 0.12, 0.08], [0, 1.18, -0.42], w.accent as Tone).box([0.05, 0.24, 0.03], [0.07, 1.04, -0.44], w.color as Tone, [0, 0, 0.2]).box([0.05, 0.24, 0.03], [-0.07, 1.04, -0.44], w.color as Tone, [0, 0, -0.2]); break;
    case 'bonnet': k.cyl(0.44, 0.3, [0, 1.2, -0.05], w.color as Tone, 7, 0.36).cyl(0.44, 0.06, [0, 1.07, 0.1], w.accent as Tone, 7, 0.44).box([0.5, 0.08, 0.05], [0, 1.0, 0.36], w.accent as Tone); break;
    case 'mitre': k.cyl(0.36, 0.14, [0, 1.2, -0.02], w.accent as Tone, 6, 0.36).cyl(0.34, 0.5, [0, 1.52, -0.02], w.color as Tone, 4, 0.18).box([0.06, 0.46, 0.06], [0, 1.5, 0.24], w.accent as Tone).blob(0.06, [0, 1.8, -0.02], w.accent as Tone, [1, 1, 1], 0); break;
    case 'cultist': k.cyl(0.46, 0.82, [0, 1.36, -0.04], w.color as Tone, 6, 0.05).cyl(0.44, 0.14, [0, 1.02, -0.07], w.color as Tone, 6, 0.4).box([0.34, 0.06, 0.05], [0, 1.02, 0.35], '#0e0c12').box([0.04, 0.4, 0.04], [0, 1.38, 0.28], w.accent as Tone); break;
    default: k.cyl(0.43, 0.15, [0, 1.26, -0.04], w.color as Tone, 7, 0.3); break;
  }
  // Hats were authored for the old chibi head; the sculpted head's hair crest reaches y ~1.5 and poked through every crown.
  // Scale about the head centre and lift so each hat sits ON the hair and reads as a bigger silhouette at the game camera.
  const g = new THREE.Group();
  g.add(k.build());
  g.scale.set(HAT_S, HAT_S, HAT_S * 0.94);
  g.position.set(0, 1.1 * (1 - HAT_S) + 0.1, 0);
  return g;
}
const HAT_S = 1.2;
export function buildTop(w: WearDef): THREE.Object3D {
  const k = new Kit(); const c = w.color as Tone, a = w.accent as Tone;
  switch (w.style) {
    case 'sweater': k.cyl(0.3, 0.46, [0, 0.5, 0], c, 7, 0.26).cyl(0.3, 0.07, [0, 0.52, 0], a, 7, 0.3).cyl(0.31, 0.06, [0, 0.3, 0], a, 7, 0.31).cyl(0.2, 0.1, [0, 0.77, 0], a, 7, 0.2); break;
    case 'vest': k.cyl(0.29, 0.4, [0, 0.5, 0], c, 7, 0.25).box([0.05, 0.38, 0.05], [0, 0.5, 0.27], a); for (let i = 0; i < 3; i++) k.blob(0.03, [0.06, 0.4 + i * 0.1, 0.28], '#d8b45a', [1, 1, 1], 0); break;
    case 'tunic': k.cyl(0.3, 0.52, [0, 0.46, 0], c, 6, 0.25).cyl(0.31, 0.06, [0, 0.4, 0], a, 6, 0.31).box([0.1, 0.1, 0.05], [0.22, 0.34, 0.2], a); break;
    case 'smock': k.cyl(0.34, 0.5, [0, 0.44, 0], c, 8, 0.24).box([0.16, 0.12, 0.04], [0, 0.36, 0.3], a).box([0.5, 0.04, 0.04], [0, 0.66, 0.2], a); break;
    case 'jerkin': k.cyl(0.29, 0.38, [0, 0.5, 0], c, 6, 0.26); for (let i = 0; i < 4; i++) k.box([0.12, 0.016, 0.03], [0, 0.36 + i * 0.09, 0.28], a); break;
    case 'habit': k.cyl(0.34, 0.62, [0, 0.4, 0], c, 6, 0.25).cyl(0.35, 0.05, [0, 0.12, 0], a, 6, 0.35).box([0.14, 0.14, 0.03], [0, 0.56, 0.27], a, [0, 0, 0.78]).blob(0.025, [0, 0.56, 0.29], '#ffd877', [1, 1, 1], 0); break;
    default: k.cyl(0.3, 0.44, [0, 0.5, 0], c, 7, 0.26); break;
  }
  return k.build();
}
export function buildAccessory(w: WearDef): THREE.Object3D {
  const k = new Kit(); const c = w.color as Tone, a = w.accent as Tone;
  switch (w.style) {
    case 'scarf': k.cyl(0.27, 0.12, [0, 0.84, 0], c, 7, 0.25).box([0.1, 0.4, 0.05], [0.14, 0.6, 0.27], c).box([0.1, 0.05, 0.055], [0.14, 0.5, 0.27], a).box([0.1, 0.05, 0.055], [0.14, 0.66, 0.27], a); break;
    case 'pendant': k.box([0.2, 0.02, 0.02], [0, 0.82, 0.25], '#2a2018', [0, 0, 0.5]).box([0.2, 0.02, 0.02], [0, 0.82, 0.25], '#2a2018', [0, 0, -0.5]).blob(0.07, [0, 0.7, 0.3], c, [1, 1.1, 0.6], 0).blob(0.03, [0, 0.7, 0.34], a, [1, 1, 1], 0); break;
    case 'eyepatch': k.box([0.19, 0.16, 0.04], [0.1, 1.07, 0.37], '#14100c').box([0.23, 0.2, 0.025], [0.1, 1.07, 0.355], a).cyl(0.41, 0.045, [0, 1.12, -0.03], a, 8, 0.41); break;
    case 'spectacles': for (const s of [-1, 1]) k.cyl(0.105, 0.04, [s * 0.11, 1.07, 0.38], a, 8, 0.105, [Math.PI / 2, 0, 0]).cyl(0.07, 0.05, [s * 0.11, 1.07, 0.385], '#cfe6f0', 8, 0.07, [Math.PI / 2, 0, 0]); k.box([0.08, 0.025, 0.03], [0, 1.08, 0.38], a); break;
    case 'charm': k.cyl(0.05, 0.1, [0.34, 0.36, 0.1], a, 5, 0.05).box([0.1, 0.12, 0.1], [0.34, 0.27, 0.1], c).blob(0.045, [0.34, 0.27, 0.1], '#ffd877', [1, 1, 1], 0).box([0.015, 0.14, 0.015], [0.3, 0.4, 0.1], '#2a2018'); break;
    case 'mask': k.box([0.48, 0.28, 0.035], [0, 1.03, 0.36], a).box([0.42, 0.22, 0.05], [0, 1.03, 0.375], c).box([0.1, 0.06, 0.02], [-0.1, 1.07, 0.4], '#0e0c12').box([0.1, 0.06, 0.02], [0.1, 1.07, 0.4], '#0e0c12').box([0.12, 0.1, 0.04], [0, 0.94, 0.39], a); break;
    default: k.blob(0.07, [0, 0.7, 0.3], c, [1, 1, 1], 0); break;
  }
  const built = k.build();
  if (w.style === 'eyepatch' || w.style === 'spectacles' || w.style === 'mask') {
    // face pieces are tiny at the game camera: scale them up about the face so they read at 390x844 and 480x320
    const g = new THREE.Group();
    const s = w.style === 'mask' ? 1.55 : 1.7;
    g.add(built);
    g.scale.setScalar(s);
    g.position.set(0, 1.05 * (1 - s) + 0.07, 0.37 * (1 - s) + 0.07); // +z: the sculpted face (eyes to z ~0.45) sits further forward than the old chibi
    return g;
  }
  return built;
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
