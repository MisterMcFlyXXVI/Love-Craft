import * as THREE from 'three';
import { Kit, Tone } from './proceduralModels';
import type { TreeSpecies } from '../data/orchard';

/** Pass 11: vertex-coloured fruit / spore trees. `stage`: sapling (young), bare (regrowing), ripe (fruit showing). */
export function buildTree(sp: TreeSpecies, stage: 'sapling' | 'bare' | 'ripe'): THREE.Object3D {
  const k = new Kit();
  const t = sp.trunk as Tone, l1 = sp.leaf as Tone, l2 = sp.leaf2 as Tone;
  if (stage === 'sapling') {
    k.cyl(0.05, 0.5, [0, 0.25, 0], t, 5, 0.04).blob(0.2, [0, 0.58, 0], l1, [1, 0.9, 1], 1).blob(0.12, [0.1, 0.72, 0.04], l2, [1, 1, 1], 0);
    return k.build();
  }
  const spore = sp.id === 'lantern_spore';
  k.cyl(0.13, 0.9, [0, 0.45, 0], t, 6, 0.09).cyl(0.07, 0.4, [0.12, 0.95, 0], t, 5, 0.05, [0, 0, -0.5]);
  if (spore) {
    k.blob(0.55, [0, 1.35, 0], l1, [1.25, 0.55, 1.25], 1).blob(0.38, [0.1, 1.62, -0.05], l2, [1.2, 0.5, 1.2], 1);
  } else {
    k.blob(0.5, [0, 1.35, 0], l1, [1.1, 0.95, 1.1], 1).blob(0.36, [0.32, 1.1, 0.14], l2, [1, 0.9, 1], 1).blob(0.34, [-0.3, 1.2, -0.14], l1, [1, 0.9, 1], 1).blob(0.28, [0.02, 1.7, 0.02], l2, [1, 0.9, 1], 1);
  }
  if (stage === 'ripe') {
    const spots: Array<[number, number, number]> = [[0.34, 1.2, 0.4], [-0.32, 1.12, 0.36], [0.05, 1.5, 0.48], [0.46, 1.38, -0.14], [-0.44, 1.34, -0.08]];
    for (const p of spots) {
      k.blob(spore ? 0.085 : 0.075, [p[0], p[1], p[2]], sp.fruitColor as Tone, spore ? [1, 1.35, 1] : [1, 1, 1], spore ? 1 : 0);
    }
  }
  return k.build();
}
