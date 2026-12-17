import * as THREE from 'three';
import { Kit } from './proceduralModels';

/** Pass 12: Armitage's field post (stage 0 tent + table, stage 1 striped canopy + banner) and the Stitch-Sisters' Atelier. Origin = footprint centre. */
export function buildFieldPost(stage: 0 | 1): THREE.Object3D {
  const k = new Kit();
  const canvas = '#d8c9a2', stripe = '#8a3a34', wood = '#6b4528', dark = '#3a2a20';
  // field table with specimen trays
  k.box([1.5, 0.08, 0.7], [0, 0.62, 0.15], '#8c6a3d').box([0.08, 0.6, 0.08], [-0.65, 0.3, 0.38], wood).box([0.08, 0.6, 0.08], [0.65, 0.3, 0.38], wood)
    .box([0.08, 0.6, 0.08], [-0.65, 0.3, -0.08], wood).box([0.08, 0.6, 0.08], [0.65, 0.3, -0.08], wood);
  k.box([0.34, 0.05, 0.26], [-0.4, 0.69, 0.15], '#9fb8a0').box([0.3, 0.05, 0.22], [0.1, 0.69, 0.2], '#c9b27a').lump(0.1, [0.45, 0.76, 0.12], '#b98a62', 3, [1.2, 0.8, 1], 0.2, 1);
  k.box([0.5, 0.3, 0.4], [-1.1, 0.15, 0.05], '#7a5a34').box([0.4, 0.26, 0.34], [-1.05, 0.43, 0.1], '#6a4c2c', [0, 0.3, 0]);
  if (stage === 0) {
    // lean-to: two canvas slopes over the table
    k.box([0.06, 1.7, 0.06], [-0.95, 0.85, -0.35], wood).box([0.06, 1.7, 0.06], [0.95, 0.85, -0.35], wood);
    k.box([2.1, 0.05, 1.25], [0, 1.58, -0.02], canvas, [0.42, 0, 0]).box([2.1, 0.5, 0.04], [0, 1.0, -0.42], canvas);
    k.tube([[-1.05, 1.7, -0.5, 0.035], [1.05, 1.7, -0.5, 0.035]], wood, 5);
  } else {
    // established post: peaked striped canopy, banner, lanterns, a second crate stack
    for (const sx of [-1.25, 1.25]) for (const sz of [-0.7, 0.7]) k.box([0.08, 1.9, 0.08], [sx, 0.95, sz], wood);
    for (let i = 0; i < 6; i++) {
      const x0 = -1.25 + i * 0.4167;
      const c = i % 2 ? canvas : stripe;
      k.box([0.4167, 0.05, 1.0], [x0 + 0.21, 2.02, -0.42], c, [0.5, 0, 0]).box([0.4167, 0.05, 1.0], [x0 + 0.21, 2.02, 0.42], c, [-0.5, 0, 0]);
      k.box([0.4167, 0.34, 0.04], [x0 + 0.21, 1.72, -0.83], c).box([0.4167, 0.34, 0.04], [x0 + 0.21, 1.72, 0.83], c);
    }
    k.box([2.6, 0.06, 0.06], [0, 2.3, 0], wood);
    k.tube([[1.45, 0.0, 0.0, 0.05], [1.45, 1.4, 0.0, 0.04], [1.45, 2.5, 0.0, 0.03]], wood, 5);
    k.box([0.05, 0.9, 0.5], [1.48, 2.0, 0.28], '#2a6a64').box([0.05, 0.14, 0.5], [1.48, 1.5, 0.28], '#d6a82e');
    for (const sx of [-1.25, 1.25]) { k.box([0.02, 0.3, 0.02], [sx, 1.75, 0.7], dark); k.lump(0.1, [sx, 1.56, 0.7], '#ffcf6a', 1, [0.8, 1.1, 0.8], 0.1, 1); }
    k.box([0.45, 0.35, 0.4], [-1.15, 0.18, -0.4], '#7a5a34').box([0.4, 0.3, 0.36], [-1.1, 0.5, -0.38], '#6a4c2c', [0, 0.4, 0]).box([0.6, 0.18, 0.4], [1.05, 0.09, 0.45], '#7a5a34');
  }
  return k.build();
}

export function buildAtelier(): THREE.Object3D {
  const k = new Kit();
  const wall = '#c9a8b0', trim = '#4a2c44', roof = '#7a3a66';
  k.box([2.6, 1.3, 1.9], [0, 0.65, 0], wall).box([2.7, 0.12, 2.0], [0, 0.04, 0], '#6b4a3a');
  // pitched roof from two slopes + eave band
  k.box([2.9, 0.1, 1.45], [0, 1.72, -0.58], roof, [0.6, 0, 0]).box([2.9, 0.1, 1.45], [0, 1.72, 0.58], roof, [-0.6, 0, 0]);
  k.box([2.9, 0.08, 0.12], [0, 2.1, 0], trim);
  // striped shop awning over the door side
  for (let i = 0; i < 6; i++) k.box([0.5, 0.05, 0.7], [-1.25 + i * 0.5, 1.16, 1.25], i % 2 ? '#f0d0e0' : '#a8447a', [0.5, 0, 0]);
  k.box([0.06, 1.1, 0.06], [-1.45, 0.55, 1.5], trim).box([0.06, 1.1, 0.06], [1.45, 0.55, 1.5], trim);
  k.box([0.6, 0.95, 0.06], [0, 0.5, 0.96], trim).box([0.9, 0.5, 0.06], [-0.95, 0.75, 0.96], '#e7d49a').box([0.9, 0.5, 0.06], [0.95, 0.75, 0.96], '#e7d49a');
  // mannequin + bolt of cloth out front
  k.cyl(0.07, 1.1, [1.9, 0.55, 1.0], wood2(), 5).lump(0.2, [1.9, 1.2, 1.0], '#a8447a', 5, [1, 1.2, 0.8], 0.18, 1).lump(0.1, [1.9, 1.52, 1.0], '#e7c9b0', 2, [1, 1, 1], 0.1, 1);
  k.cyl(0.13, 0.7, [-1.85, 0.2, 1.05], '#3d3a5c', 8, 0.13, [0, 0, Math.PI / 2]).cyl(0.13, 0.6, [-1.85, 0.45, 1.05], '#d6a82e', 8, 0.13, [0, 0, Math.PI / 2]);
  k.box([0.3, 0.5, 0.3], [1.0, 1.5, -0.3], '#5a3a40'); // chimney
  return k.build();
}
const wood2 = (): '#6b4528' => '#6b4528';
