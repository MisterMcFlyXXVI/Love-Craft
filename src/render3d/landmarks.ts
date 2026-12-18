import * as THREE from 'three';
import { MODEL_SWAY, setSway } from './sway';
import { CULT_SITES, ladderKey, LADDER_SPOTS, LANDMARKS, Landmark, NODES, WorldNode } from '../data/worldMap';
import { nodeUp, tileHeight } from '../state/gameState';
import type { SaveState } from '../types';
import { applyGcShader } from './gcShader';
import { getPoolTex, makeBlobShadow } from './gcMaterial';
import { Kit, PROCEDURAL_MODELS, Tone, type ModelName } from './proceduralModels';

/** Pass 3 scenery: sea-stacks, ruins, wrecks, the sealed grotto, ladder hooks / signposts, dig spots, brush and tree stumps. */
const eyeMat = (): THREE.MeshBasicMaterial => applyGcShader(new THREE.MeshBasicMaterial({ color: '#f4efc6' })) as THREE.MeshBasicMaterial;

function grotto(): THREE.Object3D {
  const k = new Kit();
  k.blob(0.95, [0, 0.55, 0], 'stoneDark', [1.25, 1.0, 0.9], 1).box([1.5, 0.14, 0.26], [0, 1.18, 0.55], 'stone')
    .box([0.22, 1.0, 0.26], [-0.62, 0.58, 0.55], 'stone').box([0.22, 1.0, 0.26], [0.62, 0.58, 0.55], 'stone')
    .box([1.02, 0.96, 0.1], [0, 0.55, 0.45], '#0a0a12');
  for (let i = -2; i <= 2; i++) k.box([0.08, 0.14, 0.02], [i * 0.22, 1.18, 0.7], '#7fe6d6');
  k.box([0.34, 0.5, 0.08], [0, 0.35, 0.5], '#2b3a4a').box([0.1, 0.1, 0.02], [0, 0.35, 0.56], '#7fe6d6');
  return k.build();
}
function signPost(color: Tone, tall: number, vault: boolean): THREE.Object3D {
  const k = new Kit();
  k.cyl(0.05, tall, [0, tall / 2, 0], 'timberDark', 5, 0.04).box([0.12, 0.05, 0.12], [0, 0.04, 0], 'stoneDark');
  if (vault) {
    // turquoise pennant + wave glyph: "pole-vault here"
    k.box([0.5, 0.26, 0.04], [0.26, tall - 0.16, 0], color, [0, 0, 0.05]).box([0.34, 0.04, 0.05], [0.22, tall - 0.12, 0.01], '#f4efc6').box([0.26, 0.04, 0.05], [0.2, tall - 0.2, 0.01], '#f4efc6');
    const m = k.build();
    setSway(m.geometry, (x, y) => (x > 0.04 && y > tall - 0.32 ? 0.06 * Math.min(1, (x - 0.04) / 0.47) : 0)); // the pennant flutters from the pole
    return m;
  } else {
    // brass board with an up-chevron: "ladder here"
    k.box([0.46, 0.42, 0.05], [0, tall - 0.14, 0], color).box([0.05, 0.26, 0.06], [0, tall - 0.14, 0.01], '#3b2a18')
      .box([0.2, 0.05, 0.06], [-0.07, tall - 0.04, 0.01], '#3b2a18', [0, 0, 0.7]).box([0.2, 0.05, 0.06], [0.07, tall - 0.04, 0.01], '#3b2a18', [0, 0, -0.7]);
  }
  return k.build();
}
/** Pass 15: the Vaulting Pole that hangs on the Area 2 rack until it is taken (the rack itself is the baked `pole_rack`). */
function rackPole(): THREE.Object3D {
  const p = new Kit();
  p.cyl(0.04, 2.0, [0, 0, 0], 'timber', 6, 0.034, [0, 0, Math.PI / 2]).box([0.14, 0.2, 0.025], [0.92, 0.09, 0], '#34c7b0').box([0.06, 0.06, 0.06], [-0.98, 0, 0], 'rope');
  const pole = p.build(); pole.position.set(0, 0.9, 0.16);
  return pole;
}
function ladderMesh(h: number): THREE.Object3D {
  const k = new Kit();
  for (const s of [-1, 1]) k.box([0.07, h, 0.07], [s * 0.24, h / 2, 0], 'timber');
  for (let y = 0.2; y < h - 0.05; y += 0.24) k.box([0.5, 0.05, 0.07], [0, y, 0.01], 'timberDark');
  return k.build();
}
function hookMarks(h: number): THREE.Object3D {
  // Brass hook brackets on the terrace face show where a Ladder fits.
  const k = new Kit();
  for (const s of [-1, 1]) { k.box([0.08, 0.05, 0.16], [s * 0.24, h - 0.06, 0.06], '#d9b64a').box([0.06, 0.16, 0.05], [s * 0.24, h - 0.16, 0.13], '#d9b64a'); }
  k.box([0.6, 0.04, 0.03], [0, 0.04, 0.0], '#d9b64a');
  return k.build();
}
function dugMound(): THREE.Object3D {
  const k = new Kit();
  k.blob(0.26, [0, 0.03, 0], '#5a4636', [1.2, 0.35, 1.0], 0).box([0.34, 0.025, 0.06], [0, 0.1, 0], '#e8dcb0', [0, 0.7, 0]).box([0.34, 0.025, 0.06], [0, 0.1, 0], '#e8dcb0', [0, -0.7, 0]);
  return k.build();
}
function brush(): THREE.Object3D {
  const k = new Kit();
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, r = 0.14 + (i % 3) * 0.06;
    k.cyl(0.05, 0.55 + (i % 3) * 0.14, [Math.cos(a) * r, 0.3, Math.sin(a) * r], i % 2 ? '#5a3d4a' : '#463040', 4, 0.008, [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5]);
  }
  k.blob(0.1, [0.08, 0.14, 0.12], '#c4aa4a', [1, 0.6, 1], 0).blob(0.06, [-0.14, 0.4, 0.04], '#c4aa4a', [1, 0.8, 1], 0);
  return k.build();
}
function stump(): THREE.Object3D {
  const k = new Kit();
  k.cyl(0.22, 0.26, [0, 0.13, 0], 'timberDark', 6, 0.19).cyl(0.17, 0.02, [0, 0.27, 0], '#cfae78', 6, 0.17).box([0.06, 0.03, 0.2], [0.2, 0.03, 0.1], 'timberDark', [0, 0.6, 0]);
  return k.build();
}

export class WorldDecor {
  readonly group = new THREE.Group();
  /** Objects that should grow Dread eyes (stacks, arches, cairns). */
  readonly eyeTargets: THREE.Object3D[] = [];
  private pulses: Array<{ m: THREE.Mesh; seed: number }> = [];
  private nodeObj = new Map<string, THREE.Object3D>();
  private stumps = new Map<string, THREE.Object3D>();
  private trees = new Map<string, THREE.Object3D>();
  private ladders: THREE.Object3D[] = [];
  private sig = '';
  private grottoGlow: THREE.Mesh | null = null;
  private grottoEyes: THREE.Mesh[] = [];
  private grottoOpen = false;
  private rackPole: THREE.Object3D | null = null;

  constructor() {
    this.group.name = 'world-decor';
    for (const l of LANDMARKS) this.addLandmark(l);
    this.addCult();
    this.addLadders();
    for (const n of NODES) this.addNode(n);
  }

  /** Hero landmarks start as their procedural twin and swap to the baked GLB once World3D has loaded it (`upgrade`). */
  private slots: Array<{ g: THREE.Group; name: ModelName }> = [];
  private slot(name: ModelName): THREE.Group {
    const g = new THREE.Group(); g.name = `hero-${name}`;
    const m = PROCEDURAL_MODELS[name](); m.userData.heroBody = true; MODEL_SWAY[name]?.(m.geometry); g.add(m);
    this.slots.push({ g, name });
    return g;
  }
  upgrade(models: Partial<Record<ModelName, THREE.Object3D>>): void {
    for (const { g, name } of this.slots) {
      const src = models[name]; if (!src) continue;
      const old = g.children.find((c) => c.userData.heroBody); if (old) g.remove(old);
      const m = src.clone(true); m.userData.heroBody = true; g.add(m);
    }
  }

  private put(o: THREE.Object3D, tx: number, ty: number, rot = 0, scale = 1, shadowR = 0, dx = 0, dz = 0): void {
    const y = tileHeight(tx, ty);
    o.position.set(tx + 0.5 + dx, y, ty + 0.5 + dz);
    o.rotation.y = rot;
    o.scale.setScalar(scale);
    this.group.add(o);
    if (shadowR > 0) {
      const s = makeBlobShadow(shadowR * scale, 0.4);
      s.position.set(tx + 0.5 + dx, y + 0.014, ty + 0.5 + dz);
      this.group.add(s);
    }
  }

  /** Pass 1: the blood cult's shrine, lanterns and sigil stones; crimson light pools that wake at dusk and with Dread. */
  private cultPools: THREE.Mesh[] = [];
  readonly cultLight = new THREE.PointLight('#ff4a3a', 0, 5.5, 1.6);
  private addCult(): void {
    for (const c of CULT_SITES) {
      const rot = c.rot * (Math.PI / 2);
      if (c.kind === 'tithe_shrine') {
        this.put(this.slot('tithe_shrine'), c.tx, c.ty, rot, 1.05, 0.62);
        this.cultLight.position.set(c.tx + 0.5, tileHeight(c.tx, c.ty) + 0.9, c.ty + 0.95);
        this.group.add(this.cultLight);
      } else if (c.kind === 'ritual_lantern') {
        // the hook arm points +X: mirror the right-hand lantern so both lamps lean in toward the shrine
        const o = this.slot('ritual_lantern'); this.put(o, c.tx, c.ty, 0, 1.05, 0.3); if (c.rot === 2) o.scale.x = -1.05;
      } else this.put(this.slot('sigil_stone'), c.tx, c.ty, rot + 0.25, 1.1, 0.4);
      if (c.kind !== 'sigil_stone') {
        const pool = new THREE.Mesh(new THREE.CircleGeometry(c.kind === 'tithe_shrine' ? 1.5 : 1.0, 20), applyGcShader(new THREE.MeshBasicMaterial({ map: getPoolTex(), color: '#ff5a46', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
        pool.rotation.x = -Math.PI / 2; pool.position.set(c.tx + 0.5 + (c.kind === 'ritual_lantern' ? (c.rot === 2 ? -0.36 : 0.36) : 0), tileHeight(c.tx, c.ty) + 0.03, c.ty + 0.6);
        pool.renderOrder = 2; pool.userData.seed = c.tx * 1.7 + c.ty;
        this.cultPools.push(pool); this.group.add(pool);
      }
    }
  }
  /** night 0..1 (dusk lanterns), d01 Dread: by day the shrine is a curiosity; at night and under Dread it burns. */
  updateCult(t: number, night: number, d01: number): void {
    const glow = Math.min(1, night * 0.9 + d01 * 0.5);
    for (const p of this.cultPools) {
      const f = 0.85 + 0.1 * Math.sin(t * 9.3 + p.userData.seed) + 0.05 * Math.sin(t * 23 + p.userData.seed * 2);
      (p.material as THREE.MeshBasicMaterial).opacity = (0.05 + glow * 0.5) * f;
    }
    this.cultLight.intensity = (0.4 + glow * 9) * (0.9 + 0.1 * Math.sin(t * 11));
  }

  private addLandmark(l: Landmark): void {
    const rot = (l.rot ?? 0) * (Math.PI / 2), sc = l.scale ?? 1;
    switch (l.kind) {
      case 'seaStack': { const o = this.slot('sea_stack'); this.put(o, l.tx, l.ty, rot, sc, 0.85); this.eyeTargets.push(o); break; }
      case 'ruinArch': { const o = this.slot('ruin_arch'); this.put(o, l.tx, l.ty, rot, sc, 0.7); this.eyeTargets.push(o); break; }
      case 'cairn': {
        const o = this.slot('cairn'); this.put(o, l.tx, l.ty, rot, sc, 0.6);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), eyeMat());
        eye.position.set(l.tx + 0.5, tileHeight(l.tx, l.ty) + 0.78 * sc, l.ty + 0.5 + 0.31 * sc); eye.scale.set(1, 0.7, 0.5);
        this.group.add(eye); this.pulses.push({ m: eye, seed: l.tx });
        break;
      }
      case 'wreck': { this.put(this.slot('wreck'), l.tx, l.ty, rot, 1.15, 1.1); break; }
      case 'grotto': {
        this.put(grotto(), l.tx, l.ty, 0, 1.15, 1.1);
        for (const sx of [-1, 1]) {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), applyGcShader(new THREE.MeshBasicMaterial({ color: '#7fe6d6' })));
          eye.position.set(l.tx + 0.5 + sx * 0.2, tileHeight(l.tx, l.ty) + 1.0, l.ty + 0.5 + 0.55); eye.scale.set(1, 1.4, 0.4);
          this.group.add(eye); this.pulses.push({ m: eye, seed: 3 + sx }); this.grottoEyes.push(eye);
        }
        {
          const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), applyGcShader(new THREE.MeshBasicMaterial({ color: '#7fe6d6', transparent: true, opacity: 0.85, depthWrite: false })));
          glow.position.set(l.tx + 0.5, tileHeight(l.tx, l.ty) + 0.66, l.ty + 0.5 + 0.55); glow.visible = false; glow.renderOrder = 3;
          this.group.add(glow); this.grottoGlow = glow;
        }
        break;
      }
      case 'signLadder': this.put(signPost('#d9b64a', 0.95, false), l.tx, l.ty, 0, 1, 0.3); break;
      case 'signLadderHigh': this.put(signPost('#e8c35a', 1.05, false), l.tx, l.ty, 0, 1, 0.3); break;
      case 'signVault': this.put(signPost('#34c7b0', 1.0, true), l.tx, l.ty, 0, 1, 0.3); break;
      case 'signStairs': this.put(signPost('#d6c9a8', 0.9, false), l.tx, l.ty, 0, 1, 0.3); break;
      case 'poleRack': { const r = this.slot('pole_rack'); const pole = rackPole(); r.add(pole); this.rackPole = pole; this.put(r, l.tx, l.ty, rot, 1, 0.55); break; }
    }
  }

  private addLadders(): void {
    for (const s of LADDER_SPOTS) {
      const dx = s.upper.tx - s.lower.tx, dz = s.upper.ty - s.lower.ty;
      const y0 = tileHeight(s.lower.tx, s.lower.ty), y1 = tileHeight(s.upper.tx, s.upper.ty);
      const h = y1 - y0;
      const face = Math.atan2(-dx, -dz);                         // local +Z faces the lower tile
      const cx = s.lower.tx + 0.5 + dx * 0.5, cz = s.lower.ty + 0.5 + dz * 0.5;
      const hooks = hookMarks(h);
      hooks.position.set(cx, y0, cz); hooks.rotation.y = face;
      this.group.add(hooks);
      const lad = ladderMesh(h + 0.2);
      lad.position.set(cx + -dx * 0.06, y0, cz + -dz * 0.06); lad.rotation.set(0, face, 0);
      lad.rotateX(-0.12);
      lad.visible = false;
      this.group.add(lad);
      this.ladders.push(lad);
    }
  }

  private addNode(n: WorldNode): void {
    if (n.kind === 'tree') {
      const st = stump(); this.put(st, n.tx, n.ty, (n.tx * 7) % 6, 1, 0.3); st.visible = false;
      this.stumps.set(n.id, st);
      return;
    }
    const o = n.kind === 'dig' ? dugMound() : brush();
    this.put(o, n.tx, n.ty, (n.tx * 3 + n.ty) % 6, n.kind === 'brush' ? 1.15 : 1, n.kind === 'brush' ? 0.45 : 0.3);
    this.nodeObj.set(n.id, o);
  }

  /** World3d registers the standing pine of a tree node so it can be swapped for a stump. */
  registerTree(id: string, o: THREE.Object3D): void { this.trees.set(id, o); }

  /** Pass 4: funding "Unseal the Abyssal Grotto" opens the mouth: glowing doorway, larger eyes. */
  setGrottoOpen(open: boolean): void {
    if (open === this.grottoOpen) return;
    this.grottoOpen = open;
    if (this.grottoGlow) this.grottoGlow.visible = open;
    this.grottoEyes.forEach((e) => e.scale.set(open ? 1.6 : 1, open ? 2.2 : 1.4, 0.5));
  }

  /**
   * No ladder stands on a cliff by default (only the brass brackets). An installed Fixed Ladder stays for good;
   * the Portable Ladder only appears at the spot being climbed, for the length of the climb.
   */
  setLadders(installed: readonly string[], climbing: string | null): void {
    LADDER_SPOTS.forEach((s, i) => { const k = ladderKey(s); const l = this.ladders[i]; if (l) l.visible = installed.includes(k) || climbing === k; });
  }
  /** The pole leaves its rack once the player has it. */
  setPoleTaken(taken: boolean): void { if (this.rackPole) this.rackPole.visible = !taken; }

  sync(state: SaveState): void {
    const sig = `${state.day}|${Object.entries(state.nodeDay).map(([k, v]) => `${k}:${v}`).join(',')}`;
    if (sig === this.sig) return;
    this.sig = sig;
    for (const n of NODES) {
      const up = nodeUp(state, n);
      if (n.kind === 'tree') { const t = this.trees.get(n.id); if (t) t.visible = up; const s = this.stumps.get(n.id); if (s) s.visible = !up; }
      else { const o = this.nodeObj.get(n.id); if (o) o.visible = n.kind === 'brush' ? up : true; if (o && n.kind === 'dig') o.visible = up; }
    }
  }

  update(t: number, d01: number): void {
    for (const p of this.pulses) {
      const k = 0.55 + 0.45 * Math.sin(t * 1.7 + p.seed);
      if (this.grottoOpen && this.grottoEyes.includes(p.m)) { (p.m.material as THREE.MeshBasicMaterial).color.set('#baf6ea'); continue; }
      p.m.scale.y = 0.35 + k * 0.7; (p.m.material as THREE.MeshBasicMaterial).color.setScalar(0.5 + k * 0.5).lerp(new THREE.Color('#f4efc6'), 0.5 + d01 * 0.3);
    }
  }
}
