import * as THREE from 'three';
import { PENINSULA_GRID, PENINSULA_H, PENINSULA_W } from '../state/gameState';
import { dreadLookAt } from '../data/dreadLook';
import { applyGcShader } from './gcShader';
import { gcTexture } from './gcMaterial';

/**
 * Pass 9 "diorama life": drifting cloud shadows on the ground and sun glints on the water. Both follow the player but are
 * anchored to the world, use a 64x64 NearestFilter texture / plain points, and run through the rolling-log shader.
 * They fade out at night and under an overcast sky (no sun, no shadows, no glitter).
 */
const CLOUD_W = 44, CLOUD_H = 38, CLOUD_L = 34; // plane size and world units per texture tile

function cloudTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const img = g.createImageData(64, 64);
  // a few soft blobs summed on a wrapping grid, then posterised into 3 flat bands (GameCube-style cloud patches)
  const blobs = Array.from({ length: 7 }, (_, i) => ({ x: (i * 37 + 11) % 64, y: (i * 53 + 5) % 64, r: 11 + ((i * 7) % 9) }));
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    let v = 0;
    for (const b of blobs) {
      const dx = Math.min(Math.abs(x - b.x), 64 - Math.abs(x - b.x)), dy = Math.min(Math.abs(y - b.y), 64 - Math.abs(y - b.y));
      v += Math.max(0, 1 - Math.hypot(dx, dy) / b.r);
    }
    const q = v > 0.75 ? 1 : v > 0.35 ? 0.55 : 0;
    const i = (y * 64 + x) * 4;
    img.data[i] = 18; img.data[i + 1] = 22; img.data[i + 2] = 40; img.data[i + 3] = Math.round(255 * q);
  }
  g.putImageData(img, 0, 0);
  const t = gcTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const isWater = (x: number, y: number): boolean => {
  const t = PENINSULA_GRID[y]?.[x];
  return x >= 0 && y >= 0 && x < PENINSULA_W && y < PENINSULA_H ? t === 'shallow_water' || t === 'deep_water' || t === 'channel' : true;
};

const N_GLINT = 90;

export class AmbientFx {
  readonly group = new THREE.Group();
  private cloudTex = cloudTexture();
  private cloudMat: THREE.MeshBasicMaterial;
  private cloud: THREE.Mesh;
  private glints: THREE.Points;
  private glintMat: THREE.PointsMaterial;
  private gpos = new Float32Array(N_GLINT * 3);
  private gcol = new Float32Array(N_GLINT * 3);
  private gseed = new Float32Array(N_GLINT);

  constructor() {
    this.cloudTex.repeat.set(CLOUD_W / CLOUD_L, CLOUD_H / CLOUD_L);
    this.cloudMat = applyGcShader(new THREE.MeshBasicMaterial({ map: this.cloudTex, transparent: true, opacity: 0, depthWrite: false }));
    const geo = new THREE.PlaneGeometry(CLOUD_W, CLOUD_H, CLOUD_W, CLOUD_H); // ~1 vertex per tile so the log curve bends it
    geo.rotateX(-Math.PI / 2);
    this.cloud = new THREE.Mesh(geo, this.cloudMat);
    this.cloud.renderOrder = 5;
    this.cloud.frustumCulled = false;
    this.cloud.name = 'cloud-shadows';
    this.group.add(this.cloud);

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.gpos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.gcol, 3));
    this.glintMat = applyGcShader(new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    this.glints = new THREE.Points(g, this.glintMat);
    this.glints.frustumCulled = false;
    this.glints.renderOrder = 4;
    this.group.add(this.glints);
    for (let i = 0; i < N_GLINT; i++) this.gseed[i] = Math.random() * 100;
  }

  /** `sun` 0..1: daylight strength after weather (0 at night / overcast). `wind` drifts the clouds. `dread` tints the glints. */
  update(t: number, px: number, pz: number, sun: number, wind: number, visible: boolean, dread = 0): void {
    this.group.visible = visible && sun > 0.02;
    if (!this.group.visible) return;
    this.cloud.position.set(px, 0.032, pz);
    this.cloudTex.offset.set(px / CLOUD_L + 0.5 * (CLOUD_W / CLOUD_L) + t * (0.0035 + wind * 0.004), -pz / CLOUD_L + 0.5 * (CLOUD_H / CLOUD_L) + t * 0.0012);
    this.cloudMat.opacity = 0.2 * sun;
    // Pass A: glints follow the Dread hue ramp (warm gold -> tarnished copper -> chartreuse), never a grey wash
    const gl = dreadLookAt(dread).glints;

    // glints: respawn any that drifted off water or out of range onto a water tile near the player, twinkle by brightness
    for (let i = 0; i < N_GLINT; i++) {
      let x = this.gpos[i * 3], z = this.gpos[i * 3 + 2];
      if (!(x || z) || Math.abs(x - px) > 13 || Math.abs(z - pz) > 15 || (Math.floor(t * 0.4 + this.gseed[i]) !== Math.floor(t * 0.4 + this.gseed[i] - 0.02) && Math.random() < 0.3)) {
        for (let k = 0; k < 6; k++) {
          const tx = Math.floor(px + (Math.random() * 2 - 1) * 12), tz = Math.floor(pz + (Math.random() * 2 - 1) * 14);
          if (isWater(tx, tz)) { x = tx + Math.random(); z = tz + Math.random(); break; }
        }
      }
      this.gpos[i * 3] = x; this.gpos[i * 3 + 1] = 0.02; this.gpos[i * 3 + 2] = z;
      const tw = Math.max(0, Math.sin(t * 2.6 + this.gseed[i] * 3.1)) ** 3 * sun;
      this.gcol[i * 3] = gl[0] * tw; this.gcol[i * 3 + 1] = gl[1] * tw; this.gcol[i * 3 + 2] = gl[2] * tw;
    }
    (this.glints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.glints.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}
