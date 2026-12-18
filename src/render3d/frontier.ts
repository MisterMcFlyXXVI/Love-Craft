import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLUTTER_KINDS, NODES, PLOT_SITES, PlotSite, SCENERY, Scenery, FALLS, TERRACE_H } from '../data/worldMap';
import { gcTexture } from './gcMaterial';
import { nodeUp, tileHeight } from '../state/gameState';
import { plotBuilt } from '../data/unlocks';
import { makeBlobShadow } from './gcMaterial';
import { applyGcShader } from './gcShader';
import { ensureSway, heightSway } from './sway';
import { REST_LOGS } from '../state/outings';
import { buildFieldPost } from './campModels';
import { Kit, PROCEDURAL_MODELS, type Tone } from './proceduralModels';
import type { SaveState } from '../types';

/**
 * Pass 14: the "fresh frontier" layer. One merged mesh of standing overgrowth (rebuilt only when something is cleared), one static merged mesh
 * of cultivation scenery (flowers, spore patches, reeds, stepping stones, driftwood fences, lantern posts), the restorable plots (ruin <-> building)
 * and the terrace waterfall. Everything uses the rolling-log shader through the shared vertex material.
 */
const protoCache = new Map<string, THREE.Mesh>();
/** Visual Pass 2: wind amplitude at the tip of each swaying kind (everything else is rigid but still carries aSway so it merges). */
const SWAY_KIND: Record<string, number> = { s_flower: 0.05, s_spore: 0.04, s_reed: 0.1, c_weed: 0.055 };
const proto = (key: string, make: () => THREE.Mesh): THREE.Mesh => {
  let m = protoCache.get(key);
  if (!m) { m = make(); const a = SWAY_KIND[key]; if (a) heightSway(m.geometry, a, 0.12, 1.3); else ensureSway(m.geometry); protoCache.set(key, m); }
  return m;
};

const weedMesh = (): THREE.Mesh => {
  const k = new Kit(false);
  for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 0.05 + (i % 3) * 0.05; k.cyl(0.028, 0.22 + (i % 3) * 0.07, [Math.cos(a) * r, 0.11, Math.sin(a) * r], i % 3 === 0 ? '#9a8a3a' : i % 3 === 1 ? '#5f7a3a' : '#6a5a7a', 4, 0.004, [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5]); }
  k.blob(0.06, [0.04, 0.22, 0.02], '#d8b840', [1, 0.7, 1], 0).blob(0.045, [-0.08, 0.17, -0.04], '#b8628a', [1, 0.7, 1], 0);
  return k.build();
};
const branchMesh = (): THREE.Mesh => {
  const k = new Kit(false);
  k.cyl(0.06, 0.7, [0, 0.07, 0], '#6a4a2c', 5, 0.05, [0, 0, 1.5]).cyl(0.05, 0.6, [0.05, 0.16, 0.06], '#7a5a38', 5, 0.04, [0.2, 0.9, 1.45]).cyl(0.045, 0.5, [-0.04, 0.24, -0.05], '#5a3e26', 5, 0.035, [0, 2.3, 1.4]);
  k.blob(0.1, [0.12, 0.2, 0.05], '#6f7a3a', [1, 0.55, 1], 0).blob(0.08, [-0.16, 0.14, 0.04], '#7a8440', [1, 0.5, 1], 0);
  return k.build();
};
const boulderMesh = (): THREE.Mesh => {
  const k = new Kit(false);
  k.lump(0.4, [0, 0.26, 0], '#8a8680', 3, [1.15, 0.8, 1], 0.2, 1).lump(0.22, [0.3, 0.14, 0.16], '#77736d', 5, [1, 0.7, 1], 0.2, 1).blob(0.12, [-0.2, 0.5, 0.05], '#5f7a4a', [1.4, 0.4, 1.2], 0);
  k.blob(0.05, [0.2, 0.42, -0.2], '#b08a4a', [1, 0.7, 1], 0);
  return k.build();
};
const sceneryMesh = (kind: Scenery['kind']): THREE.Mesh => {
  const k = new Kit(false);
  switch (kind) {
    case 'flower': for (let i = 0; i < 4; i++) { const a = i * 1.6, c = (['#e6e0f2', '#e8b6c8', '#f2d060', '#b6a2e6'] as Tone[])[i]; k.cyl(0.015, 0.2, [Math.cos(a) * 0.1, 0.1, Math.sin(a) * 0.1], '#4a7a42', 4, 0.01); k.blob(0.05, [Math.cos(a) * 0.1, 0.22, Math.sin(a) * 0.1], c, [1, 0.6, 1], 0); } break;
    case 'spore': for (let i = 0; i < 3; i++) { const a = i * 2.1, r = 0.08 + i * 0.03; k.cyl(0.025, 0.18 + i * 0.07, [Math.cos(a) * r, 0.1 + i * 0.03, Math.sin(a) * r], '#cfe6d8', 5, 0.02); k.blob(0.07 + i * 0.015, [Math.cos(a) * r, 0.22 + i * 0.08, Math.sin(a) * r], '#7fe6c8', [1.2, 0.7, 1.2], 0); } break;
    case 'reed': for (let i = 0; i < 6; i++) { const a = i * 1.1, r = 0.04 + (i % 3) * 0.06; k.cyl(0.018, 0.7 + (i % 3) * 0.2, [Math.cos(a) * r, 0.4, Math.sin(a) * r], '#8a9a52', 4, 0.01, [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12]); k.blob(0.03, [Math.cos(a) * r, 0.8 + (i % 3) * 0.2, Math.sin(a) * r], '#6a4a2c', [0.8, 2, 0.8], 0); } break;
    case 'stepstone': k.cyl(0.2, 0.06, [0, 0.03, 0], '#9a968c', 6, 0.18).cyl(0.14, 0.05, [0.26, 0.03, 0.18], '#8a867c', 6, 0.12); break;
    case 'moss': k.cyl(0.32, 0.03, [0, 0.015, 0], '#4f7a4a', 7, 0.28).blob(0.1, [0.1, 0.05, 0.05], '#6f9a58', [1.3, 0.35, 1], 0); break;
    case 'fence': k.cyl(0.05, 0.62, [-0.45, 0.31, 0], '#7a6040', 5, 0.045).cyl(0.05, 0.62, [0.45, 0.31, 0], '#6a5236', 5, 0.045).box([0.96, 0.06, 0.05], [0, 0.48, 0], '#8a6c46').box([0.96, 0.06, 0.05], [0, 0.26, 0], '#7a5c3a'); break;
    case 'lamp': k.cyl(0.05, 0.95, [0, 0.48, 0], '#4a3a30', 5, 0.04).box([0.22, 0.04, 0.22], [0, 0.97, 0], '#2f2620').lump(0.1, [0, 0.88, 0], '#ffd27a', 1, [0.9, 1.2, 0.9], 0.08, 1).box([0.26, 0.05, 0.26], [0, 1.08, 0], '#3a2a20'); break;
  }
  return k.build();
};

/** A driftwood log bench on two stubby stone feet, with a mossy saddle and a dangling rope charm. */
const restLogMesh = (): THREE.Mesh => {
  const k = new Kit(false);
  k.lump(0.1, [-0.34, 0.07, 0], '#8a867c', 21, [1, 0.8, 1.2], 0.2, 0).lump(0.1, [0.34, 0.07, 0], '#7a766c', 22, [1, 0.8, 1.2], 0.2, 0);
  k.tube([[-0.55, 0.2, 0.0, 0.13], [-0.1, 0.22, 0.02, 0.14], [0.3, 0.21, -0.01, 0.13], [0.56, 0.19, 0.0, 0.11]], '#9a7a56', 7);
  k.cyl(0.11, 0.04, [-0.56, 0.2, 0], '#c8a878', 7, 0.11, [0, 0, Math.PI / 2]).cyl(0.095, 0.04, [0.57, 0.19, 0], '#c8a878', 7, 0.095, [0, 0, Math.PI / 2]);
  k.blob(0.12, [0.05, 0.33, 0.0], '#6f9a58', [1.6, 0.3, 0.9], 0).blob(0.05, [-0.32, 0.3, 0.06], '#d8b840', [1, 0.6, 1], 0);
  k.cyl(0.012, 0.14, [0.4, 0.14, 0.13], '#c8b48a', 4, 0.012).blob(0.03, [0.4, 0.06, 0.13], '#a3202c', [1, 1.2, 1], 0);
  return k.build();
};

const transformed = (m: THREE.Mesh, x: number, y: number, z: number, rot: number, s: number): THREE.BufferGeometry => {
  const g = m.geometry.clone();
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(s, s, s)));
  return g;
};

export class FrontierLayer {
  readonly group = new THREE.Group();
  private clutter: THREE.Mesh | null = null;
  private clutterSig = '';
  private plotSig = '';
  private plots = new Map<string, { ruin: THREE.Group; built: THREE.Group }>();
  private fall: THREE.Mesh[] = [];

  constructor() {
    this.group.name = 'frontier';
    // static scenery: a single merged mesh
    const geos: THREE.BufferGeometry[] = [];
    let mat: THREE.Material | null = null;
    for (const s of SCENERY) { const m = proto(`s_${s.kind}`, () => sceneryMesh(s.kind)); mat = m.material as THREE.Material; geos.push(transformed(m, s.x, tileHeight(Math.floor(s.x), Math.floor(s.z)), s.z, s.rot, s.s)); }
    // Visual Pass 2: driftwood rest logs where villagers sit (the log lies across the way its sitter faces)
    for (const l of REST_LOGS) { const m = proto('s_restlog', restLogMesh); mat = m.material as THREE.Material; geos.push(transformed(m, l.x, tileHeight(Math.floor(l.x), Math.floor(l.z)), l.z, Math.PI / 2 - l.face, 1)); }
    if (geos.length && mat) { const sm = new THREE.Mesh(mergeGeometries(geos, false)!, mat); sm.name = 'scenery'; this.group.add(sm); }
    for (const p of PLOT_SITES) this.addPlot(p);
    this.addWaterfall();
  }

  private addPlot(p: PlotSite): void {
    const cx = p.tx + p.w / 2, cz = p.ty + p.h / 2, y = p.elev;
    // ruin: foundation stones, a broken frame, a fallen beam, weeds, a leaning stake
    const rk = new Kit(false);
    rk.box([p.w * 0.95, 0.12, p.h * 0.9], [0, 0.06, 0], '#6d675c');
    for (let i = 0; i < p.w * 2; i++) { const x = -p.w * 0.46 + (i + 0.5) * (p.w * 0.92 / (p.w * 2)); rk.lump(0.16, [x, 0.17, -p.h * 0.42], i % 2 ? '#8a867c' : '#77736d', i, [1.2, 0.7, 1], 0.2, 1); }
    rk.box([0.12, 1.0, 0.12], [-p.w * 0.38, 0.62, -p.h * 0.3], '#5a3e26', [0.05, 0, 0.1]).box([0.12, 0.7, 0.12], [p.w * 0.35, 0.47, -p.h * 0.28], '#6a4a2c', [0, 0, -0.12]);
    rk.box([p.w * 0.6, 0.1, 0.14], [0, 0.3, p.h * 0.1], '#4e3622', [0, 0.35, 0.05]).box([0.9, 0.08, 0.5], [p.w * 0.2, 0.2, p.h * 0.25], '#6a4a2c', [0.1, 0.5, 0.12]);
    for (let i = 0; i < 7; i++) rk.lump(0.2 + (i % 3) * 0.05, [(i - 3) * p.w * 0.13, 0.22, (i % 2 ? 0.28 : -0.05) * p.h], i % 2 ? '#4e6a3a' : '#6a5a2e', i, [1, 0.8, 1], 0.25, 1);
    rk.cyl(0.04, 0.9, [p.w * 0.5 + 0.2, 0.45, p.h * 0.5], '#5a3e26', 5, 0.035, [0.1, 0, 0.25]).box([0.34, 0.24, 0.04], [p.w * 0.5 + 0.28, 0.82, p.h * 0.5], '#b8a070', [0, 0, 0.25]);
    const ruin = new THREE.Group(); ruin.add(rk.build());
    // built: the restored building
    const built = new THREE.Group();
    const model = p.kind === 'store' ? buildFieldPost(1) : PROCEDURAL_MODELS.cottage();
    if (p.kind === 'store') model.scale.setScalar(1.15);
    else model.scale.setScalar(p.kind === 'hall' ? 1.45 : 1.05);
    if (p.kind === 'hall') { const b = new Kit(false); b.cyl(0.04, 1.9, [p.w * 0.5 + 0.1, 0.95, 0.9], '#4a3a30', 5, 0.035).box([0.04, 0.6, 0.42], [p.w * 0.5 + 0.13, 1.55, 0.7], '#2a6a64').box([0.04, 0.12, 0.42], [p.w * 0.5 + 0.13, 1.28, 0.7], '#d6a82e'); built.add(b.build()); }
    if (p.kind === 'home') { const b = new Kit(false); b.lump(0.18, [p.w * 0.35, 0.18, p.h * 0.5 + 0.12], '#5a8a4e', 3, [1.2, 0.8, 1], 0.2, 1).lump(0.14, [-p.w * 0.35, 0.14, p.h * 0.5 + 0.1], '#e8b6c8', 5, [1, 0.7, 1], 0.2, 1); built.add(b.build()); }
    built.add(model);
    for (const g of [ruin, built]) {
      g.position.set(cx, y, cz); g.visible = false;
      const sh = makeBlobShadow(Math.max(p.w, p.h) * 0.8, 0.3); sh.position.set(0, 0.02, 0); g.add(sh);
      this.group.add(g);
    }
    this.plots.set(p.id, { ruin, built });
  }

  /** Pass 15: one merged curtain of falling water for every edge where a river drops to lower water (FALLS), with a scrolling streak texture and foam at the foot. */
  private fallTex: THREE.CanvasTexture | null = null;
  private addWaterfall(): void {
    if (!FALLS.length) return;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g2 = c.getContext('2d')!;
    g2.fillStyle = '#6cc8e4'; g2.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 64; x += 2) {
      const seed = (x * 37) % 23;
      for (let y = 0; y < 64; y++) {
        const v = (y + seed * 3) % 23;
        if (v < 7) { g2.fillStyle = v < 2 ? '#f2fbff' : '#b6e8f6'; g2.fillRect(x, y, 2, 1); }
        else if (v > 18) { g2.fillStyle = '#4aa6c8'; g2.fillRect(x, y, 2, 1); }
      }
    }
    const tex = gcTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; this.fallTex = tex;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const foamPos: number[] = [], foamIdx: number[] = [];
    const H = TERRACE_H;
    for (const f of FALLS) {
      const top = f.top * H - 0.04, bot = f.bottom * H - 0.02;
      // the edge shared by the two tiles, pushed a hair out over the lower water
      const ex = f.tx + 0.5 + f.dx * 0.52, ez = f.ty + 0.5 + f.dy * 0.52;
      const px = -f.dy * 0.5, pz = f.dx * 0.5;          // half-width along the edge
      const base = pos.length / 3;
      // two rows: lip bulge (slightly outward) then the drop
      const rows: Array<[number, number, number]> = [[top, 0, 0], [top - 0.12, 0.08, 0.1], [bot, 0.2, 1]];
      for (const [y, out, v] of rows) {
        for (const s of [-1, 1]) {
          pos.push(ex + s * px + f.dx * out, y, ez + s * pz + f.dy * out);
          uv.push((s < 0 ? 0 : 1) + (f.tx + f.ty) * 0.37, v * (top - bot) * 1.4);
        }
      }
      for (let r = 0; r < 2; r++) { const a = base + r * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      // foam pad at the foot
      const fb = foamPos.length / 3;
      const fx = f.tx + 0.5 + f.dx * 0.9, fz = f.ty + 0.5 + f.dy * 0.9;
      for (const [s, o] of [[-1, -0.35], [1, -0.35], [1, 0.35], [-1, 0.35]]) foamPos.push(fx + s * px * 1.1 + f.dx * o, bot + 0.04, fz + s * pz * 1.1 + f.dy * o);
      foamIdx.push(fb, fb + 1, fb + 2, fb, fb + 2, fb + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = applyGcShader(new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }), { oil: true });
    const mesh = new THREE.Mesh(g, m); mesh.name = 'waterfall'; mesh.renderOrder = 2;
    this.group.add(mesh);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(foamPos, 3));
    fg.setIndex(foamIdx); fg.computeVertexNormals();
    const foam = new THREE.Mesh(fg, applyGcShader(new THREE.MeshLambertMaterial({ color: '#f4fbff', transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }), {}));
    foam.name = 'waterfall-foam'; foam.renderOrder = 2;
    this.group.add(foam); this.fall.push(foam);
  }

  /** Cheap per-frame: re-merges the standing overgrowth only after something was cleared; swaps ruins for buildings when a plot is restored. */
  sync(state: SaveState): void {
    const sig = Object.keys(state.nodeDay).filter((k) => k.startsWith('weed_') || k.startsWith('branch_') || k.startsWith('boulder_')).length + '|' + state.unlocks.legacy;
    if (sig !== this.clutterSig) {
      this.clutterSig = sig;
      const geos: THREE.BufferGeometry[] = [];
      let mat: THREE.Material | null = null;
      for (const n of NODES) {
        if (!CLUTTER_KINDS.has(n.kind) || !nodeUp(state, n)) continue;
        const m = proto(`c_${n.kind}`, n.kind === 'weed' ? weedMesh : n.kind === 'branch' ? branchMesh : boulderMesh);
        mat = m.material as THREE.Material;
        const r = ((n.tx * 7 + n.ty * 13) % 17) / 17 * 6.28;
        geos.push(transformed(m, n.tx + 0.5, tileHeight(n.tx, n.ty), n.ty + 0.5, r, n.kind === 'boulder' ? 0.9 : 1.0));
      }
      if (this.clutter) { this.group.remove(this.clutter); this.clutter.geometry.dispose(); this.clutter = null; }
      if (geos.length && mat) { this.clutter = new THREE.Mesh(mergeGeometries(geos, false)!, mat); this.clutter.name = 'overgrowth'; this.group.add(this.clutter); }
    }
    const psig = PLOT_SITES.map((p) => (plotBuilt(state, p.id) ? 1 : 0)).join('');
    if (psig !== this.plotSig) {
      this.plotSig = psig;
      for (const p of PLOT_SITES) { const e = this.plots.get(p.id)!; const b = plotBuilt(state, p.id); e.built.visible = b; e.ruin.visible = !b; }
    }
  }

  update(t: number): void {
    if (this.fallTex) this.fallTex.offset.y = -t * 1.6;
    this.fall.forEach((m) => { (m.material as THREE.MeshLambertMaterial).opacity = 0.62 + 0.14 * Math.sin(t * 5); });
  }
}
