import * as THREE from 'three';
import { applyGcShader } from './gcShader';

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

interface Eye { group: THREE.Group; pupil: THREE.Mesh; lid: THREE.Mesh; threshold: number; seed: number }
interface Tendril { group: THREE.Group; segs: THREE.Object3D[]; threshold: number; seed: number; maxScale: number }

/**
 * Lovecraftian growth that rides on the world: eyes that open on tree bark and rooftops, and pale tendrils
 * that creep up from the bases of trees and buildings. Everything is driven purely by Dread (0..1) through
 * per-object thresholds, so the cozy world stays untouched at low Dread.
 */
export class DreadFx {
  private eyes: Eye[] = [];
  private tendrils: Tendril[] = [];
  private eyeGeo = new THREE.IcosahedronGeometry(1, 1);
  private scleraMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#efe0a8' }));
  private irisMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#c9902a' }));
  private pupilMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#150f14' }));
  private lidMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#5a4a38' }));
  private tendrilMat = applyGcShader(new THREE.MeshLambertMaterial({ color: '#d6cbac' }));
  private segGeo = new THREE.CylinderGeometry(0.035, 0.06, 0.26, 5);
  private tipGeo = new THREE.IcosahedronGeometry(0.06, 0);
  private tipMat = applyGcShader(new THREE.MeshLambertMaterial({ color: '#a8532f' }));

  /** Attach an eye to `parent` at local `pos` facing local +Z (toward the camera). */
  addEye(parent: THREE.Object3D, pos: [number, number, number], size: number, threshold: number, tilt = 0): void {
    const group = new THREE.Group();
    group.position.set(...pos);
    group.rotation.z = tilt;
    const white = new THREE.Mesh(this.eyeGeo, this.scleraMat);
    white.scale.set(size, size * 0.62, size * 0.35);
    const iris = new THREE.Mesh(this.eyeGeo, this.irisMat);
    iris.scale.set(size * 0.48, size * 0.48, size * 0.12);
    iris.position.z = size * 0.3;
    const pupil = new THREE.Mesh(this.eyeGeo, this.pupilMat);
    pupil.scale.set(size * 0.1, size * 0.4, size * 0.08);
    pupil.position.z = size * 0.38;
    const lid = new THREE.Mesh(this.eyeGeo, this.lidMat);
    lid.scale.set(size * 1.08, size * 0.7, size * 0.4);
    lid.position.z = size * 0.12;
    group.add(lid, white, iris, pupil);
    group.visible = false;
    parent.add(group);
    this.eyes.push({ group, pupil, lid, threshold, seed: Math.random() * 20 });
  }

  /** A ring of creeping tendrils rooted at `pos` on `parent`. */
  addTendrils(parent: THREE.Object3D, pos: [number, number, number], count: number, radius: number, height: number, threshold: number): void {
    for (let i = 0; i < count; i++) {
      const group = new THREE.Group();
      const a = (i / count) * Math.PI * 2 + Math.random();
      group.position.set(pos[0] + Math.cos(a) * radius, pos[1], pos[2] + Math.sin(a) * radius);
      group.rotation.y = -a;
      const segs: THREE.Object3D[] = [];
      let holder: THREE.Object3D = group;
      const n = 6;
      for (let s = 0; s < n; s++) {
        const seg = new THREE.Mesh(this.segGeo, this.tendrilMat);
        const k = 1 - s / (n + 1);
        seg.scale.set(k, 1, k);
        seg.position.y = 0.13;
        const pivot = new THREE.Group();
        pivot.position.y = s === 0 ? 0 : 0.13;
        pivot.add(seg);
        holder.add(pivot);
        holder = seg;
        segs.push(pivot);
        if (s === n - 1) {
          const tip = new THREE.Mesh(this.tipGeo, this.tipMat);
          tip.position.y = 0.17;
          seg.add(tip);
        }
      }
      group.scale.setScalar(0.001);
      group.visible = false;
      parent.add(group);
      this.tendrils.push({ group, segs, threshold: threshold + Math.random() * 10, seed: Math.random() * 20, maxScale: height });
    }
  }

  /** Forget every eye/tendril that lives under `root` (call before clearing that subtree). */
  detach(root: THREE.Object3D): void {
    const under = (o: THREE.Object3D): boolean => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true; return false; };
    this.eyes = this.eyes.filter((e) => !under(e.group));
    this.tendrils = this.tendrils.filter((x) => !under(x.group));
  }

  update(t: number, dread100: number, playerWorld: THREE.Vector3): void {
    const tmp = new THREE.Vector3();
    for (const e of this.eyes) {
      const open = smooth(e.threshold, e.threshold + 12, dread100);
      e.group.visible = open > 0.03;
      if (!e.group.visible) continue;
      const blink = Math.sin(t * 0.7 + e.seed) > 0.985 ? 0.1 : 1;
      e.lid.scale.y = Math.max(0.02, e.lid.scale.x * 0.65 * (1 - open * blink));
      e.lid.position.y = (1 - open * blink) * 0.0;
      // pupils drift toward the player
      e.group.getWorldPosition(tmp);
      const dx = playerWorld.x - tmp.x, dz = playerWorld.z - tmp.z;
      const m = Math.hypot(dx, dz) || 1;
      e.pupil.position.x = (dx / m) * e.lid.scale.x * 0.12;
      e.group.scale.setScalar(0.4 + 0.6 * open);
    }
    for (const td of this.tendrils) {
      const grow = smooth(td.threshold, td.threshold + 18, dread100);
      td.group.visible = grow > 0.02;
      if (!td.group.visible) continue;
      td.group.scale.set(1, Math.max(0.05, grow * td.maxScale), 1);
      td.segs.forEach((s, i) => {
        s.rotation.z = Math.sin(t * 1.2 + td.seed + i * 0.6) * 0.22 * (1 + dread100 / 100);
        s.rotation.x = Math.cos(t * 0.9 + td.seed + i * 0.5) * 0.14;
      });
    }
  }
}

/** Standalone creeping vein strand for the Reliquary walls (grown manually by donation count). */
export function veinStrand(): THREE.Group {
  const g = new THREE.Group();
  const mat = applyGcShader(new THREE.MeshLambertMaterial({ color: '#a8532f' }));
  const geo = new THREE.CylinderGeometry(0.03, 0.07, 0.35, 5);
  let holder: THREE.Object3D = g;
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(geo, mat);
    seg.position.y = 0.175;
    const pivot = new THREE.Group();
    pivot.position.y = i === 0 ? 0 : 0.35;
    pivot.rotation.z = 0.2 * Math.sin(i * 1.3);
    pivot.add(seg);
    holder.add(pivot);
    holder = pivot;
  }
  return g;
}
