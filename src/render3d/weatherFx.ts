import * as THREE from 'three';
import { WEATHER_LOOK, type WeatherLook } from '../data/weather';
import { WeatherKind } from '../types';
import { gcUniforms } from './gcShader';
import { applyGcShader } from './gcShader';

/**
 * Weather look + rain. The world only ever *eases* toward the current weather (about 6 s time constant), so a new
 * 6-hour weather block never pops. All numbers come from WEATHER_LOOK; Dread colours a Storm Tide blood-red.
 * Rain is a field of short streaks that follows the player (a particle effect, not a flat sprite).
 */
export interface WeatherLookNow {
  fogMul: number;
  lightMul: number;
  grey: number;
  rain: number;
  chop: number;
  wind: number;
  /** 0..1 how blood-dark the sky and water are (a Storm Tide at high Dread). */
  blood: number;
}

const N_DROPS = 520;
const BOX_X = 11, BOX_Z = 13, BOX_H = 9;

export class WeatherFx {
  readonly group = new THREE.Group();
  readonly look: WeatherLookNow = { fogMul: 1.12, lightMul: 1.04, grey: 0, rain: 0, chop: 0.1, wind: 0.15, blood: 0 };
  private pos = new Float32Array(N_DROPS * 2 * 3);
  private heads = new Float32Array(N_DROPS * 3);
  private speeds = new Float32Array(N_DROPS);
  private lines: THREE.LineSegments;
  private mat: THREE.LineBasicMaterial;
  private primed = false;
  private snapNext = true;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = applyGcShader(new THREE.LineBasicMaterial({ color: '#c4d8e8', transparent: true, opacity: 0.0, depthWrite: false }));
    this.lines = new THREE.LineSegments(g, this.mat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 6;
    this.lines.visible = false;
    this.group.add(this.lines);
    for (let i = 0; i < N_DROPS; i++) this.speeds[i] = 11 + Math.random() * 7;
  }

  /** Jump straight to the target next frame (game start, debug hooks). */
  snap(): void { this.snapNext = true; }

  /** Ease the look toward `kind` (or an explicit transitioning target look); returns the current blended look. */
  update(dt: number, kind: WeatherKind, dread01: number, visible: boolean, targetLook?: WeatherLook): WeatherLookNow {
    const T = visible ? (targetLook ?? WEATHER_LOOK[kind]) : WEATHER_LOOK.clear;
    // the first frame (and any location change) snaps; afterwards the look eases with a ~6 s time constant
    const k = this.snapNext ? 1 : 1 - Math.exp(-dt / 6);
    this.snapNext = false;
    const L = this.look;
    L.fogMul += (T.fogMul - L.fogMul) * k;
    L.lightMul += (T.lightMul - L.lightMul) * k;
    L.grey += (T.grey - L.grey) * k;
    L.rain += (T.rain - L.rain) * k;
    L.chop += (T.chop - L.chop) * k;
    L.wind += (T.wind - L.wind) * k;
    const bloodT = visible && kind === 'storm' ? THREE.MathUtils.smoothstep(dread01, 0.45, 0.75) : 0;
    L.blood += (bloodT - L.blood) * k;
    gcUniforms.uChop.value = L.chop;
    return L;
  }

  /** Rain follows the player; density, slant and opacity follow the eased look. */
  updateRain(dt: number, px: number, pz: number, t: number): void {
    const L = this.look;
    const live = L.rain > 0.02;
    this.lines.visible = live;
    if (!live) return;
    const n = Math.floor(N_DROPS * Math.min(1, 0.25 + L.rain * 0.75));
    this.lines.geometry.setDrawRange(0, n * 2);
    this.mat.opacity = 0.18 + L.rain * 0.4;
    this.mat.color.set(L.blood > 0.3 ? '#d6b0aa' : '#c4d8e8');
    const slant = 0.18 + L.wind * 0.55 + Math.sin(t * 0.37) * 0.05 * L.wind;
    const len = 0.42 + L.rain * 0.32;
    for (let i = 0; i < N_DROPS; i++) {
      let x = this.heads[i * 3], y = this.heads[i * 3 + 1], z = this.heads[i * 3 + 2];
      if (!this.primed) { x = px + (Math.random() * 2 - 1) * BOX_X; y = Math.random() * BOX_H; z = pz + (Math.random() * 2 - 1) * BOX_Z; }
      y -= this.speeds[i] * dt;
      x -= slant * this.speeds[i] * dt * 0.5;
      if (y < 0) y += BOX_H;
      if (x < px - BOX_X) x += BOX_X * 2; else if (x > px + BOX_X) x -= BOX_X * 2;
      if (z < pz - BOX_Z) z += BOX_Z * 2; else if (z > pz + BOX_Z) z -= BOX_Z * 2;
      this.heads[i * 3] = x; this.heads[i * 3 + 1] = y; this.heads[i * 3 + 2] = z;
      this.pos[i * 6] = x; this.pos[i * 6 + 1] = y; this.pos[i * 6 + 2] = z;
      this.pos[i * 6 + 3] = x + slant * len * 0.5; this.pos[i * 6 + 4] = y + len; this.pos[i * 6 + 5] = z;
    }
    this.primed = true;
    (this.lines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
