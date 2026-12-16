import * as THREE from 'three';

/**
 * Shared uniforms for the GC look. Mutate `.value` every frame - never rebuild materials.
 *   uCurve : cylinder "rolling log" curvature (view-space drop per depth^2). ~0.0016 = Animal Crossing.
 *   uDread : 0..1 (gameState.dread / 100). Drives curvature warp, wobble and the ochre/bone colour shift.
 *   uTime  : seconds.
 */
export const gcUniforms = {
  uCurve: { value: 0.0016 },
  uDread: { value: 0 },
  uTime: { value: 0 },
};

const HEADER = /* glsl */ `
uniform float uCurve;
uniform float uDread;
uniform float uTime;
`;

// Dread colour shift: pull vertex colours toward sickly ochre, then toward bone at high Dread.
const COLOR_SHIFT = /* glsl */ `
#ifdef USE_COLOR
  {
    float l = dot(vColor.rgb, vec3(0.299, 0.587, 0.114));
    vec3 ochre = vec3(1.00, 0.82, 0.42) * l * 1.15;
    vec3 bone  = vec3(0.94, 0.89, 0.74) * (0.30 + 0.70 * l);
    vec3 sick  = mix(ochre, bone, smoothstep(0.55, 1.0, uDread));
    vColor.rgb = mix(vColor.rgb, sick, clamp(uDread * 0.85, 0.0, 0.85));
  }
#endif
`;

// Replaces <project_vertex>. Bends the world in VIEW space so the curve is always relative to the
// camera: as the camera follows the player, the ground appears to roll over a log.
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
  // Dread warps the log: tighter radius, plus a slow sideways roll and breathing ripple.
  float curve = uCurve * (1.0 + uDread * 2.2);
  mvPosition.y -= curve * depth * depth;
  mvPosition.x += uDread * 0.045 * sin(depth * 0.35 + uTime * 0.6) * depth * 0.1;
  mvPosition.y += uDread * 0.05 * sin(depth * 0.9 - uTime * 0.8);
}
gl_Position = projectionMatrix * mvPosition;
`;

/** Patch a MeshLambert/MeshBasic material with the rolling-log vertex shader + Dread colour shift. */
export function applyGcShader<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, gcUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${HEADER}`)
      .replace('#include <color_vertex>', `#include <color_vertex>\n${COLOR_SHIFT}`)
      .replace('#include <project_vertex>', PROJECT);
  };
  material.customProgramCacheKey = () => 'gc-rolling-log-v1';
  return material;
}

/** Drive the look from game state: call once per frame. */
export function setGcLook(dread01: number, timeSec: number): void {
  gcUniforms.uDread.value = THREE.MathUtils.clamp(dread01, 0, 1);
  gcUniforms.uTime.value = timeSec;
}
