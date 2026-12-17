import * as THREE from 'three';
import { ITEMS } from '../data/catalog';
import { FISH_BY_ID } from '../data/fishCatalog';
import { CASE_X, EXHIBIT_BY_ID, exhibitOf, ExhibitId, PEDESTAL_X, TANK_RECT } from '../data/museum';
import type { SaveState } from '../types';
import { fishDisplayLength, fishMesh } from './fishModels';
import { isCrawlerForm } from './creatureModels';
import { SEA_FORM } from '../data/contentFauna';
import { applyGcShader } from './gcShader';
import * as P from './propModels';
import { Kit, Tone } from './proceduralModels';

/**
 * Pass 5: the Reliquary's exhibits. Two large glass tanks (coastal / abyssal) with living, schooling, patrolling
 * specimens; critter cases on the north wall; relics on pedestals. Everything is rebuilt only when the donation list
 * changes and animated every frame. Horrors undulate, blink and pulse; as they accumulate the water sours, the glass
 * yellows, kelp blights and tendrils climb the abyssal tank. Vertex-coloured Kit meshes + a few unlit glass/glow materials.
 */
type TankId = 'coastal' | 'abyss';
const TANK_H = 1.38, BED_Y = 0.56, TOP_Y = 1.3;
const hash = (a: number, b = 0): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const basic = (color: string, opacity = 1, extra: Partial<THREE.MeshBasicMaterialParameters> = {}): THREE.MeshBasicMaterial =>
  applyGcShader(new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, ...extra }));

interface FishAnim {
  obj: THREE.Object3D; tank: TankId; kind: 'school' | 'solo' | 'bottom' | 'eel' | 'horror';
  seed: number; phase: number; speed: number; lane: number; baseY: number; amp: number; wag: number;
  eyes: THREE.Mesh[]; chains: Chain[]; horror: boolean;
}
interface Chain { root: THREE.Group; segs: THREE.Group[]; seed: number; amp: number }
interface CaseAnim { group: THREE.Group; wings: THREE.Mesh[]; baseY: number; seed: number; crawler: boolean }
interface Kelp { g: THREE.Group; seed: number; mats: THREE.MeshLambertMaterial[] }

/** A hanging chain of blobs that bends segment by segment, so a whole strand ripples. */
function makeChain(len: number, segs: number, tone: Tone, tip: Tone): Chain {
  const root = new THREE.Group();
  let parent: THREE.Group = root;
  const list: THREE.Group[] = [];
  const step = len / segs;
  for (let i = 0; i < segs; i++) {
    const seg = new THREE.Group();
    seg.position.y = i === 0 ? 0 : step;
    const r = 0.055 * (1 - i / (segs + 1));
    seg.add(new Kit().cyl(r, step * 1.05, [0, step / 2, 0], i === segs - 1 ? tip : tone, 5, r * 0.8).build());
    parent.add(seg); list.push(seg); parent = seg;
  }
  return { root, segs: list, seed: Math.random() * 6, amp: 0.3 };
}

function kelpStrand(h: number, tone: Tone): { g: THREE.Group; mat: THREE.MeshLambertMaterial } {
  const g = new THREE.Group();
  const m = new Kit().cyl(0.045, h, [0, h / 2, 0], tone, 4, 0.012).blob(0.07, [0.05, h * 0.55, 0], tone, [0.6, 1.4, 0.4], 0).blob(0.06, [-0.05, h * 0.3, 0], tone, [0.6, 1.4, 0.4], 0).build();
  g.add(m);
  return { g, mat: m.material as THREE.MeshLambertMaterial };
}

function buildTank(id: TankId): { group: THREE.Group; water: THREE.MeshBasicMaterial; glass: THREE.MeshBasicMaterial; strip: THREE.MeshBasicMaterial; kelp: Kelp[]; bubbles: THREE.InstancedMesh; bubbleData: Array<{ x: number; y: number; z: number; v: number; ph: number }>; glow: THREE.MeshBasicMaterial } {
  const r = TANK_RECT[id];
  const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
  const abyss = id === 'abyss';
  const g = new THREE.Group();
  // cabinet, brass frame, sand bed
  const k = new Kit();
  k.box([w + 0.1, BED_Y - 0.08, d + 0.1], [cx, (BED_Y - 0.08) / 2, cz], abyss ? '#1f2428' : '#2d3134');
  k.box([w + 0.16, 0.06, d + 0.16], [cx, BED_Y - 0.06, cz], '#9e8647');
  k.box([w - 0.06, 0.06, d - 0.06], [cx, BED_Y, cz], abyss ? '#3a3b44' : '#c8b88a');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box([0.07, TANK_H, 0.07], [cx + sx * (w / 2 + 0.01), BED_Y + TANK_H / 2, cz + sz * (d / 2 + 0.01)], '#9e8647');
  // open lid frame (four bars) so the water stays visible from above
  for (const sz of [-1, 1]) k.box([w + 0.12, 0.07, 0.08], [cx, TOP_Y + 0.12, cz + sz * (d / 2 + 0.02)], '#9e8647');
  for (const sx of [-1, 1]) k.box([0.08, 0.07, d + 0.12], [cx + sx * (w / 2 + 0.02), TOP_Y + 0.12, cz], '#9e8647');
  // rocks and shells
  for (let i = 0; i < 5; i++) k.blob(0.13 + hash(i, 1) * 0.1, [r.x0 + 0.3 + hash(i, 2) * (w - 0.6), BED_Y + 0.07, r.z0 + 0.3 + hash(i, 3) * (d - 0.6)], abyss ? (i % 2 ? '#d8cfb8' : '#4a4d58') : (i % 2 ? '#8a8a7c' : '#b9ad8a'), [1.2, 0.7, 1], 0);
  if (abyss) for (let i = 0; i < 4; i++) k.cyl(0.03, 0.35 + hash(i, 5) * 0.2, [r.x0 + 0.4 + i * 0.6, BED_Y + 0.2, r.z0 + 0.4 + hash(i, 8) * 0.5], '#d8cfb8', 4, 0.01);   // bone-pale spires
  g.add(k.build());
  // backdrop panel (so fish read against something)
  const back = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, TANK_H - 0.1, 0.03), basic(abyss ? '#07151c' : '#1f5a66'));
  back.position.set(cx, BED_Y + TANK_H / 2 - 0.02, r.z0 + 0.04); g.add(back);
  // water + glass (translucent unlit)
  const water = basic(abyss ? '#1a5a78' : '#3fb0b8', 0.3);
  const wm = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, TOP_Y - BED_Y - 0.04, d - 0.08), water);
  wm.position.set(cx, (TOP_Y + BED_Y) / 2, cz); wm.renderOrder = 4; g.add(wm);
  const glass = basic('#9fd6d8', 0.16);
  const gm = new THREE.Mesh(new THREE.BoxGeometry(w, TANK_H, d), glass);
  gm.position.set(cx, BED_Y + TANK_H / 2, cz); gm.renderOrder = 5; g.add(gm);
  // glowing light strips along the lid's long edges
  const strip = basic(abyss ? '#6ae8d0' : '#fff2c8', 0.85);
  for (const sz of [-1, 1]) {
    const sm = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.035, 0.05), strip);
    sm.position.set(cx, TOP_Y + 0.06, cz + sz * (d / 2 - 0.05)); g.add(sm);
  }
  // floor glow
  const glow = basic(abyss ? '#3ad8c8' : '#ffe9a8', 0.22, { blending: THREE.AdditiveBlending });
  const gp = new THREE.Mesh(new THREE.PlaneGeometry(w + 1.4, d + 1.4), glow);
  gp.rotation.x = -Math.PI / 2; gp.position.set(cx + (id === 'coastal' ? 0.5 : -0.5), 0.03, cz); gp.renderOrder = 2; g.add(gp);
  // kelp / lure-coral
  const kelp: Kelp[] = [];
  for (let i = 0; i < (abyss ? 5 : 7); i++) {
    const tone: Tone = abyss ? (i % 2 ? '#2f6a78' : '#4fe0b8') : (i % 2 ? '#3f9a53' : '#2f7a45');
    const s = kelpStrand(0.6 + hash(i, 11) * 0.5, tone);
    s.g.position.set(r.x0 + 0.25 + hash(i, 12) * (w - 0.5), BED_Y + 0.04, r.z0 + 0.25 + hash(i, 13) * (d - 0.5));
    g.add(s.g); kelp.push({ g: s.g, seed: i * 1.3, mats: [s.mat] });
  }
  // bubbles
  const COUNT = 18;
  const bubbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.025, 0), basic('#e8fbff', 0.7), COUNT);
  bubbles.frustumCulled = false; g.add(bubbles);
  const bubbleData = Array.from({ length: COUNT }, (_, i) => ({ x: r.x0 + 0.2 + hash(i, 20) * (w - 0.4), y: hash(i, 21) * (TOP_Y - BED_Y), z: r.z0 + 0.2 + hash(i, 22) * (d - 0.4), v: 0.12 + hash(i, 23) * 0.2, ph: hash(i, 24) * 6 }));
  return { group: g, water, glass, strip, kelp, bubbles, bubbleData, glow };
}

export class MuseumExhibits {
  readonly group = new THREE.Group();
  private content = new THREE.Group();
  private tanks: Record<TankId, ReturnType<typeof buildTank>> = { coastal: buildTank('coastal'), abyss: buildTank('abyss') };
  private fish: FishAnim[] = [];
  private cases: CaseAnim[] = [];
  private relics: Array<{ obj: THREE.Object3D; seed: number; baseY: number; glow: boolean }> = [];
  private tendrils: Array<{ chain: Chain; idx: number }> = [];
  private watchers: THREE.Mesh[] = [];
  private sig = '';
  private dummy = new THREE.Object3D();
  /** 0..1: how far the wing has soured (mixed horror ratio), plus whether horrors outnumber the ordinary fish. */
  eerie = 0;
  horrorsOutnumber = false;
  horrorCount = 0;
  /** Displayed / donated per exhibit, for the plaques' labels. */
  counts: Record<ExhibitId, { shown: number; donated: number }> = { coastal: { shown: 0, donated: 0 }, abyss: { shown: 0, donated: 0 }, gallery: { shown: 0, donated: 0 } };

  constructor() {
    this.group.add(this.tanks.coastal.group, this.tanks.abyss.group, this.content);
    // static exhibit furniture: pedestals with domes, wall case frames, and brass plaques
    const furn = new THREE.Group();
    for (const x of PEDESTAL_X) {
      const ped = P.pedestal(); ped.position.set(x, 0, 3.5); furn.add(ped);
      const dome = P.glassCase('#9fd6d8', [0.5, 0.6, 0.5]); dome.position.set(x, 1.1, 3.5); (dome.material as THREE.MeshBasicMaterial).opacity = 0.14; dome.renderOrder = 5; furn.add(dome);
    }
    for (const x of CASE_X) {
      const fr = new Kit().box([0.86, 0.86, 0.12], [x, 1.2, 2.06], '#6b4528').box([0.7, 0.7, 0.06], [x, 1.2, 2.13], '#1b2026').build();
      furn.add(fr);
      const gl = P.glassCase('#9fd6d8', [0.72, 0.72, 0.06]); gl.position.set(x, 1.2, 2.2); (gl.material as THREE.MeshBasicMaterial).opacity = 0.16; gl.renderOrder = 5; furn.add(gl);
    }
    const plaque = (x: number, z: number, rotY: number): THREE.Mesh => {
      const m = new Kit().box([0.62, 0.05, 0.3], [0, 0.06, 0], '#6b4528').box([0.54, 0.02, 0.22], [0, 0.1, 0], '#d9b64a').box([0.4, 0.008, 0.02], [0, 0.115, -0.04], '#6b4528').box([0.3, 0.008, 0.02], [0, 0.115, 0.03], '#6b4528').build();
      m.position.set(x, 0.0, z); m.rotation.y = rotY; return m;
    };
    furn.add(plaque(4.7, 5.5, Math.PI / 2), plaque(9.3, 5.5, -Math.PI / 2), plaque(7, 4.2, 0));
    this.group.add(furn);
    // eyes that open behind the coastal tank once horrors outnumber the ordinary fish
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), basic('#ffd877', 0));
      e.position.set(0.95 + 0.0, 0.9 + (i % 2) * 0.35, 3.5 + i * 1.2 + s * 0.09); e.visible = false;
      this.group.add(e); this.watchers.push(e);
    }
  }

  private tankBounds(id: TankId) { const r = TANK_RECT[id]; return { cx: (r.x0 + r.x1) / 2, cz: (r.z0 + r.z1) / 2, rx: (r.x1 - r.x0) / 2 - 0.3, rz: (r.z1 - r.z0) / 2 - 0.32 }; }

  sync(state: SaveState): void {
    const sig = state.donations.join(',');
    if (sig === this.sig) return;
    this.sig = sig;
    this.content.clear();
    this.fish = []; this.cases = []; this.relics = []; this.tendrils = [];
    this.counts = { coastal: { shown: 0, donated: 0 }, abyss: { shown: 0, donated: 0 }, gallery: { shown: 0, donated: 0 } };
    const don = state.donations.filter((id) => ITEMS[id]);
    for (const id of don) this.counts[exhibitOf(id)].donated++;

    // ---- tanks
    const fishIds = don.filter((id) => ITEMS[id].museumWing === 'ichthyology');
    (['coastal', 'abyss'] as TankId[]).forEach((tank) => {
      const mine = fishIds.filter((id) => exhibitOf(id) === tank).slice(0, EXHIBIT_BY_ID[tank].cap);
      this.counts[tank].shown = mine.length;
      let schoolN = 0;
      mine.forEach((id, i) => {
        const def = FISH_BY_ID[id];
        const horror = ITEMS[id].rarity === 'eldritch';
        const obj = fishMesh(id);
        const len = fishDisplayLength(id, false) * 1.9;
        obj.scale.setScalar(len);
        const shape = def?.shape ?? 'fish';
        const big = def?.shadow === 'large' || def?.shadow === 'huge' || def?.shadow === 'anomaly';
        const seaForm = SEA_FORM[id];
        const kind: FishAnim['kind'] = seaForm ? (seaForm === 'jelly' || seaForm === 'octo' || seaForm === 'horse' || seaForm === 'ray' ? 'solo' : 'bottom') : shape === 'flat' ? 'bottom' : shape === 'long' || shape === 'anomaly' ? 'eel' : horror ? 'horror' : big ? 'solo' : 'school';
        const school = kind === 'school' ? Math.floor(schoolN++ / 3) : 0;
        const f: FishAnim = {
          obj, tank, kind, seed: i * 1.7 + (tank === 'abyss' ? 3 : 0), phase: kind === 'school' ? school * 2.2 + (schoolN % 3) * 0.28 : i * 2.4,
          speed: (kind === 'school' ? 0.5 : big ? 0.26 : 0.38) * (horror ? 1.25 : 1), lane: kind === 'school' ? ((schoolN - 1) % 3 - 1) * 0.1 : hash(i, 5) * 0.4,
          baseY: kind === 'bottom' ? BED_Y + 0.12 : BED_Y + 0.3 + hash(i, 6) * 0.6, amp: kind === 'bottom' ? 0.015 : 0.06 + (kind === 'solo' ? 0.03 : 0), wag: kind === 'eel' ? 0.34 : horror ? 0.2 : 0.14,
          eyes: [], chains: [], horror,
        };
        if (horror) {
          // pulsing eyes behind the head, and wriggling tendrils at the tail
          for (const s of [-1, 1]) {
            const e = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), basic('#ffd877'));
            e.position.set(0.3, 0.1, s * 0.13); obj.add(e); f.eyes.push(e);
          }
          for (let c = 0; c < 3; c++) {
            const ch = makeChain(0.34, 4, '#4a3b5c', '#b69bff');
            ch.root.position.set(-0.45, (c - 1) * 0.05, (c - 1) * 0.12); ch.root.rotation.z = Math.PI / 2 + 0.2; ch.amp = 0.5;
            obj.add(ch.root); f.chains.push(ch);
          }
        }
        this.content.add(obj); this.fish.push(f);
      });
    });
    // ---- abyssal tank: tendrils climb the glass as horrors accumulate (visible count driven in update)
    const horrors = fishIds.filter((id) => ITEMS[id].rarity === 'eldritch').length;
    const ab = this.tankBounds('abyss');
    for (let i = 0; i < 6; i++) {
      const ch = makeChain(0.95, 6, '#3b2f4f', '#b69bff');
      ch.root.position.set(ab.cx - ab.rx + (i / 5) * ab.rx * 2, BED_Y + 0.05, TANK_RECT.abyss.z0 + 0.22 + (i % 2) * 0.12); ch.amp = 0.28;
      this.content.add(ch.root); this.tendrils.push({ chain: ch, idx: i });
    }
    // ---- gallery: critter cases and relic pedestals
    const bugs = don.filter((id) => ITEMS[id].museumWing === 'entomology').slice(-CASE_X.length);
    bugs.forEach((id, i) => {
      const rig = P.bugRig(id, (ITEMS[id].color ?? '#aaaaaa') as Tone);
      const crawler = id === 'shore_crab' || id === 'salt_scarab' || id.endsWith('centipede') || isCrawlerForm(id);
      rig.group.scale.setScalar(1.25);
      rig.group.position.set(CASE_X[i], crawler ? 0.92 : 1.2, 2.14);
      rig.group.rotation.x = crawler ? -Math.PI / 2 : 0;
      this.content.add(rig.group);
      this.cases.push({ group: rig.group, wings: rig.wings, baseY: rig.group.position.y, seed: i * 1.1, crawler });
    });
    const relics = don.filter((id) => ITEMS[id].museumWing === 'lithic').slice(-PEDESTAL_X.length);
    relics.forEach((id, i) => {
      const m = P.pickupMesh(id, (ITEMS[id].color ?? '#aaaaaa') as Tone);
      m.scale.setScalar(1.5); m.position.set(PEDESTAL_X[i], 0.9, 3.5);
      const glow = id === 'abyssal_pearl' || id === 'drowned_idol_shard';
      if (glow) { const gl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), basic('#9ae8ff')); gl.position.set(0, 0.22, 0.1); m.add(gl); }
      this.content.add(m); this.relics.push({ obj: m, seed: i * 1.4, baseY: 0.9, glow });
    });
    this.counts.gallery.shown = bugs.length + relics.length;

    this.horrorCount = horrors;
    const normals = fishIds.length - horrors;
    this.horrorsOutnumber = horrors > normals;
    this.eerie = fishIds.length ? horrors / fishIds.length : 0;
  }

  update(t: number): void {
    const k = this.horrorsOutnumber ? 0.35 + this.eerie * 0.65 : this.eerie * 0.35;
    const sour = new THREE.Color();
    // ---- tank water / glass / light shift
    const co = this.tanks.coastal;
    co.water.color.set('#3fb0b8').lerp(sour.set('#b8b44a'), k);
    co.glass.color.set('#9fd6d8').lerp(sour.set('#c9c45e'), k);
    co.strip.color.set('#fff2c8').lerp(sour.set('#b6e08a'), k);
    co.glow.color.set('#ffe9a8').lerp(sour.set('#9fd05a'), k);
    const abk = Math.min(1, this.horrorCount / 5);
    const ab = this.tanks.abyss;
    ab.water.color.set('#1a5a78').lerp(sour.set('#5a2a72'), abk * 0.6);
    ab.strip.color.set('#6ae8d0').lerp(sour.set('#b69bff'), abk * 0.7);
    ab.strip.opacity = 0.7 + 0.2 * Math.sin(t * 1.2) + abk * 0.1;
    ab.glow.opacity = 0.16 + abk * 0.16 + 0.04 * Math.sin(t * 0.9);
    for (const tk of [co, ab]) for (const kl of tk.kelp) {
      kl.g.rotation.z = Math.sin(t * 1.1 + kl.seed) * 0.12; kl.g.rotation.x = Math.cos(t * 0.8 + kl.seed) * 0.08;
      if (tk === co) kl.mats.forEach((m) => m.color.set('#ffffff').lerp(sour.set('#a8a040'), k * 0.8));
    }
    // ---- bubbles
    (['coastal', 'abyss'] as TankId[]).forEach((id) => {
      const tk = this.tanks[id];
      tk.bubbleData.forEach((b, i) => {
        b.y += b.v * 0.016; if (b.y > TOP_Y - BED_Y) b.y = 0;
        this.dummy.position.set(b.x + Math.sin(t * 1.4 + b.ph) * 0.05, BED_Y + 0.05 + b.y, b.z); this.dummy.scale.setScalar(0.6 + hash(i, 30) * 0.8); this.dummy.updateMatrix();
        tk.bubbles.setMatrixAt(i, this.dummy.matrix);
      });
      tk.bubbles.instanceMatrix.needsUpdate = true;
    });
    // ---- fish: schooling Lissajous patrols, bottom-dwellers, undulating eels, twitching horrors
    const pos = new THREE.Vector3(), nxt = new THREE.Vector3();
    const place = (f: FishAnim, a: number, out: THREE.Vector3): void => {
      const b = this.tankBounds(f.tank);
      const rx = b.rx * (f.kind === 'bottom' ? 0.55 : 0.92 - f.lane * 0.3), rz = b.rz * (f.kind === 'bottom' ? 0.6 : 0.85);
      out.set(b.cx + Math.sin(a) * rx + f.lane * 0.5, f.baseY + Math.sin(a * 1.3 + f.seed) * f.amp, b.cz + Math.sin(a * 0.5 + f.seed) * rz);
    };
    for (const f of this.fish) {
      const a = t * f.speed + f.phase;
      place(f, a, pos); place(f, a + 0.04, nxt);
      const jitter = f.horror ? Math.sin(t * 17 + f.seed) * 0.01 : 0;
      f.obj.position.set(pos.x + jitter, pos.y, pos.z);
      const head = -Math.atan2(nxt.z - pos.z, nxt.x - pos.x);
      f.obj.rotation.y = head + Math.sin(t * (f.kind === 'eel' ? 6 : 8) + f.seed) * f.wag;
      f.obj.rotation.z = Math.sin(t * 3 + f.seed) * 0.05 + (f.kind === 'bottom' ? Math.sin(t * 2 + f.seed) * 0.03 : 0);
      if (f.kind === 'eel') f.obj.scale.z = Math.abs(f.obj.scale.x) * (1 + Math.sin(t * 6 + f.seed) * 0.1);
      if (f.horror) {
        const beat = 1 + 0.07 * Math.max(0, Math.sin(t * 2.4 + f.seed)) ** 3 + 0.04 * Math.max(0, Math.sin(t * 4.8 + f.seed)) ** 6;   // heartbeat: lub-dub
        f.obj.scale.y = Math.abs(f.obj.scale.x) * beat;
        f.eyes.forEach((e, i) => { e.scale.setScalar(0.7 + 0.6 * (0.5 + 0.5 * Math.sin(t * 3.2 + i * 1.9 + f.seed))); (e.material as THREE.MeshBasicMaterial).color.set('#ffd877').lerp(sour.set('#ff7a4a'), 0.5 + 0.5 * Math.sin(t * 1.3 + f.seed)); });
        f.chains.forEach((c, ci) => c.segs.forEach((s, i) => { s.rotation.z = Math.sin(t * 3.2 - i * 0.8 + c.seed + ci) * c.amp; s.rotation.x = Math.cos(t * 2.4 - i * 0.7 + c.seed) * c.amp * 0.6; }));
      }
    }
    // ---- the abyssal tank's own tendrils climb as horrors accumulate
    for (const td of this.tendrils) {
      td.chain.root.visible = this.horrorCount > 0 && td.idx < Math.min(6, 1 + this.horrorCount);
      td.chain.segs.forEach((s, i) => { s.rotation.z = Math.sin(t * 1.5 - i * 0.7 + td.chain.seed) * td.chain.amp; s.rotation.x = Math.cos(t * 1.1 - i * 0.6 + td.chain.seed) * td.chain.amp * 0.7; });
    }
    // ---- critter cases and relics
    for (const c of this.cases) {
      c.group.position.y = c.baseY + Math.sin(t * 1.7 + c.seed) * (c.crawler ? 0.012 : 0.04);
      c.group.position.x += 0;
      c.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(t * 22 + c.seed) * 0.7; });
      if (c.crawler) c.group.rotation.z = Math.sin(t * 2.2 + c.seed) * 0.1;
    }
    for (const r of this.relics) {
      r.obj.position.y = r.baseY + Math.sin(t * 1.6 + r.seed) * 0.03;
      r.obj.rotation.y = t * 0.6 + r.seed;
    }
    // ---- eyes opening behind the coastal tank
    this.watchers.forEach((e, i) => {
      e.visible = this.horrorsOutnumber;
      (e.material as THREE.MeshBasicMaterial).opacity = this.horrorsOutnumber ? 0.55 + 0.4 * Math.sin(t * 1.5 + i * 1.9) : 0;
      e.scale.y = Math.max(0.12, 0.5 + 0.5 * Math.sin(t * 0.9 + i * 2.3) ** 3);
    });
  }

  /** Mean eerie tint 0..1, used by the room's pool-light decals. */
  get tint(): number { return this.horrorsOutnumber ? 0.35 + this.eerie * 0.65 : this.eerie * 0.35; }
}
