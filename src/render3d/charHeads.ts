import * as THREE from 'three';
import { applyGcShader } from './gcShader';
import { gcActorMaterial, gcTexture } from './gcMaterial';
import rig from './recipes/rig.json';

/**
 * Character heads (ACNH-style reset). Heads are built at runtime, not baked: a smooth, rounded skull with smooth normals,
 * a hair cap that stops above the brows, ears / snout / fins / antennae per kin, and the face painted into a 128x128
 * NearestFilter atlas (4 expressions of 64x64: neutral, blink, happy, worried) on a thin shell just over the front of the
 * skull. No brow, cheek, lid or mouth geometry ever protrudes from the face: that is what made the old faces read as a
 * polygon cage. Expressions are swapped by moving the texture offset (one cloned texture per character, shared image).
 *
 * Space: villager body space (origin on the ground, front +Z). Head centre HEAD_C; hats/dress assume a crown near y 1.47.
 */
export const HEAD_C = new THREE.Vector3(...(rig.head.c as [number, number, number]));
const [RX, RY, RZ] = rig.head.r;

export type EyeStyle = 'round' | 'sleepy' | 'beady' | 'goggle' | 'slit' | 'wide';
export type MouthStyle = 'smile' | 'flat' | 'cat' | 'none';
export type NoseStyle = 'button' | 'soft' | 'freckle';
export type SigilStyle = 'none' | 'wave' | 'eye' | 'star' | 'rune';
export type Ears = 'round' | 'fin' | 'long' | 'pointed' | 'none';
/** Pass 21 adds the Passport styles: 'wave' (tide-wave hair, devotion), 'hood' (cloth hood, tithe), 'crest' (fin crest, visitors). */
export type HairStyle = 'cap' | 'bob' | 'bun' | 'tuft' | 'long' | 'bald' | 'wave' | 'hood' | 'crest';
export interface HeadLook {
  skin: string; hair: string; eyes: EyeStyle; mouth: MouthStyle; ears: Ears; hairStyle: HairStyle;
  /** Pass 25: lower-face width (lineage jaw, `recipes/rig.json`); 1 = human. The brow line and crown never change, so hats and hair fit everyone. */ jaw?: number;
  /** iris colour */ iris?: string; blush?: string;
  /** Pass 21 passport features: nose preset, forehead face-paint sigil and its colour. */
  nose?: NoseStyle; sigil?: SigilStyle; sigilColor?: string;
  snout?: boolean; antennae?: boolean; fins?: boolean;
}
export type Expr = 'neutral' | 'blink' | 'happy' | 'worried';
const CELL: Record<Expr, [number, number]> = { neutral: [0, 0], blink: [1, 0], happy: [0, 1], worried: [1, 1] };

// ---------------------------------------------------------------- shared deformation of the skull
/** Unit-sphere direction -> skull point: an ACNH head is wide, a touch flatter at the front, with a soft, narrower chin. */
function skull(dx: number, dy: number, dz: number, out: THREE.Vector3, grow = 1, jaw = 1): THREE.Vector3 {
  const chin = dy < 0 ? 1 - rig.head.chin * dy * dy : 1;
  const flat = dz > 0 ? 1 - rig.head.flat * dz * dz : 1;
  const wide = dy < 0 ? 1 + (jaw - 1) * Math.min(1, -dy * 1.6) : 1;
  return out.set(dx * RX * chin * wide * grow, dy * RY * grow, dz * RZ * chin * flat * grow);
}
function deform(geo: THREE.BufferGeometry, grow: number, jaw = 1): void {
  const p = geo.attributes.position, v = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    skull(v.x, v.y, v.z, o, grow, jaw);
    p.setXYZ(i, o.x, o.y, o.z);
  }
  geo.computeVertexNormals();
}
function paint(geo: THREE.BufferGeometry, hex: string, shade = 0.16): THREE.BufferGeometry {
  const c = new THREE.Color(hex), p = geo.attributes.position, n = p.count;
  geo.computeBoundingBox();
  const y0 = geo.boundingBox!.min.y, span = Math.max(1e-3, geo.boundingBox!.max.y - y0);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = 1 - shade * Math.max(0, 1 - (p.getY(i) - y0) / (span * 0.45));   // soft underside shade: chin, ear lobes
    col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
const sphere = (r: number, w = 12, h = 9): THREE.BufferGeometry => new THREE.SphereGeometry(r, w, h);
function part(geo: THREE.BufferGeometry, hex: string, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1], name = ''): THREE.Mesh {
  const m = new THREE.Mesh(paint(geo, hex, 0.12), gcActorMaterial());
  m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scale); m.name = name;
  return m;
}

// ---------------------------------------------------------------- hair cap
/** A shell over the skull from the crown down to a hairline that is high at the front (above the brows), over the ears at the sides, at the nape behind. */
export interface ShellOpts { front: number; side: number; back: number; puff: number; scallop?: number; band?: number; droop?: number; wave?: number; jaw?: number }
/** A shell over the skull from the crown (polar t = 0) down to a rim at polar `front` (front), `side`, `back` (radians).
 *  `band` > 0 keeps only the last `band` radians above the rim (hat cuffs, brims); `droop` lets the back hang lower (long hair, hood tails). */
export function headShell(o: ShellOpts): THREE.BufferGeometry {
  const NA = 32, NT = 9, pos: number[] = [], idx: number[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i <= NT; i++) for (let j = 0; j <= NA; j++) {
    const a = (j / NA) * Math.PI * 2;                       // 0 = front (+Z)
    const w = (1 + Math.cos(a)) / 2;                        // 1 front .. 0 back
    const sideW = Math.abs(Math.sin(a));
    let tMax = THREE.MathUtils.lerp(o.back, o.front, Math.pow(w, 1.4));
    tMax = THREE.MathUtils.lerp(tMax, o.side, sideW * (1 - w) * 0.9 * (1 - Math.abs(Math.cos(a))));
    tMax += w * w * (o.scallop ?? 0) * Math.cos(a * 6);
    const t0 = o.band ? Math.max(0, tMax - o.band) : 0;
    const t = t0 + (i / NT) * (tMax - t0);
    const dx = Math.sin(t) * Math.sin(a), dy = Math.cos(t), dz = Math.sin(t) * Math.cos(a);
    skull(dx, dy, dz, v, o.puff + (o.wave ?? 0) * Math.sin(t * 3), o.jaw);
    if (o.droop && t > 1.9) v.y -= (t - 1.9) * o.droop * (1 - w);
    pos.push(v.x, v.y, v.z);
  }
  for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) {
    const a = i * (NA + 1) + j, b = a + 1, c = a + NA + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function hairCap(style: HairStyle, jaw?: number): THREE.BufferGeometry {
  const longHair = style === 'long' || style === 'wave';
  return headShell({
    jaw,
    front: style === 'bob' ? 0.98 : style === 'long' || style === 'wave' ? 0.95 : style === 'hood' ? 0.84 : style === 'crest' ? 0.7 : 0.9,
    side: style === 'bob' || longHair ? 2.05 : style === 'hood' ? 2.3 : style === 'crest' ? 1.35 : 1.72,
    back: style === 'long' || style === 'wave' ? 2.6 : style === 'bob' ? 2.35 : style === 'hood' ? 2.85 : style === 'crest' ? 1.7 : 2.2,
    puff: style === 'bob' ? 1.075 : style === 'hood' ? 1.14 : style === 'wave' ? 1.08 : 1.065,
    wave: style === 'wave' ? 0.05 : style === 'hood' ? 0 : 0.02,
    scallop: style === 'hood' || style === 'crest' ? 0 : 0.07,
    droop: style === 'long' ? 0.25 : style === 'wave' ? 0.2 : style === 'hood' ? 0.34 : 0,
  });
}
/** A cloth shell for wearables, in body space (seated on HEAD_C): an outer skin plus a darker lining so open hoods never show a see-through back face. */
export function capMesh(o: ShellOpts, hex: string, lining?: string): THREE.Group {
  const g = new THREE.Group(); g.position.copy(HEAD_C);
  g.add(part(headShell(o), hex, [0, 0, 0]));
  const inner = headShell({ ...o, puff: o.puff - 0.025 });
  const ix = inner.index!.array as ArrayLike<number>, flip: number[] = [];
  for (let i = 0; i < ix.length; i += 3) flip.push(ix[i], ix[i + 2], ix[i + 1]);
  inner.setIndex(flip); inner.computeVertexNormals();
  g.add(part(inner, lining ?? shadeHex(hex, 0.62), [0, 0, 0]));
  return g;
}

// ---------------------------------------------------------------- face atlas
const atlasCache = new Map<string, HTMLCanvasElement>();
function faceAtlas(look: HeadLook): HTMLCanvasElement {
  const key = `${look.skin}|${look.eyes}|${look.mouth}|${look.hair}|${look.iris ?? ''}|${look.blush ?? ''}|${look.snout ? 1 : 0}|${look.nose ?? ''}|${look.sigil ?? ''}|${look.sigilColor ?? ''}`;
  const hit = atlasCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const ink = '#2a1f2d', white = '#fffdf2', brow = browInk(look.hair, look.skin), iris = look.iris ?? ink, blush = look.blush ?? '#f29a8c', worry = shadeHex(brow, 0.62), crease = shadeHex(look.skin, 0.62);
  const px = (x: number, y: number, w: number, h: number, col: string): void => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const oval = (cx: number, cy: number, rx: number, ry: number, col: string): void => {
    g.fillStyle = col;
    for (let y = -ry; y <= ry; y++) { const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.5)) ** 2))); g.fillRect(Math.round(cx - hw), Math.round(cy + y), hw * 2, 1); }
  };
  for (const ex of ['neutral', 'blink', 'happy', 'worried'] as Expr[]) {
    const [cx0, cy0] = CELL[ex];
    const ox = cx0 * 64, oy = cy0 * 64;
    // blush first (under the eyes)
    for (const s of [-1, 1]) oval(ox + 32 + s * 19, oy + 38, 5, 2, blush);
    // Pass 21: nose preset (above the mouth, below the eyes) + freckles when chosen
    const nose = look.nose ?? 'button';
    if (nose === 'button') px(ox + 31, oy + 35, 2, 2, shadeHex(look.skin, 0.72));
    else if (nose === 'soft') {
      px(ox + 32, oy + 33, 1, 3, shadeHex(look.skin, 0.72));
      px(ox + 30, oy + 36, 2, 1, shadeHex(look.skin, 0.72)); px(ox + 33, oy + 36, 2, 1, shadeHex(look.skin, 0.72));
    } else {
      px(ox + 31, oy + 35, 2, 2, shadeHex(look.skin, 0.72));
      const fk = shadeHex(blush, 0.62);
      for (const s of [-1, 1]) {
        px(ox + 32 + s * 15, oy + 36, 1, 1, fk); px(ox + 32 + s * 19, oy + 37, 1, 1, fk); px(ox + 32 + s * 23, oy + 36, 1, 1, fk);
        px(ox + 32 + s * 17, oy + 34, 1, 1, fk);
      }
    }
    // Pass 21: forehead face paint (drawn above the brows, below the hairline)
    const sig = look.sigil && look.sigil !== 'none' ? look.sigil : '';
    if (sig) {
      const sc = look.sigilColor ?? '#7fb6c9', cx = ox + 32, fy = oy + 8;
      if (sig === 'wave') {
        for (const row of [0, 4]) for (let x = -13; x <= 13; x++) px(cx + x, fy + row + (Math.floor((x + 13) / 4) % 2 ? 1 : 0), 1, 2, sc);
      } else if (sig === 'eye') {
        oval(cx, fy + 3, 6, 3, sc); oval(cx, fy + 3, 2, 2, ink);
        px(cx - 7, fy + 1, 1, 1, sc); px(cx + 5, fy + 1, 1, 1, sc);
      } else if (sig === 'star') {
        px(cx, fy, 1, 7, sc); px(cx - 3, fy + 3, 7, 1, sc);
        for (const [dx, dy] of [[-1, 1], [1, 1], [-1, 5], [1, 5]]) px(cx + dx, fy + dy, 1, 1, sc);
      } else if (sig === 'rune') {
        for (const dx of [-8, 0, 8]) px(cx + dx, fy, 1, 6, sc);
        px(cx - 8, fy + 3, 17, 1, sc); px(cx - 8, fy + 6, 1, 1, sc); px(cx + 8, fy + 6, 1, 1, sc);
      }
    }
    for (const s of [-1, 1]) {
      const ex0 = ox + 32 + s * 12, ey0 = oy + 27;
      if (ex === 'blink') { px(ex0 - 5, ey0 + 1, 10, 2, ink); px(ex0 - 6 + (s < 0 ? 0 : 10), ey0, 2, 2, ink); }
      else if (ex === 'happy') { px(ex0 - 5, ey0 + 2, 2, 2, ink); px(ex0 - 3, ey0, 6, 2, ink); px(ex0 + 3, ey0 + 2, 2, 2, ink); }
      else {
        const small = ex === 'worried';
        switch (look.eyes) {
          case 'sleepy': oval(ex0, ey0 + 1, 5, 4, ink); px(ex0 - 6, ey0 - 3, 12, 3, look.skin); px(ex0 - 6, ey0 - 1, 12, 1, ink); px(ex0 + 1, ey0 + 1, 2, 2, white); break;
          case 'beady': oval(ex0, ey0, 3, 4, ink); px(ex0 + 1, ey0 - 2, 1, 1, white); break;
          case 'goggle': oval(ex0, ey0, 7, 7, white); oval(ex0, ey0, small ? 3 : 5, small ? 3 : 5, iris); oval(ex0, ey0, 2, 2, ink); px(ex0 + 1, ey0 - 3, 2, 2, white); break;
          case 'slit': oval(ex0, ey0, 7, 7, white); oval(ex0, ey0, 5, 5, shadeHex(iris, 0.7)); px(ex0 - 4, ey0 - 1, 8, 2, ink); px(ex0 + 2, ey0 - 4, 2, 2, white); px(ex0 - 7, ey0 - 7, 14, 1, ink); break;
          case 'wide': oval(ex0, ey0, 6, 8, white); oval(ex0, ey0 + 1, small ? 2 : 4, small ? 3 : 6, iris); oval(ex0, ey0 + 1, 2, 3, ink); px(ex0 + 1, ey0 - 3, 2, 2, white); break;
          default: oval(ex0, ey0, small ? 4 : 5, small ? 5 : 7, iris); if (iris !== ink) oval(ex0, ey0 + 1, 2, 3, ink); px(ex0 + 1, ey0 - 4, 3, 3, white); px(ex0 - 2, ey0 + 3, 1, 1, white);
        }
      }
      // brows: short, rounded, set well above the eye; worried tilts them up at the middle
      // (Pass 25: a stepped, 3 px slanted brow in a darker ink plus a crease between them, so worry still reads through the Dread 100 grade)
      if (ex === 'worried') { for (let i = 0; i < 5; i++) px(s < 0 ? ex0 - 5 + i * 2 : ex0 + 3 - i * 2, oy + 17 - i, 2, 3, worry); px(ox + 32 + (s < 0 ? -3 : 2), oy + 15, 1, 3, crease); }
      else { const by = oy + (ex === 'happy' ? 15 : 16); px(ex0 - 4, by, 8, 2, brow); px(ex0 - 3, by - 1, 6, 1, brow); }
    }
    // mouth (a muzzle carries its own nose/mouth geometry)
    if (!look.snout && look.mouth !== 'none') {
      const mx = ox + 32, my = oy + 43;
      if (ex === 'happy') { oval(mx, my + 1, 4, 2, '#7a2e36'); px(mx - 4, my - 1, 8, 1, ink); }
      else if (ex === 'worried') { px(mx - 5, my + 1, 3, 2, ink); px(mx - 2, my, 4, 2, ink); px(mx + 2, my + 1, 3, 2, ink); }
      else if (look.mouth === 'cat') { px(mx - 5, my, 3, 2, ink); px(mx - 2, my + 1, 2, 2, ink); px(mx, my, 1, 2, ink); px(mx + 1, my + 1, 2, 2, ink); px(mx + 3, my, 3, 2, ink); }
      else if (look.mouth === 'flat') px(mx - 4, my, 8, 2, ink);
      else { px(mx - 4, my - 1, 1, 1, ink); px(mx - 3, my, 6, 1, ink); px(mx + 3, my - 1, 1, 1, ink); }
    }
  }
  atlasCache.set(key, c);
  return c;
}
/** Brow colour: the hair tone pushed darker until it clearly separates from the skin (pale hair on pale skin used to vanish). */
function browInk(hair: string, skin: string): string {
  const lum = (h: string): number => { const n = parseInt(h.slice(1), 16); return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
  let c = shadeHex(hair, 0.8), f = 0.8;
  while (f > 0.2 && lum(skin) - lum(c) < 0.32) { f *= 0.85; c = shadeHex(hair, f); }
  return c;
}
function shadeHex(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number): number => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

/** The face shell: the front of the skull grown 1.2%, UVs a planar projection clamped inside one 64x64 cell. */
const faceGeos = new Map<number, THREE.BufferGeometry>();
const FACE_W = 0.62;
function faceShell(jaw = 1): THREE.BufferGeometry {
  const hit = faceGeos.get(jaw);
  if (hit) return hit;
  const g = new THREE.SphereGeometry(1, 28, 20, Math.PI / 2 - 1.05, 2.1, 0.75, 1.55);   // phi centred on +Z, theta from the brow line to under the chin
  deform(g, 1.012, jaw);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = THREE.MathUtils.clamp(0.5 + p.getX(i) / FACE_W, 0.03, 0.97), v = THREE.MathUtils.clamp(0.5 + p.getY(i) / FACE_W, 0.03, 0.97);
    uv.setXY(i, u, v);
  }
  faceGeos.set(jaw, g);
  return g;
}

/** Set a head's expression (moves the atlas offset). */
export function setExpr(head: THREE.Object3D, e: Expr): void {
  const tex = head.userData.faceTex as THREE.Texture | undefined;
  if (!tex || head.userData.expr === e) return;
  head.userData.expr = e;
  const [c, r] = CELL[e];
  tex.offset.set(c * 0.5, r === 0 ? 0.5 : 0);
}

export function buildHead(look: HeadLook): THREE.Group {
  const head = new THREE.Group(); head.name = 'head';
  head.position.copy(HEAD_C);
  const sk = new THREE.SphereGeometry(1, 30, 22); deform(sk, 1, look.jaw);
  head.add(part(sk, look.skin, [0, 0, 0], [0, 0, 0], [1, 1, 1], 'skull'));
  // face: crisp painted features on a shell that hugs the skull; nothing sticks out of it
  const tex = gcTexture(faceAtlas(look)).clone();
  tex.repeat.set(0.5, 0.5); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
  const fm = applyGcShader(new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), { actor: true });
  const face = new THREE.Mesh(faceShell(look.jaw), fm); face.name = 'face';
  head.add(face);
  head.userData.faceTex = tex;
  setExpr(head, 'neutral');
  if (look.hairStyle !== 'bald') head.add(part(hairCap(look.hairStyle, look.jaw), look.hair, [0, 0, 0], [0, 0, 0], [1, 1, 1], 'hair'));
  if (look.hairStyle === 'bun') head.add(part(sphere(0.12), look.hair, [0, 0.3, -0.24]));
  if (look.hairStyle === 'tuft') head.add(part(new THREE.ConeGeometry(0.07, 0.16, 7), look.hair, [0.03, 0.39, 0.05], [0.25, 0, -0.35]));
  if (look.hairStyle === 'crest') {
    // fin crest: a row of swept fins from brow to nape (never modelled on the face; the face stays painted)
    const crest: Array<[number, number, number]> = [[0.2, 0.36, 0.45], [0.07, 0.4, 0.15], [-0.06, 0.42, -0.12], [-0.18, 0.4, -0.38], [-0.28, 0.34, -0.62]];
    for (const [z, y, rx] of crest) head.add(part(new THREE.ConeGeometry(0.055, 0.17, 6), look.hair, [0, y, z], [rx, 0, 0], [0.55, 1, 1], 'crest'));
  }
  if (look.hairStyle === 'hood') {
    // cloth hood: a darker drawstring knot under the chin
    for (const s of [-1, 1]) head.add(part(sphere(0.035, 8, 6), shadeHex(look.hair, 0.72), [s * 0.11, -0.31, 0.2], [0, 0, 0], [1, 1.4, 0.8], 'hood-cord'));
  }
  // ears seated on the skull sides
  for (const s of [-1, 1]) {
    if (look.ears === 'round') head.add(part(sphere(0.07, 10, 8), shadeHex(look.skin, 0.95), [s * 0.395, -0.03, 0], [0, 0, 0], [0.55, 1, 0.8]));
    else if (look.ears === 'fin') head.add(part(sphere(0.12, 10, 8), shadeHex(look.skin, 0.88), [s * 0.41, 0.0, -0.04], [0, s * 0.35, s * -0.35], [0.18, 1, 0.85]));
    else if (look.ears === 'long') head.add(part(sphere(0.12, 10, 8), shadeHex(look.skin, 0.93), [s * 0.43, 0.02, -0.04], [0, 0, s * -1.0], [0.42, 1, 0.55]));
    else if (look.ears === 'pointed') head.add(part(new THREE.ConeGeometry(0.075, 0.18, 7), shadeHex(look.skin, 0.93), [s * 0.27, 0.3, -0.03], [0, 0, s * -0.45]));
  }
  if (look.snout) {
    head.add(part(sphere(0.13, 14, 10), shadeHex(look.skin, 1.12), [0, -0.12, 0.3], [0, 0, 0], [1.15, 0.72, 0.8]));
    head.add(part(sphere(0.042, 8, 6), '#3a2a2e', [0, -0.08, 0.4], [0, 0, 0], [1.3, 0.85, 0.8]));
  }
  if (look.antennae) for (const s of [-1, 1]) {
    head.add(part(new THREE.CylinderGeometry(0.012, 0.016, 0.26, 5), '#6a4a2a', [s * 0.12, 0.42, 0.02], [0.2, 0, s * -0.35]));
    head.add(part(sphere(0.035, 8, 6), '#e8b86a', [s * 0.17, 0.54, 0.05]));
  }
  return head;
}

/** Free the per-head GPU buffers when a head is rebuilt (the face shell geometry is shared and stays alive; materials are shared too except the face). */
export function disposeHead(head: THREE.Object3D): void {
  head.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.name !== 'face') m.geometry?.dispose();
    if (m.name === 'face') {
      const mat = m.material as THREE.MeshLambertMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
  });
}
export const KIN_SKIN = { deep: '#b4dccf', cephalopod: '#dcc0ea', carapace: '#ecd09a', dream: '#f3e4d0', human: '#f6cfa8' } as const;
/** Player + per-villager looks: smooth ACNH proportions with a Drowned Hollow twist (kin skin, fins, mantles, antennae, odd eyes). */
const LOOKS: Record<string, Partial<HeadLook>> = {
  player:   { skin: KIN_SKIN.human, hair: '#6a4026', eyes: 'round', mouth: 'smile', ears: 'round', hairStyle: 'cap' },
  barnaby:  { skin: KIN_SKIN.deep, hair: '#e9e2cc', eyes: 'goggle', iris: '#3f7f8a', mouth: 'flat', ears: 'fin', hairStyle: 'bald' },          // Zadok, old deep-one fisher
  vespera:  { skin: KIN_SKIN.cephalopod, hair: '#5a3a76', eyes: 'slit', iris: '#c08cff', mouth: 'cat', ears: 'none', hairStyle: 'long' },   // Keziah
  gideon:   { skin: KIN_SKIN.deep, hair: '#c4553f', eyes: 'round', iris: '#2f6a66', mouth: 'smile', ears: 'fin', hairStyle: 'bob' },        // Lavinia
  mordecai: { skin: KIN_SKIN.carapace, hair: '#7a5a3a', eyes: 'beady', mouth: 'flat', ears: 'none', hairStyle: 'cap', antennae: true },  // Armitage
  malakor:  { skin: KIN_SKIN.dream, hair: '#d9d2c2', eyes: 'sleepy', mouth: 'flat', ears: 'long', hairStyle: 'cap', snout: true },       // Obediah Marsh, goat-ish
  quillon:  { skin: KIN_SKIN.carapace, hair: '#3a2a20', eyes: 'wide', iris: '#7a5a2a', mouth: 'cat', ears: 'none', hairStyle: 'tuft', antennae: true },
  marrow:   { skin: KIN_SKIN.deep, hair: '#8a7a5a', eyes: 'goggle', iris: '#4f8f86', mouth: 'flat', ears: 'fin', hairStyle: 'cap' },
  lamplighter: { skin: KIN_SKIN.dream, hair: '#efe4c4', eyes: 'sleepy', mouth: 'smile', ears: 'long', hairStyle: 'bald', snout: true },
  salt_draper: { skin: KIN_SKIN.cephalopod, hair: '#a04a6a', eyes: 'slit', iris: '#ff9ec0', mouth: 'smile', ears: 'none', hairStyle: 'bun' },
  vex:      { skin: KIN_SKIN.carapace, hair: '#4a5a2a', eyes: 'wide', iris: '#8ab83a', mouth: 'cat', ears: 'pointed', hairStyle: 'tuft', antennae: true },
  orin:     { skin: KIN_SKIN.deep, hair: '#3a4a6a', eyes: 'goggle', iris: '#4f7fbf', mouth: 'smile', ears: 'fin', hairStyle: 'cap' },
  pip_pym:  { skin: KIN_SKIN.deep, hair: '#2f5a4a', eyes: 'round', iris: '#2f6a5a', mouth: 'cat', ears: 'fin', hairStyle: 'tuft' },
  maren_selene: { skin: KIN_SKIN.cephalopod, hair: '#6a3a6a', eyes: 'slit', iris: '#e8a0ff', mouth: 'smile', ears: 'none', hairStyle: 'bob' },
};
const TWIN_LOOK: Record<string, Partial<HeadLook>> = {
  pip_pym: { skin: KIN_SKIN.carapace, hair: '#5a3a20', ears: 'pointed', antennae: true, hairStyle: 'cap', eyes: 'beady' },
  maren_selene: { skin: KIN_SKIN.dream, hair: '#c8a0d0', ears: 'long', snout: true, eyes: 'sleepy', hairStyle: 'long' },
};
const BASE: HeadLook = { skin: KIN_SKIN.human, hair: '#5a3a26', eyes: 'round', mouth: 'smile', ears: 'round', hairStyle: 'cap' };
export const headLookFor = (id: string, twin = false): HeadLook => {
  const l = { ...BASE, ...(LOOKS[id] ?? {}), ...(twin ? TWIN_LOOK[id] ?? {} : {}) };
  const kin = (Object.keys(KIN_SKIN) as Array<keyof typeof KIN_SKIN>).find((k) => KIN_SKIN[k] === l.skin) ?? 'human';   // skin and jaw always agree
  return { ...l, jaw: rig.jaw[kin] };
};
/** Pass 25: the one rule for which painted face a character wears. High Dread always wins, except over a held blink. */
export const WORRY_DREAD = 0.72;
export function moodFor(s: { dread01: number; averting?: boolean; happy?: boolean }): Expr {
  return s.averting || s.dread01 > WORRY_DREAD ? 'worried' : s.happy ? 'happy' : 'neutral';
}

// ---------------------------------------------------------------- dialogue portraits
/**
 * Dialogue portrait painted from the same look + face atlas as the 3D head, so the portrait and the villager on the
 * island are the same character (the old PNG portraits predate the ACNH heads). Pixel-crisp: smoothing off, flat fills.
 */
export function facePortrait(cv: HTMLCanvasElement, look: HeadLook, expr: Expr, dread01 = 0): void {
  const g = cv.getContext('2d');
  if (!g) return;
  const w = cv.width, h = cv.height;
  g.imageSmoothingEnabled = false;
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, dread01 > 0.6 ? '#2a2420' : '#2c4a46'); bg.addColorStop(1, '#141a1c');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h * 0.5, rx = w * 0.34, ry = h * 0.285;
  const ell = (x: number, y: number, a: number, b: number, col: string, rot = 0): void => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, a, b, rot, 0, Math.PI * 2); g.fill(); };
  // shoulders
  ell(cx, h * 1.02, w * 0.36, h * 0.2, '#3a3440');
  ell(cx, h * 0.84, w * 0.07, h * 0.06, shadeHex(look.skin, 0.85));
  // long / wave / hood hair behind the head
  if (look.hairStyle === 'long' || look.hairStyle === 'wave') ell(cx, cy + ry * 0.35, rx * 1.12, ry * 1.05, shadeHex(look.hair, 0.85));
  if (look.hairStyle === 'bob') ell(cx, cy + ry * 0.12, rx * 1.1, ry * 0.95, shadeHex(look.hair, 0.88));
  if (look.hairStyle === 'hood') ell(cx, cy + ry * 0.14, rx * 1.32, ry * 1.2, shadeHex(look.hair, 0.88));
  for (const s of [-1, 1]) {
    const ex = cx + s * rx * 0.98, ear = shadeHex(look.skin, 0.93);
    if (look.ears === 'round') ell(ex, cy + ry * 0.05, rx * 0.12, ry * 0.2, ear);
    else if (look.ears === 'fin') ell(ex + s * rx * 0.08, cy, rx * 0.1, ry * 0.34, shadeHex(look.skin, 0.85), s * -0.35);
    else if (look.ears === 'long') ell(ex + s * rx * 0.2, cy - ry * 0.05, rx * 0.36, ry * 0.12, ear, s * 0.5);
    else if (look.ears === 'pointed') { g.fillStyle = ear; g.beginPath(); g.moveTo(cx + s * rx * 0.45, cy - ry * 0.8); g.lineTo(cx + s * rx * 0.95, cy - ry * 1.35); g.lineTo(cx + s * rx * 0.85, cy - ry * 0.45); g.fill(); }
  }
  // skull with a soft underside shade
  ell(cx, cy, rx, ry, look.skin);
  ell(cx, cy + ry * 0.55, rx * 0.8, ry * 0.42, shadeHex(look.skin, 0.95));
  ell(cx, cy - ry * 0.08, rx * 0.92, ry * 0.86, look.skin);
  // hair cap: everything above a fringe line, clipped to a slightly puffed head
  if (look.hairStyle !== 'bald') {
    g.save(); g.beginPath(); g.ellipse(cx, cy, rx * 1.07, ry * 1.07, 0, 0, Math.PI * 2); g.clip();
    g.fillStyle = look.hair; g.beginPath(); g.moveTo(cx - rx * 1.2, cy + ry * 0.15);
    for (let i = 0; i <= 12; i++) { const t = i / 12, x = cx - rx * 1.07 + t * rx * 2.14; const y = cy - ry * (0.64 - 0.5 * Math.abs(t - 0.5)) + Math.sin(t * Math.PI * 6) * ry * 0.04 + (Math.abs(t - 0.5) > 0.4 ? ry * 0.55 : 0); g.lineTo(x, y); }
    g.lineTo(cx + rx * 1.2, cy - ry * 1.3); g.lineTo(cx - rx * 1.2, cy - ry * 1.3); g.closePath(); g.fill();
    g.restore();
    if (look.hairStyle === 'bun') ell(cx, cy - ry * 1.02, rx * 0.3, ry * 0.26, look.hair);
    if (look.hairStyle === 'tuft') { g.fillStyle = look.hair; g.beginPath(); g.moveTo(cx - rx * 0.1, cy - ry); g.lineTo(cx + rx * 0.2, cy - ry * 1.35); g.lineTo(cx + rx * 0.15, cy - ry * 0.92); g.fill(); }
    if (look.hairStyle === 'crest') {
      g.fillStyle = look.hair;
      for (const dx of [-0.3, 0, 0.3]) { g.beginPath(); g.moveTo(cx + dx * rx - rx * 0.13, cy - ry * 0.9); g.lineTo(cx + dx * rx, cy - ry * 1.42); g.lineTo(cx + dx * rx + rx * 0.13, cy - ry * 0.9); g.fill(); }
    }
    if (look.hairStyle === 'hood') { // the hood rim sits lower on the brow than a hairline
      g.fillStyle = shadeHex(look.hair, 0.82); g.beginPath(); g.ellipse(cx, cy - ry * 0.32, rx * 0.98, ry * 0.92, 0, Math.PI * 0.08, Math.PI * 0.92); g.fill();
    }
  }
  if (look.snout) { ell(cx, cy + ry * 0.4, rx * 0.36, ry * 0.25, shadeHex(look.skin, 1.12)); ell(cx, cy + ry * 0.26, rx * 0.11, ry * 0.07, '#3a2a2e'); }
  // the painted face: the atlas cell spans 0.62 head units over a 0.8-unit-wide skull
  const [c, r] = CELL[expr], fw = rx * 2 * (FACE_W / (2 * RX));
  g.drawImage(faceAtlas(look), c * 64, r * 64, 64, 64, cx - fw / 2, cy - fw / 2, fw, fw);
  if (look.antennae) for (const s of [-1, 1]) { g.strokeStyle = '#6a4a2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + s * rx * 0.3, cy - ry * 0.95); g.lineTo(cx + s * rx * 0.48, cy - ry * 1.45); g.stroke(); ell(cx + s * rx * 0.5, cy - ry * 1.5, 4, 4, '#e8b86a'); }
}
