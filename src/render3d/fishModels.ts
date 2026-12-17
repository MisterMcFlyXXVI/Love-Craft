import * as THREE from 'three';
import { FISH_BY_ID } from '../data/fishCatalog';
import { ITEMS } from '../data/catalog';
import { Kit, Tone } from './proceduralModels';
import { isSea } from '../data/contentFauna';
import { seaMesh } from './creatureModels';

/**
 * Low-poly vertex-coloured fish for the catch fanfare and the Reliquary tanks.
 * Origin at the body centre, nose toward +X, ~1 unit long (scale per use). Same flat-shaded, baked-AO
 * look as every other prop (built with Kit). Species get a signature feature each; horrors get a wrong one.
 */

const lighten = (hex: string, k: number): Tone => `#${new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), k).getHexString()}`;
const darken = (hex: string, k: number): Tone => `#${new THREE.Color(hex).lerp(new THREE.Color('#000000'), k).getHexString()}`;

export function fishMesh(fishId: string): THREE.Mesh {
  if (isSea(fishId)) return seaMesh(fishId, ITEMS[fishId]?.color ?? '#8899aa');
  const def = FISH_BY_ID[fishId];
  const color = ITEMS[fishId]?.color ?? '#8899aa';
  const k = new Kit();
  const back = color as Tone, belly = lighten(color, 0.55), fin = darken(color, 0.22);
  const shape = def?.shape ?? 'fish';

  if (shape === 'long' || shape === 'anomaly') {
    // sinuous chain of blobs, head to tail
    for (let i = 0; i < 7; i++) {
      const x = 0.42 - i * 0.14, r = (shape === 'anomaly' ? 0.12 : 0.085) * (1 - i * 0.075);
      k.blob(r, [x, 0.02 * Math.sin(i * 1.3), 0.03 * Math.sin(i * 1.3 + 1)], i % 2 ? back : darken(color, 0.1), [1.25, 1, 1], 0);
    }
    k.blob(shape === 'anomaly' ? 0.15 : 0.1, [0.5, 0, 0], back, [1.3, 1, 1], 1);
    k.box([0.5, 0.02, 0.05], [0, 0.07, 0], fin);                                   // dorsal ribbon
    k.box([0.14, 0.12, 0.02], [-0.55, 0, 0], fin, [0, 0, 0.4]);                    // tail
  } else if (shape === 'flat') {
    k.blob(0.3, [0.05, 0, 0], back, [1.45, 0.3, 1.2], 1);
    k.blob(0.2, [0.05, -0.03, 0], belly, [1.2, 0.22, 0.95], 1);
    k.box([0.4, 0.015, 0.03], [-0.52, 0, 0], fin);
    k.box([0.08, 0.1, 0.06], [0.32, 0.12, 0.12], '#fffdf2').box([0.08, 0.1, 0.06], [0.32, 0.12, -0.12], '#fffdf2');
  } else {
    k.blob(0.25, [0.05, 0, 0], back, [1.9, 0.82, 0.7], 1);
    k.blob(0.2, [0.1, -0.08, 0], belly, [1.5, 0.55, 0.6], 1);
    k.box([0.18, 0.3, 0.03], [-0.48, 0, 0], fin, [0, 0, 0.45]).box([0.18, 0.3, 0.03], [-0.48, 0, 0], fin, [0, 0, -0.45]);   // forked tail
    k.box([0.22, 0.16, 0.025], [0.0, 0.2, 0], fin, [0, 0, -0.2]);                                                                // dorsal
    k.box([0.14, 0.05, 0.12], [0.15, -0.1, 0.17], fin, [0.4, 0, 0]).box([0.14, 0.05, 0.12], [0.15, -0.1, -0.17], fin, [-0.4, 0, 0]); // pectorals
  }
  // eyes (white + dark pupil) unless a species replaces them
  if (fishId !== 'ocular_lamprey' && fishId !== 'the_sleeper_below' && fishId !== 'barreleye' && shape !== 'flat') {
    for (const s of [-1, 1]) k.blob(0.035, [0.4, 0.05, s * 0.1], '#fffdf2', [1, 1, 1], 0).blob(0.018, [0.43, 0.05, s * 0.115], 'eyeDark', [1, 1, 1], 0);
  }

  switch (fishId) {
    case 'atlantic_mackerel': for (let i = 0; i < 6; i++) k.box([0.04, 0.02, 0.3], [-0.15 + i * 0.1, 0.17 - Math.abs(i - 2.5) * 0.012, 0], '#243a4a'); break;
    case 'striped_bass': for (let i = 0; i < 5; i++) k.box([0.5, 0.018, 0.015], [0, 0.04 + i * 0.0, 0], '#2b3a3a', [0, 0, 0]); break;
    case 'bluefish': k.box([0.2, 0.05, 0.2], [0.35, -0.04, 0], '#f4efe0'); break;                                      // jaw
    case 'sea_robin': for (const s of [-1, 1]) k.box([0.34, 0.03, 0.22], [0.12, -0.02, s * 0.3], '#e08a54', [0, s * 0.4, 0]); break; // big pectoral fans
    case 'monkfish': k.blob(0.22, [0.28, 0, 0], darken(color, 0.1), [1.3, 0.35, 1.5], 1).cyl(0.012, 0.3, [0.35, 0.28, 0], '#6b4528', 3).blob(0.05, [0.37, 0.45, 0], '#ffd877', [1, 1, 1], 0); break; // lure
    case 'giant_oarfish': for (let i = 0; i < 6; i++) k.box([0.02, 0.2, 0.02], [0.3 - i * 0.1, 0.17, 0], '#c0392b'); break;       // red crest
    case 'coelacanth': case 'whispering_coelacanth':
      for (const s of [-1, 1]) { k.blob(0.07, [0.1, -0.12, s * 0.2], fin, [1.6, 0.5, 0.8], 0).blob(0.07, [-0.2, -0.1, s * 0.2], fin, [1.4, 0.5, 0.8], 0); }
      for (let i = 0; i < 8; i++) k.blob(0.016, [-0.1 + (i % 4) * 0.1, 0.1, (i < 4 ? 1 : -1) * 0.12], '#d8cfb8', [1, 1, 1], 0); // pale flecks
      if (fishId === 'whispering_coelacanth') for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.box([0.01, 0.12, 0.02], [0.28 - i * 0.05, 0, s * 0.17], '#d9a43d');   // choir of gill slits
      break;
    case 'ocular_lamprey':
      for (let i = 0; i < 7; i++) k.blob(0.04, [0.34 - i * 0.12, 0.06, 0], '#f2e8c9', [1, 1, 1], 0).blob(0.02, [0.34 - i * 0.12, 0.085, 0], '#7a1d12', [1, 1, 1], 0);
      k.cyl(0.07, 0.04, [0.58, 0, 0], '#d8cfb8', 8, 0.05, [0, 0, Math.PI / 2]);                                           // round sucker mouth
      break;
    case 'whispering_pale_skate':
      for (let i = 0; i < 6; i++) { k.box([0.02, 0.012, 0.5], [0.28 - i * 0.1, 0.05, 0], '#efe4c4'); }                      // ribs you can see through the pale skin
      k.blob(0.05, [0.4, 0.07, 0.1], '#d9a43d', [1, 1, 1], 0).blob(0.05, [0.4, 0.07, -0.1], '#d9a43d', [1, 1, 1], 0);
      break;
    case 'barnacle_crowned_hagfish':
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.cyl(0.001, 0.07, [0.38, 0.08 + Math.sin(a) * 0.04, Math.cos(a) * 0.06], '#e8e0d0', 5, 0.035); }
      for (let i = 0; i < 4; i++) k.blob(0.05, [0.1 - i * 0.14, 0.02, 0.0], i % 2 ? '#7a5fb0' : '#3f9a9a', [1.2, 1, 1], 0);   // iridescent oil sheen
      break;
    case 'six_jawed_trench_eel':
      for (let r = 0; r < 3; r++) k.cyl(0.17 - r * 0.04, 0.03, [0.62 + r * 0.03, 0, 0], r % 2 ? '#efe4c4' : '#6d6e66', 6, 0.17 - r * 0.04, [0, 0, Math.PI / 2]);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.cyl(0.001, 0.1, [0.74, Math.sin(a) * 0.12, Math.cos(a) * 0.12], '#efe4c4', 4, 0.018, [0, 0, Math.PI / 2]); }
      for (let i = 0; i < 6; i++) k.cyl(0.001, 0.16, [0.3 - i * 0.13, 0.17, 0], '#7a3b2a', 4, 0.03);                         // fin ridges
      break;
    case 'drowned_herald':
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; k.cyl(0.001, 0.3, [0.46, 0.14 + Math.sin(a) * 0.18, Math.cos(a) * 0.18], '#d8cfb8', 4, 0.02, [Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4 - 0.5]); }
      for (let i = 0; i < 5; i++) k.blob(0.04, [0.56, 0.02 + (i % 2) * 0.07, (i - 2) * 0.055], '#ffd877', [1, 1, 1], 0);      // too many eyes
      break;
    case 'three_eyed_haddock': k.blob(0.04, [0.46, 0.18, 0], '#fffdf2', [1, 1, 1], 0).blob(0.02, [0.49, 0.18, 0], 'eyeDark', [1, 1, 1], 0); break;
    case 'lantern_eel': k.blob(0.05, [0.5, 0.12, 0], '#ffd877', [1, 1, 1], 0); k.cyl(0.008, 0.16, [0.52, 0.2, 0], '#6b4528', 3); break;
    // ---- Abyssal Grotto species
    case 'fangtooth':
      for (let i = 0; i < 6; i++) for (const t of [-1, 1]) k.cyl(0.001, 0.12, [0.42 + (i % 2) * 0.03, t * 0.07, (i - 2.5) * 0.034], '#f4efe0', 3, 0.014, [0, 0, t * 0.1]);
      k.blob(0.1, [0.4, 0.05, 0], darken(color, 0.15), [1.2, 1.1, 1.1], 0);
      break;
    case 'barreleye':
      k.blob(0.16, [0.28, 0.1, 0], '#cfeedd', [1.3, 0.9, 1.0], 1);                                                       // clear dome head
      for (const sd of [-1, 1]) k.blob(0.05, [0.32, 0.12, sd * 0.07], '#6aff9a', [1.2, 1, 1], 0);                       // green barrel eyes glowing inside it
      break;
    case 'gulper_eel':
      k.blob(0.22, [0.5, -0.02, 0], '#17171c', [1.1, 0.9, 1.1], 1).box([0.42, 0.04, 0.34], [0.58, -0.17, 0], '#4a1b1b', [0, 0, 0.35]);   // vast open mouth
      k.blob(0.04, [-0.62, 0, 0], '#7af0e0', [1, 1, 1], 0);                                                              // glowing tail tip
      break;
    case 'deep_anglerfish':
      k.cyl(0.012, 0.34, [0.4, 0.28, 0], '#2a2a2a', 3, 0.008, [0, 0, -0.9]).blob(0.07, [0.56, 0.46, 0], '#7af0e0', [1, 1, 1], 1);   // the lantern
      for (let i = 0; i < 5; i++) k.cyl(0.001, 0.1, [0.5 + (i % 2) * 0.02, -0.06, (i - 2) * 0.05], '#f4efe0', 3, 0.012, [0, 0, 0.2]);
      break;
    case 'sunken_choir_angler':
      for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.3; k.cyl(0.008, 0.34 + (i % 3) * 0.08, [0.36, 0.22, a * 0.28], '#2a3350', 3, 0.006, [a * 0.7, 0, -0.7]); k.blob(0.045, [0.54, 0.4 + (i % 3) * 0.05, a * 0.45], i % 2 ? '#7af0e0' : '#b69bff', [1, 1, 1], 0); }
      k.cyl(0.001, 0.12, [0.46, -0.08, 0], '#f4efe0', 4, 0.04, [0, 0, 0.1]);
      break;
    case 'ink_veiled_lurker':
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; k.cyl(0.001, 0.5, [-0.4 + Math.cos(a) * 0.2, 0.0, Math.sin(a) * 0.3], '#0e0c14', 4, 0.03, [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5]); }   // ink veil
      for (let i = 0; i < 5; i++) k.blob(0.035, [0.3, 0.08, (i - 2) * 0.12], '#e8e0a0', [1, 1, 1], 0);
      break;
    case 'the_sleeper_below':
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.cyl(0.001, 0.5, [0.3 + Math.cos(a) * 0.1, Math.sin(a) * 0.14, Math.cos(a * 1.7) * 0.2], '#3b315c', 4, 0.05, [Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9]); }
      k.blob(0.13, [0.5, 0.0, 0], '#e8e0a0', [1, 1, 1], 1).blob(0.06, [0.6, 0.0, 0], '#04141a', [0.6, 1.4, 1], 0);        // one huge closing eye
      break;
    default: break;
  }
  return k.build();
}

/** Held-aloft / tank scale (tile units of length) for a species, so a Giant Oarfish looks bigger than a Smelt. */
export function fishDisplayLength(fishId: string, held: boolean): number {
  const size = FISH_BY_ID[fishId]?.shadow ?? 'small';
  const base = { tiny: 0.38, small: 0.5, medium: 0.64, large: 0.82, huge: 1.0, anomaly: 1.1 }[size];
  return held ? base * 1.35 : base * 0.5;
}
