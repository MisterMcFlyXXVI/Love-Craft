import * as THREE from 'three';
import { Kit, Tone } from './proceduralModels';
import { VISITORS } from '../data/visitors';
import type { NpcDef } from '../types';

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
  vespera: { coat: '#5a3d6e', hat: 'pointed', hatColor: '#3b2a4c', robe: true, tendrils: 3, gills: true, kin: 'cephalopod', glow: '#c08cff' }, // Keziah
  gideon: { coat: '#8a6a3a', hat: 'cap', hatColor: '#3f4f6a', horns: 'curl', gills: true, kin: 'deep', glow: '#ffd27a' },                      // Lavinia
  mordecai: { coat: '#4a3a2c', hat: 'scholar', hatColor: '#2d3134', extra: 'glasses', robe: true, gills: true, kin: 'carapace' },            // Armitage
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
const shade = (hex: string, f: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number): number => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};

export function dressUp(def: NpcDef, override?: Dress): THREE.Object3D {
  const d = override ?? DRESS[def.id] ?? { coat: '#555566' };
  const k = new Kit();
  const coat = T(d.coat), dark = T(shade(d.coat, 0.78)), hatC = T((d.hatColor ?? '#444455'));
  // coat / robe: lofted over the torso, hem flares and ripples; robes drop almost to the boots
  const hem = d.robe ? 0.1 : 0.27;
  k.loft([[hem, d.robe ? 0.4 : 0.3, d.robe ? 0.36 : 0.26, 0, 0], [hem + 0.12, d.robe ? 0.34 : 0.285, d.robe ? 0.3 : 0.23, 0, 0], [0.4, 0.29, 0.225, 0, 0.005], [0.52, 0.255, 0.2, 0, 0],
    [0.62, 0.31, 0.215, 0, -0.005], [0.72, 0.27, 0.19, 0, 0], [0.79, 0.14, 0.125, 0, 0.01]], coat, 9, [d.robe ? 6 : 4, d.robe ? 0.1 : 0.05]);
  // sleeves over the blue base arms, with a darker cuff
  for (const s of [-1, 1]) {
    k.tube([[s * 0.25, 0.72, 0, 0.1], [s * 0.34, 0.55, 0.03, 0.082], [s * 0.34, 0.43, 0.1, 0.07]], coat, 6);
    k.tube([[s * 0.34, 0.45, 0.095, 0.074], [s * 0.335, 0.405, 0.105, 0.076]], dark, 6);
  }
  if (d.extra === 'trim') { k.tube([[0, 0.76, 0.2, 0.022], [0, 0.55, 0.225, 0.026], [0, 0.34, 0.25, 0.028]], T('#d9a43d'), 4); k.lump(0.045, [0, 0.58, 0.235], T('#d9a43d'), 2, [1, 1, 0.6], 0.1, 0); }
  // hats: real crowns and brims, never a flat disc on a stick
  switch (d.hat) {
    case 'beanie':
      k.loft([[1.28, 0.41, 0.39, 0, -0.01], [1.37, 0.405, 0.385, 0, -0.02], [1.49, 0.31, 0.3, 0, -0.03], [1.58, 0.1, 0.1, 0, -0.03]], hatC, 10, [9, 0.05]);
      k.loft([[1.25, 0.425, 0.405, 0, -0.005], [1.32, 0.435, 0.41, 0, -0.005]], T(shade(d.hatColor ?? '#a8532f', 1.25)), 10, [9, 0.06]);
      k.lump(0.085, [0, 1.62, -0.03], T('#efe4c4'), 3, [1, 1, 1], 0.2, 0); break;
    case 'pointed':
      k.loft([[1.24, 0.66, 0.66, 0, 0], [1.3, 0.55, 0.55, 0, 0], [1.35, 0.38, 0.38, 0, 0]], hatC, 10, [5, 0.09]);     // drooping wavy brim
      k.tube([[0, 1.32, 0, 0.34], [0, 1.56, -0.02, 0.27], [-0.05, 1.82, -0.08, 0.17], [-0.2, 2.0, -0.18, 0.09], [-0.4, 2.06, -0.3, 0.03]], hatC, 8);
      k.loft([[1.33, 0.385, 0.385, 0, 0], [1.4, 0.37, 0.37, 0, 0]], T('#d9a43d'), 10); break;                          // buckle band
    case 'cap':
      k.loft([[1.27, 0.425, 0.405, 0, -0.01], [1.37, 0.41, 0.395, 0, -0.02], [1.47, 0.3, 0.3, 0, -0.03], [1.52, 0.12, 0.12, 0, -0.03]], hatC, 10, [6, 0.04]);
      k.lump(0.2, [0, 1.3, 0.36], hatC, 5, [1.15, 0.2, 0.95], 0.08, 0);                                              // curved peak
      k.lump(0.04, [0, 1.52, -0.03], T(shade(d.hatColor ?? '#3f4f6a', 1.4)), 1, [1, 1, 1], 0.1, 0); break;
    case 'scholar':
      k.loft([[1.27, 0.4, 0.38, 0, -0.01], [1.35, 0.4, 0.38, 0, -0.02], [1.43, 0.3, 0.29, 0, -0.03], [1.46, 0.2, 0.19, 0, -0.03]], hatC, 8, [4, 0.04]);
      k.bevbox([0.9, 0.06, 0.9], [0, 1.5, -0.02], hatC, 0.03, [0.06, Math.PI / 4, 0.04]);
      k.tube([[0.32, 1.5, 0.3, 0.018], [0.4, 1.4, 0.34, 0.02], [0.42, 1.27, 0.34, 0.022]], T('#d9a43d'), 4);
      k.lump(0.04, [0.42, 1.22, 0.34], T('#d9a43d'), 2, [1, 1.5, 1], 0.2, 0); break;
    case 'top':
      k.loft([[1.26, 0.52, 0.5, 0, 0], [1.3, 0.5, 0.48, 0, 0], [1.33, 0.33, 0.32, 0, 0]], hatC, 10, [4, 0.05]);
      k.loft([[1.31, 0.33, 0.325, 0, -0.01], [1.6, 0.3, 0.3, 0, -0.02], [1.84, 0.34, 0.33, 0, -0.02], [1.86, 0.3, 0.3, 0, -0.02]], hatC, 10);
      k.loft([[1.36, 0.332, 0.327, 0, -0.01], [1.46, 0.33, 0.325, 0, -0.01]], T('#d9a43d'), 10); break;
    default: break;
  }
  // faces and beards
  if (d.extra === 'beard') {
    k.lump(0.2, [0, 0.9, 0.2], T('#efe4c4'), 2, [1.15, 1.2, 0.7], 0.18, 1);
    k.lump(0.12, [-0.12, 0.8, 0.22], T('#efe4c4'), 4, [1, 1.3, 0.7], 0.2, 0);
    k.lump(0.12, [0.12, 0.8, 0.22], T('#efe4c4'), 6, [1, 1.3, 0.7], 0.2, 0);
  }
  if (d.extra === 'glasses') {
    for (const s of [-1, 1]) { const pts: Array<[number, number, number, number]> = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; pts.push([s * 0.155 + Math.cos(a) * 0.1, 1.1 + Math.sin(a) * 0.1, 0.425, 0.012]); } k.tube(pts, T('#d9a43d'), 4); }
    k.tube([[-0.06, 1.12, 0.43, 0.01], [0, 1.14, 0.44, 0.01], [0.06, 1.12, 0.43, 0.01]], T('#d9a43d'), 4);
  }
  // quiet cosmic tells
  if (d.horns) for (const s of [-1, 1]) {
    if (d.horns === 'curl') k.tube([[s * 0.34, 1.3, 0.02, 0.06], [s * 0.46, 1.4, 0.0, 0.05], [s * 0.5, 1.56, -0.04, 0.04], [s * 0.4, 1.66, -0.06, 0.028], [s * 0.3, 1.64, -0.05, 0.012]], T('#d8cfb8'), 5);
    else k.tube([[s * 0.3, 1.36, -0.02, 0.04], [s * 0.4, 1.62, -0.04, 0.034], [s * 0.34, 1.86, -0.06, 0.026]], T('#cdbfa0'), 5)
      .tube([[s * 0.38, 1.58, -0.04, 0.026], [s * 0.54, 1.72, -0.03, 0.02], [s * 0.58, 1.88, -0.02, 0.012]], T('#cdbfa0'), 4)
      .tube([[s * 0.35, 1.76, -0.05, 0.02], [s * 0.26, 1.96, -0.05, 0.012]], T('#cdbfa0'), 4);
  }
  if (d.gills) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.tube([[s * (0.3 - i * 0.012), 0.93 - i * 0.045, 0.2 - i * 0.03, 0.012], [s * (0.33 - i * 0.012), 0.9 - i * 0.045, 0.14 - i * 0.03, 0.012]], T('#8a5a52'), 3);
  if (d.barnacles) for (const [x, y, z, r] of [[-0.3, 0.74, 0.04, 0.05], [-0.36, 0.68, -0.02, 0.04], [-0.27, 0.68, -0.07, 0.035], [0.3, 0.45, -0.18, 0.045]] as const) k.lump(r, [x, y, z], T('#d8d2bc'), x * 9, [1, 0.8, 1], 0.3, 0);
  // kin silhouettes
  const glow = T(d.glow ?? '#9fe0c8');
  if (d.kin === 'deep') {
    // webbed head fin: a scalloped crest running front to back over the crown, plus cheek fins and a dorsal ridge
    for (let i = 0; i < 5; i++) { const z = 0.2 - i * 0.1, h = 1.5 + Math.sin((i / 4) * Math.PI) * 0.2; k.tube([[0, h - 0.18, z, 0.03], [0, h, z - 0.02, 0.022], [0, h + 0.07, z - 0.05, 0.008]], T('#4f8f86'), 4); }
    k.loft([[1.42, 0.012, 0.2, 0, 0], [1.5, 0.014, 0.19, 0, 0.0], [1.6, 0.012, 0.1, 0, -0.07]], T('#6fb0a4'), 4);
    for (const sg of [-1, 1]) k.tube([[sg * 0.3, 1.06, 0.08, 0.035], [sg * 0.42, 1.1, 0.0, 0.03], [sg * 0.52, 1.06, -0.08, 0.016]], T('#5fa098'), 4);
    for (let i = 0; i < 4; i++) k.tube([[0, 0.82 - i * 0.11, -0.2 - i * 0.01, 0.03], [0, 0.78 - i * 0.11, -0.28, 0.014]], T('#4f8f86'), 3);
  } else if (d.kin === 'cephalopod') {
    // soft mantle swelling behind the head and a ring of short cheek tentacles
    k.lump(0.26, [0, 1.32, -0.2], T('#8a6aa8'), 4, [1, 1.35, 0.9], 0.18, 1);
    for (let i = 0; i < 5; i++) { const a = Math.PI * (1.15 + 0.17 * i), x = Math.cos(a) * 0.27, z = Math.sin(a) * 0.2 + 0.05; k.tube([[x, 0.98, z, 0.035], [x * 1.15, 0.82, z + 0.06, 0.026], [x * 1.05 + 0.04, 0.7, z + 0.1, 0.012]], T('#a07ac0'), 4); }
  } else if (d.kin === 'carapace') {
    // layered chitin plates over the shoulders and a ridged back
    for (const sg of [-1, 1]) for (let i = 0; i < 3; i++) k.lump(0.12 - i * 0.015, [sg * (0.27 + i * 0.02), 0.8 - i * 0.07, -0.02], T(i % 2 ? '#7a5a3a' : '#9a7a4a'), i + sg + 3, [1.2, 0.45, 1], 0.12, 0);
    for (let i = 0; i < 3; i++) k.lump(0.1 - i * 0.012, [0, 0.72 - i * 0.12, -0.24], T('#7a5a3a'), i, [1.4, 0.5, 0.7], 0.12, 0);
  } else if (d.kin === 'dream') {
    // wispy trailing mantle that fades to threads, pale floating mote halo
    for (let i = 0; i < 4; i++) { const x = -0.18 + i * 0.12; k.tube([[x, 0.76, -0.22, 0.045], [x + 0.03, 0.5, -0.34, 0.034], [x - 0.02, 0.26, -0.42, 0.022], [x + 0.04, 0.05, -0.5, 0.008]], T('#c8d8ee'), 4); }
  }
  if (d.glow) for (const [x, y, z] of [[-0.14, 1.36, 0.17], [0.16, 1.4, 0.14], [0.02, 1.47, 0.12], [-0.2, 0.78, 0.2]] as const) k.lump(0.022, [x, y, z], glow, x * 20, [1, 1, 1], 0.1, 0);
  for (let i = 0; i < (d.tendrils ?? 0); i++) {
    const a = Math.PI * (0.65 + 0.35 * i), x = Math.cos(a) * 0.3, z = Math.sin(a) * 0.3 - 0.06;
    k.tube([[x, 0.45, z, 0.05], [x * 1.25, 0.28, z * 1.2, 0.04], [x * 1.1 + 0.08, 0.14, z * 1.4, 0.028], [x * 1.4 + 0.12, 0.03, z * 1.6, 0.012]], dark, 4);
  }
  return k.build();
}

/** Pass 12: two skin-coloured eyelids that sit just in front of the eyeballs; scaling them in Y from ~0 to 1 closes the eye (blink). */
export function buildLids(): THREE.Group {
  const g = new THREE.Group(); g.name = 'lids';
  for (const s of [-1, 1]) {
    const lid = new Kit(false).lump(0.13, [0, 0, 0], T('#f3c9a1'), 3 + s, [1.0, 1.05, 0.85], 0.03, 1).build();
    lid.position.set(s * 0.155, 1.1, 0.345); lid.scale.y = 0.001; lid.name = s < 0 ? 'lidL' : 'lidR';
    g.add(lid);
  }
  return g;
}
