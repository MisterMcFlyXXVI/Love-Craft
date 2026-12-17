import * as THREE from 'three';
import { applyGcShader } from './gcShader';
import { Kit } from './proceduralModels';

export type BurstKind = 'splash' | 'dust' | 'dirt' | 'chip' | 'leaf' | 'spark';
const COLORS: Record<BurstKind, string> = { splash: '#bfeee6', dust: '#d9c9a0', dirt: '#6a5240', chip: '#c9a068', leaf: '#6f9a4a', spark: '#ffe08a' };

interface P { m: THREE.Mesh; vx: number; vy: number; vz: number; life: number; max: number; g: number; s: number }

/** Pooled cube particles for splash / dust / dirt / wood chips (GameCube-chunky, rolling-log shader on the material). */
export class TraverseFx {
  readonly group = new THREE.Group();
  private pool: P[] = [];
  private mats = new Map<BurstKind, THREE.MeshBasicMaterial>();
  /** The Vaulting Pole, shown in the hands during a vault. */
  readonly pole: THREE.Object3D;

  constructor(count = 96) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    for (const k of Object.keys(COLORS) as BurstKind[]) this.mats.set(k, applyGcShader(new THREE.MeshBasicMaterial({ color: COLORS[k], transparent: true })) as THREE.MeshBasicMaterial);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, this.mats.get('dust')!);
      m.visible = false;
      this.group.add(m);
      this.pool.push({ m, vx: 0, vy: 0, vz: 0, life: 0, max: 1, g: 9, s: 0.1 });
    }
    this.pole = new Kit().cyl(0.03, 2.1, [0, 1.05, 0], '#a07a4a', 5, 0.03).box([0.12, 0.05, 0.12], [0, 0.03, 0], '#4a3a2a').box([0.1, 0.18, 0.1], [0, 1.2, 0], '#d9b64a').build();
    this.pole.visible = false;
  }

  burst(kind: BurstKind, x: number, y: number, z: number, n = 10, power = 1): void {
    let made = 0;
    for (const p of this.pool) {
      if (p.life > 0) continue;
      const a = Math.random() * Math.PI * 2, sp = (0.6 + Math.random() * 1.6) * power;
      p.vx = Math.cos(a) * sp; p.vz = Math.sin(a) * sp; p.vy = (kind === 'splash' ? 2.6 : 1.8) * (0.5 + Math.random()) * power;
      p.g = kind === 'dust' ? 2.2 : 8; p.s = (kind === 'splash' ? 0.07 : 0.09) + Math.random() * 0.05;
      p.life = p.max = 0.45 + Math.random() * 0.35;
      p.m.material = this.mats.get(kind)!;
      p.m.position.set(x, y, z); p.m.scale.setScalar(p.s); p.m.visible = true;
      if (++made >= n) break;
    }
  }

  update(dt: number): void {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.m.visible = false; continue; }
      p.vy -= p.g * dt;
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      p.m.scale.setScalar(p.s * Math.max(0.2, p.life / p.max));
      p.m.rotation.x += dt * 6; p.m.rotation.y += dt * 5;
    }
  }
}
