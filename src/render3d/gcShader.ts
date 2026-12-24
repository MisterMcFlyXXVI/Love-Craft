import * as THREE from 'three';

/**
 * Shared uniforms for the GC look. Mutate `.value` every frame - never rebuild materials.
 *   uCurve  : cylinder "rolling log" curvature (view-space drop per depth^2). Animal-Crossing-ish ~0.004.
 *   uCenter : view depth that stays flat (the crest of the log). The camera rig sets it to the player's depth.
 *   uDread  : 0..1 (gameState.dread / 100). Drives curvature warp, wobble and the Pass A hue-shifted colour grade
 *             (bruised teal/copper at mid Dread, chartreuse/violet/crimson at high Dread). Never a grayscale wash-out.
 *   uTime   : seconds.
 *   uOil    : 0..1 strength of the oil-slick iridescence on materials flagged `gcOil`.
 */
export const gcUniforms = {
  uCurve: { value: 0.0085 },
  uCenter: { value: 12 },
  uDread: { value: 0 },
  uTime: { value: 0 },
  uOil: { value: 0.25 },
  /** Water surface chop 0..1 (set by WeatherFx: calm morning vs Storm Tide). */
  uChop: { value: 0.1 },
  // Seasons (set by World3D from the season look; blended over a few seconds). Applied BEFORE the Dread shift,
  // so rising Dread bleaches every season toward ochre/bone instead of fighting it.
  uGrassTone: { value: new THREE.Color('#8fc16a') },
  uGrassMix: { value: 0.5 },
  uFoliTone: { value: new THREE.Color('#3f9a53') },
  uFoliMix: { value: 0.0 },
  uPave: { value: new THREE.Color('#ffffff') },
  uFrost: { value: 0 },
  /** Sightline clearance: player chest in VIEW space (xyz) + the player's ground height (w). Set by the camera rig. */
  uPlayerView: { value: new THREE.Vector4(0, 0, -20, 0) },
  /** 0..1 strength of the foreground screen-door fade (off by default; World3D enables it in play, never in the overview / gallery). */
  uSight: { value: 0 },
  /** Visual Pass 2 wind: 0..1 strength (weather breeze -> storm gusts) and the prevailing direction (world xz). */
  uWind: { value: 0.2 },
  uWindDir: { value: new THREE.Vector2(0.8, 0.6) },
  /** Pass 25: 0..1 strength of the character lighting block (night, plus a little with Dread). 0 = plain Lambert, so daylight is untouched. */
  uActor: { value: 0 },
  /** Rim / fill colour for characters after dark: moonlight at calm, bruised violet-teal as Dread climbs. */
  uActorRim: { value: new THREE.Color('#b9c6da') },
};

const HEADER = /* glsl */ `
uniform float uCurve;
uniform float uCenter;
uniform float uDread;
uniform float uTime;
uniform float uOil;
uniform float uChop;
uniform vec3 uGrassTone;
uniform float uGrassMix;
uniform vec3 uFoliTone;
uniform float uFoliMix;
uniform vec3 uPave;
uniform float uFrost;
uniform vec4 uPlayerView;
uniform float uSight;
uniform float uWind;
uniform vec2 uWindDir;
uniform float uActor;
uniform vec3 uActorRim;
varying vec2 vGcWorld;
varying float vGcH;
varying vec3 vGcView;
`;

// Visual Pass 2 wind sway. Geometry opts in with a per-vertex `aSway` amplitude (object units; 0 = rigid, and a geometry
// without the attribute reads 0). Cozy breeze when calm, gusty in storms; with Dread the plants stop agreeing with the
// wind and slowly writhe on their own. Applied to `transformed` before the rolling-log bend, so the bend still wins.
const SWAY = /* glsl */ `
if (aSway > 0.0) {
  vec3 swW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  float swP = dot(swW.xz, vec2(0.37, 0.23));
  float swGust = 0.55 + 0.45 * sin(uTime * 0.7 + swW.x * 0.11 + swW.z * 0.07);
  float swS = sin(uTime * (1.5 + uWind * 1.6) + swP) * swGust;
  vec2 swOwn = vec2(sin(swP * 5.0), cos(swP * 3.0));
  vec2 swDir = normalize(mix(uWindDir, swOwn, uDread * 0.85) + vec2(1e-4));
  float swA = aSway * (0.6 + uWind * 1.2);
  float swWrithe = uDread * sin(uTime * 0.45 + swP * 2.0) * 0.7;
  transformed.xz += swDir * swA * (swS * 0.65 + uWind * 0.45 + swWrithe);
  transformed.y -= swA * swA * 0.6;
}
`;

// Pixel-quantised speckle (1/10 tile cells) so frost and snow stay crisp like the 64px textures.
const SPECKLE = /* glsl */ `
float gcSpeckle(vec2 w) {
  vec2 q = floor(w * 10.0);
  return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453);
}
`;

const SEASON_GRASS = /* glsl */ `
{
  float sL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  vec3 sT = uGrassTone * (0.34 + sL * 1.85);                      // keeps the clover/moss detail of the texture
  diffuseColor.rgb = mix(diffuseColor.rgb, sT, uGrassMix);
  float sN = gcSpeckle(vGcWorld);
  float sF = uFrost * (0.5 + 0.5 * step(0.42, sN));              // rime on the blades, thicker in patches
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.88, 0.95) * (0.66 + sL * 0.7), sF * 0.7);
}
`;
const SEASON_PAVE = /* glsl */ `
{
  diffuseColor.rgb *= uPave;
  float sN = gcSpeckle(vGcWorld + 3.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.92, 0.98), uFrost * 0.34 * step(0.5, sN));
}
`;
const SEASON_FOLIAGE = /* glsl */ `
{
  float sL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  diffuseColor.rgb = mix(diffuseColor.rgb, uFoliTone * (0.3 + sL * 1.7), uFoliMix);
  float sN = gcSpeckle(vec2(vGcWorld.x + vGcH * 3.1, vGcWorld.y - vGcH * 2.3));
  float sM = uFrost * smoothstep(0.45, 1.5, vGcH) * (0.62 + 0.38 * step(0.35, sN));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0) * (0.78 + sL * 0.35), sM);
}
`;
const SEASON_ROOF = /* glsl */ `
{
  float sL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float sN = gcSpeckle(vec2(vGcWorld.x + vGcH * 3.1, vGcWorld.y - vGcH * 2.3));
  float sM = uFrost * smoothstep(1.0, 1.55, vGcH) * (0.7 + 0.3 * step(0.3, sN));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0) * (0.8 + sL * 0.3), sM);
}
`;
const SEASON_CODE: Record<string, string> = { grass: SEASON_GRASS, pave: SEASON_PAVE, foliage: SEASON_FOLIAGE, roof: SEASON_ROOF };

// Pass A Dread colour guardrail. Runs AFTER map + vertex colour are multiplied in, so it grades textured terrain too.
// Hue-shift, never grayscale: the luminance ramp turns bruise (teal-indigo shadow -> slate -> tarnished copper) at
// mid Dread and chartreuse/violet/crimson at high Dread, while the albedo's own chroma is ADDED BACK and lifted,
// so saturated colours stay saturated. CPU twin + tests: src/data/dreadLook.ts (`dreadGradeRgb`).
const FRAG_SHIFT = /* glsl */ `
{
  if (uDread > 0.0) {
    float gcL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    vec3 gcChroma = diffuseColor.rgb - gcL;
    // bruise ramp: teal-indigo shadow -> overcast slate -> tarnished copper highlights
    float gcS1 = smoothstep(0.0, 1.0, gcL) * 0.45;
    vec3 gcMid = mix(vec3(0.10, 0.16, 0.26), vec3(0.40, 0.46, 0.42), gcS1);
    gcMid = mix(gcMid, vec3(0.86, 0.56, 0.36), smoothstep(0.45, 1.0, gcL));
    // deep ramp: violet-slate shadow -> bioluminescent chartreuse -> lantern-lit crimson highlights
    vec3 gcDeep = mix(vec3(0.13, 0.08, 0.30), vec3(0.36, 0.58, 0.42), smoothstep(0.0, 0.5, gcL));
    gcDeep = mix(gcDeep, vec3(0.94, 0.40, 0.31), smoothstep(0.62, 1.0, gcL));
    vec3 gcRamp = mix(gcMid, gcDeep, smoothstep(0.5, 1.0, uDread));
    float gcGain = 0.45 + gcL * 0.85;
    float gcKeep = mix(0.95, 1.15, smoothstep(0.4, 1.0, uDread));
    vec3 gcOut = max(gcRamp * gcGain + gcChroma * gcKeep, vec3(0.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, gcOut, clamp(uDread * 0.82, 0.0, 0.82));
  }
  // Pass 23 silhouette floor: near-black cloth, bark and foliage shadow lift to a readable dark (never a flat black blob).
  // The lift is tinted, not grey: warm umber by day, bruised indigo as Dread climbs, so it reads as colour in shade.
  float gcFloorL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float gcFloor = max(0.0, 0.115 - gcFloorL);
  vec3 gcFloorTint = mix(vec3(1.0, 0.86, 0.74), vec3(0.62, 0.7, 1.15), smoothstep(0.0, 0.7, uDread));
  diffuseColor.rgb += gcFloor * gcFloorTint;
}
`;

const OIL = /* glsl */ `
{
  float gcN = sin(vGcWorld.x * 1.7 + uTime * 0.45) + sin(vGcWorld.y * 2.1 - uTime * 0.33)
            + sin((vGcWorld.x + vGcWorld.y) * 1.1 + uTime * 0.21);
  vec3 gcIrid = 0.5 + 0.5 * cos(6.2831853 * (gcN * 0.16 + vec3(0.0, 0.33, 0.67)));
  float gcBand = smoothstep(0.25, 0.9, 0.5 + 0.5 * sin(gcN * 2.3 + uTime * 0.3));
  vec3 gcSlick = diffuseColor.rgb * 0.8 + (gcIrid * vec3(0.5, 0.75, 0.7) + vec3(0.0, 0.04, 0.06)) * 0.2;
  diffuseColor.rgb = mix(diffuseColor.rgb, gcSlick, uOil * gcBand);
}
`;

// Replaces <project_vertex>. Bends the world in VIEW space so the curve is always relative to the
// camera: as the camera follows the player, the ground appears to roll over a log whose crest sits
// at the player.
const PROJECT = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
{
  float depth = max(0.0, -mvPosition.z);
  float off = depth - uCenter;
  // Dread warps the log: tighter radius, plus a slow sideways roll and breathing ripple.
  float curve = uCurve * (1.0 + uDread * 2.2);
  mvPosition.y -= curve * off * off;
  mvPosition.x += uDread * 0.045 * sin(depth * 0.35 + uTime * 0.6) * depth * 0.1;
  mvPosition.y += uDread * 0.05 * sin(depth * 0.9 - uTime * 0.8);
}
vGcView = mvPosition.xyz;
gl_Position = projectionMatrix * mvPosition;
`;

// Foreground sightline clearance: anything nearer the camera than the player, standing taller than the player's footing and
// overlapping the player on screen, is thinned with a 4x4 ordered dither (a GameCube-era screen-door, no blending/sorting).
const SIGHT = /* glsl */ `
if (uSight > 0.0) {
  float pd = -uPlayerView.z;
  float fd = -vGcView.z;
  if (fd < pd - 0.9 && vGcH > uPlayerView.w + 0.42) {
    vec2 sp = (vGcView.xy / max(fd, 0.1) - uPlayerView.xy / pd) * pd;   // screen offset, in tiles at the player's depth
    float e = length(vec2(sp.x / 1.15, (sp.y + 0.15) / 1.5));
    float a = uSight * (1.0 - smoothstep(0.55, 1.0, e)) * smoothstep(0.0, 1.2, pd - fd);
    if (a > 0.0) {
      vec2 q = mod(floor(gl_FragCoord.xy), 4.0);
      // 4x4 Bayer threshold
      float bt = (q.y < 1.0) ? (q.x < 1.0 ? 0.0 : q.x < 2.0 ? 8.0 : q.x < 3.0 ? 2.0 : 10.0)
               : (q.y < 2.0) ? (q.x < 1.0 ? 12.0 : q.x < 2.0 ? 4.0 : q.x < 3.0 ? 14.0 : 6.0)
               : (q.y < 3.0) ? (q.x < 1.0 ? 3.0 : q.x < 2.0 ? 11.0 : q.x < 3.0 ? 1.0 : 9.0)
               :               (q.x < 1.0 ? 15.0 : q.x < 2.0 ? 7.0 : q.x < 3.0 ? 13.0 : 5.0);
      if ((bt + 0.5) / 16.0 < a * 0.8) discard;
    }
  }
}
`;

// Pass 25 character lighting. (1) A soft knee on direct light: a lantern an arm's length away used to push skin past white and stain it
// yellow; above the knee, light is compressed and loses part of its tint, so the painted face keeps its contrast. (2) A cool fill and a
// silhouette rim, weighted toward dark cloth, so near-black robes separate from the night behind them and from their own layers.
const ACTOR = /* glsl */ `
if (uActor > 0.0) {
  vec3 acW = vec3(0.299, 0.587, 0.114);
  float acA = max(dot(diffuseColor.rgb, acW), 0.02);
  float acF = dot(reflectedLight.directDiffuse, acW) / acA;                    // light received, albedo divided out
  float acK = 0.42;
  float acX = max(0.0, acF - acK);
  float acC = min(acF, acK) + acX / (1.0 + acX * 2.6);                         // asymptote ~0.8
  vec3 acD = reflectedLight.directDiffuse * (acC / max(acF, 1e-3));
  acD = mix(acD, diffuseColor.rgb * acC, 0.62 * smoothstep(acK * 0.5, acK * 2.2, acF));
  reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, acD, uActor);
  vec3 acV = normalize(-vGcView);
  float acR = pow(1.0 - clamp(dot(normal, acV), 0.0, 1.0), 2.4);
  float acDark = 1.0 - smoothstep(0.05, 0.42, acA);                            // full on dark robes, almost nothing on skin and bone
  float acUp = 0.65 + 0.35 * normal.y;
  reflectedLight.indirectDiffuse += uActor * uActorRim * ((diffuseColor.rgb * 0.6 + 0.09) * acR * acUp * (0.16 + 0.84 * acDark) * 0.62 + diffuseColor.rgb * (0.08 + 0.16 * acDark));
}
`;

export interface GcShaderOptions {
  /** Pass 25: character surfaces (heads, bodies, dress, kin anatomy). */
  actor?: boolean;
  /** Vertical swell for water (needs >= 2 segments per tile). */
  wave?: boolean;
  /** Oil-slick iridescence on top of the base colour. */
  oil?: boolean;
  /** Seasonal recolour: meadow grass, paving/sand, tree foliage (snow caps) or building roofs (snow caps). */
  season?: 'grass' | 'pave' | 'foliage' | 'roof';
}

/** Patch a MeshLambert/MeshBasic material with the rolling-log vertex shader + Dread colour shift. */
export function applyGcShader<T extends THREE.Material>(material: T, opts: GcShaderOptions = {}): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, gcUniforms);
    const wave = opts.wave
      ? `transformed.y += (sin(transformed.x * 2.1 + uTime * (1.3 + uChop * 0.9)) + sin(transformed.z * 1.7 - uTime * (1.1 + uChop * 0.8)) + uChop * sin(transformed.x * 4.3 + transformed.z * 3.1 + uTime * 2.6)) * (0.03 + uChop * 0.07);`
      : '';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${HEADER}\nattribute float aSway;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY}\n${wave}\nvGcWorld = (modelMatrix * vec4(transformed, 1.0)).xz;\nvGcH = (modelMatrix * vec4(transformed, 1.0)).y;`)
      .replace('#include <project_vertex>', PROJECT);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEADER}\n${SPECKLE}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${SIGHT}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${opts.oil ? OIL : ''}\n${opts.season ? SEASON_CODE[opts.season] : ''}\n${FRAG_SHIFT}`);
    if (opts.actor) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${ACTOR}`);
  };
  material.customProgramCacheKey = () => `gc-rolling-log-v10-${opts.wave ? 'w' : ''}${opts.oil ? 'o' : ''}${opts.actor ? 'a' : ''}${opts.season ?? ''}`;
  return material;
}

/** Drive the look from game state: call once per frame. */
export function setGcLook(dread01: number, timeSec: number, centerDepth?: number): void {
  gcUniforms.uDread.value = THREE.MathUtils.clamp(dread01, 0, 1);
  gcUniforms.uTime.value = timeSec;
  if (centerDepth !== undefined) gcUniforms.uCenter.value = centerDepth;
}

/**
 * CPU twin of the vertex bend: project a world point to NDC exactly as the GPU does.
 * Used for nameplates, tile picking and anything DOM that must line up with the bent world.
 */
export function projectBent(p: THREE.Vector3, camera: THREE.PerspectiveCamera, out = new THREE.Vector3()): THREE.Vector3 {
  out.copy(p).applyMatrix4(camera.matrixWorldInverse);
  const depth = Math.max(0, -out.z);
  const off = depth - gcUniforms.uCenter.value;
  const d = gcUniforms.uDread.value;
  const t = gcUniforms.uTime.value;
  out.y -= gcUniforms.uCurve.value * (1 + d * 2.2) * off * off;
  out.x += d * 0.045 * Math.sin(depth * 0.35 + t * 0.6) * depth * 0.1;
  out.y += d * 0.05 * Math.sin(depth * 0.9 - t * 0.8);
  return out.applyMatrix4(camera.projectionMatrix);
}
