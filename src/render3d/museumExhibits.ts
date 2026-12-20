import * as THREE from 'three';
import { ITEMS } from '../data/catalog';
import { FISH_BY_ID } from '../data/fishCatalog';
import { BUG_FORM, SEA_FORM } from '../data/contentFauna';
import { ATRIUM_RECT, EXHIBIT_IDS, exhibitDonations, exhibitShown, ExhibitId, isFlutteringCritter, PEDESTAL_X, PEDESTAL_Z, TANK_RECT } from '../data/museum';
import type { SaveState } from '../types';
import { fishDisplayLength, fishMesh } from './fishModels';
import { applyGcShader } from './gcShader';
import * as P from './propModels';
import { Kit, Tone } from './proceduralModels';

/**
 * The Reliquary's living wings (Pass 5, expanded in Pass A):
 *  - Grand Coastal Tank: ordinary fish schooling and patrolling.
 *  - Tidewater Pelagic Tank: sea creatures (jellies, rays, horses, octopus, bottom dwellers) on slow bounded patrols.
 *  - Abyssal Tank: horrors and deep-pool species; horrors undulate, blink and pulse, and as they accumulate the water
 *    sours, the glass yellows, kelp blights and tendrils climb the glass.
 *  - Butterfly & Critter Atrium: a glass house on the north wall. Donated moths and butterflies flutter along bounded
 *    flight paths (their number scales with donations; dusk and Dread shift the mood toward moths and glowing wisps);
 *    beetles, spiders and shore bugs sit in readable corked jars on the shelf below.
 *  - Relic Gallery: sunken relics on brass-domed pedestals.
 *
 * Everything is driven by `exhibitShown()` (the first `cap` donations per exhibit in donation order), the same rule
 * the Exhibit Catalogue uses for its "On display" / "In storage" plaques. Kit meshes are rebuilt only when the
 * donation list changes and animated every frame.
 */
type TankId = 'coastal' | 'abyss' | 'pelagic';
const TANK_IDS: TankId[] = ['coastal', 'abyss', 'pelagic'];
const TANK_H = 1.38, BED_Y = 0.56, TOP_Y = 1.3;
const JAR_COLS = 12, JAR_ROWS = 2;

/** Tank palettes: clear coastal teal, cerulean pelagic, deep abyssal blue. */
const TANK_STYLE: Record<TankId, { water: Tone; glass: Tone; strip: Tone; glow: Tone; back: Tone; cabinet: Tone; bed: Tone; kelpA: Tone; kelpB: Tone }> = {
  coastal: { water: '#3fb0b8', glass: '#9fd6d8', strip: '#fff2c8', glow: '#ffe9a8', back: '#1f5a66', cabinet: '#2d3134', bed: '#c8b88a', kelpA: '#3f9a53', kelpB: '#2f7a45' },
  pelagic: { water: '#2a86b8', glass: '#9fd0e8', strip: '#ffe0a8', glow: '#ffd08a', back: '#123a54', cabinet: '#283440', bed: '#b8b08a', kelpA: '#2f8f6a', kelpB: '#4fc0a0' },
  abyss: { water: '#1a5a78', glass: '#9fd6d8', strip: '#6ae8d0', glow: '#3ad8c8', back: '#07151c', cabinet: '#1f2428', bed: '#3a3b44', kelpA: '#2f6a78', kelpB: '#4fe0b8' },
};

const hash = (a: number, b = 0): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const basic = (color: string, opacity = 1, extra: Partial<THREE.MeshBasicMaterialParameters> = {}): THREE.MeshBasicMaterial =>
  applyGcShader(new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, ...extra }));

interface FishAnim {
  obj: THREE.Object3D; tank: TankId; kind: 'school' | 'solo' | 'bottom' | 'eel' | 'horror';
  seed: number; phase: number; speed: number; lane: number; baseY: number; amp: number; wag: number;
  eyes: THREE.Mesh[]; chains: Chain[]; horror: boolean;
}
interface Chain { root: THREE.Group; segs: THREE.Group[]; seed: number; amp: number }
interface Flier { obj: THREE.Group; wings: THREE.Mesh[]; seed: number; ph: number; sp: number; moth: boolean; hd: number; px: number; pz: number }
interface JarAnim { group: THREE.Group; seed: number }
interface WispAnim { mesh: THREE.Mesh; seed: number; ph: number }
interface Kelp { g: THREE.Group; seed: number; mats: THREE.MeshLambertMaterial[] }
interface TankBuild {
  group: THREE.Group; water: THREE.MeshBasicMaterial; glass: THREE.MeshBasicMaterial; strip: THREE.MeshBasicMaterial;
  kelp: Kelp[]; bubbles: THREE.InstancedMesh; bubbleData: Array<{ x: number; y: number; z: number; v: number; ph: number }>; glow: THREE.MeshBasicMaterial;
}
export interface MuseumMood { night: number; dread: number }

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

function buildTank(id: TankId): TankBuild {
  const r = TANK_RECT[id];
  const st = TANK_STYLE[id];
  const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
  const abyss = id === 'abyss';
  const g = new THREE.Group();
  // cabinet, brass frame, sand bed
  const k = new Kit();
  k.box([w + 0.1, BED_Y - 0.08, d + 0.1], [cx, (BED_Y - 0.08) / 2, cz], st.cabinet);
  k.box([w + 0.16, 0.06, d + 0.16], [cx, BED_Y - 0.06, cz], '#9e8647');
  k.box([w - 0.06, 0.06, d - 0.06], [cx, BED_Y, cz], st.bed);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box([0.07, TANK_H, 0.07], [cx + sx * (w / 2 + 0.01), BED_Y + TANK_H / 2, cz + sz * (d / 2 + 0.01)], '#9e8647');
  // open lid frame (four bars) so the water stays visible from above
  for (const sz of [-1, 1]) k.box([w + 0.12, 0.07, 0.08], [cx, TOP_Y + 0.12, cz + sz * (d / 2 + 0.02)], '#9e8647');
  for (const sx of [-1, 1]) k.box([0.08, 0.07, d + 0.12], [cx + sx * (w / 2 + 0.02), TOP_Y + 0.12, cz], '#9e8647');
  // rocks and shells (pelagic adds coral sprigs, abyss adds bone-pale spires)
  for (let i = 0; i < 5; i++) k.blob(0.13 + hash(i, 1) * 0.1, [r.x0 + 0.3 + hash(i, 2) * (w - 0.6), BED_Y + 0.07, r.z0 + 0.3 + hash(i, 3) * (d - 0.6)], abyss ? (i % 2 ? '#d8cfb8' : '#4a4d58') : (i % 2 ? '#8a8a7c' : '#b9ad8a'), [1.2, 0.7, 1], 0);
  if (abyss) for (let i = 0; i < 4; i++) k.cyl(0.03, 0.35 + hash(i, 5) * 0.2, [r.x0 + 0.4 + i * 0.6, BED_Y + 0.2, r.z0 + 0.4 + hash(i, 8) * 0.5], '#d8cfb8', 4, 0.01);
  if (id === 'pelagic') for (let i = 0; i < 5; i++) {
    const px = r.x0 + 0.4 + i * 0.8, pz = r.z0 + 0.5 + hash(i, 9) * 1.1;
    k.cyl(0.025, 0.26 + hash(i, 10) * 0.16, [px, BED_Y + 0.14, pz], i % 2 ? '#e87a6a' : '#f0a04a', 4, 0.012)
      .blob(0.05, [px, BED_Y + 0.3 + hash(i, 10) * 0.16, pz], i % 2 ? '#ff9a8a' : '#ffd08a', [1, 1, 1], 0);
  }
  g.add(k.build());
  // backdrop panel (so fish read against something)
  const back = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, TANK_H - 0.1, 0.03), basic(st.back));
  back.position.set(cx, BED_Y + TANK_H / 2 - 0.02, r.z0 + 0.04); g.add(back);
  // water + glass (translucent unlit)
  const water = basic(st.water, 0.3);
  const wm = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, TOP_Y - BED_Y - 0.04, d - 0.08), water);
  wm.position.set(cx, (TOP_Y + BED_Y) / 2, cz); wm.renderOrder = 4; g.add(wm);
  const glass = basic(st.glass, 0.16);
  const gm = new THREE.Mesh(new THREE.BoxGeometry(w, TANK_H, d), glass);
  gm.position.set(cx, BED_Y + TANK_H / 2, cz); gm.renderOrder = 5; g.add(gm);
  // glowing light strips along the lid's long edges
  const strip = basic(st.strip, 0.85);
  for (const sz of [-1, 1]) {
    const sm = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.035, 0.05), strip);
    sm.position.set(cx, TOP_Y + 0.06, cz + sz * (d / 2 - 0.05)); g.add(sm);
  }
  // floor glow
  const glow = basic(st.glow, 0.22, { blending: THREE.AdditiveBlending });
  const gp = new THREE.Mesh(new THREE.PlaneGeometry(w + 1.4, d + 1.4), glow);
  gp.rotation.x = -Math.PI / 2; gp.position.set(cx + (id === 'coastal' ? 0.5 : id === 'abyss' ? -0.5 : 0), 0.03, cz); gp.renderOrder = 2; g.add(gp);
  // kelp / lure-coral
  const kelp: Kelp[] = [];
  for (let i = 0; i < (abyss ? 5 : id === 'pelagic' ? 8 : 7); i++) {
    const tone: Tone = i % 2 ? st.kelpA : st.kelpB;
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
  private wispGroup = new THREE.Group();
  private tanks: Record<TankId, TankBuild> = { coastal: buildTank('coastal'), abyss: buildTank('abyss'), pelagic: buildTank('pelagic') };
  private atriumGlass: THREE.MeshBasicMaterial;
  private atriumStrip: THREE.MeshBasicMaterial;
  private fish: FishAnim[] = [];
  private fliers: Flier[] = [];
  private jars: JarAnim[] = [];
  private wisps: WispAnim[] = [];
  private relics: Array<{ obj: THREE.Object3D; seed: number; baseY: number; glow: boolean }> = [];
  private tendrils: Array<{ chain: Chain; idx: number }> = [];
  private watchers: THREE.Mesh[] = [];
  private sig = '';
  private dummy = new THREE.Object3D();
  /** 0..1: how far the wing has soured (mixed horror ratio), plus whether horrors outnumber the ordinary fish. */
  eerie = 0;
  horrorsOutnumber = false;
  horrorCount = 0;
  /** Displayed / donated per exhibit, for the plaques' labels and the world cue. */
  counts: Record<ExhibitId, { shown: number; donated: number }> = {
    coastal: { shown: 0, donated: 0 }, abyss: { shown: 0, donated: 0 }, pelagic: { shown: 0, donated: 0 },
    atrium: { shown: 0, donated: 0 }, gallery: { shown: 0, donated: 0 },
  };

  constructor() {
    this.group.add(this.tanks.coastal.group, this.tanks.abyss.group, this.tanks.pelagic.group, this.content, this.wispGroup);
    const furn = new THREE.Group();
    // relic pedestals under glass domes
    for (const x of PEDESTAL_X) {
      const ped = P.pedestal(); ped.position.set(x, 0, PEDESTAL_Z); furn.add(ped);
      const dome = P.glassCase('#9fd6d8', [0.5, 0.6, 0.5]); dome.position.set(x, 1.1, PEDESTAL_Z); (dome.material as THREE.MeshBasicMaterial).opacity = 0.14; dome.renderOrder = 5; furn.add(dome);
    }
    this.group.add(furn);

    // ---- Butterfly & Critter Atrium: a wall-mounted glass house along the north wall (room-scale: 5.6 tiles wide)
    const A = ATRIUM_RECT;
    const aw = A.x1 - A.x0, ad = A.z1 - A.z0, acx = (A.x0 + A.x1) / 2, acz = (A.z0 + A.z1) / 2;
    const ab = new Kit();
    ab.box([aw + 0.14, 0.14, ad + 0.14], [acx, A.y - 0.08, acz], '#4a3220');
    ab.box([aw + 0.1, 0.05, ad + 0.1], [acx, A.y, acz], '#9e8647');                     // brass base lip / jar shelf
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) ab.box([0.07, A.h, 0.07], [acx + sx * (aw / 2 + 0.01), A.y + A.h / 2, acz + sz * (ad / 2 + 0.01)], '#9e8647');
    for (const sz of [-1, 1]) ab.box([aw + 0.12, 0.07, 0.08], [acx, A.y + A.h + 0.02, acz + sz * (ad / 2 + 0.01)], '#9e8647');
    for (const sx of [-1, 1]) ab.box([0.08, 0.07, ad + 0.12], [acx + sx * (aw / 2 + 0.01), A.y + A.h + 0.02, acz], '#9e8647');
    ab.box([aw - 0.1, A.h - 0.14, 0.04], [acx, A.y + A.h / 2, A.z0 + 0.07], '#173a2a');  // foliage backdrop
    for (const bx of [5.0, 7.0, 9.0]) {                                                 // brass brackets into the north wall
      ab.box([0.06, 0.06, 0.36], [bx, A.y - 0.12, A.z0 - 0.1], '#9e8647');
      ab.box([0.06, 0.22, 0.06], [bx, A.y - 0.03, A.z0 + 0.02], '#9e8647');
    }
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {                              // planted ferns at the case ends
      ab.blob(0.1, [acx + sx * (aw / 2 - 0.28) + (i - 1) * 0.07, A.y + 0.1 + i * 0.06, A.z0 + 0.2 + i * 0.05], i % 2 ? '#3f8a52' : '#62b866', [0.7, 1.3, 0.7], 0);
    }
    this.group.add(ab.build());
    this.atriumGlass = basic('#bfe8d8', 0.13);
    const ag = new THREE.Mesh(new THREE.BoxGeometry(aw, A.h, ad), this.atriumGlass);
    ag.position.set(acx, A.y + A.h / 2, acz); ag.renderOrder = 5; this.group.add(ag);
    this.atriumStrip = basic('#fff0c0', 0.8);
    for (const sz of [-1, 1]) {
      const sm = new THREE.Mesh(new THREE.BoxGeometry(aw - 0.16, 0.03, 0.04), this.atriumStrip);
      sm.position.set(acx, A.y + A.h - 0.06, acz + sz * (ad / 2 - 0.09)); this.group.add(sm);
    }
    // glowing wisps that wake inside the atrium at dusk and rising Dread
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.032, 0), basic(i % 3 === 0 ? '#ff8a6a' : '#d8ff7a', 0, { blending: THREE.AdditiveBlending }));
      mesh.visible = false; this.wispGroup.add(mesh);
      this.wisps.push({ mesh, seed: 0.6 + i * 0.37, ph: i * 1.7 });
    }

    // brass exhibit plaques on the floor beside each stand
    const plaque = (x: number, z: number, rotY: number): THREE.Mesh => {
      const m = new Kit().box([0.62, 0.05, 0.3], [0, 0.06, 0], '#6b4528').box([0.54, 0.02, 0.22], [0, 0.1, 0], '#d9b64a').box([0.4, 0.008, 0.02], [0, 0.115, -0.04], '#6b4528').box([0.3, 0.008, 0.02], [0, 0.115, 0.03], '#6b4528').build();
      m.position.set(x, 0.0, z); m.rotation.y = rotY; return m;
    };
    const plaques = new THREE.Group();
    plaques.add(plaque(4.7, 5.5, Math.PI / 2), plaque(9.3, 5.5, -Math.PI / 2), plaque(7, 8.65, 0), plaque(7.6, 4.35, 0), plaque(5.6, 4.45, 0));
    this.group.add(plaques);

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
    this.fish = []; this.fliers = []; this.jars = []; this.relics = []; this.tendrils = [];
    this.counts = {
      coastal: { shown: 0, donated: 0 }, abyss: { shown: 0, donated: 0 }, pelagic: { shown: 0, donated: 0 },
      atrium: { shown: 0, donated: 0 }, gallery: { shown: 0, donated: 0 },
    };
    for (const id of EXHIBIT_IDS) this.counts[id].donated = exhibitDonations(state.donations, id).length;

    // ---- fish & ocean-creature tanks: the first `cap` donations of each exhibit are physically placed
    TANK_IDS.forEach((tank) => {
      const mine = exhibitShown(state.donations, tank);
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
          obj, tank, kind, seed: i * 1.7 + (tank === 'abyss' ? 3 : tank === 'pelagic' ? 5 : 0), phase: kind === 'school' ? school * 2.2 + (schoolN % 3) * 0.28 : i * 2.4,
          speed: (kind === 'school' ? 0.5 : big ? 0.26 : 0.38) * (horror ? 1.25 : 1) * (seaForm === 'jelly' ? 0.55 : 1), lane: kind === 'school' ? ((schoolN - 1) % 3 - 1) * 0.1 : hash(i, 5) * 0.4,
          baseY: kind === 'bottom' ? BED_Y + 0.12 : BED_Y + 0.3 + hash(i, 6) * 0.6, amp: kind === 'bottom' ? 0.015 : 0.06 + (kind === 'solo' ? 0.03 : 0) + (tank === 'pelagic' ? 0.04 : 0), wag: kind === 'eel' ? 0.34 : horror ? 0.2 : 0.14,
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
    const fishIds = TANK_IDS.flatMap((tank) => exhibitShown(state.donations, tank));
    const horrors = fishIds.filter((id) => ITEMS[id].rarity === 'eldritch').length;
    const ab = this.tankBounds('abyss');
    for (let i = 0; i < 6; i++) {
      const ch = makeChain(0.95, 6, '#3b2f4f', '#b69bff');
      ch.root.position.set(ab.cx - ab.rx + (i / 5) * ab.rx * 2, BED_Y + 0.05, TANK_RECT.abyss.z0 + 0.22 + (i % 2) * 0.12); ch.amp = 0.28;
      this.content.add(ch.root); this.tendrils.push({ chain: ch, idx: i });
    }

    // ---- Butterfly & Critter Atrium: fliers on bounded paths, jars for the crawlers
    const A = ATRIUM_RECT;
    const acx = (A.x0 + A.x1) / 2, acz = (A.z0 + A.z1) / 2;
    const atrium = exhibitShown(state.donations, 'atrium');
    this.counts.atrium.shown = atrium.length;
    let jarN = 0;
    atrium.forEach((id, i) => {
      const color = (ITEMS[id].color ?? '#aaaaaa') as Tone;
      const rig = P.bugRig(id, color);
      if (isFlutteringCritter(id)) {
        rig.group.scale.setScalar(1.7);
        rig.group.position.set(acx, A.y + 0.62, acz);
        this.content.add(rig.group);
        this.fliers.push({ obj: rig.group, wings: rig.wings, seed: i * 1.37 + 0.4, ph: i * 1.9, sp: BUG_FORM[id] === 'moth' || id === 'grave_moth' ? 0.62 : 0.8, moth: BUG_FORM[id] === 'moth' || id === 'grave_moth', hd: 0, px: acx, pz: acz });
      } else {
        const row = Math.floor(jarN / JAR_COLS), col = jarN % JAR_COLS;
        if (row >= JAR_ROWS) return;
        const jx = A.x0 + 0.32 + col * ((A.x1 - A.x0 - 0.64) / (JAR_COLS - 1));
        const jz = A.z0 + 0.34 + row * 0.3;
        jarN++;
        const jar = new THREE.Group();
        jar.position.set(jx, A.y + 0.03, jz);
        jar.add(new Kit().cyl(0.115, 0.025, [0, 0.012, 0], '#4a3220', 7).cyl(0.07, 0.035, [0, 0.3, 0], '#9e8647', 6).build());
        const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.27, 7), basic('#cfe8dc', 0.26));
        glass.position.y = 0.155; glass.renderOrder = 5; jar.add(glass);
        rig.group.scale.setScalar(0.95);
        rig.group.position.y = 0.03;
        jar.add(rig.group);
        this.content.add(jar);
        this.jars.push({ group: jar, seed: i * 0.9 });
      }
    });

    // ---- Relic Gallery: the first `cap` donated relics on pedestals under glass
    const relics = exhibitShown(state.donations, 'gallery');
    relics.forEach((id, i) => {
      const m = P.pickupMesh(id, (ITEMS[id].color ?? '#aaaaaa') as Tone);
      m.scale.setScalar(1.5); m.position.set(PEDESTAL_X[i], 0.9, PEDESTAL_Z);
      const glow = id === 'abyssal_pearl' || id === 'drowned_idol_shard';
      if (glow) { const gl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), basic('#9ae8ff')); gl.position.set(0, 0.22, 0.1); m.add(gl); }
      this.content.add(m); this.relics.push({ obj: m, seed: i * 1.4, baseY: 0.9, glow });
    });
    this.counts.gallery.shown = relics.length;

    this.horrorCount = horrors;
    const normals = fishIds.length - horrors;
    this.horrorsOutnumber = horrors > normals;
    this.eerie = fishIds.length ? horrors / fishIds.length : 0;
  }

  update(t: number, mood: MuseumMood = { night: 0, dread: 0 }): void {
    const k = this.horrorsOutnumber ? 0.35 + this.eerie * 0.65 : this.eerie * 0.35;
    const sour = new THREE.Color();
    // ---- tank water / glass / light shift
    for (const tid of TANK_IDS) {
      const tk = this.tanks[tid], st = TANK_STYLE[tid];
      if (tid === 'abyss') {
        const abk = Math.min(1, this.horrorCount / 5);
        tk.water.color.set(st.water).lerp(sour.set('#5a2a72'), abk * 0.6);
        tk.glass.color.set(st.glass).lerp(sour.set('#c9c45e'), abk * 0.4);
        tk.strip.color.set(st.strip).lerp(sour.set('#b69bff'), abk * 0.7);
        tk.glow.color.set(st.glow).lerp(sour.set('#8a5ad8'), abk * 0.5);
        tk.strip.opacity = 0.7 + 0.2 * Math.sin(t * 1.2) + abk * 0.1;
        tk.glow.opacity = 0.16 + abk * 0.16 + 0.04 * Math.sin(t * 0.9);
      } else if (tid === 'pelagic') {
        // pelagic tank hue-shifts with Dread (bruised teal -> violet-slate) while its coral lamps stay warm
        tk.water.color.set(st.water).lerp(sour.set('#3a2a72'), k * 0.35 + mood.dread * 0.22);
        tk.glass.color.set(st.glass).lerp(sour.set('#b8a0e0'), mood.dread * 0.3);
        tk.strip.color.set(st.strip).lerp(sour.set('#ffb070'), mood.dread * 0.35);
        tk.glow.color.set(st.glow).lerp(sour.set('#ff9a6a'), mood.dread * 0.35);
      } else {
        tk.water.color.set(st.water).lerp(sour.set('#b8b44a'), k);
        tk.glass.color.set(st.glass).lerp(sour.set('#c9c45e'), k);
        tk.strip.color.set(st.strip).lerp(sour.set('#b6e08a'), k);
        tk.glow.color.set(st.glow).lerp(sour.set('#9fd05a'), k);
      }
      for (const kl of tk.kelp) {
        kl.g.rotation.z = Math.sin(t * 1.1 + kl.seed) * (0.12 + mood.dread * 0.05);
        kl.g.rotation.x = Math.cos(t * 0.8 + kl.seed) * 0.08;
        if (tid === 'coastal') kl.mats.forEach((m) => m.color.set('#ffffff').lerp(sour.set('#a8a040'), k * 0.7));
        else if (tid === 'pelagic') kl.mats.forEach((m) => m.color.set('#ffffff').lerp(sour.set('#9ad870'), mood.dread * 0.25));
      }
    }
    // ---- bubbles
    TANK_IDS.forEach((id) => {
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
    // ---- Butterfly & Critter Atrium: bounded flutter paths; dusk / Dread favour moths and wake the wisps
    const dusk = Math.max(mood.night * 0.85, mood.dread);
    this.atriumGlass.color.set('#bfe8d8').lerp(sour.set('#d8c8a0'), k * 0.5);
    this.atriumStrip.color.set('#fff0c0').lerp(sour.set('#c8ff7a'), Math.max(k * 0.7, mood.dread * 0.4));
    for (const f of this.fliers) {
      const A = ATRIUM_RECT;
      const cx = (A.x0 + A.x1) / 2, cz = (A.z0 + A.z1) / 2;
      const hw = (A.x1 - A.x0) / 2 - 0.35, hd = (A.z1 - A.z0) / 2 - 0.26;
      f.px = f.obj.position.x; f.pz = f.obj.position.z;
      const speed = f.sp * (1 + mood.dread * 0.4 - (f.moth ? 0 : dusk * 0.35));
      const tt = t * speed + f.ph;
      // bounded figure-eight inside the glass house; moths jitter higher toward the lamp, butterflies settle at dusk
      const lx = Math.sin(tt * 0.72 + f.seed) * hw * (0.75 + 0.2 * Math.sin(tt * 0.23 + f.seed * 2));
      const lz = Math.sin(tt * 1.31 + f.seed * 2.1) * hd * (f.moth ? 1 : 0.8);
      const ly = A.y + 0.58 + (f.moth ? 0.1 + dusk * 0.08 : 0.04) + Math.sin(tt * 1.9 + f.seed) * 0.2
        + (f.moth ? Math.sin(tt * 5.3 + f.seed) * 0.045 * (0.4 + dusk) : 0);
      f.obj.position.set(cx + lx, THREE.MathUtils.clamp(ly, A.y + 0.4, A.y + A.h - 0.1), cz + lz);
      const dx = f.obj.position.x - f.px, dz = f.obj.position.z - f.pz;
      if (Math.hypot(dx, dz) > 1e-4) f.hd = Math.atan2(dx, dz);
      f.obj.rotation.y = f.hd;
      const flapSpd = f.moth ? 21 + dusk * 9 : 17 - dusk * 10;
      const flapAmp = (f.moth ? 0.72 : 0.85) * (f.moth ? 1 : 1 - dusk * 0.45);
      f.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(t * flapSpd + f.seed * 5) * flapAmp; });
      f.obj.rotation.x = f.moth ? Math.sin(tt * 3.4) * 0.14 : -0.05;
    }
    const wl = Math.max(mood.night, mood.dread);
    for (const w of this.wisps) {
      const vis = wl > 0.3;
      w.mesh.visible = vis;
      if (!vis) continue;
      const A = ATRIUM_RECT, a = t * (0.35 + w.seed * 0.05) + w.ph;
      w.mesh.position.set((A.x0 + A.x1) / 2 + Math.sin(a) * 2.3, A.y + 0.62 + Math.sin(a * 1.7) * 0.25, (A.z0 + A.z1) / 2 + Math.sin(a * 0.8 + w.ph) * 0.22);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(0.9, (wl - 0.25) * 1.3) * (0.55 + 0.45 * Math.sin(t * 2.5 + w.ph * 3) ** 2);
    }
    // ---- corked jars and relic pedestals
    for (const j of this.jars) j.group.rotation.y = Math.sin(t * 0.5 + j.seed) * 0.18;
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
