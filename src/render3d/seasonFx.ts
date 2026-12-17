import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PENINSULA_GRID, PENINSULA_H, PENINSULA_W, TIDEPOOLS, tileElev } from '../state/gameState';
import { Season } from '../types';
import { applyGcShader, gcUniforms } from './gcShader';

/**
 * Coastal seasons for the 3D world: palettes, atmosphere and ambient decor.
 * Everything is uniform-driven (gcUniforms) and blends over a few seconds; materials are never rebuilt,
 * and the colour work happens before the Dread shift so Dread bleaches each season instead of fighting it.
 */

export interface SeasonLookDef {
  grassTone: string; grassMix: number;
  foliTone: string; foliMix: number;
  pave: string;
  frost: number;
  water: string;
  fogTint: string; fogMix: number; fogNear: number; fogFar: number;
  sunTint: string; sunMix: number; sunMul: number;
  hemiTint: string; hemiMix: number;
}

export const SEASON_LOOKS: Record<Season, SeasonLookDef> = {
  // Salt Fog Spring: pale sprout clover, damp mist
  spring: { grassTone: '#a3d57a', grassMix: 0.5, foliTone: '#62b65c', foliMix: 0.28, pave: '#eefaf2', frost: 0, water: '#d8ecee', fogTint: '#d3e6de', fogMix: 0.42, fogNear: 0.74, fogFar: 0.84, sunTint: '#f2ffe6', sunMix: 0.18, sunMul: 0.97, hemiTint: '#dff5e6', hemiMix: 0.25 },
  // Brine Summer: deep kelp green, warm lantern haze
  summer: { grassTone: '#2f8a58', grassMix: 0.78, foliTone: '#1d7a4c', foliMix: 0.5, pave: '#fff0cf', frost: 0, water: '#a6e6de', fogTint: '#f2cf94', fogMix: 0.24, fogNear: 1.04, fogFar: 1.12, sunTint: '#ffe0a0', sunMix: 0.3, sunMul: 1.08, hemiTint: '#ffe8b8', hemiMix: 0.25 },
  // Rot Autumn: rusted ochre/copper grass, heavy fog
  autumn: { grassTone: '#c06a2c', grassMix: 0.9, foliTone: '#8c6a2c', foliMix: 0.55, pave: '#dcb994', frost: 0, water: '#a3b3a0', fogTint: '#b89c78', fogMix: 0.4, fogNear: 0.56, fogFar: 0.68, sunTint: '#ffc98a', sunMix: 0.3, sunMul: 0.9, hemiTint: '#e6b690', hemiMix: 0.3 },
  // Black Frost Winter: rimed slate grass, snow-dusted roofs and pines, crisp air
  winter: { grassTone: '#8aa0b4', grassMix: 0.88, foliTone: '#33564f', foliMix: 0.5, pave: '#c9d8ea', frost: 1, water: '#b6c8de', fogTint: '#cfdcec', fogMix: 0.32, fogNear: 1.25, fogFar: 1.4, sunTint: '#e0eaff', sunMix: 0.3, sunMul: 1.04, hemiTint: '#c6d8f4', hemiMix: 0.38 },
};

export interface SeasonLook {
  grassTone: THREE.Color; grassMix: number;
  foliTone: THREE.Color; foliMix: number;
  pave: THREE.Color;
  frost: number;
  water: THREE.Color;
  fogTint: THREE.Color; fogMix: number; fogNear: number; fogFar: number;
  sunTint: THREE.Color; sunMix: number; sunMul: number;
  hemiTint: THREE.Color; hemiMix: number;
}

function lookFrom(d: SeasonLookDef): SeasonLook {
  return {
    grassTone: new THREE.Color(d.grassTone), grassMix: d.grassMix, foliTone: new THREE.Color(d.foliTone), foliMix: d.foliMix,
    pave: new THREE.Color(d.pave), frost: d.frost, water: new THREE.Color(d.water),
    fogTint: new THREE.Color(d.fogTint), fogMix: d.fogMix, fogNear: d.fogNear, fogFar: d.fogFar,
    sunTint: new THREE.Color(d.sunTint), sunMix: d.sunMix, sunMul: d.sunMul, hemiTint: new THREE.Color(d.hemiTint), hemiMix: d.hemiMix,
  };
}

const num = (a: number, b: number, k: number): number => a + (b - a) * k;

// ---- ambient particle palettes (square texel-like specks: the only billboards allowed besides the Dread eyes)
interface Ambient { size: number; opacity: number; colors: string[]; fall: number; sway: number; rise?: boolean; glow?: boolean }
const AMBIENT: Record<Season, Ambient> = {
  spring: { size: 0.15, opacity: 0.55, colors: ['#eef6ea', '#dff0dc', '#f5ecd2'], fall: 0.05, sway: 0.5 },     // drifting pollen & mist motes
  summer: { size: 0.1, opacity: 0.9, colors: ['#ffe28a', '#ffd166', '#fff0b0'], fall: 0, sway: 0.7, rise: true, glow: true }, // fireflies in warm haze
  autumn: { size: 0.2, opacity: 0.95, colors: ['#c8641f', '#e09a3a', '#a63d1f', '#d9b24a'], fall: 0.95, sway: 1.1 },       // falling leaves
  winter: { size: 0.14, opacity: 0.95, colors: ['#ffffff', '#eef4ff', '#dce8fa'], fall: 0.85, sway: 0.4 },                // snow
};

const N_AMBIENT = 260;
const BOX_X = 13, BOX_Z = 11, BOX_H = 7.5;

// ---- static, seeded decor
const rng = (seed: number): (() => number) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

function nearWater(x: number, y: number, r: number): boolean {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const t = PENINSULA_GRID[y + dy]?.[x + dx];
    if (t === 'deep_water' || t === 'shallow_water') return true;
  }
  return false;
}

function mergedNonIndexed(parts: Array<{ g: THREE.BufferGeometry; y: number; sy?: number }>): THREE.BufferGeometry {
  const gs = parts.map(({ g, y, sy }) => {
    const ng = g.index ? g.toNonIndexed() : g.clone();
    if (sy) ng.scale(1, sy, 1);
    ng.translate(0, y, 0);
    ng.deleteAttribute('uv');
    return ng;
  });
  return mergeGeometries(gs, false)!;
}

interface DecorSet { mesh: THREE.InstancedMesh; mat: THREE.MeshLambertMaterial }

function makeDecor(geo: THREE.BufferGeometry, count: number, place: (i: number, o: THREE.Object3D, c: THREE.Color) => boolean, seed: number, flat = false): DecorSet {
  const mat = applyGcShader(new THREE.MeshLambertMaterial({ transparent: true, opacity: 0, side: flat ? THREE.DoubleSide : THREE.FrontSide, flatShading: true }), { season: undefined });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  let n = 0;
  void seed;
  for (let i = 0; i < count * 4 && n < count; i++) {
    if (!place(i, o, c)) continue;
    o.updateMatrix();
    mesh.setMatrixAt(n, o.matrix);
    mesh.setColorAt(n, c);
    n++;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, mat };
}

export class SeasonFx {
  readonly group = new THREE.Group();
  readonly look: SeasonLook = lookFrom(SEASON_LOOKS.spring);
  season: Season = 'spring';
  private target: SeasonLookDef = SEASON_LOOKS.spring;
  private decor: Record<Season, DecorSet[]>;
  private fade: Record<Season, number> = { spring: 0, summer: 0, autumn: 0, winter: 0 };
  private pts: THREE.Points;
  private ptsMat: THREE.PointsMaterial;
  private pos = new Float32Array(N_AMBIENT * 3);
  private col = new Float32Array(N_AMBIENT * 3);
  private seeds = new Float32Array(N_AMBIENT);
  private initialised = false;
  private tmp = new THREE.Color();

  constructor(treeSpots: Array<[number, number]>) {
    const R = rng(77);
    const land = (): [number, number] | null => {
      const x = Math.floor(R() * PENINSULA_W), y = Math.floor(R() * PENINSULA_H);
      if (tileElev(x, y) > 0) return null; // decor sits at ground level; terraces stay clean
      return PENINSULA_GRID[y][x] === 'grass' || PENINSULA_GRID[y][x] === 'sand' ? [x, y] : null;
    };
    const grass = (): [number, number] | null => { const p = land(); return p && PENINSULA_GRID[p[1]][p[0]] === 'grass' ? p : null; };
    const inBuilding = (x: number, y: number): boolean => (x >= 11 && x <= 15 && y >= 8 && y <= 12) || (x >= 18 && x <= 22 && y >= 8 && y <= 12);

    // spring: vernal shoreline blooms
    const bloomGeo = mergedNonIndexed([
      { g: new THREE.CylinderGeometry(0.012, 0.012, 0.13, 3), y: 0.065 },
      { g: new THREE.IcosahedronGeometry(0.06, 0), y: 0.15, sy: 0.8 },
    ]);
    const bloomCols = ['#f4c6dd', '#fff4f6', '#c6b4f0', '#f7e58a', '#b8e0f4'];
    const blooms = makeDecor(bloomGeo, 150, (_i, o, c) => {
      const p = land(); if (!p || inBuilding(p[0], p[1])) return false;
      if (!nearWater(p[0], p[1], 3) && R() > 0.3) return false;
      o.position.set(p[0] + R(), 0, p[1] + R()); o.rotation.set(0, R() * 6.28, 0); o.scale.setScalar(0.8 + R() * 0.7);
      c.set(bloomCols[Math.floor(R() * bloomCols.length)]); return true;
    }, 1);

    // summer: kelp fronds washed ashore + starfish in the tidepools
    const kelpGeo = mergedNonIndexed([{ g: new THREE.BoxGeometry(0.34, 0.025, 0.07), y: 0.02 }, { g: new THREE.BoxGeometry(0.2, 0.025, 0.06), y: 0.035 }]);
    const kelpCols = ['#1f5a3a', '#2d7a4a', '#3f8a52', '#17482f'];
    const kelp = makeDecor(kelpGeo, 70, (_i, o, c) => {
      const p = land(); if (!p || PENINSULA_GRID[p[1]][p[0]] !== 'sand' || !nearWater(p[0], p[1], 2)) return false;
      o.position.set(p[0] + R(), 0, p[1] + R()); o.rotation.set(0, R() * 6.28, 0); o.scale.setScalar(0.8 + R() * 0.8);
      c.set(kelpCols[Math.floor(R() * kelpCols.length)]); return true;
    }, 2, true);
    const starGeo = mergedNonIndexed([{ g: new THREE.CylinderGeometry(0.15, 0.03, 0.045, 5), y: 0.03 }, { g: new THREE.IcosahedronGeometry(0.045, 0), y: 0.06 }]);
    const starCols = ['#e8743c', '#f0a03c', '#d94f5c', '#f4c860'];
    const stars = makeDecor(starGeo, 22, (i, o, c) => {
      const tp = TIDEPOOLS[i % TIDEPOOLS.length];
      const a = R() * 6.28, r = R() * (tp.r * 0.95 + 0.5);
      o.position.set(tp.x + Math.cos(a) * r, 0.03, tp.z + Math.sin(a) * r); o.rotation.set(0, R() * 6.28, 0); o.scale.setScalar(0.75 + R() * 0.7);
      c.set(starCols[Math.floor(R() * starCols.length)]); return true;
    }, 3);

    // autumn: fallen amber leaves, heaviest under the pines
    const leafGeo = mergedNonIndexed([{ g: new THREE.CylinderGeometry(0.11, 0.11, 0.012, 4), y: 0.025 }]);
    const leafCols = ['#c8641f', '#e09a3a', '#a63d1f', '#d9b24a', '#8f4a1a'];
    const leaves = makeDecor(leafGeo, 230, (i, o, c) => {
      let p: [number, number] | null;
      if (i % 3 === 0 && treeSpots.length) { const t = treeSpots[Math.floor(R() * treeSpots.length)]; p = [Math.floor(t[0] + (R() - 0.5) * 3), Math.floor(t[1] + (R() - 0.5) * 3)]; if (PENINSULA_GRID[p[1]]?.[p[0]] !== 'grass') return false; }
      else p = grass();
      if (!p || inBuilding(p[0], p[1])) return false;
      o.position.set(p[0] + R(), 0, p[1] + R()); o.rotation.set(0, R() * 6.28, 0); o.scale.set(0.7 + R() * 0.8, 1, 0.5 + R() * 0.7);
      c.set(leafCols[Math.floor(R() * leafCols.length)]); return true;
    }, 4, true);

    // winter: snow drifts against pines and walls
    const driftGeo = mergedNonIndexed([{ g: new THREE.IcosahedronGeometry(0.28, 0), y: 0.02, sy: 0.38 }]);
    const drifts = makeDecor(driftGeo, 80, (i, o, c) => {
      let p: [number, number] | null;
      if (i % 2 === 0 && treeSpots.length) { const t = treeSpots[Math.floor(R() * treeSpots.length)]; p = [Math.floor(t[0] + (R() - 0.5) * 3), Math.floor(t[1] + (R() - 0.5) * 3)]; if (PENINSULA_GRID[p[1]]?.[p[0]] !== 'grass') return false; }
      else p = grass();
      if (!p || inBuilding(p[0], p[1])) return false;
      o.position.set(p[0] + R(), 0, p[1] + R()); o.rotation.set(0, R() * 6.28, 0); o.scale.set(0.8 + R() * 1.3, 0.8 + R() * 0.8, 0.7 + R() * 1.0);
      c.set(R() < 0.5 ? '#f2f6ff' : '#e0eaf8'); return true;
    }, 5);

    this.decor = { spring: [blooms], summer: [kelp, stars], autumn: [leaves], winter: [drifts] };
    for (const list of Object.values(this.decor)) for (const d of list) this.group.add(d.mesh);

    // ambient specks around the player
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.ptsMat = applyGcShader(new THREE.PointsMaterial({ size: 0.15, vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false, sizeAttenuation: true }));
    this.pts = new THREE.Points(g, this.ptsMat);
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 4;
    this.group.add(this.pts);
    for (let i = 0; i < N_AMBIENT; i++) this.seeds[i] = Math.random() * 100;
  }

  setSeason(season: Season, instant = false): void {
    const changed = season !== this.season || !this.initialised;
    this.season = season;
    this.target = SEASON_LOOKS[season];
    if (instant || !this.initialised) {
      Object.assign(this.look, lookFrom(this.target));
      for (const s of Object.keys(this.fade) as Season[]) this.fade[s] = s === season ? 1 : 0;
    }
    if (changed) this.recolorAmbient(season);
    this.initialised = true;
  }

  private recolorAmbient(season: Season): void {
    const a = AMBIENT[season];
    for (let i = 0; i < N_AMBIENT; i++) {
      this.tmp.set(a.colors[i % a.colors.length]);
      this.col.set([this.tmp.r, this.tmp.g, this.tmp.b], i * 3);
    }
    (this.pts.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    this.ptsMat.size = a.size;
  }

  /** Blend palettes/atmosphere, animate the ambient specks and publish the uniforms the materials read. */
  update(t: number, dt: number, px: number, pz: number, night: number, visible: boolean): void {
    const k = 1 - Math.exp(-dt * 0.9);
    const L = this.look, T = this.target, tmp = this.tmp;
    L.grassTone.lerp(tmp.set(T.grassTone), k); L.grassMix = num(L.grassMix, T.grassMix, k);
    L.foliTone.lerp(tmp.set(T.foliTone), k); L.foliMix = num(L.foliMix, T.foliMix, k);
    L.pave.lerp(tmp.set(T.pave), k); L.frost = num(L.frost, T.frost, k);
    L.water.lerp(tmp.set(T.water), k);
    L.fogTint.lerp(tmp.set(T.fogTint), k); L.fogMix = num(L.fogMix, T.fogMix, k); L.fogNear = num(L.fogNear, T.fogNear, k); L.fogFar = num(L.fogFar, T.fogFar, k);
    L.sunTint.lerp(tmp.set(T.sunTint), k); L.sunMix = num(L.sunMix, T.sunMix, k); L.sunMul = num(L.sunMul, T.sunMul, k);
    L.hemiTint.lerp(tmp.set(T.hemiTint), k); L.hemiMix = num(L.hemiMix, T.hemiMix, k);

    gcUniforms.uGrassTone.value.copy(L.grassTone); gcUniforms.uGrassMix.value = L.grassMix;
    gcUniforms.uFoliTone.value.copy(L.foliTone); gcUniforms.uFoliMix.value = L.foliMix;
    gcUniforms.uPave.value.copy(L.pave); gcUniforms.uFrost.value = L.frost;

    // decor fades in for the current season and out for the others
    for (const s of Object.keys(this.decor) as Season[]) {
      const want = s === this.season ? 1 : 0;
      this.fade[s] = THREE.MathUtils.clamp(this.fade[s] + Math.sign(want - this.fade[s]) * dt * 0.8, 0, 1);
      for (const d of this.decor[s]) {
        d.mesh.visible = visible && this.fade[s] > 0.01;
        d.mat.opacity = this.fade[s];
      }
    }

    // ambient specks
    const a = AMBIENT[this.season];
    this.pts.visible = visible;
    if (!visible) return;
    const glowK = a.glow ? 0.2 + night * 0.8 : 1;
    this.ptsMat.opacity = a.opacity * glowK;
    for (let i = 0; i < N_AMBIENT; i++) {
      const sd = this.seeds[i];
      let x = this.pos[i * 3], y = this.pos[i * 3 + 1], z = this.pos[i * 3 + 2];
      if (x === 0 && y === 0 && z === 0) { x = px + (Math.random() * 2 - 1) * BOX_X; y = Math.random() * BOX_H; z = pz + (Math.random() * 2 - 1) * BOX_Z; }
      if (a.rise) { y += Math.sin(t * 0.6 + sd) * dt * 0.35; x += Math.cos(t * 0.5 + sd) * dt * 0.4 * a.sway; z += Math.sin(t * 0.43 + sd * 1.3) * dt * 0.4 * a.sway; y = THREE.MathUtils.clamp(y, 0.3, 2.6); }
      else { y -= a.fall * dt * (0.7 + (sd % 1) * 0.6); x += Math.sin(t * 0.9 + sd) * dt * 0.55 * a.sway; z += Math.cos(t * 0.7 + sd * 1.7) * dt * 0.4 * a.sway; }
      // wrap inside the box that follows the player
      if (y < 0) y += BOX_H;
      if (y > BOX_H) y -= BOX_H;
      if (x < px - BOX_X) x += BOX_X * 2; else if (x > px + BOX_X) x -= BOX_X * 2;
      if (z < pz - BOX_Z) z += BOX_Z * 2; else if (z > pz + BOX_Z) z -= BOX_Z * 2;
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    }
    (this.pts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
