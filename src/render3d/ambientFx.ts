import * as THREE from 'three';
import { PENINSULA_GRID, PENINSULA_H, PENINSULA_W } from '../state/gameState';
import { dreadLookAt } from '../data/dreadLook';
import { applyGcShader, gcUniforms } from './gcShader';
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

/**
 * Pass 22: wind-driven smoke. Braziers, ritual lanterns and the tithe shrine breathe thin smoke puffs: chunky square points
 * (crisp like the glints), alpha-faded by age, normal-blended and capped low so they never wash out the scene. Everything is a
 * pure function of time (no per-puff state): rise speed, lean and flutter follow the live wind uniform, and Dread adds a slow
 * counter-wind swirl and a bone / ochre tint. Rain beats it down; at night it catches a little of the lantern warmth.
 */
const N_SMOKE_PER = 14, MAX_EMIT = 12;
export interface SmokeEmitter { x: number; y: number; z: number; loc: string; scale?: number }

export class SmokeFx {
  readonly group = new THREE.Group();
  private pts: THREE.Points;
  private pos = new Float32Array(N_SMOKE_PER * MAX_EMIT * 3);
  private col = new Float32Array(N_SMOKE_PER * MAX_EMIT * 4);
  private mat: THREE.PointsMaterial;
  private seed = new Float32Array(N_SMOKE_PER * MAX_EMIT);

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    g.setDrawRange(0, 0);
    this.mat = applyGcShader(new THREE.PointsMaterial({ size: 0.36, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true }));
    this.pts = new THREE.Points(g, this.mat);
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 4;
    this.pts.name = 'smoke';
    this.group.add(this.pts);
    for (let i = 0; i < this.seed.length; i++) this.seed[i] = Math.random();
  }

  /** `rain01` flattens the plume; `night` warms it; `dread01` swirls and sickens it. */
  update(t: number, emitters: readonly SmokeEmitter[], loc: string, rain01: number, night: number, dread01: number): number {
    const list = emitters.filter((e) => e.loc === loc).slice(0, MAX_EMIT);
    const geo = this.pts.geometry;
    this.pts.visible = list.length > 0;
    if (!list.length) return 0;
    const wind = gcUniforms.uWind.value as number, wd = gcUniforms.uWindDir.value as THREE.Vector2;
    const lean = (0.25 + wind * 1.3) * (1 - rain01 * 0.5);
    const rise = (0.5 + (1 - rain01) * 0.2) * (1 - Math.min(0.4, wind * 0.3));
    // bone-grey by day, ochre-bone with Dread; lantern-warm at night
    const r0 = 0.84 - (1 - night) * 0.06 + dread01 * 0.06, g0 = 0.82 - (1 - night) * 0.06 - dread01 * 0.03, b0 = 0.76 - night * 0.16 - dread01 * 0.12;
    let n = 0;
    for (let ei = 0; ei < list.length; ei++) {
      const e = list[ei], sc = e.scale ?? 1;
      for (let k = 0; k < N_SMOKE_PER; k++) {
        const idx = ei * N_SMOKE_PER + k, sd = this.seed[idx];
        const life = (t / (3.4 + sd * 0.8) + k / N_SMOKE_PER + sd * 0.37) % 1;
        const h = life * rise * 1.9 * sc;
        const drift = life * life * lean * 1.6 * sc;
        const flutter = Math.sin(t * (1.4 + wind) + sd * 40 + life * 6) * 0.05 * life * sc;
        const swirl = dread01 * 0.22 * life * sc;
        this.pos[n * 3] = e.x + wd.x * drift + flutter + Math.cos(t * 0.6 + sd * 20) * swirl;
        this.pos[n * 3 + 1] = e.y + h;
        this.pos[n * 3 + 2] = e.z + wd.y * drift - flutter * 0.7 + Math.sin(t * 0.6 + sd * 20) * swirl;
        const a = Math.sin(Math.PI * life) * (0.5 + dread01 * 0.06) * (1 - rain01 * 0.4);
        this.col[n * 4] = r0; this.col[n * 4 + 1] = g0; this.col[n * 4 + 2] = b0; this.col[n * 4 + 3] = a;
        n++;
      }
    }
    geo.setDrawRange(0, n);
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    return n;
  }
}
