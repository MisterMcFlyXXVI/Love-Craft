import * as THREE from 'three';

/**
 * Visual Pass 2 wind sway helpers. The gc shader reads a per-vertex `aSway` amplitude (object units, 0 = rigid); these
 * stamp it onto geometry once at build/load time, so swaying costs nothing on the CPU per frame. Geometry that is merged
 * with others must ALL carry the attribute (mergeGeometries needs matching attribute sets): use `ensureSway` for rigid parts.
 */
export type SwayFn = (x: number, y: number, z: number, i: number) => number;

export function setSway(geo: THREE.BufferGeometry, fn: SwayFn): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const prev = geo.attributes.aSway as THREE.BufferAttribute | undefined;
  const a = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) a[i] = Math.max(prev ? prev.getX(i) : 0, fn(pos.getX(i), pos.getY(i), pos.getZ(i), i));
  geo.setAttribute('aSway', new THREE.BufferAttribute(a, 1));
  return geo;
}

/** A rigid geometry that has to merge with swaying ones. */
export function ensureSway(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.attributes.aSway) geo.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count), 1));
  return geo;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Plants and crowns: nothing moves below `from` (fraction of the height), the tip moves `amount`, eased by `pow`. */
export function heightSway(geo: THREE.BufferGeometry, amount: number, from = 0.2, pow = 1.6): THREE.BufferGeometry {
  geo.computeBoundingBox();
  const b = geo.boundingBox!, y0 = b.min.y, h = Math.max(1e-3, b.max.y - y0);
  return setSway(geo, (_x, y) => amount * clamp01((y - y0 - h * from) / (h * (1 - from))) ** pow);
}

/** A hanging piece inside an axis-aligned box: pinned at `pinY`, swinging `amount` at `freeY`. */
export function boxSway(geo: THREE.BufferGeometry, min: [number, number, number], max: [number, number, number], pinY: number, freeY: number, amount: number): THREE.BufferGeometry {
  return setSway(geo, (x, y, z) => (x < min[0] || y < min[1] || z < min[2] || x > max[0] || y > max[1] || z > max[2]) ? 0 : amount * clamp01((pinY - y) / (pinY - freeY)));
}

/** Per baked model: which parts move in the wind (same rule for the GLB and its procedural twin). */
export const MODEL_SWAY: Record<string, (geo: THREE.BufferGeometry) => void> = {
  pine_tree: (g) => heightSway(g, 0.11, 0.28, 1.5),
  // the hanging tithe cloth (and the bone-thread sigil sewn on it) swings from the crossbeam
  tithe_shrine: (g) => boxSway(g, [-0.33, 0.55, -0.2], [0.33, 1.3, -0.03], 1.3, 0.6, 0.075),
  ritual_lantern: (g) => {
    boxSway(g, [0.2, 0.86, -0.15], [0.5, 1.24, 0.2], 1.24, 0.88, 0.045);   // the lamp swings on its hook
    boxSway(g, [-0.12, 0.74, 0.03], [0.12, 0.9, 0.1], 0.88, 0.76, 0.04);    // the little cloth tag
  },
};
