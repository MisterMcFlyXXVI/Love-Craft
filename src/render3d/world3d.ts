import * as THREE from 'three';
import { FrontierLayer } from './frontier';
import { ATELIER_POS, atelierBuilt, homeTile, npcHome, npcUnlocked, reliquaryStage, TENT_SPOT } from '../data/unlocks';
import { moodFor, buildHead, disposeHead, headLookFor, setExpr, type Expr, type HeadLook } from './charHeads';
import { buildAtelier, buildFieldPost } from './campModels';
import { ITEMS, NPCS } from '../data/catalog';
import {
  getSeason,
  INTERIOR_EXIT_POS,
  INTERIOR_H,
  INTERIOR_W,
  LIGHTHOUSE_POS,
  PENINSULA_H,
  PENINSULA_W,
  RELIQUARY_DOOR,
  SANCTUM_DOOR,
  SANCTUM_MIRROR_POS,
  SANCTUM_REST_POS,
  SUNKEN_BOAT_POS,
  tileHeight,
  groundHeight,
  waterLevelAt,
  PENINSULA_GRID,
  tileElev,
  WORKBENCH_POS,
  isTileWalkable,
} from '../state/gameState';
import { CULT_SITES, h2, LAYOUT, NODES, reservedTile, sectorAt } from '../data/worldMap';
import { spotOf } from '../data/villagers';
import { VISITORS, VISITOR_BY_ID, visitorsPresent, visitorReaction, visitorSpotFor } from '../data/visitors';
import { CAUSEWAY_LAMP_TILES, OBELISK_TILE, projectDone } from '../data/projects';
import { FishSim, SimEvent } from '../state/fishSim';
import { FishingState, LurkerEntity, NpcDef, SaveState, WorldPickup } from '../types';
import { DreadFx, veinStrand } from './dreadFx';
import { FishFx } from './fishFx';
import { fishDisplayLength, fishMesh } from './fishModels';
import { isSea } from '../data/contentFauna';
import { buildFurniture } from './furnitureModels';
import { isCrawlerForm, seaMesh } from './creatureModels';
import { asActor, getPoolTex, makeBlobShadow } from './gcMaterial';
import { SeaTentacles } from './seaTentacles';
import { AmbientLife } from './ambientLife';
import { villagerOuting, walkRoute } from '../state/outings';
import { rigBody, toLimb, pose, smoothNormals, strideCadence, skidPose, type Limbs, type Pose } from './charRig';
import { heightSway } from './sway';
import { applyGcShader, gcUniforms, projectBent, setGcLook } from './gcShader';
import { dreadLookAt, type DreadLook } from '../data/dreadLook';
const dc = new THREE.Color();
import { loadModel, MODEL_NAMES, ModelName } from './models';
import * as P from './propModels';
import { Kit, Tone } from './proceduralModels';
import { buildTree } from './orchardModels';
import { hatMount, dressUp } from './npcDress';
import { isTreeProp, treeReady, treeSpeciesOf, treeYoung } from '../data/orchard';
import { SeasonFx } from './seasonFx';
import { WeatherFx } from './weatherFx';
import { AmbientFx, SmokeFx, type SmokeEmitter } from './ambientFx';
import { tideHeightAt, tideInfo, weatherAt, weatherLookAt } from '../data/weather';
import { WorldDecor } from './landmarks';
import { BurstKind, TraverseFx } from './traverseFx';
import { buildGrotto } from './grottoScene';
import { MuseumExhibits } from './museumExhibits';
import { FestivalFx } from './festivalFx';
import { EXHIBITS } from '../data/museum';
import { ALTAR_READ_R, GROTTO_ALTAR, GROTTO_EXIT, GROTTO_GLOWS, GROTTO_NODES, NODE_LABEL, nodeUpG } from '../data/grotto';
import { animateRug, buildAccessory, buildTop, buildCloak, buildHat, buildRug, buildStall, buildWisp, MoteFx, SanctumFinishFx, WearDef } from './rosterFx';
import { performanceOn } from '../data/roster';
import { buildInterior, buildPeninsulaTerrain, PeninsulaTerrain } from './terrain';
import { buildSanctumPlan, ROOM_LOOK, SanctumPlan } from './sanctumPlan';
import { DOORS, doorOpen, finishOf, MANOR_FOR_TIER, ROOMS, ROOM_BY_ID, ROOM_SPOTS, roomNear, roomUnlocked, SANCTUM_H, SANCTUM_W } from '../data/sanctumRooms';
import type { RoomId } from '../types';

export interface RenderContext {
  state: SaveState;
  pickups: WorldPickup[];
  lurkers: LurkerEntity[];
  fishing: FishingState;
  fishSim: FishSim;
  fishEvents: SimEvent[];
  aimAngle: number;
  timeSec: number;
  history: Array<{ x: number; y: number; t: number; facing: number }>;
  placementPreview: { itemId: string; tx: number; ty: number; valid: boolean; rotation: number } | null;
  playerFacing: number;
  playerMoving: boolean;
  /** Pass 21 movement feel: actual ground speed (tiles/s), skid intensity (0..1) and skid kind (0 none, 1 release brake, 2 reversal pivot). */
  playerSpeed?: number;
  playerSkid?: number;
  playerSkidKind?: number;
  /** Sitting on a bench / chair. */
  seated?: boolean;
  netSwingTimer: number;
  flash: number;
  /** Player height above the sea (terrace level + traversal arc). */
  playerH?: number;
  /** Active traversal (pole vault / ladder climb), p = 0..1. */
  traverse?: { kind: 'vault' | 'ladder'; p: number; spot?: string } | null;
  /** Owned tool tiers (0..2) and traversal tools, for tool meshes and ladder visibility. */
  toolTiers?: { net: number; shovel: number; axe: number };
  /** Pass 9: idle one-liners floating over villagers (npc id -> text). */
  barks?: Record<string, string>;
  /** Pass 22 First-Tide meet cue: world point the camera eases toward while approaching. */
  cue?: { x: number; z: number } | null;
  /** Pass B: the Drowned Lantern Festival is running (strings + drifting tide-lanterns lit). */
  festival?: boolean;
}

type Loc = 'peninsula' | 'sanctum' | 'reliquary' | 'grotto';
// Pass 1 (visual & living world): a lower, more intimate ~36deg tilt. The rolling-log bend (uCurve) is stronger to match,
// so the far world falls away over the crest instead of showing a flat horizon line.
const PITCH = THREE.MathUtils.degToRad(36);
const lerpAngle = (a: number, b: number, t: number): number => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
const faceY = (angleTile: number): number => Math.PI / 2 - angleTile; // tile-space heading -> three.js rotation.y for a +Z-front model

// ---- Sky / light keyframes (centre-of-phase minutes: dawn 450, afternoon 810, dusk 1140, witching 1500 == 60) ----
interface Sky { fog: string; sun: string; sunI: number; hemiSky: string; hemiGround: string; hemiI: number; lantern: number }
const SKY: Array<[number, Sky]> = [
  [450, { fog: '#e9c9a4', sun: '#ffd9a0', sunI: 2.1, hemiSky: '#ffe6c8', hemiGround: '#7a6a45', hemiI: 1.15, lantern: 0.35 }],
  [810, { fog: '#cdd6c6', sun: '#fff1d0', sunI: 2.3, hemiSky: '#d9e6ea', hemiGround: '#848652', hemiI: 1.25, lantern: 0.15 }],
  [1140, { fog: '#cc8a62', sun: '#ffb07a', sunI: 1.5, hemiSky: '#e6b095', hemiGround: '#52424a', hemiI: 0.9, lantern: 0.7 }],
  [1500, { fog: '#1f2a3d', sun: '#7088c4', sunI: 0.45, hemiSky: '#3a4a78', hemiGround: '#1b212e', hemiI: 0.55, lantern: 1.0 }],
];
function sampleSky(minute: number): Sky {
  const m = ((minute % 1440) + 1440) % 1440;
  const keys = SKY.map(([t, s]) => [t, s] as const);
  let a = keys[keys.length - 1], b = keys[0];
  for (let i = 0; i < keys.length; i++) {
    const cur = keys[i], nxt = keys[(i + 1) % keys.length];
    const t0 = cur[0], t1 = nxt[0] <= t0 ? nxt[0] + 1440 : nxt[0];
    const mm = m < t0 ? m + 1440 : m;
    if (mm >= t0 && mm < t1) { a = cur; b = nxt; const f = (mm - t0) / (t1 - t0); return mixSky(a[1], b[1], f); }
  }
  return mixSky(a[1], b[1], 0);
}
const mixCol = (a: string, b: string, f: number): string => '#' + new THREE.Color(a).lerp(new THREE.Color(b), f).getHexString();
function mixSky(a: Sky, b: Sky, f: number): Sky {
  return {
    fog: mixCol(a.fog, b.fog, f), sun: mixCol(a.sun, b.sun, f), sunI: a.sunI + (b.sunI - a.sunI) * f,
    hemiSky: mixCol(a.hemiSky, b.hemiSky, f), hemiGround: mixCol(a.hemiGround, b.hemiGround, f), hemiI: a.hemiI + (b.hemiI - a.hemiI) * f,
    lantern: a.lantern + (b.lantern - a.lantern) * f,
  };
}

class LabelLayer {
  private els = new Map<string, HTMLDivElement>();
  private used = new Set<string>();
  constructor(private root: HTMLElement) {}
  begin(): void { this.used.clear(); }
  show(key: string, html: string, cls: string, x: number, y: number): void {
    let el = this.els.get(key);
    if (!el) { el = document.createElement('div'); this.root.appendChild(el); this.els.set(key, el); }
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
    el.className = `gc-label ${cls}`;
    el.style.transform = `translate(-50%, -100%) translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    el.style.display = 'block';
    this.used.add(key);
  }
  end(): void { for (const [k, el] of this.els) if (!this.used.has(k)) el.style.display = 'none'; }
}

interface Actor { group: THREE.Group; body: THREE.Object3D; shadow: THREE.Mesh; x: number; z: number; heading: number; seed: number; twin?: THREE.Object3D; wisp?: boolean; root?: Loc; glanced?: boolean; nod?: number; blink?: { next: number; start: number; dur: number; lag: number }; roam?: { ox: number; oz: number; gx: number; gz: number; wait: number; on: boolean }; path?: Array<[number, number]>; pathKey?: string; held?: Record<string, THREE.Object3D>; fxT?: number; act?: string; limbs?: Limbs; twinLimbs?: Limbs }
interface PickupVis { obj: THREE.Object3D; wings: THREE.Mesh[]; seed: number; baseY: number; kind: 'forage' | 'bug'; shadow: THREE.Mesh; ring?: THREE.Mesh; startle?: number }

/** Organic foam-lace decal under a shoreline wash-up: a scalloped ring broken into arcs (never a uniform circle). */
function washFoamGeo(seed: number): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  const N = 28;
  const wobble = (a: number, k: number): number => 1 + 0.2 * Math.sin(3 * a + seed * 1.7) + 0.11 * Math.sin(5 * a + seed * 2.3 + k) + 0.07 * Math.sin(7 * a + seed);
  for (let j = 0; j < N; j++) {
    const a = (j / N) * Math.PI * 2;
    const outer = 0.52 * wobble(a, 0), inner = outer * (0.56 + 0.1 * Math.sin(4 * a + seed));
    pos.push(Math.cos(a) * inner, Math.sin(a) * inner, 0, Math.cos(a) * outer, Math.sin(a) * outer, 0);
  }
  for (let j = 0; j < N; j++) {
    const a = (j / N) * Math.PI * 2;
    if (Math.sin(a * 2 + seed * 1.3) > 0.62 || Math.sin(a * 3 - seed) > 0.78) continue;
    const k = j * 2, n = ((j + 1) % N) * 2;
    idx.push(k, k + 1, n + 1, k, n + 1, n);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export class World3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.5, 220);
  private labels: LabelLayer;
  private fx = new DreadFx();
  private festival = new FestivalFx();
  private models = {} as Record<ModelName, THREE.Object3D>;
  private modelSources = {} as Record<ModelName, string>;
  private terrain: PeninsulaTerrain;
  private roots: Record<Loc, THREE.Group> = { peninsula: new THREE.Group(), sanctum: new THREE.Group(), reliquary: new THREE.Group(), grotto: new THREE.Group() };
  private grotto = buildGrotto();
  private museum = new MuseumExhibits();
  private placedGroup = new THREE.Group();
  private placedSig = '';
  private rugs: THREE.Object3D[] = [];
  private sanctumFx = new Map<RoomId, SanctumFinishFx>();
  private plan!: SanctumPlan;
  private curRoom: RoomId = 'hall';
  private planTier = -1;
  private roomMood = { sun: 1, hemi: 1, tint: new THREE.Color('#ffd9a0'), mix: 0 };
  private motes = new MoteFx();
  private wearSig = '';
  private wearCloak = new THREE.Group();
  private wearHat = new THREE.Group();
  private wearTop = new THREE.Group();
  private wearAcc = new THREE.Group();
  private wearSleeves: THREE.Object3D[] = [];
  private defCloak = new THREE.Group();
  private defHat = new THREE.Group();
  private pickupGroup = new THREE.Group();
  private pickups = new Map<string, PickupVis>();
  private lurkerGroup = new THREE.Group();
  private lurkers = new Map<string, THREE.Group>();
  private npcActors = new Map<string, Actor>();
  private player!: Actor;
  private playerLimbs!: Limbs;
  private playerHead: THREE.Group | null = null;
  /** Passport hair style currently on the player; the Groundskeeper's peaked cap only shows with the default 'cap' look. */
  private passportHair: string = 'cap';
  // Pass 21: stride phase follows the real ground speed; moveBlend settles limbs/bob into idle; skidBlend is the braking brace.
  private walkPhase = 0;
  private moveBlend = 0;
  private skidBlend = 0;
  private lantern!: THREE.Group;
  private toolRod = new THREE.Group();
  private toolNet = new THREE.Group();
  private toolShovel = new THREE.Group();
  private toolAxe = new THREE.Group();
  private toolTierSig = '';
  readonly decor = new WorldDecor();
  private frontier!: FrontierLayer;
  readonly travFx = new TraverseFx();
  /** Chunky particle burst (splash/dust/dirt/chip) for traversal and gathering feedback. */
  burst(kind: BurstKind, x: number, y: number, z: number, n = 10, power = 1): void { this.travFx.burst(kind, x, y, z, n, power); }
  private fishFx = new FishFx();
  private seasonFx!: SeasonFx;
  private weatherFx = new WeatherFx();
  private ambientFx = new AmbientFx();
  private smoke = new SmokeFx();
  private smokePuffs = 0;
  private cultSmoke: SmokeEmitter[] = [];
  private placedSmoke: SmokeEmitter[] = [];
  /** Pines take the foliage season (snow caps); roofs/towers take the roof season. Both stay vertex-coloured Lambert. */
  private matFoliage = applyGcShader(new THREE.MeshLambertMaterial({ vertexColors: true }), { season: 'foliage' });
  private matRoof = applyGcShader(new THREE.MeshLambertMaterial({ vertexColors: true }), { season: 'roof' });
  private ghost: { id: string; obj: THREE.Object3D } | null = null;
  private ghostMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#7be07b', transparent: true, opacity: 0.55, depthWrite: false }));
  // lights
  private sun = new THREE.DirectionalLight('#fff1c9', 2);
  private hemi = new THREE.HemisphereLight('#bfe0ff', '#6b5a3a', 1);
  private playerLight = new THREE.PointLight('#ffb866', 30, 10, 1.6);
  private poolLights = [new THREE.PointLight('#ffb866', 0, 7, 1.6), new THREE.PointLight('#ffb866', 0, 7, 1.6)];
  private lightSources: Array<{ x: number; z: number; loc: Loc; i: number; seed: number; color?: string; flick?: number; room?: RoomId }> = [];
  private poolDecals: Array<{ mesh: THREE.Mesh; loc: Loc; seed: number; flick?: number }> = [];
  private beam!: THREE.Mesh;
  private beacon!: THREE.PointLight;
  private veins: THREE.Group[] = [];
  private manorExtras = new THREE.Group();
  private manorTier = -1;
  private mirrorEyes: THREE.Mesh[] = [];
  private camTarget = new THREE.Vector3();
  private camInit = false;
  private lastT = 0;
  // Pass 22 action juice: swing beat (anticipation / contact / settle), traversal landing settle, placement pop + rotate kick
  private beatT = -9; private beatPrevTimer = 0; private beatContact = false;
  private landT = -9; private landAmp = 0; private tvPrevKind: string | null = null;
  private placedSeen = new Set<string>(); private placedRot = new Map<string, number>(); private placedInit = false;
  private ghostT = 0; private ghostYaw = 0; private ghostKick = 0; private ghostPrevRot = -1;
  private vw = 0;
  private vh = 0;
  private camDist = 20;
  private tmpV = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tentacles = new SeaTentacles();
  private life = new AmbientLife();
  /** Debug: ambient-life counts (autostart tooling). */
  get lifeStats(): unknown {
    const npcs: Record<string, string> = {};
    for (const [id, a] of this.npcActors) if (a.group.visible) npcs[id] = `${a.act ?? '?'}@${a.x.toFixed(1)},${a.z.toFixed(1)}`;
    return { ...this.life.stats, npcs, smoke: this.smokePuffs };
  }
  private tmpCol = new THREE.Color();
  /** Current fog/sky colour as hex, and how strongly the DOM horizon haze should show (peninsula only). Read by main.ts. */
  skyHex = '#cdd6c6';
  skyHaze = 0;
  private lastLoc: Loc = 'peninsula';

  static async create(canvas: HTMLCanvasElement, labelRoot: HTMLElement): Promise<World3D> {
    const w = new World3D(canvas, labelRoot);
    await w.loadModels();
    w.decor.upgrade(w.models);
    w.buildWorld();
    return w;
  }

  private constructor(readonly canvas: HTMLCanvasElement, labelRoot: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.labels = new LabelLayer(labelRoot);
    this.terrain = buildPeninsulaTerrain();
    this.scene.fog = new THREE.Fog('#b9c8cc', 20, 60);
    this.scene.background = new THREE.Color('#b9c8cc');
    this.scene.add(this.sun, this.sun.target, this.hemi, this.playerLight, ...this.poolLights);
  }

  /** Per-model load: baked .glb when CI has produced it, procedural fallback otherwise. */
  private async loadModels(): Promise<void> {
    await Promise.all(MODEL_NAMES.map(async (n) => {
      const m = await loadModel(n);
      this.models[n] = m.object;
      this.modelSources[n] = m.source;
    }));
  }
  get modelReport(): Record<string, string> { return { ...this.modelSources }; }
  private inst(n: ModelName): THREE.Object3D { return this.models[n].clone(true); }
  private reskin<T extends THREE.Object3D>(o: T, mat: THREE.Material): T {
    o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.material = mat; });
    return o;
  }

  // ---------------------------------------------------------------- world construction
  private place<T extends THREE.Object3D>(o: T, x: number, z: number, y = 0, rotY = 0, scale = 1): T {
    o.position.set(x, y, z);
    o.rotation.y = rotY;
    o.scale.multiplyScalar(scale);
    return o;
  }
  private blob(parent: THREE.Object3D, x: number, z: number, r: number, y = 0, op = 0.42): THREE.Mesh {
    const s = makeBlobShadow(r, op);
    s.position.set(x, y + 0.014, z);
    parent.add(s);
    return s;
  }
  private poolDecal(parent: THREE.Object3D, loc: Loc, x: number, z: number, r: number, color = '#ffb25a'): void {
    const mat = applyGcShader(new THREE.MeshBasicMaterial({ map: getPoolTex(), color, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.04, z);
    m.renderOrder = 2;
    parent.add(m);
    this.poolDecals.push({ mesh: m, loc, seed: Math.random() * 10 });
  }

  private buildWorld(): void {
    const pen = this.roots.peninsula;
    pen.add(this.terrain.group);
    // Pass B: festival lantern strings, pools and drifting tide-lanterns live on the peninsula; their pooled lights
    // use static seeds (< 100) so placed-prop sync keeps them.
    pen.add(this.festival.group);
    this.lightSources.push(...this.festival.lights);

    // Buildings: Sanctum (Player Shack / Manor) and The Reliquary
    const sanctum = this.reskin(this.inst('cottage'), this.matRoof);
    const SX = SANCTUM_DOOR.tx + 0.5, SZ = SANCTUM_DOOR.ty - 1.0;
    this.place(sanctum, SX, SZ, 0, 0, 1.4);
    sanctum.name = 'sanctum-exterior';
    pen.add(sanctum, this.manorExtras);
    this.blob(pen, SX, SZ + 0.1, 1.9, 0, 0.35);
    const reli = this.reskin(this.inst('reliquary'), this.matRoof);
    const RX = RELIQUARY_DOOR.tx + 0.5;
    const RZ = RELIQUARY_DOOR.ty - 1.0;
    this.place(reli, RX, RZ, 0, 0, 1.95);
    reli.name = 'reliquary-exterior';
    this.reliBuilding = reli;
    pen.add(reli);
    this.reliBlob = this.blob(pen, RX, RZ + 0.1, 1.8, 0, 0.35);
    for (const st of [0, 1] as const) {
      const post = buildFieldPost(st); post.position.set(RX, 0, RZ); post.scale.setScalar(1.25); post.visible = false;
      pen.add(post); this.reliPost[st] = post;
    }
    this.postBlob = this.blob(pen, RX, RZ + 0.1, 1.5, 0, 0.35);
    const at = buildAtelier(); at.position.set(ATELIER_POS.tx + 0.5, 0, ATELIER_POS.ty - 0.1); at.scale.setScalar(1.2); at.visible = false;
    pen.add(at); this.atelierMesh = at;
    this.atelierBlob = this.blob(pen, ATELIER_POS.tx + 0.5, ATELIER_POS.ty, 1.9, 0, 0.35); this.atelierBlob.visible = false;
    // Dread growth on the buildings: eyes on the roofs, tendrils at the walls
    this.fx.addEye(sanctum, [0, 1.58, 0.88], 0.17, 48);
    this.fx.addEye(sanctum, [-0.55, 1.2, 0.86], 0.09, 66, 0.3);
    this.fx.addEye(reli, [0, 1.62, 0.42], 0.13, 58);
    this.fx.addTendrils(sanctum, [0, 0.1, 0], 6, 1.0, 1.0, 45);
    this.fx.addTendrils(reli, [0, 0.1, 0], 5, 0.8, 1.2, 55);
    // doors glow warmly
    this.poolDecal(pen, 'peninsula', SANCTUM_DOOR.tx + 0.5, SANCTUM_DOOR.ty + 0.7, 1.7);
    this.poolDecal(pen, 'peninsula', RELIQUARY_DOOR.tx + 0.5, RELIQUARY_DOOR.ty + 0.7, 1.7);

    // Lighthouse, workbench, sunken boat
    const lh = this.reskin(this.inst('lighthouse'), this.matRoof);
    this.place(lh, LIGHTHOUSE_POS.tx + 0.5, LIGHTHOUSE_POS.ty + 0.5, 0, 0, 1.15);
    pen.add(lh);
    this.blob(pen, LIGHTHOUSE_POS.tx + 0.5, LIGHTHOUSE_POS.ty + 0.6, 1.1, 0, 0.35);
    const beamMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const beamGeo = new THREE.ConeGeometry(2.2, 9, 14, 1, true);
    beamGeo.translate(0, -4.5, 0);
    beamGeo.rotateX(Math.PI / 2);
    this.beam = new THREE.Mesh(beamGeo, beamMat);
    this.beam.position.set(LIGHTHOUSE_POS.tx + 0.5, 4.4, LIGHTHOUSE_POS.ty + 0.5);
    pen.add(this.beam);
    this.beacon = new THREE.PointLight('#ffd877', 0, 10, 1.4);
    this.beacon.position.copy(this.beam.position);
    pen.add(this.beacon);
    const wb = this.inst('workbench');
    this.place(wb, WORKBENCH_POS.tx + 0.5, WORKBENCH_POS.ty + 0.5);
    pen.add(wb);
    this.blob(pen, WORKBENCH_POS.tx + 0.5, WORKBENCH_POS.ty + 0.5, 0.6, 0, 0.3);
    const boat = P.sunkenBoat();
    this.place(boat, SUNKEN_BOAT_POS.tx + 0.5, SUNKEN_BOAT_POS.ty + 0.5, 0, 0.5, 1.1);
    pen.add(boat);

    // Docks (baked dock.glb over the plank tiles' far ends)
    const dockV = this.inst('dock');
    this.place(dockV, LAYOUT.pier.x + 0.5, LAYOUT.pier.y1 - 0.5, -0.35, 0, 1.0);
    pen.add(dockV);

    // Pines: gameplay positions + scenery on the cliff plateaus
    // choppable pines and hardwoods are nodes; decorative pines dot the cliff-tops (deterministic, never on paths or near water)
    const treeSpots: Array<[number, number, number]> = [];
    for (const n of NODES) if (n.kind === 'tree') treeSpots.push([n.tx, n.ty, tileHeight(n.tx, n.ty)]);
    const baseTrees = 8;
    for (const [tx, ty] of scenicPineSpots()) treeSpots.push([tx, ty, tileHeight(tx, ty)]);
    treeSpots.forEach(([tx, ty, y], i) => {
      const hard = NODES.some((n) => n.hard && n.tx === tx && n.ty === ty);
      const t = hard ? hardwoodTree(i) : this.reskin(this.inst('pine_tree'), this.matFoliage);
      const sc = 0.95 + ((i * 37) % 10) / 40;
      this.place(t, tx + 0.5, ty + 0.5, y, (i * 1.7) % 6.28, sc);
      t.rotation.z = (((i * 13) % 7) - 3) * 0.018;
      pen.add(t);
      this.blob(pen, tx + 0.5, ty + 0.5, 0.95 * sc, y, 0.4);
      const node = NODES.find((n) => n.kind === 'tree' && n.tx === Math.floor(tx) && n.ty === Math.floor(ty));
      if (node) this.decor.registerTree(node.id, t);
      if (i >= baseTrees && i % 2 === 0) this.fx.addEye(t, [0, 0.4, 0.2], 0.1, 55 + (i % 5) * 7);
      if (i < 8) {
        this.fx.addEye(t, [0, 0.42, 0.2], 0.1, 38 + (i % 4) * 9);
        this.fx.addTendrils(t, [0, 0.05, 0], 3, 0.26, 0.9, 42 + i * 3);
      } else if (i % 3 === 0) this.fx.addEye(t, [0, 0.4, 0.2], 0.1, 60 + (i % 5) * 7);
    });

    this.seasonFx = new SeasonFx(treeSpots.filter((t) => t[2] === 0 && tileHeight(Math.floor(t[0]), Math.floor(t[1])) === 0).map((t) => [t[0], t[1]] as [number, number]));
    pen.add(this.seasonFx.group);
    pen.add(this.weatherFx.group);
    pen.add(this.ambientFx.group);
    pen.add(this.smoke.group);
    for (const c of CULT_SITES) if (c.kind !== 'sigil_stone') this.cultSmoke.push({ x: c.tx + 0.5 + (c.kind === 'ritual_lantern' ? 0.35 : 0), y: tileHeight(c.tx, c.ty) + (c.kind === 'tithe_shrine' ? 1.0 : 1.18), z: c.ty + 0.5, loc: 'peninsula', scale: c.kind === 'tithe_shrine' ? 1.1 : 0.8 });
    pen.add(this.life.group);

    // Pass 3: sea-stacks, ruins, wrecks, ladder hooks, dig spots, brush, stumps
    this.frontier = new FrontierLayer();
    pen.add(this.decor.group, this.travFx.group, this.frontier.group, this.tentacles.group);
    this.decor.eyeTargets.forEach((o, i) => this.fx.addEye(o, [0, 0.9 + (i % 3) * 0.3, 0.25], 0.12, 48 + (i % 5) * 8));


    // Placed props / pickups / lurkers / reflection
    pen.add(this.pickupGroup, this.lurkerGroup);
    this.scene.add(this.placedGroup);

    this.buildSanctum();
    this.roots.peninsula.add(this.motes.group);
    this.buildReliquary();
    this.buildGrotto();
    this.scene.add(this.roots.peninsula, this.roots.sanctum, this.roots.reliquary, this.roots.grotto);

    // NPCs
    for (const def of [...NPCS, ...VISITORS]) this.npcActors.set(def.id, this.makeNpc(def));

    this.buildPlayer();

    // Fish shadows, cast arc, bobber, line, ripples, spray and the held catch
    this.scene.add(this.fishFx.group);

    // starter light sources are registered as placed props change; fixed ones here
    this.lightSources.push({ x: SANCTUM_DOOR.tx + 0.5, z: SANCTUM_DOOR.ty + 0.8, loc: 'peninsula', i: 0.9, seed: 1 });
    this.lightSources.push({ x: RELIQUARY_DOOR.tx + 0.5, z: RELIQUARY_DOOR.ty + 0.8, loc: 'peninsula', i: 0.9, seed: 2 });
  }

  private buildSanctum(): void {
    const r = this.roots.sanctum;
    this.plan = buildSanctumPlan();
    r.add(this.plan.group);
    for (const room of ROOMS) this.sanctumFx.set(room.id, new SanctumFinishFx(this.plan.rooms[room.id], room.id, room, ROOM_LOOK[room.id]));
    const cot = P.cot();
    this.place(cot, SANCTUM_REST_POS.tx + 0.5, SANCTUM_REST_POS.ty + 0.4);
    const mirror = P.mirrorFrame();
    this.place(mirror, SANCTUM_MIRROR_POS.tx + 0.5, 2.1);
    const mat = P.exitMat();
    this.place(mat, INTERIOR_EXIT_POS.tx + 0.5, INTERIOR_EXIT_POS.ty + 0.5);
    r.add(cot, mirror, mat);
    // hearth
    const hk = new Kit();
    hk.box([1.4, 1.1, 0.5], [0, 0.55, 0], 'stoneDark').box([0.9, 0.55, 0.3], [0, 0.4, 0.14], '#1c1a1a').blob(0.16, [0, 0.45, 0.16], 'flame', [1, 1.4, 1], 1).blob(0.1, [0.15, 0.4, 0.2], '#ff9a3d', [1, 1.3, 1], 0);
    const hearth = hk.build();
    this.place(hearth, 10.5, 2.3);
    r.add(hearth);
    this.lightSources.push({ x: 10.5, z: 3.0, loc: 'sanctum', i: 1.3, seed: 3, room: 'hall' });
    this.poolDecal(r, 'sanctum', 10.5, 3.4, 2.2);
    // the new rooms: a lamp pool each (the cellar's is a cold green)
    for (const room of ROOMS) {
      if (room.id === 'hall') continue;
      const L = room.light;
      this.lightSources.push({ x: L.x, z: L.z, loc: 'sanctum', i: L.i, seed: 10 + ROOMS.indexOf(room), color: L.color, flick: room.id === 'cellar' ? 0.14 : 0.08, room: room.id });
      this.poolDecal(this.plan.rooms[room.id], 'sanctum', L.x, L.z + 0.4, 2.3, L.color ?? '#ffb25a');
    }
    // the cellar watches you once Dread climbs: eyes open in the stone
    const cw = this.plan.rooms.cellar;
    this.fx.addEye(cw, [27.0, 1.15, 12.04], 0.16, 38);
    this.fx.addEye(cw, [24.6, 0.9, 12.04], 0.09, 52, 0.25);
    this.fx.addEye(cw, [29.4, 1.0, 12.04], 0.1, 66, -0.2);
    this.fx.addEye(this.plan.rooms.study, [18.0, 1.78, 2.04], 0.12, 58);
    // mirror's false reflection: two ochre eyes that lag the player
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), applyGcShader(new THREE.MeshBasicMaterial({ color: '#ffd877' })));
      e.position.set(SANCTUM_MIRROR_POS.tx + 0.5 + s * 0.1, 1.15, 2.2);
      r.add(e);
      this.mirrorEyes.push(e);
    }
    this.fx.addEye(mirror, [0, 1.6, 0.1], 0.12, 62);
  }

  private buildGrotto(): void {
    const r = this.roots.grotto;
    r.add(this.grotto.group);
    GROTTO_GLOWS.forEach((g, i) => {
      this.lightSources.push({ x: g.x, z: g.z, loc: 'grotto', i: g.i, seed: 40 + i, color: g.color, flick: 0.06 });
      this.poolDecal(r, 'grotto', g.x, g.z, g.r, `#${new THREE.Color(g.color).multiplyScalar(0.5).getHexString()}`);
    });
  }

  private buildReliquary(): void {
    const r = this.roots.reliquary;
    r.add(buildInterior('reliquary'));
    const mat = P.exitMat();
    this.place(mat, INTERIOR_EXIT_POS.tx + 0.5, INTERIOR_EXIT_POS.ty + 0.5);
    r.add(mat);
    r.add(this.museum.group);
    for (let i = 0; i < 8; i++) {
      const v = veinStrand();
      const a = (i / 8) * Math.PI;
      this.place(v, 2.5 + Math.cos(a) * 4.6 + 2, 2.1, 0, 0, 1);
      v.position.x = 2 + i * 1.3;
      v.visible = false;
      r.add(v);
      this.veins.push(v);
    }
    this.lightSources.push({ x: 7, z: 5, loc: 'reliquary', i: 0.9, seed: 4 });
    this.lightSources.push({ x: 7, z: 8.5, loc: 'reliquary', i: 0.6, seed: 5 });
    this.poolDecal(r, 'reliquary', 7, 5, 3.2, '#d9c58a');
  }

  private makeNpc(def: NpcDef): Actor {
    const group = new THREE.Group();
    const body = new THREE.Group();
    const vis = VISITOR_BY_ID[def.id];
    let twin: THREE.Object3D | undefined;
    let limbs: Limbs | undefined, twinLimbs: Limbs | undefined;
    if (def.id === 'wisp') body.add(buildWisp());
    else { const rb = rigBody(this.inst('villager')); limbs = rb.limbs; body.add(rb.root, buildHead(headLookFor(def.id)), this.dress(dressUp(def, false, (n) => this.inst(n), limbs), limbs)); }
    body.scale.setScalar(1.1);
    group.add(body);
    if (vis?.twin) {
      twin = new THREE.Group();
      const rb = rigBody(this.inst('villager')); twinLimbs = rb.limbs;
      twin.add(rb.root, buildHead(headLookFor(def.id, true)), this.dress(dressUp(def, true, (n) => this.inst(n), twinLimbs), twinLimbs));
      twin.scale.setScalar(1.0);
      body.position.x = -0.42; twin.position.x = 0.42;
      group.add(twin);
    }
    asActor(group);
    if (vis?.stall) group.add(buildStall(vis.stall));
    if (def.id === 'wisp') {
      const pool = new THREE.Mesh(new THREE.CircleGeometry(2.4, 20), applyGcShader(new THREE.MeshBasicMaterial({ map: getPoolTex(), color: '#bfe8ff', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
      pool.rotation.x = -Math.PI / 2; pool.position.y = 0.04; pool.renderOrder = 2;
      group.add(pool);
    }
    this.roots[def.homeLocation].add(group);
    const shadow = this.blob(this.roots[def.homeLocation], def.tx + 0.5, def.ty + 0.5, vis?.twin ? 0.85 : 0.45);
    group.position.set(def.tx + 0.5, 0, def.ty + 0.5);
    body.rotation.order = 'YXZ';
    return { group, body, shadow, x: def.tx + 0.5, z: def.ty + 0.5, heading: Math.PI / 2, seed: Math.random() * 10, twin, wisp: def.id === 'wisp', limbs, twinLimbs };
  }
  /** Move a dress's sleeve shells (named sleeveN / sleeveP, built in body space) onto the arm pivots so they swing with the arms. */
  private dress(d: THREE.Object3D, limbs: Limbs): THREE.Object3D {
    d.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.geometry.userData.smooth) { smoothNormals(m.geometry); m.geometry.userData.smooth = true; } });
    for (const side of ['N', 'P'] as const) { const sl = d.getObjectByName(`sleeve${side}`); if (sl) { d.remove(sl); toLimb(limbs, side === 'N' ? 'armN' : 'armP', sl); } }
    return d;
  }

  private buildPlayer(): void {
    const group = new THREE.Group();
    const visual = new THREE.Group();
    const body = new THREE.Group();
    const rb = rigBody(this.inst('villager'));
    this.playerLimbs = rb.limbs;
    this.playerHead = buildHead(headLookFor('player'));
    body.add(rb.root, this.playerHead);
    // Groundskeeper's weathered teal cloak + hood
    // Character pass: a back cloak that hangs from the shoulders (arms stay free), the hood bunched at the nape, a knitted scarf
    // with a tail, and a peaked cap on the shared hat mount (lifted and tipped back, so the brows and eyes stay clear)
    const ck = new Kit(false);
    ck.loft([[0.17, 0.25, 0.04, 0, -0.215], [0.34, 0.225, 0.038, 0, -0.195], [0.52, 0.2, 0.04, 0, -0.18], [0.64, 0.175, 0.05, 0, -0.16], [0.7, 0.13, 0.06, 0, -0.12]], '#3b6b66', 9, [5, 0.05])
      .lump(0.17, [0, 0.72, -0.13], '#4a807a', 5, [1.25, 0.62, 0.8], 0.12, 1)
      .loft([[0.675, 0.152, 0.132, 0, 0.004], [0.712, 0.142, 0.124, 0, 0.006], [0.75, 0.118, 0.106, 0, 0.008]], '#d9864a', 9, [6, 0.05])
      .tube([[-0.07, 0.7, 0.11, 0.038], [-0.09, 0.6, 0.155, 0.034], [-0.08, 0.5, 0.165, 0.03]], '#d9864a', 5)
      .tube([[-0.08, 0.53, 0.166, 0.032], [-0.08, 0.49, 0.168, 0.032]], '#f2e3a4', 5)
      .lump(0.032, [0.07, 0.7, 0.115], '#d9b14a', 2, [1, 1, 0.6], 0.05, 0);
    const ch = new Kit(false);
    ch.loft([[1.27, 0.418, 0.398, 0, -0.01], [1.36, 0.41, 0.39, 0, -0.02], [1.46, 0.3, 0.3, 0, -0.03], [1.52, 0.12, 0.12, 0, -0.03]], '#3b6b66', 10, [6, 0.04])
      .loft([[1.255, 0.425, 0.405, 0, -0.005], [1.3, 0.428, 0.408, 0, -0.005]], '#2f5652', 10)
      .lump(0.18, [0, 1.29, 0.37], '#2f5652', 5, [1.1, 0.17, 0.8], 0.06, 0)
      .lump(0.045, [0, 1.52, -0.03], '#d9864a', 1, [1, 1, 1], 0.1, 0);
    const ckm = ck.build(), chm = ch.build(); smoothNormals(ckm.geometry); smoothNormals(chm.geometry);
    this.defCloak.add(ckm); this.defHat.add(hatMount(chm));
    body.add(this.defCloak, this.defHat, this.wearCloak, this.wearHat, this.wearTop, this.wearAcc);
    body.scale.setScalar(1.1);
    visual.add(body);
    // Brass lantern in the right hand (+X side when facing +Z is -X; keep it on the camera-visible side)
    this.lantern = new THREE.Group();
    const lk = new Kit();
    lk.box([0.2, 0.05, 0.2], [0, 0.0, 0], '#9e8647').box([0.14, 0.2, 0.14], [0, 0.12, 0], '#ffd877').box([0.2, 0.05, 0.2], [0, 0.25, 0], '#9e8647').box([0.03, 0.2, 0.03], [0, 0.36, 0], '#6b4528');
    const lm = lk.build(); lm.position.y = -0.3;            // grip at the bail: the lantern hangs below the hand
    this.lantern.add(lm); this.lantern.scale.setScalar(0.8); // Pass 24: smaller, so the base clears the boots and the ground
    this.lantern.position.set(-0.29, 0.34, 0.1);            // the -X hand, in body space
    toLimb(this.playerLimbs, 'armN', this.lantern);
    // Tool props
    const rod = new Kit().cyl(0.025, 1.3, [0, 0, 0], '#6b4528', 4, 0.015).build();
    rod.rotation.x = Math.PI / 2 - 0.6;
    this.toolRod.add(rod);
    this.toolNet.add(new Kit().cyl(0.025, 1.1, [0, 0.55, 0], '#8c6a3d', 4, 0.025).build());
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 4, 10), applyGcShader(new THREE.MeshBasicMaterial({ color: '#efe4c4' })));
    hoop.position.y = 1.15; hoop.rotation.x = Math.PI / 2;
    this.toolNet.add(hoop);
    // tools ride in the +X hand and swing with that arm
    this.toolRod.position.set(0.3, 0.36, 0.2); this.toolNet.position.set(0.3, 0.06, 0.12);
    this.toolShovel.position.set(0.3, 0.06, 0.12); this.toolAxe.position.set(0.3, 0.06, 0.12);
    for (const tl of [this.toolRod, this.toolNet, this.toolShovel, this.toolAxe]) toLimb(this.playerLimbs, 'armP', tl);
    asActor(body);
    visual.add(this.travFx.pole);
    group.add(visual);
    this.scene.add(group);
    const shadow = makeBlobShadow(0.48, 0.5);
    shadow.position.y = 0.014;
    this.scene.add(shadow);
    this.player = { group, body: visual, shadow, x: 0, z: 0, heading: Math.PI / 2, seed: 0 };
  }

  /** Pass 21: rebuild the player's head from the saved Arrival Passport look. The Groundskeeper's peaked cap is part of the
   *  default 'cap' style, so every other passport hair style (bob, bun, tuft, long, shorn, wave, hood, crest) hides it unless a worn hat replaces it. */
  setPlayerLook(look: HeadLook): void {
    const prev = this.playerHead;
    const parent = prev?.parent ?? this.player?.body;
    if (!parent) return;
    if (prev) { parent.remove(prev); disposeHead(prev); }
    this.playerHead = buildHead(look);
    parent.add(this.playerHead);
    this.passportHair = look.hairStyle;
    this.defHat.visible = this.passportHair === 'cap';
  }

  // ---------------------------------------------------------------- per-frame
  resize(vw: number, vh: number): void {
    if (vw === this.vw && vh === this.vh) return;
    this.vw = vw; this.vh = vh;
    this.renderer.setSize(vw, vh, false);
    const aspect = vw / vh;
    const ov = (window as unknown as { __GC_OVERVIEW?: number }).__GC_OVERVIEW;
    const zm = (window as unknown as { __GC_ZOOM?: number }).__GC_ZOOM;          // debug close-up (&zoom=N tiles across), still follows the player
    const W = ov ? ov : zm ? zm : aspect < 1 ? 11.2 : 14.2;                              // world tiles across the screen at the player's depth
    const fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(W / (2 * 20 * aspect))), 34, 52);
    this.camera.fov = fov;
    this.camera.aspect = aspect;
    this.camDist = W / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2) * aspect);
    this.camera.updateProjectionMatrix();
  }

  /** Screen -> tile coordinates under the rolling-log bend (nearest tile centre in bent-projected space). */
  pickTile(cx: number, cy: number, loc: Loc): { wx: number; wy: number } {
    const nx = (cx / (this.vw || 1)) * 2 - 1, ny = -(cy / (this.vh || 1)) * 2 + 1;
    const [W, H] = loc === 'peninsula' ? [PENINSULA_W, PENINSULA_H] : loc === 'sanctum' ? [SANCTUM_W, SANCTUM_H] : [INTERIOR_W, INTERIOR_H];
    let best = Infinity, bx = 0, by = 0;
    const v = new THREE.Vector3();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      projectBent(v.set(x + 0.5, loc === 'peninsula' ? tileHeight(x, y) : 0, y + 0.5), this.camera, v);
      const d = (v.x - nx) * (v.x - nx) * (this.vw / this.vh) + (v.y - ny) * (v.y - ny);
      if (d < best) { best = d; bx = x + 0.5; by = y + 0.5; }
    }
    return { wx: bx, wy: by };
  }

  private screenOf(p: THREE.Vector3): { x: number; y: number; ok: boolean } {
    const v = projectBent(p, this.camera, this.tmpV.clone());
    return { x: (v.x * 0.5 + 0.5) * this.vw, y: (-v.y * 0.5 + 0.5) * this.vh, ok: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 };
  }

  /** Weather eases in over seconds; call at game start / after a time jump to show it fully at once. */
  snapWeather(): void { this.weatherFx.snap(); }
  /** Pass B: 0..1 how strongly the festival lanterns are lit right now, and how many exist. */
  get festivalPresence(): number { return this.festival.lit; }
  get festivalStats(): { hanging: number; drifting: number } { return { hanging: this.festival.hangingCount, drifting: this.festival.waterCount }; }

  render(rc: RenderContext, vw: number, vh: number): void {
    const { state } = rc;
    const loc = state.location as Loc;
    const dt = this.lastT ? Math.min(0.1, Math.max(0, rc.timeSec - this.lastT)) : 0.016;
    this.lastT = rc.timeSec;
    const t = rc.timeSec;
    this.resize(vw, vh);
    const dread = state.dread;
    const d01 = dread / 100;

    for (const k of Object.keys(this.roots) as Loc[]) this.roots[k].visible = k === loc;
    this.placedGroup.visible = true;
    this.pickupGroup.visible = loc === 'peninsula';
    this.lurkerGroup.visible = loc === 'peninsula';
    if (loc !== this.lastLoc) { this.camInit = false; this.lastLoc = loc; }

    // --- sky & lights
    const sky = loc === 'peninsula'
      ? sampleSky(state.minuteOfDay)
      : loc === 'grotto'
        ? { fog: '#04141a', sun: '#5ab0bc', sunI: 0.85, hemiSky: '#3a949c', hemiGround: '#10303a', hemiI: 1.3, lantern: 1 } as Sky
        : { fog: '#1a1512', sun: '#ffd9a0', sunI: 0.5, hemiSky: '#d8b88a', hemiGround: '#3a2a20', hemiI: 0.95, lantern: 1 } as Sky;
    // --- seasons: palette + atmosphere (daylight-weighted so nights stay dark), blended before the Dread sallowing
    const season = getSeason(state);
    this.seasonFx.setSeason(season);
    const sl = this.seasonFx.look;
    const peninsulaOn = loc === 'peninsula';
    const daylight = peninsulaOn ? Math.max(0, 1 - sky.lantern) : 0;
    // --- weather: eased toward the real-time forecast (Clear / Sea Fog / Rain / Storm Tide), with a front-to-front blend
    const wxKind = peninsulaOn ? weatherAt(state.day, state.minuteOfDay, season, dread).kind : 'clear';
    const wxTarget = peninsulaOn ? weatherLookAt(state.day, state.minuteOfDay, season, dread) : undefined;
    const wl = this.weatherFx.update(dt, wxKind, d01, peninsulaOn, wxTarget);
    const dl = dreadLookAt(d01);
    const fogCol = new THREE.Color(sky.fog);
    if (peninsulaOn) fogCol.lerp(sl.fogTint, sl.fogMix * (0.35 + daylight * 0.65));
    // Pass A Dread guardrail: fog frames the world in bruised teal-indigo -> deep violet-slate (never sallow grey)
    const sallow = fogCol.lerp(dc.setRGB(dl.fog[0], dl.fog[1], dl.fog[2]), Math.min(0.88, d01 * 0.88));
    if (peninsulaOn && wl.grey > 0.01) {
      // overcast: pull the sky toward a darker grey of the same brightness; a Storm Tide at high Dread bleeds red
      const lum = sallow.r * 0.3 + sallow.g * 0.55 + sallow.b * 0.15;
      sallow.lerp(this.tmpCol.setRGB(lum, lum * 1.02, lum * 1.04), wl.grey).multiplyScalar(1 - wl.grey * 0.22);
    }
    if (peninsulaOn && wl.blood > 0.01) sallow.lerp(this.tmpCol.set('#6a2622'), wl.blood * 0.45);
    if (rc.flash > 0) sallow.lerp(new THREE.Color('#ffffff'), Math.min(0.8, rc.flash));
    (this.scene.background as THREE.Color).copy(sallow);
    this.skyHex = `#${sallow.getHexString()}`;
    this.skyHaze = peninsulaOn ? 1 : 0;
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(sallow);
    fog.near = this.camDist * (peninsulaOn ? (1.45 - d01 * 0.3) * sl.fogNear * wl.fogMul : loc === 'grotto' ? 1.15 : 1.6);
    fog.far = this.camDist * (peninsulaOn ? (3.1 - d01 * 0.9) * sl.fogFar * (0.55 + wl.fogMul * 0.45) : loc === 'grotto' ? 2.5 : 3.4);
    this.sun.color.set(sky.sun);
    if (peninsulaOn) this.sun.color.lerp(sl.sunTint, sl.sunMix * daylight);
    this.sun.intensity = sky.sunI * (peninsulaOn ? sl.sunMul * Math.min(1, wl.lightMul) : 1) * (1 + rc.flash);
    this.hemi.color.set(sky.hemiSky);
    if (peninsulaOn) this.hemi.color.lerp(sl.hemiTint, sl.hemiMix * daylight);
    this.hemi.groundColor.set(sky.hemiGround);
    this.hemi.intensity = sky.hemiI * (peninsulaOn ? 0.55 + Math.min(1, wl.lightMul) * 0.45 : 1) * (1 + rc.flash * 0.8);
    // Dread hue escalation: tarnished copper sun, bruised teal hemi at mid Dread -> chartreuse/violet light at high Dread
    if (d01 > 0.01) {
      this.sun.color.lerp(dc.setRGB(dl.sun[0], dl.sun[1], dl.sun[2]), d01 * 0.55);
      this.hemi.color.lerp(dc.setRGB(dl.hemiSky[0], dl.hemiSky[1], dl.hemiSky[2]), d01 * 0.5);
      this.hemi.groundColor.lerp(dc.setRGB(dl.hemiGround[0], dl.hemiGround[1], dl.hemiGround[2]), d01 * 0.55);
    }
    if (loc === 'sanctum') {
      if (this.planTier !== state.manorTier) { this.planTier = state.manorTier; this.plan.setTier(state.manorTier); }
      this.curRoom = roomNear(state.playerX, state.playerY, this.curRoom);
      const mo = ROOM_BY_ID[this.curRoom].mood, k = 1 - Math.exp(-dt * 2.5), rm = this.roomMood;
      rm.sun += (mo.sun - rm.sun) * k; rm.hemi += (mo.hemi - rm.hemi) * k; rm.mix += (mo.tintMix - rm.mix) * k;
      rm.tint.lerp(this.tmpCol.set(mo.tint), k);
      this.sun.intensity *= rm.sun;
      this.hemi.intensity *= rm.hemi;
      this.hemi.color.lerp(rm.tint, rm.mix);
    }
    if (loc === 'reliquary') { sallow.lerp(new THREE.Color('#1c2a14'), this.museum.tint * 0.6); (this.scene.background as THREE.Color).copy(sallow); fog.color.copy(sallow); this.hemi.color.lerp(new THREE.Color('#b8d08a'), this.museum.tint * 0.45); }
    // an overcast day lights the lanterns a little earlier
    const night = peninsulaOn ? Math.min(1, sky.lantern + (1 - Math.min(1, wl.lightMul)) * 0.55) : sky.lantern;

    // Pass 25: the character lighting block follows the night (soft knee on lamps, moonlit rim/fill), plus a little fill as Dread darkens the day
    gcUniforms.uActor.value = Math.max(night, d01 * 0.4);
    gcUniforms.uActorRim.value.set('#b9c6da').lerp(this.tmpCol.set('#9f8fe6'), d01);

    // --- player actor
    const p = this.player;
    const ph = loc === 'peninsula' ? (rc.playerH ?? tileHeight(state.playerX, state.playerY)) : 0;
    p.group.position.set(state.playerX, ph, state.playerY);
    const targetHeading = rc.playerFacing;
    p.heading = lerpAngle(p.heading, targetHeading, 1 - Math.exp(-dt * 14));
    p.body.rotation.y = faceY(p.heading);
    // Pass 21 movement feel: stride cadence and amplitude follow the real ground speed; stops settle smoothly; skids brace the limbs.
    const pcc = charCam();
    const ccWalk = !!pcc?.walk && pcc.target === 'player';
    const moving = rc.playerMoving || ccWalk;
    const pSpd = rc.playerSpeed ?? (moving ? 4.2 : 0);
    const pSprint01 = THREE.MathUtils.clamp((pSpd - 4.6) / (6.6 - 4.6), 0, 1);
    const wantMove = moving && pSpd > 0.15;
    this.moveBlend += ((wantMove ? 1 : 0) - this.moveBlend) * (1 - Math.exp(-dt * 12));
    const skidWant = THREE.MathUtils.clamp(rc.playerSkid ?? 0, 0, 1);
    this.skidBlend += (skidWant - this.skidBlend) * (1 - Math.exp(-dt * (skidWant > this.skidBlend ? 22 : 10)));
    if (wantMove) this.walkPhase += dt * strideCadence(pSpd, pSprint01);
    const walkPhase = this.walkPhase;
    const mb = this.moveBlend, sb = this.skidBlend;
    const stride = THREE.MathUtils.clamp(pSpd / 4.2, 0.3, 1.28) * mb * (1 - sb * 0.85);
    p.body.position.y = Math.abs(Math.sin(walkPhase)) * 0.07 * (1 + pSprint01 * 0.35) * mb * (1 - sb * 0.6) + (1 - mb) * (Math.sin(t * 2) * 0.008) - sb * 0.055;
    p.body.rotation.z = Math.sin(walkPhase) * 0.05 * mb * (1 + pSprint01 * 0.35) * (1 - sb);
    p.body.scale.set(1, wantMove ? 1 + Math.sin(walkPhase * 2) * 0.025 * mb * (1 - sb) : 1, 1);
    if (rc.seated) { p.body.position.y = -0.2 + Math.sin(t * 1.6) * 0.008; p.body.scale.set(1, 0.9, 1); }
    p.shadow.position.set(state.playerX, (loc === 'peninsula' ? groundHeight(state.playerX, state.playerY) : 0) + 0.014, state.playerY);
    p.shadow.scale.setScalar(1 - (Math.abs(Math.sin(walkPhase)) * 0.08 * mb));
    { // limbs: a real stride (legs and the free arm counter-swing), the lantern held out in the -X hand, tools raised in the +X hand
      const sw = wantMove ? Math.sin(walkPhase) * stride : 0, br = Math.sin(t * 2 + 0.4);
      const tool = state.activeTool, holds = tool === 'rod' || tool === 'net' || tool === 'shovel' || tool === 'axe';
      const swingT = rc.netSwingTimer > 0 ? Math.sin(((0.25 - rc.netSwingTimer) * 4) * Math.PI) : 0;
      let pp: Pose = { legN: sw * 0.62, legP: -sw * 0.62, armN: 0.62 - sw * 0.1 + br * 0.02, armP: holds ? 0.55 + sw * 0.12 + swingT * 1.1 : sw * 0.55 + br * 0.03, spreadN: 0.3, spreadP: 0.04 + Math.abs(br) * 0.02 };
      if (sb > 0.01) pp = skidPose(pp, sb, rc.playerSkidKind === 2);
      if (rc.fishing.active) { pp.armP = 0.95 + Math.sin(t * 1.3) * 0.04; pp.armN = 0.75; }
      if (rc.seated) { pp.legN = pp.legP = 1.45; pp.armN = 0.45; pp.armP = 0.4; }
      const tvp = rc.traverse;
      if (tvp && tvp.kind === 'ladder') { const c = Math.sin(tvp.p * 14); pp.armN = 2.7 + c * 0.35; pp.armP = 2.7 - c * 0.35; pp.legN = 0.5 + c * 0.45; pp.legP = 0.5 - c * 0.45; }
      if (tvp && tvp.kind === 'vault') { pp.armN = pp.armP = 1.1; pp.legN = 0.6 - tvp.p * 0.9; pp.legP = -0.2 + tvp.p * 0.9; }
      pose(this.playerLimbs, pp, 1 - Math.exp(-dt * 16));
      this.faceExpr(p, t, state.dread / 100, moodFor({ dread01: state.dread / 100, happy: (rc.fishing.active && rc.fishing.phase === 'result') || !!rc.seated }));
      // the lantern hangs plumb from the hand and swings a little with the stride
      const an = this.playerLimbs.armN.rotation;
      const swingBlend = mb * (1 - sb);
      this.lantern.rotation.set(
        -an.x + Math.sin(walkPhase + 0.9) * 0.22 * swingBlend + Math.sin(t * 1.4) * 0.05 * (1 - swingBlend),
        0,
        -an.z + Math.sin(walkPhase) * 0.1 * swingBlend
      );
    }
    const flick = 0.88 + Math.sin(t * 13.1) * 0.05 + Math.sin(t * 7.3 + 1.3) * 0.05 + Math.sin(t * 31) * 0.02;
    this.lantern.getWorldPosition(this.tmpV);
    // the pool sits out ahead of the lantern so it lights the ground, not the wearer's chest
    this.playerLight.position.set(this.tmpV.x + Math.cos(p.heading) * 1.25, this.tmpV.y - 0.2, this.tmpV.z + Math.sin(p.heading) * 1.25);   // Pass 24: lower and further out: it pools on the ground instead of washing the face
    const lanternTool = state.activeTool === 'lantern';
    this.playerLight.intensity = (2.2 + night * 27) * flick * (lanternTool ? 1.45 : 1);
    this.playerLight.distance = lanternTool ? 12 : 9;
    this.toolRod.visible = state.activeTool === 'rod';
    this.toolNet.visible = state.activeTool === 'net';
    this.toolShovel.visible = state.activeTool === 'shovel';
    this.toolAxe.visible = state.activeTool === 'axe';
    this.syncToolMeshes(rc.toolTiers);
    const swing01 = rc.netSwingTimer > 0 ? (0.25 - rc.netSwingTimer) * 4 : 0;
    this.toolShovel.rotation.x = -0.4 + Math.sin(swing01 * Math.PI) * 1.5;
    this.toolAxe.rotation.x = -0.6 + Math.sin(swing01 * Math.PI) * 1.9;
    // traversal poses: vault pole planted ahead, ladder climb bob
    const tv = rc.traverse;
    this.travFx.pole.visible = !!tv && tv.kind === 'vault';
    if (tv && tv.kind === 'vault') {
      this.travFx.pole.position.set(0.34, 0, 0.55 - tv.p * 1.1);
      this.travFx.pole.rotation.set(-0.5 + tv.p * 1.0, 0, 0);
      p.body.rotation.x = -0.25 + tv.p * 0.5;
    } else p.body.rotation.x = tv && tv.kind === 'ladder' ? -0.12 : sb * (rc.playerSkidKind === 2 ? 0.16 : 0.30);
    if (tv && tv.kind === 'ladder') p.body.position.y += Math.abs(Math.sin(tv.p * 14)) * 0.05;
    this.actionJuice(rc, p, t, dt, loc);
    this.decor.setLadders(state.installedLadders, rc.traverse?.kind === 'ladder' ? rc.traverse.spot ?? null : null);
    this.decor.setPoleTaken((state.inventory.vaulting_pole ?? 0) > 0);
    this.decor.sync(state);
    this.frontier.sync(state);
    this.frontier.update(t);
    this.decor.update(t, d01);
    this.decor.updateCult(t, night, d01);
    this.tentacles.update(t, dt, d01, loc === 'peninsula');
    this.travFx.update(dt);
    if (this.toolNet.visible) {
      const swing = rc.netSwingTimer > 0 ? (0.25 - rc.netSwingTimer) * 5 : 0;
      this.toolNet.rotation.x = -0.35 + Math.sin(swing * 3.2) * 1.1;
    }

    // --- camera rig: fixed yaw, ~50deg pitch, crest of the rolling log at the player
    const want = this.tmpV.set(state.playerX, 0.35 + ph, state.playerY);
    // at the low tilt the camera leads a little ahead (north) so the player sits just below centre and you see where you are going;
    // sprinting adds a gentle lead along the run, which eases back while skidding so the stop settles without a snap
    const camSprint = THREE.MathUtils.clamp((pSpd - 4.2) / (6.6 - 4.2), 0, 1) * (1 - sb);
    if (loc !== 'sanctum') {
      want.z -= this.vw < this.vh ? 0.45 : 1.05;
      if (camSprint > 0.001) { const lead = 0.62 * camSprint; want.x += Math.cos(rc.playerFacing) * lead; want.z += Math.sin(rc.playerFacing) * lead; }
    }
    // Pass 22: the First-Tide meet cue gently pulls the camera toward Obediah's post as you approach.
    if (rc.cue && loc === 'peninsula') {
      const cdx = rc.cue.x - state.playerX, cdz = rc.cue.z - state.playerY;
      const cd = Math.hypot(cdx, cdz);
      if (cd > 0.6) { const pull = THREE.MathUtils.clamp(1 - cd / 12, 0, 1) * 0.95; want.x += (cdx / cd) * pull; want.z += (cdz / cd) * pull; }
    }
    if (loc === 'sanctum') {
      // each room is framed on its own: the camera favours the room's centre and only drifts toward the player
      const R = ROOM_BY_ID[this.curRoom], cx = (R.x0 + R.x1 + 1) / 2, cz = (R.y0 + R.y1 + 1) / 2 + 0.5;
      want.x = cx + THREE.MathUtils.clamp((state.playerX - cx) * 0.45, -2.2, 2.2);
      want.z = cz + THREE.MathUtils.clamp((state.playerY - cz) * 0.45, -2.0, 2.0);
    }
    const ovw = (window as unknown as { __GC_OVERVIEW?: number }).__GC_OVERVIEW;
    if (ovw && loc === 'peninsula') { want.set(PENINSULA_W / 2, 0.5, PENINSULA_H / 2 + 1); this.camInit = false; gcUniforms.uCurve.value = 0; if (this.scene.fog) { (this.scene.fog as THREE.Fog).near = 900; (this.scene.fog as THREE.Fog).far = 2000; } this.camera.far = 3000; { const asp = this.vw / this.vh; const fv = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(ovw / (2 * 20 * asp))), 34, 52); this.camera.fov = fv; this.camDist = ovw / (2 * Math.tan(THREE.MathUtils.degToRad(fv) / 2) * asp); } this.camera.updateProjectionMatrix(); }
    if (!this.camInit) { this.camTarget.copy(want); this.camInit = true; } else this.camTarget.lerp(want, 1 - Math.exp(-dt * (7 - 1.8 * camSprint)));
    this.camera.position.set(this.camTarget.x, this.camTarget.y + Math.sin(PITCH) * this.camDist, this.camTarget.z + Math.cos(PITCH) * this.camDist);
    const shake = this.fishFx.shake;
    if (shake > 0.01) this.camera.position.add(this.tmpV.set((Math.random() - 0.5) * 0.3 * shake, (Math.random() - 0.5) * 0.22 * shake, (Math.random() - 0.5) * 0.12 * shake)); // the bite's micro-shake
    this.camera.lookAt(this.camTarget);
    this.camera.updateMatrixWorld();
    { // sightline clearance: where the player stands, in view space (chest height) + their footing for the shader's fade
      const pv = this.tmpV2.set(state.playerX, ph + 0.62, state.playerY).applyMatrix4(this.camera.matrixWorldInverse);
      gcUniforms.uPlayerView.value.set(pv.x, pv.y, pv.z, ph);
      const wantSight = ovw ? 0 : (rc.traverse ? 0.6 : 1);
      gcUniforms.uSight.value += (wantSight - gcUniforms.uSight.value) * (1 - Math.exp(-dt * 6));
    }
    this.sun.position.set(this.camTarget.x - 6, 10, this.camTarget.z + 7);
    this.sun.target.position.copy(this.camTarget);
    setGcLook(d01, t, this.camDist);
    gcUniforms.uOil.value = 0.03 + d01 * 0.26;
    { const cc = charCam(); if (cc) this.applyCharCam(cc); else if (!this.player.group.visible || this.camera.near !== 0.5) { this.player.group.visible = true; this.camera.near = 0.5; this.camera.updateProjectionMatrix(); } }
    // wind sway: weather breeze outdoors (gusts swell slowly), a steady deep current in the grotto, still air indoors
    { const gust = 0.85 + 0.15 * Math.sin(t * 0.23) * Math.sin(t * 0.41 + 1.3);
      const wantWind = peninsulaOn ? THREE.MathUtils.clamp(wl.wind * gust + d01 * 0.12, 0, 1) : loc === 'grotto' ? 0.3 : 0;
      gcUniforms.uWind.value += (wantWind - gcUniforms.uWind.value) * (1 - Math.exp(-dt * 1.5)); }

    // --- terrain & static animation
    this.seasonFx.update(t, dt, state.playerX, state.playerY, night, peninsulaOn);
    const tide01 = tideHeightAt(state.day, state.minuteOfDay);
    this.terrain.update(t, tide01, d01, sl.water, wl.rain, wl.chop, wl.blood, wl.lightMul);
    // Pass B: Drowned Lantern Festival lights (only outdoors); their pooled-light sources track the lit presence.
    for (const l of this.festival.lights) l.i = l.base * this.festival.lit;
    this.festival.update(dt, t, peninsulaOn && !!rc.festival, night, tide01, d01);
    this.weatherFx.updateRain(dt, state.playerX, state.playerY, t);
    this.ambientFx.update(t, state.playerX, state.playerY, peninsulaOn ? Math.max(0, 1 - night * 1.4) * Math.max(0, 1 - wl.grey * 1.5) * (1 - d01 * 0.4) : 0, wl.wind, peninsulaOn, d01);
    this.smokePuffs = this.smoke.update(t, [...this.cultSmoke, ...this.placedSmoke], loc, wl.rain, night, d01);
    this.life.update({ t, dt, px: state.playerX, pz: state.playerY, night, season, rain: wl.rain, grey: wl.grey, wind: wl.wind, dread: d01, visible: peninsulaOn && !charCam() });
    this.terrain.setUnlocks(state.bridgeUnlocked);
    this.beam.rotation.y = t * 0.6;
    (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.05 + night * 0.17;
    this.beacon.intensity = night * 14;
    this.updateManor(state.manorTier);
    this.syncPlaced(rc);
    this.syncProjects(state);
    this.updateRoster(rc, loc, t);
    if (loc === 'reliquary') { this.museum.sync(state); this.museum.update(t, { night, dread: d01 }); }
    if (loc === 'grotto') { this.grotto.syncNodes(state); this.grotto.update(t, d01); }
    this.updatePoolLights(loc, t, night, state, d01, dl);
    this.updateMirror(rc, d01);
    this.updatePickups(rc, loc, t, dt);
    if (loc === 'peninsula') this.syncUnlocks(rc.state);
    this.updateNpcs(rc, loc, dt, t);
    this.updateLurkers(rc, dt, t);
    this.updateFishing(rc, dt, t);
    this.updateGhost(rc);
    this.animatePlaced(t);

    // --- dread growth
    const pw = this.tmpV.set(state.playerX, 0, state.playerY);
    this.fx.update(t, dread, pw);
    this.updateVeins(state.donations.length, t);
    this.updateLabels(rc, loc);

    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Debug close-up camera (window.__GC_CHARCAM, set by `&charcam=` or the verify script): orbits one character at a fixed
   * yaw relative to their facing (0 front, 40 three-quarter, 90 side, 180 back). Curvature and the sightline fade are off.
   */
  private applyCharCam(cc: CharCam): void {
    const a = cc.target === 'player' ? this.player : this.npcActors.get(cc.target);
    if (!a) return;
    this.player.group.visible = cc.target === 'player';   // an NPC close-up must never be blocked by the player standing beside them
    if (cc.target !== 'player') this.playerLight.intensity = 0;   // ...nor lit by their (hidden) lantern from 1.5 tiles away
    const p = a.group.position, dir = a.heading + THREE.MathUtils.degToRad(cc.yaw ?? 0), dist = cc.dist ?? (this.vw < this.vh ? 6.4 : 4.4);
    // clip anything between the camera and the character (walls, stalls, a villager walking past): near plane ~1 tile in front of them
    this.camera.fov = cc.fov ?? 30; this.camera.near = Math.max(0.5, dist - 1.1); this.camera.updateProjectionMatrix();
    this.camera.position.set(p.x + Math.cos(dir) * dist, p.y + (cc.h ?? 1.35), p.z + Math.sin(dir) * dist);
    this.camera.lookAt(p.x, p.y + (cc.look ?? 0.86), p.z);
    this.camera.updateMatrixWorld();
    gcUniforms.uCurve.value = 0; gcUniforms.uSight.value = 0;
    this.camInit = false;
  }

  /** Tool heads recolour with tier: driftwood/reed -> brass -> void-edge. */
  private syncToolMeshes(tiers?: { net: number; shovel: number; axe: number }): void {
    const t = tiers ?? { net: 0, shovel: 0, axe: 0 };
    const sig = `${t.net}${t.shovel}${t.axe}`;
    if (sig === this.toolTierSig) return;
    this.toolTierSig = sig;
    const head = (tier: number): Tone => (['#a07a4a', '#d9b64a', '#9ad8d0'][tier] ?? '#a07a4a') as Tone;
    this.toolShovel.clear(); this.toolAxe.clear();
    this.toolShovel.add(new Kit().cyl(0.025, 1.0, [0, 0.5, 0], '#8c6a3d', 4, 0.025).box([0.22, 0.3, 0.04], [0, 1.1, 0], head(t.shovel)).box([0.04, 0.05, 0.04], [0, 0.97, 0], head(t.shovel)).build());
    this.toolAxe.add(new Kit().cyl(0.025, 0.95, [0, 0.47, 0], '#8c6a3d', 4, 0.025).box([0.3, 0.2, 0.05], [0.14, 0.98, 0], head(t.axe)).box([0.06, 0.28, 0.07], [0, 0.98, 0], '#3b2a18').build());
    const hoop = this.toolNet.children.find((c) => (c as THREE.Mesh).isMesh && (c as THREE.Mesh).geometry.type === 'TorusGeometry') as THREE.Mesh | undefined;
    if (hoop) (hoop.material as THREE.MeshBasicMaterial).color.set(['#efe4c4', '#e0c060', '#bff0e6'][t.net] ?? '#efe4c4');
    this.toolNet.scale.setScalar(1 + t.net * 0.22);
  }

  private updateManor(tier: number): void {
    if (tier === this.manorTier) return;
    this.manorTier = tier;
    const s = this.scene.getObjectByName('sanctum-exterior');
    if (s) s.scale.setScalar(tier === 0 ? 1.3 : 1.5);
    this.manorExtras.clear();
    if (tier >= 2) {
      const tower = this.reskin(this.inst('reliquary'), this.matRoof);
      this.place(tower, 11.1, 10.5, 0, 0, 1.2);
      const tower2 = this.reskin(this.inst('reliquary'), this.matRoof);
      this.place(tower2, 15.9, 10.5, 0, 0, 1.2);
      this.manorExtras.add(tower, tower2);
    }
  }

  private syncPlaced(rc: RenderContext): void {
    const { state } = rc;
    const sig = state.placedProps.map((p) => `${p.uid}:${p.tx},${p.ty},${p.rotation},${p.location}${isTreeProp(p) ? `:${treeYoung(p, state.day) ? 'y' : treeReady(p, state.day) ? 'r' : 'b'}` : ''}`).join('|');
    if (sig === this.placedSig) { this.placedGroup.children.forEach((c) => { c.visible = (c.userData.loc as string) === state.location; }); return; }
    this.placedSig = sig;
    this.placedGroup.clear();
    this.rugs = [];
    this.lightSources = this.lightSources.filter((l) => l.seed < 100);
    this.poolDecals = this.poolDecals.filter((d) => d.seed < 100);
    this.fx.detach(this.placedGroup);
    this.placedSmoke = [];
    const nextSeen = new Set<string>(); const nextRot = new Map<string, number>(); let fresh = 0;
    for (const pr of state.placedProps) {
      const tsp = treeSpeciesOf(pr.itemId);
      const obj = tsp ? buildTree(tsp, treeYoung(pr, state.day) ? 'sapling' : treeReady(pr, state.day) ? 'ripe' : 'bare') : this.propFor(pr.itemId);
      const g = new THREE.Group();
      g.add(obj);
      g.position.set(pr.tx + 0.5, pr.location === 'peninsula' ? tileHeight(pr.tx, pr.ty) : 0, pr.ty + 0.5);
      g.rotation.y = -pr.rotation * (Math.PI / 2);
      g.userData.loc = pr.location;
      g.userData.baseY = g.position.y;
      const key = `${pr.uid}`;
      if (this.placedInit && !this.placedSeen.has(key)) { fresh++; g.userData.popT = rc.timeSec; g.userData.popKind = 'place'; }
      else if (this.placedInit && this.placedRot.has(key) && this.placedRot.get(key) !== pr.rotation) { g.userData.popT = rc.timeSec; g.userData.popKind = 'rotate'; g.userData.yaw = g.rotation.y; g.userData.from = -this.placedRot.get(key)! * (Math.PI / 2); }
      nextSeen.add(key); nextRot.set(key, pr.rotation);
      if (pr.itemId === 'iron_brazier') this.placedSmoke.push({ x: pr.tx + 0.5, y: g.position.y + 0.95, z: pr.ty + 0.5, loc: pr.location, scale: 1 });
      const sh = makeBlobShadow(tsp ? 0.9 : 0.55, 0.38);
      sh.position.y = 0.014;
      g.add(sh);
      const pb = ITEMS[pr.itemId]?.prop;
      if (pb?.light) {
        const L = pb.light;
        const pool = new THREE.Mesh(new THREE.CircleGeometry(L.radius, 24), applyGcShader(new THREE.MeshBasicMaterial({ map: getPoolTex(), color: L.color, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
        pool.rotation.x = -Math.PI / 2; pool.position.y = 0.04; pool.renderOrder = 2; pool.userData.placed = true;
        g.add(pool);
        this.poolDecals.push({ mesh: pool, loc: pr.location, seed: 100 + Math.random() * 10, flick: L.flicker });
        this.lightSources.push({ x: pr.tx + 0.5, z: pr.ty + 0.5, loc: pr.location, i: L.i, seed: 100 + Math.random(), color: L.color, flick: L.flicker });
      }
      if (pr.itemId === 'tendril_totem' || pr.itemId === 'eldritch_obelisk') this.fx.addTendrils(g, [0, 0.05, 0], 2, 0.35, 0.8, 55);
      g.visible = pr.location === state.location;
      this.placedGroup.add(g);
    }
    // a bulk change (load, migration, location sweep) is not a placement: only 1-2 new props pop
    if (fresh > 2) for (const g of this.placedGroup.children) { g.userData.popT = undefined; }
    this.placedSeen = nextSeen; this.placedRot = nextRot; this.placedInit = true;
  }

  private propFor(itemId: string): THREE.Object3D {
    switch (itemId) {
      case 'ritual_altar': return this.place(this.inst('altar'), 0, 0, 0, 0, 0.5);
      case 'stained_shrine': return this.place(this.inst('reliquary'), 0, 0, 0, 0, 0.48);
      case 'sunken_idol': return P.idol();
      case 'bone_fence': return P.boneFence();
      case 'sunken_lantern': return P.lanternPost();
      case 'festival_lantern': return P.festivalLantern();
      case 'eldritch_obelisk': return P.obelisk();
      case 'warped_armchair': return P.armchair();
      case 'tendril_totem': return P.tendrilTotem();
      case 'carved_totem': return this.inst('totem');
      case 'iron_brazier': return this.inst('brazier');
      case 'whalebone_bench': return this.inst('bench');
      case 'mossy_gravestone': return this.inst('gravestone');
      case 'tide_gate': return this.inst('archway');
      case 'astral_lantern': { const k = new Kit().cyl(0.05, 1.3, [0, 0.65, 0], '#3a3a48', 5, 0.05).cyl(0.2, 0.06, [0, 1.35, 0], '#d8cfb8', 8, 0.2).blob(0.18, [0, 1.5, 0], '#bfe4ff', [1, 1.2, 1], 1).cyl(0.2, 0.05, [0, 1.7, 0], '#d8cfb8', 8, 0.05); for (let i = 0; i < 6; i++) k.blob(0.025, [Math.cos(i * 1.05) * 0.17, 1.4 + (i % 3) * 0.1, Math.sin(i * 1.05) * 0.17], '#ffffff', [1, 1, 1], 0); return k.build(); }
      case 'void_orrery': { const k = new Kit().cyl(0.22, 0.12, [0, 0.06, 0], '#2a2430', 8, 0.18).cyl(0.04, 0.55, [0, 0.4, 0], '#6a5aa8', 5, 0.04).blob(0.1, [0, 0.9, 0], '#14101c', [1, 1, 1], 1); for (let i = 0; i < 3; i++) k.blob(0.05, [Math.cos(i * 2.1) * 0.3, 0.9 + i * 0.05, Math.sin(i * 2.1) * 0.3], '#b49aff', [1, 1, 1], 0); k.cyl(0.32, 0.02, [0, 0.9, 0], '#6a5aa8', 10, 0.3); return k.build(); }
      case 'tidal_censer': return new Kit().box([0.05, 1.5, 0.05], [-0.25, 0.75, 0], '#4a3220').box([0.05, 1.5, 0.05], [0.25, 0.75, 0], '#4a3220').box([0.6, 0.05, 0.05], [0, 1.5, 0], '#4a3220').cyl(0.03, 0.4, [0, 1.3, 0], '#8c6a3d', 4, 0.03).cyl(0.17, 0.2, [0, 1.0, 0], '#d9b64a', 7, 0.1).blob(0.08, [0, 1.2, 0], '#8fe6c8', [1, 1.6, 1], 0).build();
      case 'mote_lamp': return new Kit().cyl(0.16, 0.08, [0, 0.04, 0], '#6b4528', 8, 0.16).cyl(0.14, 0.32, [0, 0.24, 0], '#e8f0d8', 8, 0.1).blob(0.08, [0, 0.3, 0], '#fff2b0', [1, 1.2, 1], 1).cyl(0.04, 0.1, [0, 0.45, 0], '#6b4528', 5, 0.04).build();
      case 'mote_jar': { const k = new Kit().cyl(0.2, 0.06, [0, 0.03, 0], '#2a2f2a', 8, 0.2).cyl(0.17, 0.45, [0, 0.28, 0], '#9fe0c0', 8, 0.15).cyl(0.1, 0.06, [0, 0.54, 0], '#3a3a30', 6, 0.1); for (let i = 0; i < 5; i++) k.blob(0.04, [Math.cos(i * 1.26) * 0.09, 0.2 + (i % 3) * 0.1, Math.sin(i * 1.26) * 0.09], '#f6ffd8', [1, 1, 1], 0); return k.build(); }
      case 'gramophone': return this.inst('gramophone');
      case 'apothecary_jar': {
        const g = new THREE.Group(); g.add(this.inst('specimen_jar'));
        const sp = new Kit().blob(0.12, [0, 0.55, 0], 'wax', [1, 1.15, 1], 0).blob(0.045, [0, 0.58, 0.1], 'eyeDark', [1, 1, 0.6], 0).cyl(0.015, 0.34, [-0.07, 0.8, 0], 'wax', 4, 0.01, [0, 0, 0.3]).build();
        g.add(sp); return g;
      }
      default: {
        const rg = ITEMS[itemId]?.prop?.rug;
        if (rg) { const r = buildRug(rg.kind, rg.color, rg.trim); this.rugs.push(r); return r; }
        const fu = ITEMS[itemId]?.furn;
        if (fu) return buildFurniture(fu.set, fu.shape);
        const tr = ITEMS[itemId]?.trophyOf ? this.trophyProp(itemId) : null;
        if (tr) return tr;
        return new Kit().box([0.5, 0.5, 0.5], [0, 0.25, 0], (ITEMS[itemId]?.color ?? '#888888') as Tone).build();
      }
    }
  }

  /** Mounted fish plaque or specimen jar for a Field Guide species. */
  private trophyProp(itemId: string): THREE.Object3D {
    const it = ITEMS[itemId]; const sid = it.trophyOf!; const g = new THREE.Group();
    const isFish = ITEMS[sid]?.category === 'fish' || isSea(sid);
    if (it.trophyKind === 'model') {
      // broader plinth with a brass plate, and a bigger species model: figurines must read at the game camera
      g.add(this.inst('trophy_plinth')); // baked octagonal plinth, top at y ~0.255
      if (isFish) { const f = fishMesh(sid); const sea = isSea(sid); f.scale.setScalar(sea ? 1.12 : Math.min(1.28, fishDisplayLength(sid, false) * 2.6)); f.position.set(0, sea ? 0.27 : 0.6, 0); f.rotation.set(0, 0.6, sea ? 0 : 0.18); f.userData.bob = 22; g.add(f); }
      else { const rig = P.bugRig(sid, (ITEMS[sid]?.color ?? '#aaaaaa') as Tone); const bb = new THREE.Box3().setFromObject(rig.group), span = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z, 0.05); rig.group.scale.setScalar(THREE.MathUtils.clamp(0.82 / span, 2.6, 4.8)); /* fill the plinth top (~0.8 wide) whatever the body form */ rig.group.position.set(0, 0.27, 0); rig.group.rotation.y = 0.6; rig.group.userData.bob = 23; g.add(rig.group); }
      return g;
    }
    if (it.trophyKind === 'jar') {
      g.add(this.inst('specimen_jar'));
      if (isFish) {
        const f = fishMesh(sid); f.scale.setScalar(Math.min(0.36, fishDisplayLength(sid, false) * 1.1)); f.position.set(0, 0.56, 0); f.rotation.z = 1.05; f.rotation.y = 0.5; f.userData.bob = 20; g.add(f);
      } else {
        const rig = P.bugRig(sid, (ITEMS[sid]?.color ?? '#aaaaaa') as Tone); rig.group.scale.setScalar(1.1); rig.group.position.set(0, 0.45, 0); rig.group.userData.bob = 21; g.add(rig.group);
      }
      return g;
    }
    g.add(new Kit().box([0.07, 0.92, 0.07], [-0.4, 0.46, 0], 'timberDark').box([0.07, 0.92, 0.07], [0.4, 0.46, 0], 'timberDark').box([1.0, 0.64, 0.08], [0, 0.78, 0], 'plank').box([1.06, 0.05, 0.12], [0, 1.12, 0.01], 'timberDark').box([1.06, 0.05, 0.12], [0, 0.44, 0.01], 'timberDark').box([0.3, 0.1, 0.05], [0, 0.35, 0.06], 'trim').build());
    const f = fishMesh(sid); f.scale.setScalar(Math.min(0.9, fishDisplayLength(sid, false) * 1.7)); f.position.set(0, 0.8, 0.1); f.rotation.set(0, 0, 0.35); g.add(f);
    return g;
  }

  private updateVeins(donations: number, t: number): void {
    const n = donations >= 2 ? Math.min(8, donations) : 0;
    this.veins.forEach((v, i) => {
      v.visible = i < n;
      if (!v.visible) return;
      const grow = 0.55 + Math.min(1, donations / 8) * 0.8;
      v.scale.set(1, grow, 1);
      v.traverse((o) => { if ((o as THREE.Mesh).isMesh) ((o as THREE.Mesh).material as THREE.MeshLambertMaterial).color.set(donations >= 5 ? '#a8532f' : '#cdbf9c'); });
      let k = 0;
      v.traverse((o) => { if (o.type === 'Group' && o !== v) o.rotation.z = Math.sin(t * 0.9 + i + k++ * 0.7) * 0.25; });
    });
    // eerie shift of the wing: the room's light pools go bilious as horrors accumulate (tanks handle their own glass and water)
    const k = this.museum.tint;
    for (const d of this.poolDecals) if (d.loc === 'reliquary') (d.mesh.material as THREE.MeshBasicMaterial).color.set('#d9c58a').lerp(new THREE.Color('#9fd05a'), k);
  }

  private updatePoolLights(loc: Loc, t: number, night: number, state: SaveState, d01: number, dl: DreadLook): void {
    // flicker the decals; hand the two nearest lantern/hearth sources to the pooled point lights
    for (const d of this.poolDecals) {
      d.mesh.visible = d.loc === loc;
      const m = d.mesh.material as THREE.MeshBasicMaterial;
      const fl = d.flick ?? 0.06;
      m.opacity = (0.16 + night * 0.38) * (0.9 + Math.sin(t * 9 + d.seed) * fl + Math.sin(t * 17 + d.seed * 2) * fl * 0.5 + Math.sin(t * 29 + d.seed * 3) * fl * 0.35);
    }
    const near = this.lightSources.filter((l) => l.loc === loc && (!l.room || roomUnlocked(state.manorTier, l.room)))
      .map((l) => ({ l, d: Math.hypot(l.x - state.playerX, l.z - state.playerY) }))
      .sort((a, b) => a.d - b.d).slice(0, 2);
    this.poolLights.forEach((pl, i) => {
      const s = near[i];
      if (!s || s.d > 11) { pl.intensity = 0; return; }
      pl.position.set(s.l.x, 1.5, s.l.z);
      pl.color.set(s.l.color ?? '#ffb866');
      // lantern pools stay crisp and warm at mid Dread, then shift to lantern-lit crimson at high Dread
      if (d01 > 0.01) pl.color.lerp(dc.setRGB(dl.lantern[0], dl.lantern[1], dl.lantern[2]), d01 * 0.7);
      const fl = s.l.flick ?? 0.08;
      pl.intensity = (4 + night * 14) * s.l.i * (0.9 + Math.sin(t * 10 + s.l.seed) * fl + Math.sin(t * 23 + s.l.seed * 2) * fl * 0.6);
    });
  }

  private updateMirror(rc: RenderContext, d01: number): void {
    const lag = rc.history[Math.max(0, rc.history.length - 28)];
    const off = lag ? THREE.MathUtils.clamp((lag.x - SANCTUM_MIRROR_POS.tx - 0.5) * 0.12, -0.25, 0.25) : 0;
    this.mirrorEyes.forEach((e, i) => {
      e.position.x = SANCTUM_MIRROR_POS.tx + 0.5 + (i ? 1 : -1) * 0.1 + off;
      e.scale.setScalar(0.5 + d01 * 1.2);
    });
  }

  private updatePickups(rc: RenderContext, loc: Loc, t: number, dt: number): void {
    if (loc !== 'peninsula') return;
    const seen = new Set<string>();
    for (const pk of rc.pickups) {
      seen.add(pk.uid);
      let v = this.pickups.get(pk.uid);
      if (!v) {
        const item = ITEMS[pk.itemId];
        let obj: THREE.Object3D, wings: THREE.Mesh[] = [];
        if (pk.kind === 'bug' && isSea(pk.itemId)) { const m = seaMesh(pk.itemId, item?.color ?? '#aaaaaa'); m.scale.setScalar(0.74); /* shore sea creatures: big enough to read at 390x844 / 480x320 */ const gg = new THREE.Group(); gg.add(m); obj = gg; wings = []; }
        else if (pk.kind === 'bug') { const rig = P.bugRig(pk.itemId, (item?.color ?? '#aaaaaa') as Tone); obj = rig.group; wings = rig.wings; }
        else obj = P.pickupMesh(pk.itemId, (item?.color ?? '#aaaaaa') as Tone);
        obj.scale.setScalar(pk.kind === 'bug' ? 1.8 : 1.6);
        const seaPk = pk.kind === 'bug' && isSea(pk.itemId);
        const shadow = makeBlobShadow(seaPk ? 0.34 : 0.25, 0.3);
        this.pickupGroup.add(obj, shadow);
        let ring: THREE.Mesh | undefined;
        if (pk.uid.startsWith('sea_') || pk.uid.startsWith('storm_')) {
          // wash-ups: a broken foam-lace splash on the wet sand so they read as "something for you" from the game camera
          const sc = seaPk ? 1.14 : 1;
          ring = new THREE.Mesh(washFoamGeo(pk.bobSeed), applyGcShader(new THREE.MeshBasicMaterial({ color: '#dff6ff', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide })));
          ring.rotation.x = -Math.PI / 2; ring.rotation.z = pk.bobSeed * 0.7; ring.scale.setScalar(sc); ring.renderOrder = 3;
          this.pickupGroup.add(ring);
        }
        v = { obj, wings, seed: pk.bobSeed, baseY: pk.kind === 'bug' ? (isCrawler(pk.itemId) ? 0.03 : 0.5) : 0.05, kind: pk.kind, shadow, ring };
        this.pickups.set(pk.uid, v);
      }
      const bob = Math.sin(t * 2 + v.seed);
      const gh = tileHeight(pk.tx, pk.ty);
      if (v.kind === 'bug') {
        const crawl = isCrawler(pk.itemId);
        // Visual Pass 2: fliers loop a lazy figure-eight over their tile (never leaving it, so the net's reach is unchanged)
        // and startle upward, flapping faster, when the player creeps close; crawlers just potter about
        const near = Math.max(0, 1 - Math.hypot(rc.state.playerX - (pk.tx + 0.5), rc.state.playerY - (pk.ty + 0.5)) / 1.8);
        v.startle = (v.startle ?? 0) + ((crawl ? 0 : near) - (v.startle ?? 0)) * Math.min(1, dt * 3);
        const lx = crawl ? Math.cos(t * 0.8 + v.seed) * 0.3 : Math.sin(t * 0.9 + v.seed) * 0.42;
        const lz = crawl ? Math.sin(t * 1.1 + v.seed) * 0.3 : Math.sin(t * 1.8 + v.seed * 2) * 0.24;
        const ox = v.obj.position.x, oz = v.obj.position.z;
        v.obj.position.set(pk.tx + 0.5 + lx, gh + v.baseY + bob * (crawl ? 0.006 : 0.12) + v.startle * 0.35, pk.ty + 0.5 + lz);
        v.obj.rotation.y = crawl ? t * 0.8 + v.seed : Math.atan2(v.obj.position.x - ox, v.obj.position.z - oz) || v.obj.rotation.y;
        v.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(t * (28 + v.startle! * 18) + v.seed) * 0.8; });
        v.shadow.position.set(v.obj.position.x, gh + 0.014, v.obj.position.z);
        if (v.ring) { const sc = isSea(pk.itemId) ? 1.14 : 1; v.ring.position.set(v.obj.position.x, gh + 0.04, v.obj.position.z); v.ring.rotation.z = v.seed * 0.7 + Math.sin(t * 0.55 + v.seed) * 0.16; v.ring.scale.setScalar(sc * (1 + 0.12 * Math.sin(t * 2.4 + v.seed))); (v.ring.material as THREE.MeshBasicMaterial).opacity = 0.34 + 0.24 * Math.sin(t * 2.4 + v.seed); }
      } else {
        v.obj.position.set(pk.tx + 0.5, gh + v.baseY + (pk.itemId === 'void_egg' ? 0.08 + bob * 0.04 : 0), pk.ty + 0.5);
        v.obj.rotation.y = t * 0.4 + v.seed;
        v.shadow.position.set(pk.tx + 0.5, gh + 0.014, pk.ty + 0.5);
        if (v.ring) { v.ring.position.set(pk.tx + 0.5, gh + 0.04, pk.ty + 0.5); v.ring.rotation.z = v.seed * 0.7 + Math.sin(t * 0.55 + v.seed) * 0.16; v.ring.scale.setScalar(1 + 0.12 * Math.sin(t * 2.4 + v.seed)); (v.ring.material as THREE.MeshBasicMaterial).opacity = 0.34 + 0.24 * Math.sin(t * 2.4 + v.seed); }
      }
    }
    for (const [uid, v] of this.pickups) if (!seen.has(uid)) { this.pickupGroup.remove(v.obj, v.shadow); if (v.ring) this.pickupGroup.remove(v.ring); this.pickups.delete(uid); }
  }

  private reliBuilding: THREE.Object3D | null = null;
  private reliBlob: THREE.Object3D | null = null;
  private postBlob: THREE.Object3D | null = null;
  private reliPost: THREE.Object3D[] = [];
  private atelierMesh: THREE.Object3D | null = null;
  private atelierBlob: THREE.Object3D | null = null;
  /** Pass 12: show the Reliquary as tent / field post / building and the Atelier plot as the save progresses. */
  private syncUnlocks(state: SaveState): void {
    const st = reliquaryStage(state);
    if (this.reliBuilding) this.reliBuilding.visible = st >= 2;
    if (this.reliBlob) this.reliBlob.visible = st >= 2;
    this.reliPost[0].visible = st === 0; this.reliPost[1].visible = st === 1;
    if (this.postBlob) this.postBlob.visible = st < 2;
    const at = atelierBuilt(state);
    if (this.atelierMesh) this.atelierMesh.visible = at;
    if (this.atelierBlob) this.atelierBlob.visible = at;
  }
  private npcHomeOf(id: string): Loc { return (NPCS.find((n) => n.id === id) ?? VISITOR_BY_ID[id]).homeLocation; }
  private noteT = new Map<string, number>();
  /** Faces are a painted atlas: blink by swapping the expression (slower, one eye lagging is gone with the lids; Dread lengthens the blink). */
  private faceExpr(a: Actor, t: number, dread01: number, mood: Expr): void {
    const b = a.blink ?? (a.blink = { next: t + 1 + (a.seed % 3), start: -9, dur: 0.16, lag: 0 });
    if (t >= b.next && t - b.start > b.dur + 0.1) {
      b.start = t; b.dur = 0.13 + dread01 * 0.4;
      b.next = t + 2.2 + Math.random() * 3.5 + (dread01 > 0.5 ? Math.random() * 3 : 0);
    }
    const cc = charCam();
    // close-ups hold a steady face (no random blink in a gate screenshot) unless `blink` is asked for
    const e: Expr = cc && !cc.blink ? cc.expr ?? mood : t - b.start < b.dur ? 'blink' : mood;
    for (const o of [a.body, a.twin]) { const h = o?.getObjectByName('head'); if (h) setExpr(h, e); }
  }
  /** Wander offset around an NPC's spot. Returns the effective spot (base + offset). */
  /** Visual Pass 2: the little tool a villager carries for their outing (broom, watering can, taper), plus small sparks. */
  private heldProps(a: Actor, kind: string, t: number, dt: number, d01: number): void {
    const need = kind === 'sweep' ? 'broom' : kind === 'water' ? 'can' : kind === 'lamp' || kind === 'chant' || kind === 'kneel' ? 'taper' : '';
    if (need && !a.held?.[need]) {
      a.held ??= {};
      const g = heldProp(need); g.visible = false; if (a.limbs) toLimb(a.limbs, 'armP', g); else a.body.add(g); a.held[need] = g;
    }
    for (const [k, g] of Object.entries(a.held ?? {})) g.visible = k === need;
    if (need === 'broom') { const g = a.held!.broom; g.rotation.z = Math.sin(t * 3.2 + a.seed) * 0.35; }
    if (need === 'can') { const g = a.held!.can; g.rotation.x = 0.35 + 0.25 * Math.max(0, Math.sin(t * 1.3 + a.seed)); }
    // occasional sparks: water drops from the can, ember flecks from the taper (crimson with Dread), petals at the flowers
    a.fxT = (a.fxT ?? 0) - dt;
    if (a.fxT > 0) return;
    a.fxT = 0.7 + (a.seed % 0.6);
    const fw = this.tmpV.set(Math.cos(a.heading), 0, Math.sin(a.heading));
    if (kind === 'water') this.travFx.burst('splash', a.x + fw.x * 0.55, 0.3 + groundHeight(a.x, a.z), a.z + fw.z * 0.55, 3, 0.35);
    else if (kind === 'sniff') this.travFx.burst('leaf', a.x + fw.x * 0.45, 0.35 + groundHeight(a.x, a.z), a.z + fw.z * 0.45, 2, 0.3);
    else if (kind === 'sweep') this.travFx.burst('dust', a.x + fw.x * 0.4, 0.08 + groundHeight(a.x, a.z), a.z + fw.z * 0.4, 3, 0.3);
    else if (kind === 'lamp' || kind === 'kneel' || kind === 'chant') { if (d01 > 0.3 || kind !== 'kneel') this.travFx.burst('spark', a.x + fw.x * 0.5, 1.0 + groundHeight(a.x, a.z), a.z + fw.z * 0.5, 2, 0.25); }
  }

  private roamTarget(a: Actor, id: string, base: { x: number; z: number; kind: string; face: number }, vis: unknown, rc: RenderContext, dt: number, t: number): { x: number; z: number; kind: string; face: number } {
    const w = a.roam ?? (a.roam = { ox: 0, oz: 0, gx: 0, gz: 0, wait: 1 + (a.seed % 3), on: false });
    const still = !!vis || a.wisp || base.kind !== 'idle' || id === 'mordecai' || (id === 'gideon' && performanceOn(rc.state.minuteOfDay));
    const pdx = rc.state.playerX - (base.x + w.ox), pdz = rc.state.playerY - (base.z + w.oz);
    const pd = Math.hypot(pdx, pdz);
    if (still || pd < 2.6 || (rc.fishing.active && pd < 7.5)) { // stop and face the player when approached or talking
      w.on = false; w.gx = w.ox; w.gz = w.oz; if (still) { w.ox *= 0.9; w.oz *= 0.9; }
      return { ...base, x: base.x + w.ox, z: base.z + w.oz };
    }
    if (!w.on) {
      w.wait -= dt;
      if (w.wait <= 0) {
        for (let k = 0; k < 6; k++) {
          const ang = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 1.1;
          const gx = Math.cos(ang) * r, gz = Math.sin(ang) * r;
          const tx = base.x + gx, tz = base.z + gz;
          if (!this.roamOk(tx, tz, a, rc)) continue;
          w.gx = gx; w.gz = gz; w.on = true; break;
        }
        w.wait = 2 + Math.random() * 4;
      }
    } else {
      const dx = w.gx - w.ox, dz = w.gz - w.oz, d = Math.hypot(dx, dz);
      const step = 0.55 * dt;
      if (d <= step) { w.ox = w.gx; w.oz = w.gz; w.on = false; w.wait = 2.5 + Math.random() * 4; }
      else {
        const nx = w.ox + (dx / d) * step, nz = w.oz + (dz / d) * step;
        if (this.roamOk(base.x + nx, base.z + nz, a, rc)) { w.ox = nx; w.oz = nz; } else { w.on = false; w.wait = 1; }
      }
    }
    void t;
    return { ...base, x: base.x + w.ox, z: base.z + w.oz, kind: w.on ? 'walk' : base.kind };
  }
  private roamOk(x: number, z: number, a: Actor, rc: RenderContext): boolean {
    const tx = Math.floor(x), ty = Math.floor(z);
    if (!isTileWalkable(rc.state, 'peninsula', tx, ty)) return false;
    if (Math.hypot(rc.state.playerX - x, rc.state.playerY - z) < 1.4) return false;
    for (const o of this.npcActors.values()) if (o !== a && o.group.visible && Math.hypot(o.x - x, o.z - z) < 0.9) return false;
    for (const p of rc.state.placedProps ?? []) if (Math.abs(p.tx + 0.5 - x) < 0.7 && Math.abs(p.ty + 0.5 - z) < 0.7) return false;
    return true;
  }
  private updateNpcs(rc: RenderContext, loc: Loc, dt: number, t: number): void {
    const { state } = rc;
    const here = new Set(visitorsPresent(state, state.minuteOfDay).map((v) => v.id));
    const wxKind = loc === 'peninsula' ? weatherAt(state.day, state.minuteOfDay, getSeason(state), state.dread).kind : 'clear';
    const tideNow = loc === 'peninsula' ? tideInfo(state.day, state.minuteOfDay).level : 'rising';
    const wxHunch = loc === 'peninsula' && wxKind !== 'clear';
    for (const def of [...NPCS, ...VISITORS]) {
      const a = this.npcActors.get(def.id)!;
      const vis = VISITOR_BY_ID[def.id];
      const react = vis ? visitorReaction(def.id, wxKind, tideNow) : null;
      const home = npcHome(state, def);
      const cc = charCam();
      const staged = !!cc && cc.target === def.id;          // debug close-up: stand this character beside the player
      // in an NPC close-up only that NPC is drawn, so nobody wanders between the lens and them
      const show = staged || (!(cc && cc.target !== 'player') && (vis ? here.has(def.id) : npcUnlocked(state, def.id)) && home === loc);
      a.group.visible = show; a.shadow.visible = show;
      if (!show) continue;
      const root = staged ? loc : home;
      if ((a.root ?? this.npcHomeOf(def.id)) !== root) { this.roots[root].add(a.group); this.roots[root].add(a.shadow); a.root = root; }
      const rt = state.npcs[def.id];
      const ht = vis ? null : homeTile(state, def.id);
      const base = vis ? { x: visitorSpotFor(vis, state).x, z: visitorSpotFor(vis, state).z, kind: 'idle' as const, face: 1.57 }
        : def.id === 'mordecai' && home === 'peninsula' ? { x: TENT_SPOT.x, z: TENT_SPOT.z, kind: 'idle' as const, face: -1.57 }
        : (home === 'peninsula' ? villagerOuting(state, def.id, ht ? ht.tx : rt ? rt.tx : def.tx, ht ? ht.ty : rt ? rt.ty : def.ty) : null)
          ?? spotOf(def.id, ht ? ht.tx : rt ? rt.tx : def.tx, ht ? ht.ty : rt ? rt.ty : def.ty, state.minuteOfDay);
      if (vis && !a.group.userData.placed) { a.x = base.x; a.z = base.z; a.group.userData.placed = true; }
      if (staged) { a.x = state.playerX + (cc!.ox ?? 1.8); a.z = state.playerY + (cc!.oz ?? 0); }
      // gentle roaming: idle villagers amble between nearby walkable waypoints and pause
      const sp = staged ? { x: a.x, z: a.z, kind: cc!.pose ?? 'idle', face: Math.PI / 2 } : this.roamTarget(a, def.id, base, vis, rc, dt, t);
      let dx = sp.x - a.x, dz = sp.z - a.z;
      let moving: boolean;
      if (staged) { moving = !!cc!.walk; }
      else if (Math.hypot(dx, dz) > 1.25 && home === 'peninsula' && !a.wisp) {
        // Visual Pass 2: a real walk to an outing spot, along a BFS route at strolling pace (never across water or cliffs)
        const key = `${Math.floor(sp.x)},${Math.floor(sp.z)}`;
        if (a.pathKey !== key) { a.pathKey = key; a.path = walkRoute(state, a.x, a.z, sp.x, sp.z) ?? []; }
        let wp: [number, number] = a.path && a.path.length ? a.path[0] : [sp.x, sp.z];
        if (Math.hypot(wp[0] - a.x, wp[1] - a.z) < 0.18 && a.path && a.path.length) { a.path.shift(); wp = a.path.length ? a.path[0] : [sp.x, sp.z]; }
        const wx = wp[0] - a.x, wz = wp[1] - a.z, wd = Math.hypot(wx, wz) || 1, step = Math.min(wd, dt * 1.55);
        a.x += (wx / wd) * step; a.z += (wz / wd) * step;
        dx = wx; dz = wz; moving = true;
      } else {
        a.pathKey = undefined;
        moving = Math.hypot(dx, dz) > 0.02;
        const k = Math.min(1 - Math.exp(-dt * 4), (dt * 1.6) / Math.max(1e-3, Math.hypot(dx, dz)));   // eased, but never faster than a walk
        a.x += dx * k; a.z += dz * k;
      }
      const gy = root === 'peninsula' ? groundHeight(a.x, a.z) : 0;
      a.group.position.set(a.x, gy, a.z);
      a.shadow.position.set(a.x, gy + 0.014, a.z);
      const pdx = state.playerX - a.x, pdz = state.playerY - a.z;
      const near = Math.hypot(pdx, pdz);
      // awareness: glance at you as you come close (with a small nod), watch you fish, and shy away when Dread is high
      const dread01 = state.dread / 100;
      const watching = rc.fishing.active && near < 7.5;
      const toward = Math.atan2(pdz, pdx);
      const averting = dread01 > 0.65 && near < 3.4 && !a.wisp;
      const busy = !moving && OUTING_KINDS.has(sp.kind);
      let want = (busy ? near < 2.1 : near < 4.5) || watching ? toward : moving ? Math.atan2(dz, dx) : sp.face;
      if (averting) want = toward + Math.PI * 0.72;
      const inGlance = near < 3.2 && !averting;
      if (inGlance && !a.glanced) { a.glanced = true; a.nod = 0.7; }
      else if (near > 4.4) a.glanced = false;
      a.nod = Math.max(0, (a.nod ?? 0) - dt);
      a.heading = staged ? (cc!.face ?? Math.PI / 2) : lerpAngle(a.heading, want, 1 - Math.exp(-dt * (averting ? 2.2 : 5)));
      a.body.rotation.y = faceY(a.heading);
      // idle hobbies: each reads from silhouette alone (sit, bow, sway, lean, pace)
      let y = moving ? Math.abs(Math.sin(t * 9 + a.seed)) * 0.06 : Math.sin(t * 1.6 + a.seed) * 0.01;
      let rx = 0, rz = Math.sin(t * 0.9 + a.seed) * 0.02, sy = 1;
      if (!moving) switch (sp.kind) {
        case 'rest': y = -0.17 + Math.sin(t * 1.2 + a.seed) * 0.008; sy = 0.92; rx = 0.08; break;
        case 'tend': rx = 0.42 + Math.sin(t * 1.5 + a.seed) * 0.07; break;
        case 'hum': rz = Math.sin(t * 2.4 + a.seed) * 0.13; y += Math.abs(Math.sin(t * 2.4 + a.seed)) * 0.015; break;
        case 'gaze': rx = -0.05; rz = Math.sin(t * 0.6 + a.seed) * 0.04; break;
        case 'study': rx = 0.2 + Math.sin(t * 0.8 + a.seed) * 0.03; break;
        // Visual Pass 2 outings
        case 'sit': y = -0.2 + Math.sin(t * 1.1 + a.seed) * 0.006; sy = 0.9; rx = -0.06; rz = Math.sin(t * 0.7 + a.seed) * 0.05; break;
        case 'sniff': { const s1 = Math.max(0, Math.sin(t * 1.9 + a.seed)); y = -0.1; rx = 0.42 + s1 * s1 * 0.14; rz = Math.sin(t * 0.5 + a.seed) * 0.08; break; }
        case 'water': rx = 0.24; rz = -0.1 - 0.08 * Math.max(0, Math.sin(t * 1.3 + a.seed)); break;
        case 'bark': rx = 0.14 + 0.1 * Math.max(0, Math.sin(t * 5 + a.seed)) ** 8; rz = Math.sin(t * 0.45 + a.seed) * 0.1; break;
        case 'pool': y = -0.14 + Math.sin(t * 1.4 + a.seed) * 0.01; sy = 0.92; rx = 0.55 + Math.sin(t * 0.6 + a.seed) * 0.05; break;
        case 'sweep': rz = Math.sin(t * 3.2 + a.seed) * 0.16; rx = 0.12; y += Math.abs(Math.sin(t * 3.2 + a.seed)) * 0.012; break;
        case 'kneel': y = -0.2; sy = 0.9; rx = 0.25 + 0.38 * (0.5 + 0.5 * Math.sin(t * 0.9 + a.seed)); break;
        case 'lamp': rx = -0.16 + Math.sin(t * 1.1 + a.seed) * 0.03; y += 0.02 + Math.max(0, Math.sin(t * 0.8 + a.seed)) * 0.04; break;
        case 'chant': rz = Math.sin(t * 1.2 + a.seed) * 0.12; rx = 0.08 + Math.sin(t * 2.4 + a.seed) * 0.03; y += Math.abs(Math.sin(t * 1.2 + a.seed)) * 0.01; break;
        default: break;
      }
      this.heldProps(a, moving ? 'walk' : sp.kind, t, dt, state.dread / 100);
      a.act = moving ? 'walk' : sp.kind;
      if (a.wisp) { y = 0.35 + Math.sin(t * 1.3 + a.seed) * 0.14; rx = 0; rz = Math.sin(t * 0.8) * 0.06; }
      if (def.id === 'gideon' && performanceOn(state.minuteOfDay) && !moving) { rz = Math.sin(t * 3.2 + a.seed) * 0.16; y += Math.abs(Math.sin(t * 3.2)) * 0.03; }
      // blinking: quick and together at low Dread; slower, with one eye lagging, as Dread rises
      this.faceExpr(a, t, dread01, moodFor({ dread01, averting, happy: (a.nod ?? 0) > 0.05 || sp.kind === 'hum' || sp.kind === 'chant' }));
      // awareness body language
      if (a.nod && a.nod > 0) rx += Math.sin((a.nod / 0.7) * Math.PI) * 0.16;
      if (watching && !moving) { rx += 0.06 + Math.sin(t * 0.7 + a.seed) * 0.02; }
      if (averting) rz += Math.sin(t * 14 + a.seed) * 0.03 * dread01;
      if (wxHunch && !moving && sp.kind === 'idle') rx += 0.07;
      if (react?.stance === 'hunkered') { rx += 0.11; sy *= 0.97; }
      else if (react?.stance === 'brisk') rx += 0.04;
      // breathing: a slow chest swell, a little stronger while paused
      const br = Math.sin(t * 1.7 + a.seed);
      a.body.position.y = y; a.body.rotation.x = rx; a.body.rotation.z = rz; a.body.scale.set(1.1 * (1 + br * 0.006), 1.1 * sy * (1 + br * 0.014), 1.1 * (1 + br * 0.006));
      if (a.limbs) {
        const lp = limbPose(moving ? 'walk' : (def.id === 'gideon' && performanceOn(state.minuteOfDay)) ? 'perform' : sp.kind, t, a.seed, { nod: a.nod ?? 0, averting, watching, dread01 });
        pose(a.limbs, lp, 1 - Math.exp(-dt * 10));
        if (a.twinLimbs) pose(a.twinLimbs, limbPose(moving ? 'walk' : 'idle', t + 0.4, a.seed + 2, { nod: a.nod ?? 0, averting, watching, dread01 }), 1 - Math.exp(-dt * 10));
      }
      if (a.twin) {
        const pdz2 = Math.sin(t * 1.9 + 1.2 + a.seed);
        a.twin.rotation.y = faceY(a.heading) + Math.sin(t * 0.7) * 0.1;
        a.twin.position.y = moving ? y : Math.abs(pdz2) * 0.015;
        a.twin.rotation.z = Math.sin(t * 1.5 + a.seed + 1) * 0.04;
      }
      if (sp.kind === 'hum' && !moving && near < 9) {
        const nt = (this.noteT.get(def.id) ?? 0) - dt;
        if (nt <= 0) { this.travFx.burst('spark', a.x, 1.85, a.z, 1, 0.22); this.noteT.set(def.id, 1.0 + (a.seed % 1)); } else this.noteT.set(def.id, nt);
      }
    }
  }

  /** Pass 6: worn garments, rug animation, Sanctum finishes and Soul-Motes. */
  private updateRoster(rc: RenderContext, loc: Loc, t: number): void {
    const { state } = rc;
    const wsig = `${state.roster.worn.cloak}|${state.roster.worn.hat}|${state.roster.worn.top}|${state.roster.worn.accessory}`;
    if (wsig !== this.wearSig) {
      this.wearSig = wsig;
      this.wearCloak.clear(); this.wearHat.clear(); this.wearTop.clear(); this.wearAcc.clear();
      const tp = ITEMS[state.roster.worn.top]?.wear, ac = ITEMS[state.roster.worn.accessory]?.wear;
      if (tp) this.wearTop.add(buildTop(tp as WearDef));
      if (ac) this.wearAcc.add(buildAccessory(ac as WearDef));
      const c = ITEMS[state.roster.worn.cloak]?.wear, h = ITEMS[state.roster.worn.hat]?.wear;
      if (c) this.wearCloak.add(buildCloak(c as WearDef));
      if (h) this.wearHat.add(buildHat(h as WearDef));
      // garment sleeves ride the arm pivots (like villager dress sleeves); drop the previous outfit's first
      for (const sl of this.wearSleeves) sl.removeFromParent();
      this.wearSleeves = [];
      for (const g of [this.wearTop, this.wearCloak]) for (const side of ['N', 'P'] as const) {
        const sl = g.getObjectByName(`sleeve${side}`);
        if (sl) { sl.removeFromParent(); toLimb(this.playerLimbs, side === 'N' ? 'armN' : 'armP', sl); this.wearSleeves.push(sl); }
      }
      asActor(this.player.body);
      this.defCloak.visible = !c; this.defHat.visible = !h && this.passportHair === 'cap';
    }
    for (const r of this.rugs) {
      const wp = r.getWorldPosition(this.tmpV);
      animateRug(r, t, state.playerX, state.playerY, wp.x, wp.z);
    }
    for (const [id, fx] of this.sanctumFx) {
      fx.apply(finishOf(state, id));
      fx.update(t, state.playerX, state.playerY, loc === 'sanctum' && roomUnlocked(state.manorTier, id));
    }
    this.motes.update(state, t, loc === 'peninsula');
  }

  private projBuilt = new Set<string>();
  /** Permanent structures funded at the Village Ledger. */
  private syncProjects(state: SaveState): void {
    const pen = this.roots.peninsula;
    if (projectDone(state, 'causeway_lamps') && !this.projBuilt.has('lamps')) {
      this.projBuilt.add('lamps');
      for (const [tx, ty] of CAUSEWAY_LAMP_TILES) {
        const post = P.lanternPost();
        this.place(post, tx + 0.5, ty + 0.5, tileHeight(tx, ty), (tx * 5) % 6, 1.15);
        pen.add(post);
        this.blob(pen, tx + 0.5, ty + 0.5, 0.4, tileHeight(tx, ty), 0.35);
        this.poolDecal(pen, 'peninsula', tx + 0.5, ty + 0.5, 1.9, '#ffb25a');
      }
    }
    if (projectDone(state, 'tidewatch_obelisk') && !this.projBuilt.has('obelisk')) {
      this.projBuilt.add('obelisk');
      const ob = P.obelisk();
      this.place(ob, OBELISK_TILE[0] + 0.5, OBELISK_TILE[1] + 0.5, 0, 0, 1.25);
      pen.add(ob);
      this.blob(pen, OBELISK_TILE[0] + 0.5, OBELISK_TILE[1] + 0.5, 0.7, 0, 0.4);
      this.fx.addTendrils(ob, [0, 0.05, 0], 3, 0.4, 0.9, 52);
      this.fx.addEye(ob, [0, 1.0, 0.18], 0.12, 44);
    }
    this.decor.setGrottoOpen(projectDone(state, 'abyssal_seal'));
  }

  private updateLurkers(rc: RenderContext, dt: number, t: number): void {
    const seen = new Set<string>();
    for (const lk of rc.lurkers) {
      seen.add(lk.id);
      let g = this.lurkers.get(lk.id);
      if (!g) { g = P.lurker(lk.eyeCount); this.lurkerGroup.add(g); this.lurkers.set(lk.id, g); }
      g.position.set(lk.x, 0, lk.y);
      g.scale.setScalar(lk.scale);
      g.rotation.y = faceY(Math.atan2(rc.state.playerY - lk.y, rc.state.playerX - lk.x));
      g.rotation.z = Math.sin(t * 0.8 + lk.scale * 5) * 0.03;
      (g.userData.bodyMat as THREE.MeshBasicMaterial).opacity = lk.alpha;
      (g.userData.eyeMat as THREE.MeshBasicMaterial).opacity = Math.min(1, lk.alpha * 1.4);
    }
    for (const [id, g] of this.lurkers) if (!seen.has(id)) { this.lurkerGroup.remove(g); (g.userData.bodyMat as THREE.Material).dispose(); (g.userData.eyeMat as THREE.Material).dispose(); this.lurkers.delete(id); }
    void dt;
  }

  private updateFishing(rc: RenderContext, dt: number, t: number): void {
    const f = rc.fishing;
    const on = rc.state.location === 'peninsula' || rc.state.location === 'grotto';
    this.fishFx.levelAt = rc.state.location === 'peninsula' ? waterLevelAt : () => 0;
    this.fishFx.handle(rc.fishEvents);
    this.toolRod.updateWorldMatrix(true, false);
    const tip = this.tmpV.set(0, 0.65, 0).applyMatrix4(this.toolRod.matrixWorld).clone();
    this.fishFx.update(dt, t, rc.fishSim, f, tip, { x: rc.state.playerX, z: rc.state.playerY }, on);
    // the player hops and beams while holding the catch up
    if (on && f.active && f.phase === 'result') this.player.body.position.y += Math.abs(Math.sin(t * 7)) * 0.06;
  }

  private ghostArrowMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#efe4c4', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  private ghostArrowOutMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#2a241a', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  private ghostTileMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#7be07b', transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));

  /** Placement ghost: tinted prop + tile highlight + a facing arrow on the ground in front of it (green/bone = valid, rust = blocked). */
  /**
   * Pass 22: tactile beats on the player body. Tool swings get anticipation (a small crouch and lean back), contact (a forward
   * squash with a few chips/dust) and a damped settle; vault and ladder get a take-off crouch and a landing rebound. All of it is a
   * few percent of squash and a few hundredths of a radian of lean, applied to the body only: the camera never moves.
   */
  private actionJuice(rc: RenderContext, p: Actor, t: number, dt: number, loc: Loc): void {
    let sy = 1, lean = 0;
    // --- tool swing beat (rising edge of the swing timer starts a 0.55s beat)
    const timer = rc.netSwingTimer;
    if (timer > 0 && this.beatPrevTimer <= 0) { this.beatT = t; this.beatContact = false; }
    this.beatPrevTimer = timer;
    const age = t - this.beatT;
    if (age >= 0 && age < 0.6) {
      if (age < 0.1) { const a = age / 0.1; sy -= 0.05 * a; lean += 0.07 * a; }                // anticipation: crouch + lean back
      else if (age < 0.2) { const a = (age - 0.1) / 0.1; sy -= 0.05 * (1 - a) + 0.03 * a; lean += 0.07 - 0.2 * a; } // strike forward: contact squash
      else { const a = age - 0.2, k = Math.exp(-a * 8) * Math.cos(a * 22); sy -= 0.03 * k; lean += -0.13 * k; } // damped settle
      if (!this.beatContact && age >= 0.14 && rc.state.activeTool !== 'rod') {
        this.beatContact = true;
        const tool = rc.state.activeTool, h = p.heading;
        const fx = rc.state.playerX + Math.cos(h) * 0.62, fz = rc.state.playerY + Math.sin(h) * 0.62;
        const gy = (loc === 'peninsula' ? groundHeight(fx, fz) : 0) + 0.08;
        this.travFx.burst(tool === 'axe' ? 'chip' : tool === 'shovel' ? 'dirt' : 'dust', fx, gy, fz, 3, 0.3);
      }
    }
    // --- traversal: take-off crouch, then a landing rebound after the arc ends
    const tv = rc.traverse;
    if (tv) {
      const c = tv.p < 0.12 ? tv.p / 0.12 : Math.max(0, (0.2 - tv.p) / 0.08);
      if (tv.kind === 'vault') { sy -= 0.1 * c; lean += 0.05 * c; }
      else sy -= 0.04 * c;
    }
    const kind = tv ? tv.kind : null;
    if (!kind && this.tvPrevKind) { this.landT = t; this.landAmp = this.tvPrevKind === 'vault' ? 0.12 : 0.05; }
    this.tvPrevKind = kind;
    const la = t - this.landT;
    if (la >= 0 && la < 0.55) { const k = Math.exp(-la * 8) * Math.cos(la * 24); sy -= this.landAmp * k; lean -= this.landAmp * 0.4 * k; }
    if (sy === 1 && lean === 0) return;
    sy = THREE.MathUtils.clamp(sy, 0.86, 1.06);
    p.body.scale.y *= sy;
    const xz = 1 + (1 - sy) * 0.55; // volume-ish: squash widens, stretch narrows
    p.body.scale.x *= xz; p.body.scale.z *= xz;
    p.body.rotation.x += lean;
    p.shadow.scale.multiplyScalar(1 + (1 - sy) * 0.8);
    void dt;
  }

  /** Pass 22: newly placed props drop in with a contact squash and dust; rotated props ease to the new facing with a small kick. */
  private animatePlaced(t: number): void {
    for (const g of this.placedGroup.children) {
      const u = g.userData as { popT?: number; popKind?: string; yaw?: number; from?: number; burst?: boolean; baseY?: number };
      if (u.popT === undefined) continue;
      const age = t - u.popT;
      const base = u.baseY ?? 0;
      if (age > 0.7) { g.scale.set(1, 1, 1); g.position.y = base; if (u.yaw !== undefined) g.rotation.y = u.yaw; u.popT = undefined; continue; }
      if (u.popKind === 'place') {
        const drop = Math.max(0, 1 - age / 0.1);
        g.position.y = base + 0.22 * drop * drop;
        if (age >= 0.1) {
          const a = age - 0.1, k = Math.exp(-a * 8) * Math.cos(a * 26);
          g.scale.set(1 + 0.09 * k, 1 - 0.16 * k, 1 + 0.09 * k);
          if (!u.burst) { u.burst = true; this.travFx.burst('dust', g.position.x, base + 0.06, g.position.z, 5, 0.45); }
        } else g.scale.set(1 - 0.03 * drop, 1 + 0.06 * drop, 1 - 0.03 * drop);
      } else if (u.popKind === 'rotate' && u.yaw !== undefined && u.from !== undefined) {
        let d = u.from - u.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        g.rotation.y = u.yaw + d * Math.exp(-age * 15) * Math.cos(age * 12);
        const k = Math.exp(-age * 9) * Math.cos(age * 24);
        g.scale.set(1 + 0.04 * k, 1 - 0.07 * k, 1 + 0.04 * k);
        if (!u.burst && age > 0.12) { u.burst = true; this.travFx.burst('dust', g.position.x, base + 0.05, g.position.z, 2, 0.25); }
      }
    }
  }

  private updateGhost(rc: RenderContext): void {
    const pv = rc.placementPreview;
    if (!pv) { if (this.ghost) this.ghost.obj.visible = false; this.ghostPrevRot = -1; return; }
    if (!this.ghost || this.ghost.id !== pv.itemId) {
      if (this.ghost) this.scene.remove(this.ghost.obj);
      const gsp = treeSpeciesOf(pv.itemId);
      const obj = (gsp ? buildTree(gsp, 'ripe') : this.propFor(pv.itemId)).clone(true);
      obj.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = this.ghostMat; });
      const wrap = new THREE.Group();
      const body = new THREE.Group(); body.name = 'ghostBody'; body.add(obj);
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.96, 2, 2), this.ghostTileMat);
      tile.rotation.x = -Math.PI / 2; tile.position.y = 0.035; tile.renderOrder = 3;
      const sh = new THREE.Shape(); sh.moveTo(-0.16, 0); sh.lineTo(-0.16, 0.2); sh.lineTo(-0.3, 0.2); sh.lineTo(0, 0.46); sh.lineTo(0.3, 0.2); sh.lineTo(0.16, 0.2); sh.lineTo(0.16, 0); sh.closePath();
      const arrow = new THREE.Mesh(new THREE.ShapeGeometry(sh), this.ghostArrowMat);
      arrow.rotation.x = -Math.PI / 2; arrow.rotation.z = Math.PI; arrow.position.set(0, 0.04, 0.52); arrow.scale.setScalar(1.0); arrow.renderOrder = 4;   // points to the prop's front (+Z)
      const outline = new THREE.Mesh(arrow.geometry, this.ghostArrowOutMat);
      outline.rotation.copy(arrow.rotation); outline.position.set(0, 0.038, 0.46); outline.scale.setScalar(1.3); outline.renderOrder = 3;
      wrap.add(body, tile, outline, arrow);
      this.scene.add(wrap);
      this.ghost = { id: pv.itemId, obj: wrap };
    }
    const g = this.ghost.obj;
    g.visible = pv.tx >= 0;
    g.position.set(pv.tx + 0.5, rc.state.location === 'peninsula' ? tileHeight(pv.tx, pv.ty) : 0, pv.ty + 0.5);
    // rotation eases to the new facing and kicks a little squash when it snaps to a quarter turn
    const wantYaw = -pv.rotation * (Math.PI / 2);
    if (this.ghostPrevRot !== pv.rotation) { if (this.ghostPrevRot >= 0) this.ghostKick = 1; else this.ghostYaw = wantYaw; this.ghostPrevRot = pv.rotation; }
    const gdt = Math.min(0.05, Math.max(0.001, rc.timeSec - (this.ghostT || rc.timeSec))); this.ghostT = rc.timeSec;
    let dy = wantYaw - this.ghostYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.ghostYaw += dy * (1 - Math.exp(-gdt * 22));
    this.ghostKick = Math.max(0, this.ghostKick - gdt * 4.5);
    g.rotation.y = this.ghostYaw;
    const kk = this.ghostKick * this.ghostKick;
    g.scale.set(1 + 0.05 * kk, 1 - 0.07 * kk, 1 + 0.05 * kk);
    const pulse = 0.5 + 0.5 * Math.sin(rc.timeSec * 6);
    const ok = pv.valid;
    this.ghostMat.color.set(ok ? '#d4f5b0' : '#d0583c');
    this.ghostMat.opacity = 0.72 + pulse * 0.14;
    this.ghostTileMat.color.set(ok ? '#7be07b' : '#e0503a');
    this.ghostTileMat.opacity = 0.42 + pulse * 0.16;
    this.ghostArrowMat.color.set(ok ? '#efe4c4' : '#f0a090');
    const body = g.getObjectByName('ghostBody');
    if (body) body.position.y = 0.04 + pulse * 0.03;
  }

  private readonly touchUi = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  /** Pass 13: a clean world. No standing nameplates: one small cue appears for the single nearest thing you can act on, and idle barks float as plain speech. */
  private updateLabels(rc: RenderContext, loc: Loc): void {
    const { state } = rc;
    this.labels.begin();
    const pv = new THREE.Vector3();
    const hereNow = new Set(visitorsPresent(state, state.minuteOfDay).map((v) => v.id));
    const key = this.touchUi ? 'ACT' : 'E';
    let best: { id: string; verb: string; sub: string; x: number; y: number; z: number; score: number } | null = null;
    const consider = (id: string, verb: string, sub: string, x: number, y: number, z: number, d: number, r: number): void => {
      if (d > r) return;
      if (loc === 'peninsula') y += groundHeight(x, z);
      const score = d / r;
      if (!best || score < best.score) best = { id, verb, sub, x, y, z, score };
    };
    for (const def of [...NPCS, ...VISITORS]) {
      if (npcHome(state, def) !== loc) continue;
      const vis = VISITOR_BY_ID[def.id];
      if (vis ? !hereNow.has(def.id) : !npcUnlocked(state, def.id)) continue;
      const a = this.npcActors.get(def.id)!;
      const d = Math.hypot(state.playerX - a.x, state.playerY - a.z);
      const bark = rc.barks?.[def.id];
      if (bark && d <= 6.5) {
        const s = this.screenOf(pv.set(a.x, vis?.stall ? 3.0 : 1.95, a.z));
        if (s.ok) this.labels.show(`bark-${def.id}`, `<em class="bark">“${bark}”</em>`, 'speech', s.x, s.y);
      }
      consider(`npc-${def.id}`, 'Talk', def.name, a.x, vis?.stall ? 3.0 : 1.95, a.z, d, 2.0);
    }
    const spots: Array<{ key: string; text: string; x: number; z: number; r: number; y: number; show: boolean; hint?: string }> = [
      { key: 'door-sanctum', text: 'Sanctum', x: SANCTUM_DOOR.tx + 0.5, z: SANCTUM_DOOR.ty + 0.2, r: 2.4, y: 1.4, show: loc === 'peninsula' },
      { key: 'door-reliquary', text: 'The Reliquary', x: RELIQUARY_DOOR.tx + 0.5, z: RELIQUARY_DOOR.ty + 0.2, r: 2.4, y: 1.4, show: loc === 'peninsula' && reliquaryStage(state) >= 2 },
      { key: 'pole-rack', text: 'Vaulting Pole', x: LAYOUT.poleRack.tx + 0.5, z: LAYOUT.poleRack.ty + 0.5, r: 1.8, y: 1.3, show: loc === 'peninsula' && !((state.inventory.vaulting_pole ?? 0) > 0) },
      { key: 'workbench', text: 'Workbench', x: WORKBENCH_POS.tx + 0.5, z: WORKBENCH_POS.ty + 0.5, r: 2.2, y: 1.3, show: loc === 'peninsula' },
      { key: 'exit', text: 'Exit', x: INTERIOR_EXIT_POS.tx + 0.5, z: INTERIOR_EXIT_POS.ty + 0.5, r: 2.2, y: 0.9, show: loc === 'sanctum' || loc === 'reliquary' },
      { key: 'g-exit', text: 'Back to the Surface', x: GROTTO_EXIT.tx + 0.5, z: GROTTO_EXIT.ty + 0.6, r: 3.0, y: 1.2, show: loc === 'grotto' },
      { key: 'g-altar', text: 'The Sunken Colossus', x: GROTTO_ALTAR.tx + 0.5, z: GROTTO_ALTAR.ty + 1.2, r: ALTAR_READ_R, y: 1.4, show: loc === 'grotto' },
      ...EXHIBITS.map((ex) => ({ key: `ex-${ex.id}`, text: `${ex.name} (${this.museum.counts[ex.id].shown}/${ex.cap})`, x: ex.stand.x, z: ex.stand.y, r: ex.radius, y: 1.5, show: loc === 'reliquary' })),
      ...DOORS.map((d) => {
        const inFrom = this.curRoom === d.from;
        const open = doorOpen(state.manorTier, d);
        const dest = ROOM_BY_ID[inFrom ? d.to : d.from];
        return { key: `door-${d.id}`, text: open ? `${dest.name}` : `Locked · ${MANOR_FOR_TIER[ROOM_BY_ID[d.to].tier].split(' ').pop()}`, x: d.tx + 0.5, z: d.ty + 0.5, r: 2.5, y: d.axis === 'x' ? 1.75 : 1.3, show: loc === 'sanctum' && roomUnlocked(state.manorTier, d.from), hint: open ? '' : 'E' };
      }),
      ...ROOM_SPOTS.map((sp) => ({ key: `spot-${sp.id}`, text: sp.label, x: sp.tx + 0.5, z: sp.ty + 0.5, r: 2.2, y: 1.2, show: loc === 'sanctum' && roomUnlocked(state.manorTier, sp.room) })),
      { key: 'cot', text: 'Rest', x: SANCTUM_REST_POS.tx + 0.5, z: SANCTUM_REST_POS.ty + 0.5, r: 2.4, y: 1.1, show: loc === 'sanctum' },
    ];
    const VERB: Record<string, string> = { 'pole-rack': 'Take', 'door-sanctum': 'Enter', 'door-reliquary': 'Enter', workbench: 'Craft', exit: 'Leave', 'g-exit': 'Ascend', 'g-altar': 'Inspect', cot: 'Rest' };
    for (const sp of spots) {
      if (!sp.show) continue;
      const d = Math.hypot(state.playerX - sp.x, state.playerY - sp.z);
      const verb = VERB[sp.key] ?? (sp.key.startsWith('ex-') ? 'Inspect' : sp.key.startsWith('door-') ? (sp.hint === '' ? 'Pass' : 'Locked') : 'Use');
      consider(sp.key, verb, sp.text, sp.x, sp.y, sp.z, d, Math.min(sp.r, 2.1));
    }
    if (loc === 'grotto') {
      for (const nd of GROTTO_NODES) {
        if (!nodeUpG(state, nd)) continue;
        consider(`gn-${nd.id}`, 'Gather', NODE_LABEL[nd.kind], nd.tx + 0.5, 0.9, nd.ty + 0.5, Math.hypot(state.playerX - (nd.tx + 0.5), state.playerY - (nd.ty + 0.5)), 2.1);
      }
    }
    // forage / bug prompts when within reach
    if (loc === 'peninsula') {
      for (const pk of rc.pickups) {
        consider(`pk-${pk.uid}`, pk.kind === 'bug' ? 'Net' : 'Gather', ITEMS[pk.itemId]?.name ?? pk.itemId, pk.tx + 0.5, 0.9, pk.ty + 0.5, Math.hypot(state.playerX - (pk.tx + 0.5), state.playerY - (pk.ty + 0.5)), 2.1);
      }
    }
    const c = best as { id: string; verb: string; sub: string; x: number; y: number; z: number } | null;
    if (c) {
      const sc = this.screenOf(pv.set(c.x, c.y, c.z));
      if (sc.ok) this.labels.show(`cue-${c.id}`, `<span class="cue-key">${key}</span><b>${c.verb}</b><i>${c.sub}</i>`, 'cue', sc.x, sc.y);
    }
    this.labels.end();
  }
}

/** Ground-dwelling critters scuttle along the sand instead of fluttering. */
const isCrawler = (id: string): boolean => id === 'shore_crab' || id === 'salt_scarab' || id.endsWith('centipede') || isCrawlerForm(id);

/** Decorative pines on the cliff-tops and meadows: deterministic, kept off paths, cliff lips, water banks, reserved sites and nodes. */
function scenicPineSpots(): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = 2; y < PENINSULA_H - 2; y++) for (let x = 2; x < PENINSULA_W - 2; x++) {
    if (PENINSULA_GRID[y][x] !== 'grass' || reservedTile(x, y)) continue;
    const sec = sectorAt(x, y)?.id ?? '';
    const dens = sec === 'summit' || sec === 'area5' ? 0.075 : sec === 'mid_ledge' || sec === 'pond2' ? 0.06 : sec === 'area3' ? 0.035 : sec === 'area1' ? 0.012 : 0;
    if (h2(x, y, 131) >= dens) continue;
    const e = tileElev(x, y);
    if (!D.every(([dx, dy]) => PENINSULA_GRID[y + dy][x + dx] === 'grass' && tileElev(x + dx, y + dy) === e)) continue;
    if (NODES.some((n) => Math.abs(n.tx - x) <= 1 && Math.abs(n.ty - y) <= 1)) continue;
    if (out.some(([ox, oy]) => Math.abs(ox - x) <= 1 && Math.abs(oy - y) <= 1)) continue;
    out.push([x, y]);
  }
  return out;
}

/** Area 4 Hardwood: a chunky broadleaf (fat trunk, three faceted crown lumps) so the forest reads differently from the pines. */
/** Hand-held outing tools, built in the villager body's local space (right mitten at ~(0.33, 0.36, 0.12)). */
const OUTING_KINDS = new Set(['sit', 'sniff', 'water', 'bark', 'pool', 'sweep', 'kneel', 'lamp', 'chant']);
function heldProp(kind: string): THREE.Group {
  const k = new Kit(false);
  if (kind === 'broom') {
    k.cyl(0.022, 0.8, [0, 0, 0], '#8a6a44', 5, 0.02).cyl(0.03, 0.05, [0, -0.38, 0], '#a3202c', 6, 0.03)
      .cyl(0.06, 0.2, [0, -0.5, 0], '#d8c07a', 6, 0.11).blob(0.05, [0, -0.6, 0], '#c8ac64', [2, 0.5, 1.2], 0);
  } else if (kind === 'can') {
    k.cyl(0.08, 0.14, [0, -0.1, 0.02], '#b08a4a', 7, 0.07).cyl(0.075, 0.02, [0, -0.02, 0.02], '#8a6a34', 7, 0.075)
      .tube([[0, -0.14, 0.09, 0.022], [0, -0.1, 0.2, 0.016], [0, -0.04, 0.27, 0.012]], '#9a7a40', 4).blob(0.025, [0, -0.03, 0.28], '#c8a868', [1.3, 0.6, 1.3], 0)
      .tube([[0, -0.02, -0.05, 0.012], [0, 0.04, 0.02, 0.012], [0, -0.02, 0.08, 0.012]], '#7a5a2c', 4);
  } else {
    k.cyl(0.016, 0.3, [0, 0.08, 0.02], '#e6dcc4', 5, 0.014).cyl(0.04, 0.02, [0, -0.06, 0.02], '#8a6a34', 6, 0.04)
      .blob(0.03, [0, 0.27, 0.02], '#ffb050', [0.8, 1.5, 0.8], 0);
  }
  const g = new THREE.Group(); g.add(k.build());
  if (kind === 'broom') { g.position.set(0.33, 0.62, 0.22); g.rotation.x = 0.4; }
  else if (kind === 'can') g.position.set(0.33, 0.36, 0.14);
  else { g.position.set(0.33, 0.4, 0.16); g.rotation.x = -0.2; }
  return g;
}

function hardwoodTree(i: number): THREE.Group {
  const k = new Kit(false);
  const lean = ((i * 7) % 5 - 2) * 0.03;
  k.cyl(0.17, 1.0, [0, 0.5, 0], '#6a4a2c', 6, 0.12, [lean, 0, 0]).cyl(0.07, 0.5, [0.18, 0.95, 0.05], '#5a3e26', 5, 0.05, [0, 0, -0.7]);
  const greens: Tone[] = ['#4f7a3e', '#5f8a44', '#46703a'];
  k.lump(0.62, [0, 1.45, 0], greens[i % 3], i, [1.15, 0.85, 1.1], 0.22, 1)
    .lump(0.44, [0.42, 1.25, 0.18], greens[(i + 1) % 3], i + 3, [1, 0.8, 1], 0.2, 1)
    .lump(0.4, [-0.38, 1.3, -0.16], greens[(i + 2) % 3], i + 5, [1, 0.85, 1], 0.2, 1)
    .blob(0.07, [0.3, 1.0, 0.4], '#c49a62', [1, 0.8, 1], 0);
  const m = k.build(); heightSway(m.geometry, 0.1, 0.5, 1.4);
  const g = new THREE.Group(); g.add(m);
  return g;
}

/**
 * Character pass: limb poses per activity. Values are forward swing / outward spread in radians (see charRig.pose).
 * Every hobby and outing reads from the arms and legs as well as the body lean, so a villager is legible at the game camera.
 */
export interface CharCam { target: string; yaw?: number; dist?: number; h?: number; look?: number; fov?: number; pose?: string; walk?: boolean; face?: number; ox?: number; oz?: number; expr?: Expr; blink?: boolean }
const charCam = (): CharCam | undefined => (window as unknown as { __GC_CHARCAM?: CharCam }).__GC_CHARCAM;

function limbPose(kind: string, t: number, seed: number, o: { nod: number; averting: boolean; watching: boolean; dread01: number }): Pose {
  const s = (f: number, ph = 0): number => Math.sin(t * f + seed + ph);
  const br = s(1.7) * 0.03;
  let p: Pose = { armN: br, armP: -br, spreadN: 0.05, spreadP: 0.05 };
  switch (kind) {
    case 'walk': { const w = Math.sin(t * 9 + seed); p = { legN: w * 0.55, legP: -w * 0.55, armN: -w * 0.5, armP: w * 0.5, spreadN: 0.06, spreadP: 0.06 }; break; }
    case 'rest': case 'sit': p = { legN: 1.45, legP: 1.4, armN: 0.5, armP: 0.45 + s(0.9) * 0.05, spreadN: 0.12, spreadP: 0.12 }; break;
    case 'tend': p = { armN: 1.0 + s(1.5) * 0.15, armP: 1.1 - s(1.5) * 0.15, legN: 0.25, legP: -0.1 }; break;
    case 'hum': p = { armN: 0.15, armP: 0.15, spreadN: 0.25 + s(2.4) * 0.15, spreadP: 0.25 - s(2.4) * 0.15 }; break;
    case 'gaze': p = { armN: -0.35, armP: -0.35, spreadN: -0.05, spreadP: -0.05 }; break;                 // hands clasped behind the back
    case 'study': p = { armN: 1.15, armP: 1.05 + s(0.8) * 0.05, spreadN: -0.22, spreadP: -0.22 }; break;  // a book held to the chest
    case 'sniff': p = { armN: 0.6, armP: 0.9 + Math.max(0, s(1.9)) * 0.3, legN: 0.5, legP: 0.15 }; break;
    case 'water': p = { armN: 0.2, armP: 0.85 + Math.max(0, s(1.3)) * 0.25, spreadP: 0.12 }; break;
    case 'bark': p = { armN: 0.1, armP: 1.5 + Math.max(0, s(5)) ** 8 * 0.3, spreadP: 0.05 }; break;
    case 'pool': p = { armN: 0.9, armP: 0.95, legN: 0.9, legP: 0.7, spreadN: 0.1, spreadP: 0.1 }; break;
    case 'sweep': p = { armN: 0.85 + s(3.2) * 0.3, armP: 0.75 - s(3.2) * 0.3, spreadN: -0.15, spreadP: 0.05, legN: 0.12, legP: -0.12 }; break;
    case 'kneel': p = { legN: 1.3, legP: 1.3, armN: 0.9, armP: 0.9, spreadN: -0.25, spreadP: -0.25 }; break;  // hands together
    case 'lamp': p = { armN: 0.2, armP: 2.55 + s(1.1) * 0.08, spreadP: 0.1 }; break;                           // taper raised to the wick
    case 'chant': p = { armN: 0.4, armP: 0.4, spreadN: 1.0 + s(1.2) * 0.2, spreadP: 1.0 - s(1.2) * 0.2 }; break;
    case 'perform': p = { armN: 0.9 + s(3.2) * 0.3, armP: 1.1 - s(3.2) * 0.4, spreadN: 0.1, spreadP: 0.3, legN: Math.max(0, s(3.2)) * 0.3 }; break;
    default: break;
  }
  if (o.watching) { p.armN = 0.35; p.armP = 0.35; p.spreadN = -0.1; p.spreadP = -0.1; }
  if (o.nod > 0 && (kind === 'idle' || kind === 'gaze' || kind === 'hum')) { const k = Math.sin((o.nod / 0.7) * Math.PI); p.armP = (p.armP ?? 0) * (1 - k) + 0.4 * k; p.spreadP = (p.spreadP ?? 0) * (1 - k) + 2.2 * k + Math.sin(t * 14) * 0.25 * k; } // a little wave
  if (o.averting) { p.armN = 0.75; p.armP = 0.75; p.spreadN = -0.35; p.spreadP = -0.35; }                    // arms hugged in
  return p;
}
