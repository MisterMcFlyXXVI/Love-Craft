import * as THREE from 'three';
import { BUG_FORM, BugForm, SEA_FORM, SeaForm } from '../data/contentFauna';
import { Kit, Tone } from './proceduralModels';

/**
 * Pass 7 critter meshes: one low-poly builder per body FORM (so ~80 species share ~19 shapes), tinted by the item colour.
 * Vertex-coloured Kit geometry only, same flat-shaded GC look as everything else.
 */
const mix = (hex: string, to: string, k: number): Tone => `#${new THREE.Color(hex).lerp(new THREE.Color(to), k).getHexString()}`;
const lighten = (hex: string, k: number): Tone => mix(hex, '#ffffff', k);
const darken = (hex: string, k: number): Tone => mix(hex, '#000000', k);

export interface FormRig { group: THREE.Group; wings: THREE.Mesh[] }

/** Net critters (land): origin on the ground, nose toward +Z like the legacy rigs. */
export function bugFormRig(id: string, color: Tone, horror: boolean): FormRig | null {
  const form: BugForm | undefined = BUG_FORM[id];
  if (!form) return null;
  const c = color as string;
  const k = new Kit();
  const wings: THREE.Mesh[] = [];
  const wing = (w: number, d: number, tone: Tone, y: number): void => {
    for (const s of [-1, 1]) wings.push(new Kit().box([w, 0.014, d], [s * (w / 2 + 0.03), y, 0], tone).build());
  };
  switch (form) {
    case 'beetle':
      k.blob(0.1, [0, 0.09, 0], c as Tone, [1, 0.8, 1.35], 0).blob(0.05, [0, 0.09, 0.14], darken(c, 0.4), [1, 1, 1], 0);
      k.box([0.012, 0.012, 0.2], [0, 0.17, -0.01], lighten(c, 0.3));
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box([0.1, 0.012, 0.012], [s * 0.1, 0.03, -0.06 + i * 0.07], '#2a2220', [0, 0, s * 0.5]);
      if (id === 'stag_beetle') for (const s of [-1, 1]) k.box([0.014, 0.014, 0.12], [s * 0.04, 0.1, 0.22], darken(c, 0.3), [0, s * 0.4, 0]);
      break;
    case 'moth':
      k.blob(0.045, [0, 0.2, 0], darken(c, 0.2), [0.9, 0.9, 1.7], 0).blob(0.03, [0, 0.21, 0.09], darken(c, 0.35), [1, 1, 1], 0);
      for (const s of [-1, 1]) k.box([0.01, 0.01, 0.07], [s * 0.025, 0.25, 0.14], '#3a3028', [0.3, s * 0.4, 0]);
      wing(0.16, 0.2, color, 0.215);
      if (horror) for (const s of [-1, 1]) k.blob(0.022, [s * 0.1, 0.23, -0.01], '#fff0b0', [1, 1, 1], 0).blob(0.011, [s * 0.1, 0.24, -0.01], '#1a0f10', [1, 1, 1], 0);
      break;
    case 'spider':
      k.blob(0.06, [0, 0.1, -0.03], c as Tone, [1, 0.85, 1.2], 0).blob(0.04, [0, 0.1, 0.07], darken(c, 0.25), [1, 0.9, 1], 0);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { k.box([0.12, 0.012, 0.012], [s * 0.1, 0.1, -0.03 + i * 0.04], '#241f22', [0, (i - 1.5) * 0.25 * s, s * 0.7]); k.box([0.012, 0.09, 0.012], [s * 0.17, 0.05, -0.03 + i * 0.04], '#241f22'); }
      if (horror) for (let i = 0; i < 4; i++) k.blob(0.012, [(i - 1.5) * 0.02, 0.13, 0.1], '#fff0b0', [1, 1, 1], 0);
      break;
    case 'hopper':
      k.blob(0.06, [0, 0.1, 0], c as Tone, [0.9, 0.8, 1.5], 0).blob(0.035, [0, 0.12, 0.09], lighten(c, 0.2), [1, 1, 1], 0);
      for (const s of [-1, 1]) { k.box([0.012, 0.1, 0.012], [s * 0.05, 0.1, -0.08], darken(c, 0.3), [0.5, 0, s * 0.4]); k.box([0.1, 0.012, 0.012], [s * 0.06, 0.15, -0.02], '#a89a7a', [0, 0.3 * s, 0.3 * s]); }
      break;
    case 'dragon':
      k.box([0.03, 0.03, 0.34], [0, 0.26, 0], c as Tone).blob(0.045, [0, 0.27, 0.19], lighten(c, 0.2), [1, 1, 1], 0);
      for (const s of [-1, 1]) { k.blob(0.02, [s * 0.025, 0.285, 0.2], '#1a1a1a', [1, 1, 1], 0); wings.push(new Kit().box([0.2, 0.01, 0.07], [s * 0.12, 0.275, 0.04], lighten(c, 0.55)).build(), new Kit().box([0.17, 0.01, 0.06], [s * 0.1, 0.275, -0.06], lighten(c, 0.55)).build()); }
      break;
    case 'snail':
      k.blob(0.05, [0, 0.04, 0.04], '#c8c2b0', [0.8, 0.5, 1.8], 0).blob(0.085, [0, 0.11, -0.03], c as Tone, [1, 1, 1], 0).blob(0.05, [0, 0.14, -0.03], darken(c, 0.2), [1, 1, 1], 0);
      for (const s of [-1, 1]) k.box([0.01, 0.07, 0.01], [s * 0.025, 0.09, 0.11], '#c8c2b0');
      break;
    case 'crawler':
      for (let i = 0; i < 6; i++) k.blob(0.05 - Math.abs(i - 2) * 0.004, [0, 0.06, 0.15 - i * 0.07], i % 2 ? c as Tone : lighten(c, 0.18), [1.2, 0.7, 0.9], 0);
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.box([0.07, 0.01, 0.01], [s * 0.07, 0.03, 0.15 - i * 0.07], '#2a2220');
      if (horror) k.blob(0.02, [0, 0.1, 0.17], '#fff0b0', [1, 1, 1], 0);
      break;
    case 'cricket':
      k.blob(0.05, [0, 0.12, -0.02], c as Tone, [0.9, 0.85, 1.8], 0).blob(0.04, [0, 0.14, 0.11], lighten(c, 0.15), [1, 1, 1], 0);
      for (const s of [-1, 1]) { k.box([0.01, 0.01, 0.2], [s * 0.025, 0.2, 0.19], '#2a2220', [0.4, s * 0.2, 0]); k.box([0.014, 0.1, 0.014], [s * 0.05, 0.1, -0.04], darken(c, 0.3), [-0.5, 0, s * 0.25]); }
      if (id === 'mourning_mantis' || id === 'chitin_priest' || id === 'forest_mantis') for (const s of [-1, 1]) k.box([0.012, 0.012, 0.1], [s * 0.025, 0.2, 0.15], darken(c, 0.2), [0.3, 0, 0]);
      break;
    case 'worm':
      for (let i = 0; i < 8; i++) k.blob(0.04 - i * 0.002, [Math.sin(i * 0.9) * 0.025, 0.045, 0.16 - i * 0.05], i % 2 ? c as Tone : lighten(c, 0.15), [1, 0.9, 1.1], 0);
      if (id === 'wick_worm') k.blob(0.02, [0, 0.08, -0.22], '#ffd877', [1, 1, 1], 0);
      if (id === 'void_worm') k.blob(0.03, [0, 0.07, 0.17], '#e8e0a0', [1, 1, 1], 0);
      break;
  }
  const group = new THREE.Group();
  group.add(k.build());
  wings.forEach((w) => group.add(w));
  return { group, wings };
}
export const isCrawlerForm = (id: string): boolean => { const f = BUG_FORM[id]; return f === 'beetle' || f === 'spider' || f === 'snail' || f === 'crawler' || f === 'worm' || f === 'cricket' || f === 'hopper' || !!SEA_FORM[id]; };

/** Sea creature mesh, nose toward +X, ~1 unit long (same convention as fishMesh). */
export function seaMesh(id: string, color: string): THREE.Mesh {
  const form: SeaForm = SEA_FORM[id] ?? 'shell';
  const k = new Kit();
  const c = color as Tone, lo = darken(color, 0.25), hi = lighten(color, 0.35);
  switch (form) {
    case 'star': {
      const arms = id === 'sun_star' ? 11 : id === 'seven_armed_star' ? 7 : 5;
      k.blob(0.13, [0, 0.05, 0], c, [1, 0.45, 1], 0);
      for (let i = 0; i < arms; i++) { const a = (i / arms) * Math.PI * 2; k.box([0.34, 0.05, 0.075], [Math.cos(a) * 0.19, 0.04, Math.sin(a) * 0.19], i % 2 ? c : lo, [0, -a, 0]); k.blob(0.02, [Math.cos(a) * 0.3, 0.075, Math.sin(a) * 0.3], hi, [1, 1, 1], 0); }
      if (id === 'seven_armed_star') k.blob(0.04, [0, 0.11, 0], '#ffd877', [1, 1, 1], 0);
      break;
    }
    case 'urchin':
      k.blob(0.2, [0, 0.2, 0], lo, [1, 0.9, 1], 1);
      for (let i = 0; i < 26; i++) { const th = Math.acos(1 - (i + 0.5) / 13), ph = i * 2.4; k.cyl(0.002, 0.2, [Math.sin(th) * Math.cos(ph) * 0.26, 0.2 + Math.cos(th) * 0.22, Math.sin(th) * Math.sin(ph) * 0.26], i % 3 ? c : hi, 4, 0.012, [Math.sin(th) * Math.sin(ph) * 1.1, 0, -Math.sin(th) * Math.cos(ph) * 1.1]); }
      break;
    case 'jelly':
      k.blob(0.22, [0, 0.3, 0], c, [1.15, 0.7, 1.15], 1).blob(0.14, [0, 0.33, 0], hi, [1, 0.6, 1], 1);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.cyl(0.012, 0.42 + (i % 3) * 0.08, [Math.cos(a) * 0.12, 0.05, Math.sin(a) * 0.12], i % 2 ? hi : c, 4, 0.004); }
      if (id === 'ghost_jelly' || id === 'abyssal_jelly') k.blob(0.045, [0.12, 0.34, 0], '#ffd877', [1, 1, 1], 0);
      break;
    case 'crab':
      k.blob(0.2, [0, 0.12, 0], c, [1.3, 0.5, 1], 1).blob(0.12, [0, 0.16, 0], hi, [1.1, 0.4, 0.9], 0);
      for (const s of [-1, 1]) {
        k.blob(0.09, [0.3, 0.14, s * 0.22], lo, [1.3, 0.8, 1], 0).box([0.1, 0.03, 0.04], [0.4, 0.14, s * 0.2], hi, [0, s * 0.3, 0]);
        k.blob(0.02, [0.2, 0.22, s * 0.07], '#fffdf2', [1, 1, 1], 0);
        for (let i = 0; i < 3; i++) k.box([0.04, 0.025, 0.2], [-0.08 + i * 0.1, 0.07, s * 0.28], lo, [s * 0.5, 0, 0]);
      }
      if (id === 'hermit_crab') k.blob(0.14, [-0.12, 0.26, 0], '#d8c8a0', [1, 1.1, 1], 0);
      if (id === 'horseshoe_crab') { k.blob(0.26, [0.1, 0.09, 0], c, [1.2, 0.4, 1.4], 1); k.cyl(0.01, 0.4, [-0.4, 0.08, 0], lo, 4, 0.01, [0, 0, Math.PI / 2]); }
      break;
    case 'octo':
      k.blob(0.2, [0.05, 0.3, 0], c, [1.1, 1.2, 1], 1);
      for (const s of [-1, 1]) k.blob(0.05, [0.2, 0.34, s * 0.1], '#fff0b0', [1, 1, 1], 0).blob(0.022, [0.24, 0.34, s * 0.1], '#101018', [1, 1, 1], 0);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.cyl(0.04, 0.42, [-0.1 + Math.cos(a) * 0.16, 0.12, Math.sin(a) * 0.16], i % 2 ? lo : c, 5, 0.012, [Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8]); }
      if (id === 'blue_ringed_octopus' || id === 'abyssal_octopus') for (let i = 0; i < 5; i++) k.blob(0.022, [-0.04 + i * 0.05, 0.43, (i % 2 - 0.5) * 0.14], id === 'abyssal_octopus' ? '#e8e0a0' : '#5ad0ff', [1, 0.5, 1], 0);
      break;
    case 'shell':
      if (id === 'razor_clam') { k.box([0.5, 0.07, 0.1], [0, 0.06, 0], c); k.box([0.5, 0.025, 0.07], [0, 0.1, 0], hi); }
      else if (id === 'scallop') { k.cyl(0.22, 0.08, [0, 0.08, 0], c, 10, 0.16, [0, 0, 0]); for (let i = 0; i < 5; i++) k.box([0.02, 0.09, 0.3], [0.04 + i * 0.01, 0.1, -0.12 + i * 0.06], hi, [0, 0, 0]); for (let i = 0; i < 4; i++) k.blob(0.02, [0.22, 0.08, -0.1 + i * 0.07], '#6ad0ff', [1, 1, 1], 0); }
      else if (id === 'moon_snail' || id === 'hollow_nautilus') { k.blob(0.2, [0, 0.2, 0], c, [1.1, 1, 0.8], 1).blob(0.12, [0, 0.24, 0.04], hi, [1, 1, 0.7], 0).blob(0.09, [0.06, 0.28, 0.1], lo, [1, 1, 0.7], 0); k.blob(0.07, [0.22, 0.08, 0], '#d8c8a8', [1.4, 0.7, 1], 0); if (id === 'hollow_nautilus') for (let i = 0; i < 6; i++) k.cyl(0.004, 0.2, [0.3, 0.1, (i - 2.5) * 0.04], '#e8dcc0', 3, 0.004, [0, 0, Math.PI / 2]); }
      else { k.blob(0.22, [0, 0.12, 0], c, [1.2, 0.55, 0.9], 1).box([0.4, 0.015, 0.02], [0, 0.17, 0], hi); }
      break;
    case 'slug':
      k.blob(0.2, [0, 0.1, 0], c, [1.8, 0.55, 0.8], 1).blob(0.09, [0.22, 0.12, 0], hi, [1, 0.8, 0.9], 0);
      for (const s of [-1, 1]) { k.cyl(0.008, 0.12, [0.3, 0.2, s * 0.05], '#ffd877', 4, 0.012); }
      for (let i = 0; i < 7; i++) k.cyl(0.002, 0.13, [-0.18 + i * 0.07, 0.18, ((i % 2) - 0.5) * 0.12], i % 2 ? hi : lo, 4, 0.02);
      if (id === 'drowned_cherub') for (const s of [-1, 1]) k.blob(0.024, [0.12, 0.2, s * 0.06], '#fffdf2', [1, 1, 1], 0).blob(0.012, [0.14, 0.2, s * 0.06], '#101018', [1, 1, 1], 0);
      break;
    case 'worm':
      for (let i = 0; i < 9; i++) k.blob(0.045, [0.4 - i * 0.1, 0.05 + Math.abs(Math.sin(i * 1.2)) * 0.04, Math.sin(i * 0.8) * 0.06], i % 2 ? c : lo, [1.3, 0.9, 1], 0);
      if (id === 'sea_pen_lamp' || id === 'choir_polyp') { k.cyl(0.04, 0.5, [0, 0.25, 0], lo, 5, 0.025); for (let i = 0; i < 8; i++) k.blob(0.03, [(i % 2 - 0.5) * 0.14, 0.34 + i * 0.03, 0], hi, [1, 1, 1], 0); }
      break;
    case 'horse':
      k.blob(0.12, [0, 0.38, 0], c, [0.8, 1.4, 0.8], 0).blob(0.1, [0.1, 0.55, 0], hi, [1, 1, 0.9], 0).box([0.18, 0.04, 0.04], [0.24, 0.55, 0], lo);
      for (let i = 0; i < 4; i++) k.blob(0.07 - i * 0.012, [-0.04 - i * 0.015, 0.22 - i * 0.07, 0], i % 2 ? lo : c, [1, 1, 1], 0);
      k.blob(0.03, [0.15, 0.6, 0.06], '#fffdf2', [1, 1, 1], 0).blob(0.015, [0.16, 0.6, 0.065], '#101018', [1, 1, 1], 0);
      break;
    case 'ray':
      k.blob(0.3, [0, 0.06, 0], c, [1.3, 0.2, 1.3], 1).blob(0.12, [0.32, 0.08, 0], hi, [1.4, 0.4, 0.9], 0).cyl(0.012, 0.6, [-0.55, 0.05, 0], lo, 4, 0.006, [0, 0, Math.PI / 2]);
      break;
  }
  return k.build();
}
