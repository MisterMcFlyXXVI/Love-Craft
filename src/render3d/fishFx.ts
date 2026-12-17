import * as THREE from 'three';
import { FISH_BY_ID } from '../data/fishCatalog';
import { FishShadow, FishSim, SimEvent } from '../state/fishSim';
import { FishingState, FishShape } from '../types';
import { fishDisplayLength, fishMesh } from './fishModels';
import { gcTexture } from './gcMaterial';
import { applyGcShader } from './gcShader';

/**
 * Everything you SEE of ACNH-style fishing: swimming fish shadows (6 sizes + a pulsing, fin-ridged Anomaly),
 * the cast arc, bobber, line, nibble/bite ripples and spray, and the catch held aloft.
 * It only reads FishSim; gameplay never depends on it.
 */

const WATER_Y = -0.035;
const SHADOW_COL = [7, 18, 25];

function paintShadow(shape: FishShape): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const img = g.createImageData(64, 64);
  const set = (x: number, y: number, rgb: number[], a: number) => { const i = (y * 64 + x) * 4; img.data[i] = rgb[0]; img.data[i + 1] = rgb[1]; img.data[i + 2] = rgb[2]; img.data[i + 3] = a; };
  for (let py = 0; py < 64; py++) for (let px = 0; px < 64; px++) {
    const nx = ((px + 0.5) / 64) * 2 - 1, ny = ((py + 0.5) / 64) * 2 - 1;   // head toward +x
    let inside = false, glint = false;
    if (shape === 'fish') {
      const body = ((nx - 0.1) / 0.72) ** 2 + (ny / 0.27) ** 2 <= 1;
      const tail = nx < -0.5 && nx > -0.98 && Math.abs(ny) <= (-0.5 - nx) * 0.72 + 0.04 && !(nx < -0.82 && Math.abs(ny) < (-0.82 - nx) * 0.9);
      const fins = Math.abs(nx - 0.05) < 0.17 && Math.abs(ny) > 0.2 && Math.abs(ny) < 0.42 - Math.abs(nx - 0.05) * 1.1;
      inside = body || tail || fins;
    } else if (shape === 'long') {
      const cy = 0.07 * Math.sin(nx * 5);
      const w = 0.085 * (1 - 0.35 * Math.abs(nx)) + (nx < -0.8 ? (nx + 0.8) * 0.3 : 0);
      inside = nx > -0.98 && nx < 0.92 && Math.abs(ny - cy) < Math.max(0.012, w);
    } else if (shape === 'flat') {
      const dia = (Math.abs(nx - 0.1) / 0.72) ** 1.6 + (Math.abs(ny) / 0.7) ** 1.6 <= 1;
      const tail = nx < -0.55 && nx > -0.98 && Math.abs(ny) < 0.035;
      inside = dia || tail;
    } else {
      // anomaly: wide, sinuous, ridged with fin spines and a many-hinged jaw
      const cy = 0.08 * Math.sin(nx * 4.2);
      const body = nx > -0.9 && nx < 0.8 && Math.abs(ny - cy) < 0.13 * (1 - 0.3 * Math.abs(nx));
      let spine = false;
      for (let k = 0; k < 7; k++) {
        const sx = -0.7 + k * 0.2;
        const h = 0.4 - Math.abs(k - 3) * 0.04;
        if (Math.abs(nx - sx) < 0.055 * (1 - (Math.abs(ny - cy) - 0.12) / (h - 0.12 + 1e-3)) && Math.abs(ny - cy) > 0.1 && Math.abs(ny - cy) < h) spine = true;
        if (Math.abs(nx - sx) < 0.012 && Math.abs(ny - cy) < 0.04) glint = true;
      }
      const tail = nx < -0.8 && nx > -1 && Math.abs(ny) < 0.22 - (nx + 1) * 0.5;
      const jaw = Math.hypot(nx - 0.86, ny) < 0.17 && !(nx > 0.9 && Math.abs(ny) < 0.04) && !(Math.hypot(nx - 0.86, ny) < 0.1 && Math.hypot(nx - 0.86, ny) > 0.075 && (px + py) % 2 === 0);
      inside = body || spine || tail || jaw;
    }
    if (inside) set(px, py, glint ? [217, 164, 61] : SHADOW_COL, glint ? 235 : 215);
  }
  g.putImageData(img, 0, 0);
  return gcTexture(c);
}

interface ShadowVis { group: THREE.Group; mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; shape: FishShape }
interface Ripple { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; age: number; life: number; max: number }
interface Spray { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number; age: number }

export class FishFx {
  readonly group = new THREE.Group();
  private tex = {} as Record<FishShape, THREE.CanvasTexture>;
  private shadows = new Map<number, ShadowVis>();
  private ripples: Ripple[] = [];
  private spray: Spray[] = [];
  private sparkles: THREE.Mesh[] = [];
  private bobber = new THREE.Group();
  private bobTop!: THREE.Mesh;
  private line: THREE.Line;
  private linePts = 9;
  private dip = 0;
  private plunge = 0;
  private held: { id: string; obj: THREE.Mesh } | null = null;
  private heldGroup = new THREE.Group();
  private tmp = new THREE.Vector3();
  /** Camera shake amount read by World3D (0..1). */
  shake = 0;

  /** Water surface height under a point (raised ponds and rivers); world3d sets it per scene. */
  levelAt: (x: number, z: number) => number = () => 0;

  constructor() {
    (['fish', 'long', 'flat', 'anomaly'] as FishShape[]).forEach((s) => { this.tex[s] = paintShadow(s); });

    // bobber: red top / white bottom
    const redMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#d8432f' }));
    const whiteMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#f6efe0' }));
    this.bobTop = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), redMat);
    const bobBot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), whiteMat);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 4), redMat);
    stem.position.y = 0.17;
    this.bobber.add(this.bobTop, bobBot, stem);
    this.bobber.visible = false;
    this.group.add(this.bobber);

    const geo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: this.linePts }, () => new THREE.Vector3()));
    this.line = new THREE.Line(geo, applyGcShader(new THREE.LineBasicMaterial({ color: '#f2ead2' })));
    this.line.frustumCulled = false;
    this.line.visible = false;
    this.group.add(this.line);

    // pools
    const ringGeo = new THREE.RingGeometry(0.78, 1, 20);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const mat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#f2fbff', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      const m = new THREE.Mesh(ringGeo, mat);
      m.visible = false;
      m.renderOrder = 6;
      this.group.add(m);
      this.ripples.push({ mesh: m, mat, age: 1, life: 1, max: 1 });
    }
    const sprayGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
    const sprayMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#e9f6ff' }));
    for (let i = 0; i < 30; i++) {
      const m = new THREE.Mesh(sprayGeo, sprayMat);
      m.visible = false;
      this.group.add(m);
      this.spray.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 1, age: 1 });
    }
    const spGeo = new THREE.OctahedronGeometry(0.05, 0);
    const spMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#ffe28a' }));
    for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(spGeo, spMat); m.visible = false; this.group.add(m); this.sparkles.push(m); }
    this.group.add(this.heldGroup);
  }

  private ripple(x: number, y: number, max = 0.9, life = 0.95, delay = 0): void {
    const r = this.ripples.find((q) => q.age >= q.life);
    if (!r) return;
    r.age = -delay; r.life = life; r.max = max;
    r.mesh.position.set(x, 0.045 + this.levelAt(x, y), y);
  }
  private splash(x: number, y: number, n: number, power = 1): void {
    for (let i = 0; i < n; i++) {
      const s = this.spray.find((q) => q.age >= q.life);
      if (!s) return;
      const a = Math.random() * Math.PI * 2, v = (0.4 + Math.random() * 0.9) * power;
      s.vx = Math.cos(a) * v; s.vz = Math.sin(a) * v; s.vy = (1.8 + Math.random() * 1.6) * power;
      s.age = 0; s.life = 0.55 + Math.random() * 0.25;
      s.mesh.position.set(x, 0.05 + this.levelAt(x, y), y);
      s.mesh.visible = true;
    }
  }

  handle(events: SimEvent[]): void {
    for (const e of events) {
      switch (e.kind) {
        case 'land': this.ripple(e.x, e.y, 1.0); this.ripple(e.x, e.y, 0.6, 0.7, 0.12); this.splash(e.x, e.y, 7, 0.7); break;
        case 'nibble': this.ripple(e.x, e.y, 0.75, 0.9); this.dip = 1; break;
        case 'bite': this.ripple(e.x, e.y, 1.3, 1.1); this.ripple(e.x, e.y, 0.8, 0.9, 0.1); this.splash(e.x, e.y, 16, 1.25); this.plunge = 1; this.shake = 1; break;
        case 'scare': this.ripple(e.x, e.y, 0.8, 0.7); this.splash(e.x, e.y, 3, 0.6); break;
        case 'catch': this.ripple(e.x, e.y, 1.2); this.splash(e.x, e.y, 14, 1.1); break;
        case 'tooSoon': case 'miss': this.ripple(e.x, e.y, 0.9); this.splash(e.x, e.y, 6, 0.8); break;
        case 'retrieve': case 'nothing': this.ripple(e.x, e.y, 0.6, 0.7); break;
        default: break;
      }
    }
  }

  private shadowVis(s: FishShadow): ShadowVis {
    let v = this.shadows.get(s.id);
    if (v && v.shape !== s.shape) { this.group.remove(v.group); v.mat.dispose(); this.shadows.delete(s.id); v = undefined; }
    if (!v) {
      const mat = applyGcShader(new THREE.MeshBasicMaterial({ map: this.tex[s.shape], transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      const geo = new THREE.PlaneGeometry(1, 1);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 3;
      const group = new THREE.Group();
      group.add(mesh);
      this.group.add(group);
      v = { group, mesh, mat, shape: s.shape };
      this.shadows.set(s.id, v);
    }
    return v;
  }

  /** rodTip: world position of the rod's tip. player: tile position, for the held catch. */
  update(dt: number, t: number, sim: FishSim, f: FishingState, rodTip: THREE.Vector3, player: { x: number; z: number }, on: boolean): void {
    this.group.visible = on;
    if (!on) { this.bobber.visible = false; this.line.visible = false; return; }

    // ---- shadows
    const seen = new Set<number>();
    for (const s of sim.shadows) {
      seen.add(s.id);
      const v = this.shadowVis(s);
      const swim = Math.sin(t * (5 + s.speed * 4) + s.seed);
      const pulse = s.size === 'anomaly' ? 1 + Math.sin(t * 2.6 + s.seed) * 0.07 : 1;
      v.group.position.set(s.x, WATER_Y + this.levelAt(s.x, s.y), s.y);
      v.group.rotation.y = -s.heading + swim * (s.mode === 'flee' ? 0.22 : 0.07);
      const len = s.len * pulse;
      v.mesh.scale.set(len * 1.4, 1, len * 1.4);
      const base = s.size === 'anomaly' ? 0.86 + Math.sin(t * 2.6 + s.seed) * 0.14 : 1;
      v.mat.opacity = Math.max(0, Math.min(1, s.alpha)) * base;
    }
    for (const [id, v] of this.shadows) if (!seen.has(id)) { this.group.remove(v.group); v.mat.dispose(); this.shadows.delete(id); }

    // ---- ripples / spray
    for (const r of this.ripples) {
      if (r.age >= r.life) { r.mesh.visible = false; continue; }
      r.age += dt;
      if (r.age < 0) { r.mesh.visible = false; continue; }
      const k = r.age / r.life;
      r.mesh.visible = true;
      r.mesh.scale.setScalar(0.12 + k * r.max);
      r.mat.opacity = (1 - k) * 0.85;
      if (r.age >= r.life) r.mesh.visible = false;
    }
    for (const s of this.spray) {
      if (s.age >= s.life) { s.mesh.visible = false; continue; }
      s.age += dt;
      s.vy -= 9.5 * dt;
      s.mesh.position.x += s.vx * dt; s.mesh.position.z += s.vz * dt; s.mesh.position.y += s.vy * dt;
      s.mesh.scale.setScalar(Math.max(0.1, 1 - s.age / s.life));
      if (s.mesh.position.y < this.levelAt(s.mesh.position.x, s.mesh.position.z) && s.age > 0.1) s.age = s.life;
    }

    // ---- bobber & line
    this.shake = Math.max(this.shake - dt * 2.6, f.active ? f.shake : 0);
    this.dip = Math.max(0, this.dip - dt * 3.2);
    this.plunge = Math.max(0, this.plunge - dt * 1.6);
    const showLine = f.active && f.phase !== 'result';
    this.bobber.visible = showLine;
    this.line.visible = showLine;
    if (showLine) {
      let bx = f.bobX, by = 0.03, bz = f.bobY;
      if (f.phase === 'casting') {
        const k = f.castT;
        bx = f.startX + (f.bobX - f.startX) * k;
        bz = f.startY + (f.bobY - f.startY) * k;
        by = 0.9 * (1 - k) + Math.sin(k * Math.PI) * 1.5;
        this.bobber.rotation.z = k * 9;
      } else {
        this.bobber.rotation.z = Math.sin(t * 1.7) * 0.06;
        by = 0.03 + Math.sin(t * 2.4) * 0.012 + Math.sin(t * 5.1) * 0.006;
        if (f.phase === 'nibbling') by -= Math.sin(this.dip * Math.PI) * 0.07;
        if (f.phase === 'bite') { by = -0.1 + Math.sin(t * 38) * 0.03; bx += Math.sin(t * 31) * 0.03; }
        if (this.plunge > 0.5) by -= (this.plunge - 0.5) * 0.12;
      }
      by += this.levelAt(f.bobX, f.bobY) * (f.phase === 'casting' ? f.castT : 1);
      this.bobber.position.set(bx, by, bz);
      const pos = this.line.geometry.attributes.position as THREE.BufferAttribute;
      const slack = f.phase === 'casting' ? 0.15 : f.phase === 'bite' ? 0.04 : 0.32;
      for (let i = 0; i < this.linePts; i++) {
        const u = i / (this.linePts - 1);
        const x = rodTip.x + (bx - rodTip.x) * u, z = rodTip.z + (bz - rodTip.z) * u;
        const y = rodTip.y + (by + 0.2 - rodTip.y) * u - Math.sin(u * Math.PI) * slack * (1 + Math.max(0, rodTip.y - by) * 0.2);
        pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true;
    }

    // ---- the catch, held aloft
    const res = f.active && f.phase === 'result' ? f.result : null;
    if (!res) { this.heldGroup.visible = false; this.sparkles.forEach((m) => { m.visible = false; }); this.held = null; this.heldGroup.clear(); return; }
    if (!this.held || this.held.id !== res.fishId) {
      this.heldGroup.clear();
      const obj = fishMesh(res.fishId);
      const len = fishDisplayLength(res.fishId, true);
      obj.scale.setScalar(len * 1.7);
      this.heldGroup.add(obj);
      this.held = { id: res.fishId, obj };
    }
    const pop = Math.min(1, res.t / 0.35);
    const ease = 1 - Math.pow(1 - pop, 3) + Math.sin(pop * Math.PI) * 0.22;
    this.heldGroup.visible = true;
    this.heldGroup.position.set(player.x, 2.25 + Math.sin(t * 3) * 0.04, player.z);
    this.heldGroup.scale.setScalar(Math.max(0.01, ease));
    this.heldGroup.rotation.set(0.15, t * 1.4, 0.35 * Math.sin(t * 2.2));
    // choir-gilled coelacanth: the held fish trembles to its chord
    if (FISH_BY_ID[res.fishId]?.horror) this.heldGroup.rotation.z += Math.sin(t * 24) * 0.05;
    this.sparkles.forEach((m, i) => {
      const a = t * 1.8 + (i / this.sparkles.length) * Math.PI * 2;
      const r = 0.55 + Math.sin(t * 3 + i) * 0.12;
      m.visible = pop >= 0.6;
      m.position.set(player.x + Math.cos(a) * r, 1.95 + Math.sin(a * 1.7 + i) * 0.35, player.z + Math.sin(a) * r);
      m.scale.setScalar(0.6 + Math.sin(t * 8 + i * 2) * 0.4);
    });
    void this.tmp;
  }
}
