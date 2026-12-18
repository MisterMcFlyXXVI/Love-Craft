import * as THREE from 'three';
import { applyGcShader } from './gcShader';
import { Kit, Tone } from './proceduralModels';

/**
 * Pass 1 (visual): tentacles that break the sea surface offshore. At Dread 0 they are a charming oddity (one or two lazily
 * curling, rosy violet, a little wave); as Dread rises more of them surface, they rise taller, curl tighter and sour with the
 * shared Dread shader. Each tentacle is a chain of tapered faceted segments with a row of pale suckers on the inner curl, built
 * from Kit (vertex coloured, rolling-log shader), so it bends at every joint instead of swinging like a stick.
 */
const SPOTS: Array<[number, number, number]> = [
  // x, z, phase seed (deep water only: off the lighthouse shore and the south strand)
  [0.5, 50.5, 0.0], [1.5, 59.5, 2.1], [13.5, 63.5, 4.4], [22.5, 64.5, 1.3], [29.5, 62.5, 3.2],
];
const SEGS = 8;
const SEG_LEN = 0.26;

interface Tentacle { root: THREE.Group; joints: THREE.Group[]; ripple: THREE.Mesh; seed: number; rise: number }

function segment(i: number, skin: Tone, belly: Tone): THREE.Object3D {
  const r0 = 0.16 * (1 - i / (SEGS + 1.5)), r1 = 0.16 * (1 - (i + 1) / (SEGS + 1.5));
  const k = new Kit(false);
  k.cyl(r0, SEG_LEN * 1.06, [0, SEG_LEN / 2, 0], skin, 7, r1);
  // two suckers per segment on the inner (curl) side, -Z
  for (let j = 0; j < 2; j++) {
    const y = SEG_LEN * (0.28 + j * 0.44), rr = r0 + (r1 - r0) * (y / SEG_LEN);
    k.blob(Math.max(0.018, rr * 0.36), [0, y, -rr * 0.86], belly, [1, 1, 0.45], 0);
  }
  if (i === SEGS - 1) k.blob(r1 * 1.1, [0, SEG_LEN, 0], skin, [1, 1.4, 1], 0); // a soft rounded tip
  return k.build();
}

export class SeaTentacles {
  readonly group = new THREE.Group();
  private list: Tentacle[] = [];

  constructor() {
    this.group.name = 'sea-tentacles';
    const rippleMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#e8f6f2', transparent: true, opacity: 0.55, depthWrite: false }));
    SPOTS.forEach(([x, z, seed], n) => {
      const skin = (n % 2 ? '#9a5cb4' : '#6f74c8') as Tone, belly = '#f0d6dc' as Tone;
      const root = new THREE.Group();
      root.position.set(x, -0.5, z);
      root.rotation.y = seed * 1.9;
      let parent: THREE.Object3D = root;
      const joints: THREE.Group[] = [];
      for (let i = 0; i < SEGS; i++) {
        const j = new THREE.Group();
        j.position.y = i === 0 ? 0 : SEG_LEN;
        j.add(segment(i, skin, belly));
        parent.add(j); joints.push(j); parent = j;
      }
      const ripple = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.34, 16), rippleMat);
      ripple.rotation.x = -Math.PI / 2; ripple.position.set(x, -0.06, z); ripple.renderOrder = 3;
      this.group.add(root, ripple);
      this.list.push({ root, joints, ripple, seed, rise: 0 });
    });
  }

  /** visible: outdoors on the peninsula; d01 Dread 0..1. */
  update(t: number, dt: number, d01: number, visible: boolean): void {
    this.group.visible = visible;
    if (!visible) return;
    this.list.forEach((tn, n) => {
      // how many are up: one or two at Dread 0 (taking turns), all of them past ~70
      const cycle = 26 - d01 * 12;
      const phase = ((t + tn.seed * 7.3) / cycle) % 1;
      const up = n < 1 + Math.round(d01 * 4) || phase < 0.42 + d01 * 0.4;
      const surfacing = up ? Math.min(1, Math.sin(Math.min(1, phase / 0.42) * Math.PI) * 1.6 + d01) : 0;
      tn.rise += ((up ? surfacing : 0) - tn.rise) * (1 - Math.exp(-dt * 1.2));
      const h = 0.95 + d01 * 0.55;                         // taller under Dread
      tn.root.position.y = -0.35 - SEG_LEN * SEGS * h * (1 - tn.rise) * 0.95;
      tn.root.scale.setScalar(h);
      tn.root.rotation.y = tn.seed * 1.9 + Math.sin(t * 0.21 + tn.seed) * 0.5;
      const curl = 0.34 + d01 * 0.22;                     // a lazy question-mark at calm, a tight hook under Dread
      tn.joints.forEach((j, i) => {
        const w = Math.sin(t * (0.9 + d01 * 0.8) - i * 0.55 + tn.seed);
        const k = (i / SEGS) * (i / SEGS);                 // stands upright, curls toward the tip
        j.rotation.x = -(curl * k * 2.6 + w * 0.1 * (0.3 + k));
        j.rotation.z = Math.sin(t * 0.6 + i * 0.4 + tn.seed) * 0.06;
      });
      tn.ripple.visible = tn.rise > 0.05;
      const pulse = 1 + 0.25 * Math.sin(t * 2.4 + tn.seed);
      tn.ripple.scale.setScalar((0.8 + tn.rise * 0.8) * pulse * h);
      (tn.ripple.material as THREE.MeshBasicMaterial).opacity = 0.45;
    });
  }
}
