/**
 * Pass A: Dread colour guardrail. Dread escalates through HUE, not through a grayscale wash-out.
 *
 *   Dread 0   : warm coastal amber, bone and clear sea tones (identity: no grade is applied).
 *   Dread 50  : bruised teal-indigo shadows, overcast slate mids, tarnished copper highlights, crisp warm lantern pools.
 *   Dread 100 : bioluminescent chartreuse mids, deep violet-slate shadows, lantern-lit crimson highlights.
 *
 * The same palette feeds the world shader grade (`gcShader.ts` FRAG_SHIFT), fog / sun / hemi lights, the ocean
 * tint, water glints and the lantern pools. `dreadGradeRgb` is the pure CPU twin of the shader grade, used by tests
 * to prove saturation stays alive at every Dread level.
 */
export type Rgb = [number, number, number];

export interface DreadLook {
  /** Scene fog / sky framing colour. */
  fog: Rgb;
  /** Directional sunlight colour. */
  sun: Rgb;
  /** Hemisphere sky light colour. */
  hemiSky: Rgb;
  /** Hemisphere ground bounce colour. */
  hemiGround: Rgb;
  /** Deep ocean tint (season/weather water colour is blended toward this). */
  water: Rgb;
  /** Water glint / mote colour. */
  glints: Rgb;
  /** Lantern pool light colour. */
  lantern: Rgb;
}

/** Colour ramps per Dread stage. Values are linear-ish 0..1 RGB (Three's Color.setRGB space). */
export const DREAD_LOOK: { calm: DreadLook; bruised: DreadLook; abyss: DreadLook } = {
  calm: {
    fog: [0.80, 0.84, 0.78], sun: [1.0, 0.95, 0.79], hemiSky: [0.85, 0.9, 0.86], hemiGround: [0.45, 0.38, 0.30],
    water: [0.81, 0.89, 0.93], glints: [1.0, 0.97, 0.82], lantern: [1.0, 0.72, 0.40],
  },
  // bruise: teal-indigo / overcast slate / tarnished copper
  bruised: {
    fog: [0.20, 0.28, 0.37], sun: [0.88, 0.63, 0.44], hemiSky: [0.36, 0.51, 0.60], hemiGround: [0.17, 0.14, 0.27],
    water: [0.18, 0.39, 0.45], glints: [1.0, 0.76, 0.47], lantern: [1.0, 0.63, 0.38],
  },
  // deep: violet-slate / bioluminescent chartreuse / lantern-lit crimson
  abyss: {
    fog: [0.14, 0.10, 0.28], sun: [1.0, 0.50, 0.38], hemiSky: [0.50, 0.83, 0.55], hemiGround: [0.23, 0.11, 0.30],
    water: [0.21, 0.15, 0.44], glints: [0.78, 1.0, 0.48], lantern: [1.0, 0.40, 0.31],
  },
};

export type DreadStage = keyof typeof DREAD_LOOK;

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const mixRgb = (a: Rgb, b: Rgb, k: number): Rgb => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

/** Named stage for a 0..1 Dread value. */
export function dreadStageAt(dread01: number): DreadStage {
  const d = clamp01(dread01);
  return d < 0.28 ? 'calm' : d < 0.78 ? 'bruised' : 'abyss';
}

/** Interpolated palette: calm -> bruised over Dread 0..0.5, bruised -> abyss over 0.5..1. */
export function dreadLookAt(dread01: number): DreadLook {
  const d = clamp01(dread01);
  const a = DREAD_LOOK.calm, b = DREAD_LOOK.bruised, c = DREAD_LOOK.abyss;
  const k = d <= 0.5 ? smoothstep(0, 0.5, d) : 1;
  const k2 = smoothstep(0.5, 1, d);
  const out = {} as DreadLook;
  for (const key of Object.keys(a) as Array<keyof DreadLook>) {
    const mid = mixRgb(mixRgb(a[key], b[key], d <= 0.5 ? k : 1), c[key], k2);
    out[key] = mid;
  }
  return out;
}

/** Relative saturation (HSV S) of an RGB triple, 0..1. */
export function saturationOf([r, g, b]: Rgb): number {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return mx <= 1e-6 ? 0 : (mx - mn) / mx;
}

/** Chroma retention of the shader grade at a Dread level (rises with Dread; never bleaches). */
export const dreadChromaKeep = (dread01: number): number => mix(0.95, 1.15, smoothstep(0.4, 1.0, clamp01(dread01)));

/**
 * CPU twin of `gcShader.ts` FRAG_SHIFT. Grades the luminance ramp toward the Dread hue ramp and ADDS the
 * albedo's own chroma back, so saturated colours stay saturated instead of fading to ochre/bone grey.
 * Keep the constants in sync with FRAG_SHIFT in `src/render3d/gcShader.ts`.
 */
export function dreadGradeRgb(rgb: Rgb, dread01: number): Rgb {
  const d = clamp01(dread01);
  if (d <= 0) return [rgb[0], rgb[1], rgb[2]];
  const l = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
  const chroma: Rgb = [rgb[0] - l, rgb[1] - l, rgb[2] - l];
  // bruised ramp: teal-indigo shadow -> overcast slate -> tarnished copper light
  const midSlate = mix(0.0, 0.45, smoothstep(0.0, 1.0, l));
  let mid: Rgb = mixRgb([0.10, 0.16, 0.26], [0.40, 0.46, 0.42], midSlate);
  mid = mixRgb(mid, [0.86, 0.56, 0.36], smoothstep(0.45, 1.0, l));
  // deep ramp: violet-slate shadow -> chartreuse -> lantern crimson light
  let deep: Rgb = mixRgb([0.13, 0.08, 0.30], [0.36, 0.58, 0.42], smoothstep(0.0, 0.5, l));
  deep = mixRgb(deep, [0.94, 0.40, 0.31], smoothstep(0.62, 1.0, l));
  const k = smoothstep(0.5, 1.0, d);
  const ramp: Rgb = [mix(mid[0], deep[0], k), mix(mid[1], deep[1], k), mix(mid[2], deep[2], k)];
  const gain = 0.45 + l * 0.85;
  const keep = dreadChromaKeep(d);
  const w = Math.min(0.82, d * 0.82);
  const out: Rgb = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const graded = Math.max(0, ramp[i] * gain + chroma[i] * keep);
    out[i] = Math.min(1.5, mix(rgb[i], graded, w));
  }
  return out;
}
