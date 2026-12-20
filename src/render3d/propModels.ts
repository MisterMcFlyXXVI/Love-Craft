import * as THREE from 'three';
import { Kit, type Tone } from './proceduralModels';
import { ITEMS } from '../data/catalog';
import { bugFormRig } from './creatureModels';

/**
 * Chunky low-poly landmark / furniture / creature builders for the 3D world. Same conventions as
 * proceduralModels.ts: Y-up, front faces +Z, 1 unit = 1 tile, origin at the footprint centre on the ground,
 * flat-shaded vertex colours with cheap baked AO. These are procedural (no .glb) - only the six hero
 * props are baked in Blender.
 */
type V3 = [number, number, number];

export function lighthouse(): THREE.Mesh {
  const k = new Kit();
  k.cyl(0.85, 0.4, [0, 0.2, 0], 'stoneDark', 8).cyl(0.62, 1.1, [0, 0.95, 0], '#efe4c4', 8, 0.55);
  k.cyl(0.575, 0.55, [0, 1.85, 0], '#b8553c', 8, 0.5).cyl(0.52, 0.8, [0, 2.5, 0], '#efe4c4', 8, 0.45);
  k.cyl(0.47, 0.5, [0, 3.15, 0], '#b8553c', 8, 0.42).cyl(0.62, 0.12, [0, 3.45, 0], 'slate', 8);
  k.cyl(0.36, 0.55, [0, 3.78, 0], '#ffd877', 8).cyl(0.5, 0.5, [0, 4.3, 0], '#b8553c', 8, 0);
  k.blob(0.09, [0, 4.62, 0], 'glow').box([0.28, 0.5, 0.06], [0, 0.65, 0.58], 'door');
  return k.build();
}

export function workbench(): THREE.Mesh {
  const k = new Kit();
  k.box([1.0, 0.1, 0.66], [0, 0.78, 0], 'plank');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box([0.1, 0.74, 0.1], [sx * 0.42, 0.37, sz * 0.26], 'timberDark');
  k.box([0.9, 0.06, 0.5], [0, 0.3, 0], 'timber');
  k.box([0.26, 0.05, 0.1], [-0.25, 0.86, 0.1], 'stone').box([0.07, 0.16, 0.07], [-0.25, 0.94, 0.1], 'timberDark');
  k.cyl(0.08, 0.2, [0.2, 0.93, -0.05], '#d8d0b8', 6).blob(0.05, [0.2, 1.06, -0.05], 'glow');
  k.box([0.34, 0.03, 0.08], [0.05, 0.84, 0.22], '#9aa0a6', [0, 0.3, 0]);
  return k.build();
}

export function sunkenBoat(): THREE.Mesh {
  const k = new Kit();
  const t: V3 = [0.18, -0.1, 0.12];
  k.box([1.9, 0.5, 0.85], [0, 0.18, 0], '#4a3a2c', t).box([1.6, 0.12, 0.6], [0.05, 0.52, 0], '#2f261e', t);
  for (let i = -3; i <= 3; i++) k.box([0.07, 0.55, 0.92], [i * 0.25, 0.48, 0], 'timberDark', t);
  k.cyl(0.07, 0.9, [-0.3, 0.7, 0.05], 'timberDark', 5, 0.05, [0.3, 0, -0.35]);
  k.cyl(0.14, 0.08, [0.85, 0.2, 0.55], 'rust', 8, 0.14, [1.2, 0, 0.4]);
  for (let j = 0; j < 6; j++) k.blob(0.07, [-0.6 + j * 0.22, 0.12 + (j % 3) * 0.08, 0.45], '#a8a392', [1, 0.7, 1], 0);
  return k.build();
}

export function idol(): THREE.Mesh {
  const k = new Kit();
  k.box([0.9, 0.3, 0.9], [0, 0.15, 0], 'stoneDark').box([0.62, 0.85, 0.52], [0, 0.72, 0], 'stone', [0, 0.1, 0]);
  k.blob(0.32, [0, 1.35, 0], 'stone', [0.9, 1.2, 0.85]);
  for (let i = 0; i < 4; i++) k.cyl(0.06, 0.5, [-0.18 + i * 0.12, 0.95, 0.3], 'bone', 5, 0.03, [0.5, 0, 0]);
  k.blob(0.07, [-0.12, 1.4, 0.26], 'flame').blob(0.055, [0.12, 1.43, 0.26], 'flame');
  return k.build();
}

export function boneFence(): THREE.Mesh {
  const k = new Kit();
  for (const x of [-0.4, 0, 0.4]) { k.cyl(0.07, 0.8, [x, 0.4, 0], 'bone', 5, 0.05); k.blob(0.09, [x, 0.82, 0], 'bone', [1, 0.8, 1], 0); }
  k.box([1.0, 0.06, 0.06], [0, 0.55, 0], 'bone').box([1.0, 0.06, 0.06], [0, 0.3, 0], 'bone');
  return k.build();
}

export function lanternPost(): THREE.Mesh {
  const k = new Kit();
  k.cyl(0.09, 1.3, [0, 0.65, 0], 'timberDark', 5).box([0.5, 0.06, 0.06], [0.2, 1.25, 0], 'timberDark');
  k.box([0.22, 0.26, 0.22], [0.42, 1.08, 0], '#9e8647').box([0.14, 0.18, 0.14], [0.42, 1.08, 0], '#ffd877').box([0.28, 0.05, 0.28], [0.42, 1.25, 0], '#6b4528');
  return k.build();
}

/** Pass B: the Drowned Lantern Keepsake - a short driftwood post with a paper tide lantern in amber and crimson. */
export function festivalLantern(): THREE.Mesh {
  const k = new Kit();
  k.cyl(0.07, 0.95, [0, 0.47, 0], 'timberDark', 5).box([0.38, 0.05, 0.05], [0.15, 0.93, 0], 'timberDark');
  k.box([0.21, 0.04, 0.21], [0.3, 0.88, 0], '#3a2a20').box([0.17, 0.24, 0.17], [0.3, 0.73, 0], '#ffbe6a').box([0.2, 0.05, 0.2], [0.3, 0.6, 0], '#ff6f57');
  k.box([0.05, 0.05, 0.05], [0.3, 0.92, 0.12], 'brass');
  return k.build();
}

export function obelisk(): THREE.Mesh {
  const k = new Kit();
  k.box([1.0, 0.3, 1.0], [0, 0.15, 0], '#3c4347').box([0.56, 1.5, 0.56], [0, 1.0, 0], '#2f363a', [0, 0.07, 0]);
  k.box([0.62, 0.09, 0.62], [0, 1.4, 0], '#ffcf5a', [0, 0.07, 0]).box([0.4, 0.5, 0.4], [0.03, 2.1, -0.02], '#3c4347', [0.25, 0.5, 0.2]);
  return k.build();
}

export function armchair(): THREE.Mesh {
  const k = new Kit();
  k.box([0.7, 0.2, 0.7], [0, 0.35, 0], '#806d55', [0.04, 0, -0.05]).box([0.7, 0.7, 0.14], [0, 0.78, -0.3], '#6b5a44', [-0.12, 0, 0.06]);
  k.box([0.12, 0.3, 0.6], [-0.38, 0.55, 0], '#6b5a44').box([0.12, 0.3, 0.6], [0.38, 0.55, 0], '#6b5a44');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box([0.08, 0.28, 0.08], [sx * 0.3, 0.14, sz * 0.3], 'timberDark');
  return k.build();
}

export function tendrilTotem(): THREE.Mesh {
  const k = new Kit();
  k.cyl(0.7, 0.3, [0, 0.15, 0], 'stone', 7, 0.55);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, h = 0.9 + (i % 3) * 0.35;
    k.cyl(0.11, h, [Math.cos(a) * 0.3, 0.3 + h / 2, Math.sin(a) * 0.3], '#d8cfb8', 5, 0.03, [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25]);
    k.blob(0.06, [Math.cos(a) * 0.4, 0.3 + h, Math.sin(a) * 0.4], 'rust', [1, 1, 1], 0);
  }
  return k.build();
}

export function cot(): THREE.Mesh {
  const k = new Kit();
  k.box([1.0, 0.18, 1.6], [0, 0.25, 0], 'timberDark').box([0.9, 0.14, 1.45], [0, 0.4, 0.02], '#7a3b2a');
  k.box([0.7, 0.12, 0.34], [0, 0.52, -0.55], '#efe4c4').box([1.0, 0.5, 0.08], [0, 0.45, -0.8], 'timberDark');
  return k.build();
}

export function mirrorFrame(): THREE.Mesh {
  const k = new Kit();
  k.box([0.95, 1.4, 0.1], [0, 0.95, 0], '#9e8647').box([0.75, 1.2, 0.04], [0, 0.95, 0.06], '#182a30');
  k.box([0.18, 0.3, 0.14], [0, 0.15, 0], '#6b4528');
  return k.build();
}

export function exitMat(): THREE.Mesh {
  return new Kit().box([1.1, 0.05, 0.8], [0, 0.03, 0], '#7a3b2a').box([0.9, 0.06, 0.6], [0, 0.04, 0], '#a8532f').build();
}

export function displayTank(): THREE.Mesh {
  const k = new Kit();
  k.box([0.7, 0.14, 0.7], [0, 0.07, 0], '#2d3134').box([0.6, 0.06, 0.6], [0, 0.17, 0], '#3f6a72');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box([0.06, 0.8, 0.06], [sx * 0.3, 0.55, sz * 0.3], '#9e8647');
  for (const sx of [-1, 1]) { k.box([0.72, 0.06, 0.08], [0, 0.97, sx * 0.32], '#9e8647'); k.box([0.08, 0.06, 0.72], [sx * 0.32, 0.97, 0], '#9e8647'); }
  return k.build();
}

export function jarStand(): THREE.Mesh {
  const k = new Kit();
  k.box([0.55, 0.5, 0.55], [0, 0.25, 0], '#2d3134').cyl(0.2, 0.3, [0, 0.65, 0], '#d8cfb8', 7).cyl(0.22, 0.05, [0, 0.83, 0], '#9e8647', 7);
  return k.build();
}

export function pedestal(): THREE.Mesh {
  return new Kit().box([0.6, 0.7, 0.6], [0, 0.35, 0], '#2d3134').box([0.7, 0.08, 0.7], [0, 0.74, 0], '#585d62').build();
}

export function glassCase(color: string, size: V3): THREE.Mesh {
  const g = new THREE.BoxGeometry(...size);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false }));
  m.position.y = 0;
  return m;
}

/** Small collectible shapes, coloured by item.color. `kind` picks the silhouette. */
export function pickupMesh(itemId: string, color: Tone): THREE.Mesh {
  const k = new Kit();
  switch (itemId) {
    case 'driftwood':      // a sun-bleached curved log with a snapped branch stub and a ring of bark ridges
      k.tube([[-0.3, 0.06, 0.05, 0.05], [-0.15, 0.08, -0.02, 0.062], [0.05, 0.09, -0.03, 0.065], [0.22, 0.075, 0.03, 0.055], [0.32, 0.055, 0.09, 0.04]], color, 6)
        .tube([[0.02, 0.1, -0.03, 0.03], [0.1, 0.19, -0.1, 0.022], [0.15, 0.25, -0.15, 0.014]], '#a58f78', 4)
        .lump(0.05, [-0.32, 0.06, 0.06], '#8d7658', 2, [0.6, 1, 1], 0.2, 0); break;
    case 'sea_glass':      // tumbled, faceted shards of different sizes, one frosted
      k.lump(0.12, [0, 0.09, 0], color, 3, [1.1, 0.7, 0.9], 0.32, 0).lump(0.075, [0.17, 0.06, 0.07], '#9bd3c8', 5, [1, 0.7, 1], 0.3, 0).lump(0.055, [-0.13, 0.05, 0.12], '#dff2ee', 8, [1, 0.6, 1], 0.3, 0); break;
    case 'whalebone':      // a curved rib fragment, thick at the joint, snapped to a point
      k.tube([[-0.3, 0.07, 0.0, 0.075], [-0.16, 0.14, 0.03, 0.062], [0.02, 0.17, 0.02, 0.052], [0.2, 0.12, -0.04, 0.04], [0.3, 0.05, -0.1, 0.022]], '#d8cfb8', 6)
        .lump(0.085, [-0.32, 0.07, 0.0], '#c9bfa5', 1, [1, 0.85, 1], 0.22, 0); break;
    case 'rusted_relic':   // a small ship's anchor: shank, stock, curved flukes and a ring
      k.tube([[0, 0.05, 0, 0.032], [0, 0.22, 0, 0.032], [0, 0.34, 0, 0.026]], '#a8532f', 5)
        .tube([[-0.13, 0.31, 0, 0.022], [0.13, 0.31, 0, 0.022]], '#7a3b2a', 4)
        .tube([[0, 0.07, 0, 0.026], [-0.1, 0.09, 0, 0.026], [-0.17, 0.16, 0, 0.022]], '#a8532f', 4)
        .tube([[0, 0.07, 0, 0.026], [0.1, 0.09, 0, 0.026], [0.17, 0.16, 0, 0.022]], '#a8532f', 4)
        .tube([[-0.04, 0.38, 0, 0.014], [0, 0.42, 0, 0.014], [0.04, 0.38, 0, 0.014], [0, 0.35, 0, 0.014]], '#7a3b2a', 4); break;
    case 'void_egg':       // a banded black egg with gold seams and creeping root-tendrils
      k.lump(0.24, [0, 0.3, 0], '#1b2026', 2, [0.85, 1.2, 0.85], 0.1, 1);
      for (let i = 0; i < 3; i++) k.loft([[0.2 + i * 0.1, 0.222 - Math.abs(i - 1) * 0.035, 0.222 - Math.abs(i - 1) * 0.035, 0, 0], [0.224 + i * 0.1, 0.226 - Math.abs(i - 1) * 0.035, 0.226 - Math.abs(i - 1) * 0.035, 0, 0]], '#d9a43d', 10);
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.3; k.tube([[Math.cos(a) * 0.18, 0.1, Math.sin(a) * 0.18, 0.03], [Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3, 0.022], [Math.cos(a) * 0.42, 0.015, Math.sin(a) * 0.4 + 0.04, 0.01]], '#14181c', 4); }
      break;
    default: k.blob(0.16, [0, 0.14, 0], color, [1, 0.9, 1], 0);
  }
  return k.build();
}

export interface BugRig { group: THREE.Group; wings: THREE.Mesh[]; }
export function bugRig(itemId: string, color: Tone): BugRig {
  const formRig = bugFormRig(itemId, color, ITEMS[itemId]?.rarity === 'eldritch');
  if (formRig) return formRig;
  const group = new THREE.Group();
  const body = new Kit();
  const centipede = itemId.endsWith('centipede');
  if (centipede) {
    const glow = itemId === 'phosphor_centipede' ? '#b6f08a' : '#c8e4a0';
    for (let i = 0; i < 6; i++) body.blob(0.07, [i * 0.1 - 0.25, 0.08, Math.sin(i) * 0.04], i % 2 ? color : glow, [1, 0.8, 1], 0);
  } else if (itemId === 'shore_crab') {
    body.blob(0.11, [0, 0.1, 0], color, [1.4, 0.55, 1], 0);
    for (const s of [-1, 1]) {
      body.blob(0.05, [s * 0.17, 0.13, 0.1], '#e8734f', [1.2, 0.8, 1], 0);        // claws
      body.blob(0.025, [s * 0.05, 0.19, 0.06], '#fffdf2', [1, 1, 1], 0);         // eye stalks
      for (let i = 0; i < 3; i++) body.box([0.1, 0.015, 0.015], [s * 0.15, 0.06, -0.04 - i * 0.04], '#8a3d28', [0, 0, s * 0.4]);
    }
  } else if (itemId === 'salt_scarab') {
    body.blob(0.09, [0, 0.11, 0], color, [1, 0.85, 1.3], 0);
    for (let i = 0; i < 4; i++) body.blob(0.018, [(i % 2 ? 1 : -1) * 0.04, 0.17, -0.05 + i * 0.03], '#f4f1e6', [1, 1, 1], 0); // brine crystals
    body.blob(0.04, [0, 0.11, 0.12], '#1f4040', [1, 1, 1], 0);
  } else {
    body.blob(0.08, [0, 0.2, 0], itemId === 'whisper_beetle' ? '#2b2431' : '#6f6a78', [1, 0.9, 1.5], 0);
  }
  group.add(body.build());
  const wings: THREE.Mesh[] = [];
  if (!centipede && itemId !== 'shore_crab' && itemId !== 'salt_scarab') {
    for (const s of [-1, 1]) {
      const w = new Kit().box([0.16, 0.015, 0.12], [s * 0.09, 0.2, 0], itemId === 'whisper_beetle' ? '#4a3d57' : color).build();
      wings.push(w); group.add(w);
    }
  }
  return { group, wings };
}

/** Tall shadowy peripheral lurker. Dark body, thin limbs, a few ochre eyes. Material is per-instance (fades). */
export function lurker(eyeCount: number): THREE.Group {
  const k = new Kit();
  k.cyl(0.42, 2.1, [0, 1.05, 0], '#0c0f12', 6, 0.14).blob(0.3, [0, 2.3, 0], '#0c0f12', [0.8, 1.35, 0.8], 1);
  for (const s of [-1, 1]) k.cyl(0.05, 1.6, [s * 0.38, 1.2, 0.05], '#0c0f12', 4, 0.03, [0.1, 0, -s * 0.28]);
  const body = k.build();
  body.material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false });
  const g = new THREE.Group();
  g.add(body);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ffd877', transparent: true, opacity: 0 });
  for (let i = 0; i < eyeCount; i++) {
    const e = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), eyeMat);
    e.position.set(((i % 3) - 1) * 0.1, 2.38 + Math.floor(i / 3) * 0.1, 0.21);
    g.add(e);
  }
  g.userData.eyeMat = eyeMat;
  g.userData.bodyMat = body.material;
  return g;
}
