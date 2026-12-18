import * as THREE from 'three';
import { heightSway } from './sway';
import { Kit, Tone } from './proceduralModels';
import type { TreeSpecies } from '../data/orchard';

/**
 * Pass 12: sculpted fruit and spore trees. Every species has a buttressed, ridged trunk with root flares, real limbs,
 * lumpy canopy clusters and its own hanging fruit: stalked plums, teardrop figs, glowing spore pods under mushroom
 * caps, split pomegranates. `stage`: sapling (young), bare (regrowing), ripe (fruit showing).
 */
const shade = (hex: string, f: number): Tone => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number): number => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}` as Tone;
};

function trunk(k: Kit, t: Tone, h: number, lean: number, flare: number): void {
  // buttressed, ridged stem
  k.loft([[0, 0.3 * flare, 0.27 * flare, 0, 0], [0.08, 0.2 * flare, 0.19 * flare, 0, 0], [h * 0.4, 0.13, 0.12, lean * 0.4, 0], [h * 0.8, 0.11, 0.1, lean * 0.8, 0], [h, 0.08, 0.075, lean, 0]], t, 8, [4, 0.14]);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.5;
    k.tube([[Math.cos(a) * 0.1, 0.22, Math.sin(a) * 0.1, 0.06], [Math.cos(a) * 0.26 * flare, 0.05, Math.sin(a) * 0.26 * flare, 0.045], [Math.cos(a) * 0.42 * flare, 0.012, Math.sin(a) * 0.42 * flare, 0.025]], t, 4);
  }
}

export function buildTree(sp: TreeSpecies, stage: 'sapling' | 'bare' | 'ripe'): THREE.Object3D {
  const m = buildTreeRaw(sp, stage);
  heightSway(m.geometry, stage === 'sapling' ? 0.05 : 0.09, stage === 'sapling' ? 0.35 : 0.42, 1.4);
  if (stage !== 'sapling') m.scale.setScalar(1.22);          // trees read small at the game camera
  return m;
}
function buildTreeRaw(sp: TreeSpecies, stage: 'sapling' | 'bare' | 'ripe'): THREE.Mesh {
  const k = new Kit();
  const t = sp.trunk as Tone, l1 = sp.leaf as Tone, l2 = sp.leaf2 as Tone, l3 = shade(sp.leaf, 0.78), fruit = sp.fruitColor as Tone;
  const seed = sp.id.length * 3.7;
  if (stage === 'sapling') {
    k.loft([[0, 0.13, 0.12, 0, 0], [0.05, 0.07, 0.07, 0, 0], [0.5, 0.035, 0.035, 0.03, 0]], t, 6);
    k.tube([[0.03, 0.34, 0, 0.018], [0.15, 0.5, 0.05, 0.012]], t, 4).tube([[0.02, 0.42, 0, 0.016], [-0.14, 0.58, -0.04, 0.012]], t, 4);
    for (const [x, y, z, s] of [[0.03, 0.62, 0, 1], [0.17, 0.54, 0.06, 0.8], [-0.15, 0.62, -0.04, 0.85], [0.0, 0.7, 0.07, 0.7]] as const) k.lump(0.12 * s, [x, y, z], l1, seed + x * 9, [1.3, 0.5, 1], 0.25, 0);
    return k.build();
  }
  const spore = sp.id === 'lantern_spore', pom = sp.id === 'veil_pomegranate', fig = sp.id === 'pale_fig';
  if (spore) {
    // fungal tree: pale ribbed stalk, layered mushroom caps with gill undersides, pods dangling from the rims
    trunk(k, shade(sp.trunk, 1.5), 1.05, 0.06, 1.1);
    k.loft([[1.02, 0.5, 0.48, 0.06, 0], [1.1, 0.7, 0.66, 0.06, 0], [1.24, 0.58, 0.55, 0.06, 0], [1.34, 0.2, 0.2, 0.06, 0]], l1, 10, [7, 0.1]);   // main cap
    k.loft([[1.0, 0.36, 0.34, 0.06, 0], [1.04, 0.54, 0.5, 0.06, 0]], l3, 10, [14, 0.14]);                                                        // gill ring under it
    k.tube([[0.1, 0.7, 0.04, 0.05], [0.34, 0.86, 0.08, 0.04], [0.5, 0.98, 0.1, 0.03]], shade(sp.trunk, 1.5), 4);
    k.loft([[0.98, 0.26, 0.25, 0.52, 0.1], [1.04, 0.38, 0.36, 0.52, 0.1], [1.12, 0.3, 0.28, 0.52, 0.1], [1.17, 0.08, 0.08, 0.52, 0.1]], l2, 8, [5, 0.1]);  // side cap
    for (const [x, z] of [[0.3, 0.35], [-0.35, 0.3], [-0.1, -0.42]] as const) k.lump(0.075, [x + 0.06, 1.3, z], l2, seed + x * 7, [1.5, 0.5, 1.5], 0.2, 0);  // cap warts
    if (stage === 'ripe') {
      const pods: Array<[number, number, number]> = [[0.34, 0.98, 0.38], [-0.3, 1.0, 0.42], [-0.45, 0.96, -0.06], [0.5, 0.92, -0.2], [0.1, 0.98, -0.45], [0.68, 0.84, 0.12]];
      for (const [x, y, z] of pods) {
        k.tube([[x + 0.06, y + 0.1, z, 0.012], [x + 0.06, y + 0.02, z, 0.01]], l3, 3);
        k.lump(0.14, [x + 0.06, y - 0.09, z], fruit, x * 11, [0.85, 1.3, 0.85], 0.15, 0);                 // glowing spore pod
        k.lump(0.055, [x + 0.06, y - 0.01, z], '#fffbd0', 1, [1, 0.8, 1], 0.1, 0);                       // bright cap on the pod
      }
    }
    return k.build();
  }
  const h = pom ? 0.95 : fig ? 0.82 : 0.9, lean = pom ? 0.16 : fig ? -0.1 : 0.05;
  trunk(k, t, h, lean, pom ? 1.2 : 1);
  // limbs to the canopy clusters (Pomegranate twists; Fig spreads wide and low)
  const heads: Array<[number, number, number, number]> = fig
    ? [[0.5, 1.12, 0.1, 0.4], [-0.5, 1.08, -0.08, 0.38], [0.02, 1.32, 0.34, 0.36], [0.05, 1.3, -0.38, 0.34], [0.0, 1.5, 0.0, 0.4]]
    : pom ? [[0.42, 1.3, 0.1, 0.34], [-0.34, 1.4, -0.1, 0.34], [0.1, 1.62, 0.3, 0.3], [0.05, 1.74, -0.1, 0.32]]
    : [[0.44, 1.2, 0.12, 0.38], [-0.42, 1.24, -0.1, 0.38], [0.05, 1.5, 0.3, 0.34], [0.02, 1.5, -0.34, 0.34], [0.06, 1.7, 0.0, 0.36]];
  for (const [x, y, z] of heads) k.tube([[lean * 0.9, h * 0.88, 0, 0.065], [x * 0.5 + lean * 0.5, (y + h) * 0.5 - 0.02, z * 0.5, 0.045], [x * 0.9, y - 0.06, z * 0.9, 0.025]], t, 5);
  heads.forEach(([x, y, z, r], i) => {
    k.lump(r, [x, y, z], i % 2 ? l1 : l2, seed + i * 1.9, [1.2, 0.85, 1.2], 0.3, 1);
    k.lump(r * 0.62, [x * 1.05 + 0.1, y - 0.1, z * 1.05 - 0.06], l3, seed + i * 3.1, [1.1, 0.8, 1.1], 0.3, 0);
    if (pom) k.lump(r * 0.4, [x - 0.08, y + 0.14, z + 0.1], shade(sp.leaf2, 1.2), seed + i, [1, 0.7, 1], 0.3, 0);   // blossom-lit tips
  });
  if (stage === 'ripe') {
    const spots: Array<[number, number, number]> = fig
      ? [[0.52, 0.86, 0.34], [-0.5, 0.82, 0.26], [0.2, 1.1, 0.52], [-0.28, 1.04, -0.42], [0.5, 0.9, -0.3], [-0.06, 1.2, 0.42]]
      : pom ? [[0.5, 1.08, 0.32], [-0.4, 1.16, 0.3], [0.22, 1.4, 0.5], [-0.34, 1.22, -0.3], [0.5, 1.2, -0.2]]
      : [[0.52, 0.96, 0.34], [-0.5, 1.0, 0.3], [0.2, 1.28, 0.5], [-0.28, 1.24, -0.42], [0.5, 1.02, -0.3], [-0.06, 1.4, 0.44]];
    spots.forEach(([x, y, z], i) => {
      k.tube([[x, y + 0.14, z, 0.012], [x, y + 0.05, z, 0.01]], l3, 3);                                 // stalk
      if (fig) k.lump(0.12, [x, y - 0.05, z], fruit, i * 4.1, [0.8, 1.3, 0.8], 0.14, 0).lump(0.03, [x, y - 0.17, z], shade(sp.fruitColor, 0.7), i, [1, 0.8, 1], 0.1, 0);
      else if (pom) {
        k.lump(0.15, [x, y - 0.08, z], fruit, i * 3.3, [1, 1, 1], 0.12, 1);
        k.tube([[x - 0.05, y + 0.04, z, 0.02], [x, y + 0.075, z, 0.028], [x + 0.05, y + 0.04, z, 0.02]], shade(sp.fruitColor, 0.6), 4);   // crowned calyx
        k.lump(0.03, [x + 0.08, y - 0.04, z + 0.09], '#fff0c8', i, [1, 1, 0.5], 0.1, 0);                                              // split showing seeds
      } else {
        k.lump(0.14, [x, y - 0.07, z], fruit, i * 3.3, [1, 1.1, 1], 0.12, 0);                           // plum
        k.lump(0.04, [x - 0.05, y + 0.0, z + 0.1], shade(sp.fruitColor, 1.5), i, [1, 0.6, 0.5], 0.1, 0);  // bloom highlight
      }
    });
  }
  return k.build();
}
