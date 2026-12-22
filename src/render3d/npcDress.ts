import * as THREE from 'three';
import { Kit, Tone } from './proceduralModels';
import { VISITORS } from '../data/visitors';
import type { NpcDef } from '../types';
import { headLookFor } from './charHeads';

/**
 * Pass 12: sculpted outfits that layer over the shared villager body. Robes and coats are lofted with fold ripples,
 * hats have real crowns and brims, and each resident carries one quiet cosmic-horror tell (horns, gill slits,
 * barnacles, trailing tendrils) that still reads at the game camera. Head centre is y~1.07, crown top ~1.49.
 */
export interface Dress {
  coat: string; hat?: string; hatColor?: string; extra?: string;
  /** Quiet oddities. Kept subtle: nothing here may look wrong at Dread 0. */
  horns?: 'curl' | 'antler'; gills?: boolean; barnacles?: boolean; tendrils?: number; robe?: boolean;
  /** Lovecraftian kin silhouettes: Deep One head fin / dorsal ridge, cephalopod mantle with cheek tendrils, carapace shoulder plates, bioluminescent spots (hex). */
  kin?: 'deep' | 'cephalopod' | 'carapace' | 'dream'; glow?: string;
}
const DRESS: Record<string, Dress> = {
  barnaby: { coat: '#6b7a4a', hat: 'beanie', hatColor: '#a8532f', extra: 'beard', barnacles: true, kin: 'deep', glow: '#7fd6c0' },            // Zadok
  vespera: { coat: '#5a3d6e', hat: 'pointed', hatColor: '#3b2a4c', robe: true, kin: 'cephalopod', glow: '#c08cff' }, // Keziah
  gideon: { coat: '#8a6a3a', hat: 'cap', hatColor: '#3f4f6a', horns: 'curl', gills: true, kin: 'deep', glow: '#ffd27a' },                      // Lavinia
  mordecai: { coat: '#4a3a2c', hat: 'scholar', hatColor: '#2d3134', extra: 'glasses', robe: true, kin: 'carapace' },            // Armitage
  malakor: { coat: '#232a30', hat: 'top', hatColor: '#111417', extra: 'trim', robe: true, horns: 'antler', kin: 'dream', glow: '#9fe0ff' },   // Obediah Marsh
};
const VIS_ODD: Record<string, Partial<Dress>> = {
  quillon: { horns: 'antler', robe: true, kin: 'carapace' }, marrow: { barnacles: true, gills: true, kin: 'deep', glow: '#6fd0c8' },
  lamplighter: { tendrils: 2, robe: true, kin: 'dream', glow: '#ffe9a0' },
  salt_draper: { gills: true, barnacles: true, kin: 'cephalopod', glow: '#ff9ec0' }, vex: { horns: 'curl', kin: 'carapace', glow: '#b6e05a' },
  orin: { gills: true, barnacles: true, kin: 'deep', glow: '#6fb8ff' },
  pip_pym: { tendrils: 1, kin: 'deep', glow: '#8fe0b0' }, maren_selene: { tendrils: 2, kin: 'cephalopod', glow: '#e8a0ff' },
};
const TWIN_ODD: Record<string, Partial<Dress>> = { pip_pym: { gills: true, kin: 'carapace' }, maren_selene: { horns: 'curl', kin: 'dream' } };
export const twinDress = (id: string, look: Dress): Dress => ({ ...look, ...(TWIN_ODD[id] ?? {}) });
for (const v of VISITORS) DRESS[v.id] = { ...(v.look as Dress), ...(VIS_ODD[v.id] ?? {}) };
export const dressFor = (id: string): Dress | undefined => DRESS[id];

const T = (c: string): Tone => c as Tone;
/** Point on the (wide, slightly flat-faced) skull in body space. `az` swings from +Z toward +X, `lat` rises above the eye line. */
const SKULL = { x: 0.405, y: 0.38, z: 0.39 }, HEAD_CY = 1.11, HEAD_CZ = 0.02;
const skullPt = (az: number, lat: number, off = 0.012): [number, number, number] => {
  const cl = Math.cos(lat);
  return [Math.sin(az) * cl * (SKULL.x + off), HEAD_CY + Math.sin(lat) * (SKULL.y + off), HEAD_CZ + Math.cos(az) * cl * (SKULL.z + off)];
};
const RAD = Math.PI / 180;
const shade = (hex: string, f: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number): number => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};

/** Character pass: dark cloth is lifted to a readable floor (value ~0.26) so a black coat never collapses into one flat blob. */
export const liftDark = (hex: string, floor = 0.26): string => {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (l >= floor) return hex;
  const k = Math.min(2.6, floor / Math.max(0.02, l)), add = Math.round((floor - l * k) * 255 * 0.6);
  const ch = (v: number): number => Math.max(0, Math.min(255, Math.round(v * k) + add));
  return `#${((ch(r) << 16) | (ch(g) << 8) | ch(b)).toString(16).padStart(6, '0')}`;
};

/**
 * Hats sit on a pivot at the head centre, lifted and tipped back, so a brim frames the brows instead of burying them.
 * Brims stay narrow enough that the game camera (36 degrees above) still sees both eyes.
 */
const HAT_PIVOT_Y = 1.12, HAT_LIFT = 0.05, HAT_TIP = -0.16;
export function hatMount(mesh: THREE.Object3D): THREE.Group {
  const g = new THREE.Group(); g.name = 'hat';
  g.position.y = HAT_PIVOT_Y; g.rotation.x = HAT_TIP;
  mesh.position.y = -HAT_PIVOT_Y + HAT_LIFT;
  g.add(mesh);
  return g;
}

export function dressUp(def: NpcDef, override?: Dress): THREE.Object3D {
  const d = override ?? DRESS[def.id] ?? { coat: '#555566' };
  const k = new Kit();
  const coatHex = liftDark(d.coat), hatHex = liftDark(d.hatColor ?? '#444455', 0.22);
  const coat = T(coatHex), dark = T(shade(coatHex, 0.78)), light = T(shade(coatHex, 1.45)), hatC = T(hatHex);
  const out = new THREE.Group(); out.name = 'dress';
  // coat / robe: follows the sculpted torso (nipped waist, rounded shoulders); a coat stops above the knee, a robe near the boots
  const R = d.robe;
  k.loft([[R ? 0.07 : 0.26, R ? 0.31 : 0.24, R ? 0.28 : 0.2, 0, 0], [R ? 0.18 : 0.33, R ? 0.27 : 0.228, R ? 0.235 : 0.185, 0, 0.003], [0.42, 0.212, 0.172, 0, 0.005],
    [0.49, 0.192, 0.158, 0, 0], [0.575, 0.214, 0.168, 0, -0.004], [0.64, 0.206, 0.16, 0, -0.004], [0.695, 0.135, 0.12, 0, 0], [0.73, 0.1, 0.095, 0, 0.004]], coat, 9, [R ? 6 : 4, R ? 0.08 : 0.045]);
  // open lapels in a lighter shade and two buttons: the front reads as a garment, not a solid
  for (const s of [-1, 1]) k.tube([[s * 0.06, 0.72, 0.1, 0.024], [s * 0.1, 0.6, 0.168, 0.026], [s * 0.05, 0.46, 0.17, 0.02]], light, 4);
  for (const y of [0.55, 0.47]) k.lump(0.02, [0, y, 0.175], T('#d9b14a'), 2, [1, 1, 0.6], 0, 0);
  if (!R) k.loft([[0.415, 0.218, 0.178, 0, 0.006], [0.45, 0.21, 0.172, 0, 0.006]], dark, 9);            // coat belt
  // sleeves: separate shells, moved onto the arm pivots by World3D.dress() so they swing with the arms
  for (const s of [-1, 1]) {
    const sk = new Kit();
    sk.lump(0.092, [s * 0.235, 0.648, 0], coat, 6 + s, [1, 0.95, 1], 0.06, 0)
      .tube([[s * 0.24, 0.65, 0, 0.084], [s * 0.272, 0.5, 0.015, 0.074], [s * 0.28, 0.42, 0.036, 0.068]], coat, 6)
      .tube([[s * 0.28, 0.43, 0.034, 0.074], [s * 0.281, 0.395, 0.04, 0.074]], light, 6);
    const sl = sk.build(); sl.name = s < 0 ? 'sleeveN' : 'sleeveP'; out.add(sl);
  }
  if (d.extra === 'trim') { k.tube([[0, 0.7, 0.13, 0.02], [0, 0.55, 0.178, 0.024], [0, R ? 0.1 : 0.27, R ? 0.29 : 0.21, 0.026]], T('#d9a43d'), 4); k.lump(0.04, [0, 0.58, 0.18], T('#d9a43d'), 2, [1, 1, 0.6], 0.1, 0); }
  // hats: real crowns and brims on a lifted, tipped-back mount (see hatMount)
  const hk = new Kit();
  switch (d.hat) {
    case 'beanie':
      hk.loft([[1.28, 0.41, 0.39, 0, -0.01], [1.37, 0.405, 0.385, 0, -0.02], [1.49, 0.31, 0.3, 0, -0.03], [1.58, 0.1, 0.1, 0, -0.03]], hatC, 10, [9, 0.05]);
      hk.loft([[1.25, 0.42, 0.4, 0, -0.005], [1.32, 0.43, 0.405, 0, -0.005]], T(shade(hatHex, 1.3)), 10, [9, 0.06]);
      hk.lump(0.085, [0, 1.62, -0.03], T('#efe4c4'), 3, [1, 1, 1], 0.2, 0); break;
    case 'pointed':
      hk.loft([[1.25, 0.54, 0.54, 0, 0], [1.3, 0.46, 0.46, 0, 0], [1.35, 0.37, 0.37, 0, 0]], hatC, 10, [5, 0.07]);      // wavy brim, narrow enough to show the eyes
      hk.tube([[0, 1.32, 0, 0.34], [0, 1.56, -0.02, 0.27], [-0.05, 1.82, -0.08, 0.17], [-0.2, 2.0, -0.18, 0.09], [-0.4, 2.06, -0.3, 0.03]], hatC, 8);
      hk.loft([[1.33, 0.385, 0.385, 0, 0], [1.4, 0.37, 0.37, 0, 0]], T('#d9a43d'), 10); break;                           // buckle band
    case 'cap':
      hk.loft([[1.27, 0.42, 0.4, 0, -0.01], [1.37, 0.41, 0.395, 0, -0.02], [1.47, 0.3, 0.3, 0, -0.03], [1.52, 0.12, 0.12, 0, -0.03]], hatC, 10, [6, 0.04]);
      hk.lump(0.19, [0, 1.3, 0.37], hatC, 5, [1.1, 0.18, 0.85], 0.08, 0);                                              // curved peak
      hk.lump(0.04, [0, 1.52, -0.03], T(shade(hatHex, 1.4)), 1, [1, 1, 1], 0.1, 0); break;
    case 'scholar':
      hk.loft([[1.27, 0.4, 0.38, 0, -0.01], [1.35, 0.4, 0.38, 0, -0.02], [1.43, 0.3, 0.29, 0, -0.03], [1.46, 0.2, 0.19, 0, -0.03]], hatC, 8, [4, 0.04]);
      hk.bevbox([0.84, 0.06, 0.84], [0, 1.5, -0.02], hatC, 0.03, [0.06, Math.PI / 4, 0.04]);
      hk.tube([[0.32, 1.5, 0.3, 0.018], [0.4, 1.4, 0.34, 0.02], [0.42, 1.27, 0.34, 0.022]], T('#d9a43d'), 4);
      hk.lump(0.04, [0.42, 1.22, 0.34], T('#d9a43d'), 2, [1, 1.5, 1], 0.2, 0); break;
    case 'top':
      hk.loft([[1.26, 0.46, 0.44, 0, 0], [1.3, 0.44, 0.42, 0, 0], [1.33, 0.33, 0.32, 0, 0]], hatC, 10, [4, 0.05]);
      hk.loft([[1.31, 0.33, 0.325, 0, -0.01], [1.6, 0.3, 0.3, 0, -0.02], [1.84, 0.34, 0.33, 0, -0.02], [1.86, 0.3, 0.3, 0, -0.02]], hatC, 10);
      hk.loft([[1.36, 0.334, 0.329, 0, -0.01], [1.46, 0.332, 0.327, 0, -0.01]], T('#d9a43d'), 10); break;
    default: break;
  }
  if (d.hat) out.add(hatMount(hk.build()));
  // faces and beards
  if (d.extra === 'beard') {
    // a chin beard that grows out of the jaw line: one tapered loft (no loose blobs), a lighter fringe at the tip
    k.loft([[1.0, 0.27, 0.11, 0, 0.23], [0.94, 0.27, 0.15, 0, 0.24], [0.86, 0.235, 0.155, 0, 0.26], [0.77, 0.17, 0.13, 0, 0.275], [0.69, 0.09, 0.08, 0, 0.28], [0.63, 0.03, 0.04, 0, 0.275]], T('#efe4c4'), 9, [5, 0.05]);
    k.tube([[0.06, 0.74, 0.3, 0.016], [0.07, 0.68, 0.3, 0.008]], T('#d8ccaa'), 3).tube([[-0.06, 0.74, 0.3, 0.016], [-0.07, 0.68, 0.3, 0.008]], T('#d8ccaa'), 3);
  }
  if (d.extra === 'glasses') {
    for (const s of [-1, 1]) { const pts: Array<[number, number, number, number]> = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; pts.push([s * 0.116 + Math.cos(a) * 0.075, 1.158 + Math.sin(a) * 0.075, 0.405, 0.011]); } k.tube(pts, T('#d9a43d'), 4); }
    k.tube([[-0.042, 1.165, 0.405, 0.01], [0, 1.18, 0.415, 0.01], [0.042, 1.165, 0.405, 0.01]], T('#d9a43d'), 4);
  }
  // quiet cosmic tells
  if (d.horns) for (const s of [-1, 1]) {
    if (d.horns === 'curl') k.tube([[s * 0.34, 1.3, 0.02, 0.06], [s * 0.46, 1.4, 0.0, 0.05], [s * 0.5, 1.56, -0.04, 0.04], [s * 0.4, 1.66, -0.06, 0.028], [s * 0.3, 1.64, -0.05, 0.012]], T('#d8cfb8'), 5);
    else k.tube([[s * 0.3, 1.36, -0.02, 0.04], [s * 0.4, 1.62, -0.04, 0.034], [s * 0.34, 1.86, -0.06, 0.026]], T('#cdbfa0'), 5)
      .tube([[s * 0.38, 1.58, -0.04, 0.026], [s * 0.54, 1.72, -0.03, 0.02], [s * 0.58, 1.88, -0.02, 0.012]], T('#cdbfa0'), 4)
      .tube([[s * 0.35, 1.76, -0.05, 0.02], [s * 0.26, 1.96, -0.05, 0.012]], T('#cdbfa0'), 4);
  }
  const skinHex = headLookFor(def.id).skin;
  if (d.gills || d.kin === 'deep') {
    // gill contours: three curved ridges sweeping down the cheek/jaw, tinted from the kin's own skin so they read as anatomy
    const gc = T(shade(skinHex, 0.64)), gl = T(shade(skinHex, 1.08));
    for (const sg of [-1, 1]) for (let i = 0; i < 3; i++) {
      const pts: Array<[number, number, number, number]> = [];
      for (let j = 0; j < 5; j++) { const a = (66 + j * 5.5 - i * 2) * RAD * sg, la = (-14 - i * 8.5 - j * 1.6) * RAD, q = skullPt(a, la, 0.01); pts.push([q[0], q[1], q[2], 0.0115 - j * 0.0012]); }
      k.tube(pts, gc, 4);
    }
    for (const sg of [-1, 1]) { const q = skullPt(sg * 60 * RAD, -12 * RAD, 0.006); k.lump(0.02, q, gl, sg + 3, [0.6, 1.5, 0.4], 0.08, 0); }
  }
  if (d.barnacles) for (const [x, y, z, r] of [[-0.16, 0.66, 0.08, 0.045], [-0.12, 0.6, -0.15, 0.04], [-0.17, 0.52, -0.12, 0.035], [0.15, 0.4, -0.17, 0.045]] as const) k.lump(r, [x, y, z], T('#d8d2bc'), x * 9, [1, 0.8, 1], 0.3, 0);
  // kin silhouettes
  const glow = T(d.glow ?? '#9fe0c8');
  if (d.kin === 'deep') {
    // dorsal fin: one thin webbed blade running from the nape down the spine, scalloped with raised rays (profile + back read it at once)
    const fin = T('#5fa098'), ray = T('#8fd0c4');
    k.loft([[1.17, 0.024, 0.05, 0, -0.395], [1.04, 0.03, 0.085, 0, -0.41], [0.88, 0.032, 0.105, 0, -0.33], [0.7, 0.032, 0.115, 0, -0.27], [0.52, 0.028, 0.085, 0, -0.225], [0.38, 0.02, 0.035, 0, -0.2]], fin, 5);
    for (let i = 0; i < 5; i++) { const y = 1.1 - i * 0.16, zb = -0.4 + i * 0.045 - (i > 2 ? 0.0 : 0); k.tube([[0, y, zb, 0.018], [0, y + 0.03, zb - 0.075 - (i % 2) * 0.03, 0.007]], ray, 3); }
    if (!d.hat) for (let i = 0; i < 4; i++) { const z = 0.16 - i * 0.12; k.tube([[0, 1.43 + Math.sin((i / 3) * Math.PI) * 0.04, z, 0.026], [0, 1.52 + Math.sin((i / 3) * Math.PI) * 0.1, z - 0.03, 0.007]], fin, 4); }   // crest only when no hat covers the crown
  } else if (d.kin === 'cephalopod') {
    // mantle crown: a soft teardrop hanging behind the head from under the hat to the shoulder blades, with pale pores
    const mantle = T('#8a6aa8'), strand = T('#a07ac0'), sucker = T('#e6d3f2');
    k.loft([[1.26, 0.1, 0.08, 0, -0.43], [1.14, 0.19, 0.13, 0, -0.5], [0.96, 0.21, 0.14, 0, -0.5], [0.82, 0.14, 0.1, 0, -0.42], [0.72, 0.05, 0.05, 0, -0.33]], mantle, 9, [5, 0.04]);
    for (const [x, y] of [[-0.09, 1.1], [0.1, 1.04], [-0.04, 0.95], [0.08, 0.88]] as const) k.lump(0.02, [x, y, -0.62], sucker, x * 30, [1, 1, 0.5], 0.1, 0);
    // six separated strands: they leave the mantle base, swing out beyond the robe's back and shoulders, and curl at the tips (never through the cloth)
    for (let i = 0; i < 6; i++) {
      const x0 = (i - 2.5) * 0.075, sg = x0 < 0 ? -1 : 1, ax = Math.abs(x0);
      k.tube([[x0, 0.78, -0.4, 0.04], [x0 * 1.25, 0.62, -0.47 - ax * 0.2, 0.033], [x0 * 1.55, 0.44, -0.45 - ax * 0.15, 0.025], [x0 * 1.7 + sg * 0.05, 0.29, -0.4, 0.016], [x0 * 1.75 + sg * 0.1, 0.2, -0.3 + ax * 0.1, 0.007]], strand, 4);
      k.lump(0.015, [x0 * 1.55, 0.45, -0.45 - ax * 0.15 - 0.02], sucker, i, [1, 1, 0.5], 0.1, 0);
    }
  } else if (d.kin === 'carapace') {
    // layered pauldrons (three overlapping plates a side with a dark rim), a segmented elytra back with a spine ridge, and a bevelled brow ridge above the eyes
    const lite = T('#a98a52'), mid = T('#8a6a3a'), rim = T('#5a4228');
    for (const sg of [-1, 1]) for (let i = 0; i < 3; i++) {
      const x = sg * (0.255 + i * 0.03), y = 0.715 - i * 0.07, r = 0.115 - i * 0.012;
      k.lump(r, [x, y, -0.01], i % 2 ? mid : lite, i + sg + 3, [1.15, 0.38, 1.0], 0.1, 1);
      k.tube([[x - sg * 0.07, y - 0.025, 0.09 - i * 0.015, 0.011], [x + sg * 0.02, y - 0.035, 0.095 - i * 0.015, 0.012], [x + sg * 0.08, y - 0.045, 0.05, 0.011]], rim, 3);
    }
    for (let i = 0; i < 5; i++) k.lump(0.14 - i * 0.012, [0, 0.69 - i * 0.095, -0.17 - i * 0.004], i % 2 ? mid : lite, i, [1.45, 0.42, 0.7], 0.08, 1);
    k.tube([[0, 0.74, -0.2, 0.014], [0, 0.5, -0.24, 0.014], [0, 0.3, -0.25, 0.01]], rim, 3);
    const brow: Array<[number, number, number, number]> = [], browHi: Array<[number, number, number, number]> = [];
    for (let j = -6; j <= 6; j++) { const a = j * 9.5 * RAD, lat = (21 + Math.abs(j) * 0.9) * RAD, q = skullPt(a, lat, 0.016), q2 = skullPt(a, lat + 0.06, 0.012); brow.push([q[0], q[1], q[2], 0.021]); browHi.push([q2[0], q2[1], q2[2], 0.011]); }
    k.tube(brow, mid, 5).tube(browHi, lite, 4);
  } else if (d.kin === 'dream') {
    // a clean hanging mantle: one lofted cape over the back (light enough to separate from the dark coat), a pale hem band and a few fraying threads at the hem
    const cape = T(shade(coatHex, 1.34)), band = T('#c8d8ee');
    k.loft([[0.1, 0.3, 0.05, 0, -0.3], [0.36, 0.265, 0.048, 0, -0.255], [0.52, 0.225, 0.046, 0, -0.205], [0.64, 0.195, 0.05, 0, -0.17], [0.715, 0.14, 0.06, 0, -0.13]], cape, 11, [6, 0.035]);
    k.loft([[0.07, 0.305, 0.052, 0, -0.3], [0.13, 0.302, 0.052, 0, -0.3]], band, 11, [6, 0.035]);
    for (let i = 0; i < 7; i++) { const x = -0.24 + i * 0.08, len = 0.07 + (i % 3) * 0.035; k.tube([[x, 0.08, -0.315, 0.014], [x + 0.012, 0.08 - len * 0.6, -0.325, 0.01], [x - 0.01, 0.08 - len, -0.33, 0.004]], band, 3); }
  }
  if (d.glow) for (const [x, y, z] of [[-0.14, 1.36, 0.17], [0.16, 1.4, 0.14], [0.02, 1.47, 0.12], [-0.12, 0.62, 0.17]] as const) k.lump(0.022, [x, y, z], glow, x * 20, [1, 1, 1], 0.1, 0);
  for (let i = 0; i < (d.tendrils ?? 0); i++) {
    const a = Math.PI * (0.65 + 0.35 * i), x = Math.cos(a) * 0.3, z = Math.sin(a) * 0.3 - 0.06;
    k.tube([[x, 0.45, z, 0.05], [x * 1.25, 0.28, z * 1.2, 0.04], [x * 1.1 + 0.08, 0.14, z * 1.4, 0.028], [x * 1.4 + 0.12, 0.03, z * 1.6, 0.012]], dark, 4);
  }
  out.add(k.build());
  return out;
}
