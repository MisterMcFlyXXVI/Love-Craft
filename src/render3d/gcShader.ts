import * as THREE from 'three';

/**
 * Shared uniforms for the GC look. Mutate `.value` every frame - never rebuild materials.
 *   uCurve  : cylinder "rolling log" curvature (view-space drop per depth^2). Animal-Crossing-ish ~0.004.
 *   uCenter : view depth that stays flat (the crest of the log). The camera rig sets it to the player's depth.
 *   uDread  : 0..1 (gameState.dread / 100). Drives curvature warp, wobble and the ochre/bone colour shift.
 *   uTime   : seconds.
 *   uOil    : 0..1 strength of the oil-slick iridescence on materials flagged `gcOil`.
 */
export const gcUniforms = {
  uCurve: { value: 0.004 },
  uCenter: { value: 12 },
  uDread: { value: 0 },
  uTime: { value: 0 },
  uOil: { value: 0.25 },
};

const HEADER = /* glsl */ `
uniform float uCurve;
uniform float uCenter;
uniform float uDread;
uniform float uTime;
uniform float uOil;
varying vec2 vGcWorld;
`;

// Fragment side: runs AFTER map + vertex colour are multiplied in, so it shifts textured terrain too.
// Pull toward sickly ochre, then toward bone at high Dread.
const FRAG_SHIFT = /* glsl */ `
{
  float gcL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  vec3 gcOchre = vec3(1.00, 0.82, 0.42) * gcL * 1.12;
  vec3 gcBone  = vec3(0.94, 0.89, 0.74) * (0.30 + 0.70 * gcL);
  vec3 gcSick  = mix(gcOchre, gcBone, smoothstep(0.55, 1.0, uDread));
  diffuseColor.rgb = mix(diffuseColor.rgb, gcSick, clamp(uDread * 0.85, 0.0, 0.85));
}
`;

const OIL = /* glsl */ `
{
  float gcN = sin(vGcWorld.x * 1.7 + uTime * 0.45) + sin(vGcWorld.y * 2.1 - uTime * 0.33)
            + sin((vGcWorld.x + vGcWorld.y) * 1.1 + uTime * 0.21);
  vec3 gcIrid = 0.5 + 0.5 * cos(6.2831853 * (gcN * 0.16 + vec3(0.0, 0.33, 0.67)));
  float gcBand = smoothstep(0.25, 0.9, 0.5 + 0.5 * sin(gcN * 2.3 + uTime * 0.3));
  vec3 gcSlick = diffuseColor.rgb * 0.8 + (gcIrid * vec3(0.55, 0.8, 0.75) + vec3(0.0, 0.04, 0.06)) * 0.28;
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
gl_Position = projectionMatrix * mvPosition;
`;

export interface GcShaderOptions {
  /** Vertical swell for water (needs >= 2 segments per tile). */
  wave?: boolean;
  /** Oil-slick iridescence on top of the base colour. */
  oil?: boolean;
}

/** Patch a MeshLambert/MeshBasic material with the rolling-log vertex shader + Dread colour shift. */
export function applyGcShader<T extends THREE.Material>(material: T, opts: GcShaderOptions = {}): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, gcUniforms);
    const wave = opts.wave
      ? `transformed.y += (sin(transformed.x * 2.1 + uTime * 1.3) + sin(transformed.z * 1.7 - uTime * 1.1)) * 0.035;`
      : '';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${HEADER}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${wave}\nvGcWorld = (modelMatrix * vec4(transformed, 1.0)).xz;`)
      .replace('#include <project_vertex>', PROJECT);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEADER}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${opts.oil ? OIL : ''}\n${FRAG_SHIFT}`);
  };
  material.customProgramCacheKey = () => `gc-rolling-log-v2-${opts.wave ? 'w' : ''}${opts.oil ? 'o' : ''}`;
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
