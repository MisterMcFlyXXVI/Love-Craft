---
name: gc-threejs-renderer
description: "Build and modify Drowned Hollow's GameCube-era 3D renderer in Three.js: fixed high-angle camera, rolling-log curvature vertex shader, NearestFilter 64/128px painted textures, vertex-coloured low-poly GLBs, blob shadows, warm lantern lighting, and the Dread-driven Lovecraftian warp. Use for any work under src/render3d/ or any change to how the world looks in 3D."
---

# GC Three.js Renderer

The look is **Animal Crossing (2001/2002) diorama + creeping cosmic horror**. The rules live in `CLAUDE.md` ("GameCube 3D Visual Rules"); this skill is how to apply them. Pair it with `threejs-shaders`, `threejs-lighting`, `threejs-textures`, `threejs-loaders` and `threejs-performance` for API detail (written for three r186, which this repo uses).

## Files you own
| File | Job |
|---|---|
| `src/render3d/gcShader.ts` | `gcUniforms` (`uCurve`, `uCenter`, `uDread`, `uTime`, `uOil`), `applyGcShader(material, {wave, oil})`, `setGcLook(dread01, t, centerDepth)`, `projectBent()` |
| `src/render3d/world3d.ts` | `World3D.create(canvas, labelRoot)`, `.render(rc, vw, vh)`, `.pickTile(x, y, loc)`: camera rig, actors, sky/lights, labels, character rigs |
| `src/render3d/terrain.ts` | Peninsula tile meshes (per-surface merged, world-aligned UVs), cliffs, tide water, foam, puddles; `buildInterior()` |
| `src/render3d/pixelTextures.ts` | 64x64 per-pixel painters: grass, hex cobble, sand, planks, flagstone, cliff, water, foam |
| `src/render3d/propModels.ts` | Procedural landmarks/furniture/pickups/lurkers (`Kit`-based); `dreadFx.ts` eyes + tendrils |
| `src/render3d/charRig.ts` | Splits the shared villager body into core + four limb pivots (`rigBody`, `pose`, `smoothNormals`, `toLimb`) |
| `src/render3d/charHeads.ts` | Smooth ACNH runtime heads: skull + `headShell` hair/hat shells, 128px 4-expression face atlas on a face shell (`setExpr`), per-villager `headLookFor` |
| `src/render3d/gcMaterial.ts` | `gcVertexMaterial()` (shared Lambert + vertex colours), `gcTexture(canvas)` (64/128 + Nearest), `makeBlobShadow(r)` |
| `src/render3d/models.ts` | `loadModel(name)` -> baked `public/models/<name>.glb`, else procedural fallback |
| `src/render3d/proceduralModels.ts` | Three.js twins of the Blender props (keep in sync with `scripts/bpy/bake_eldritch_props.py`) |
| `src/render3d/modelViewer.ts` + `models.html` | Dev gallery; the target for `scripts/verify_3d.mjs --page models.html` |

## Recipe: camera
Perspective, **not** orthographic. `fov ~40`, pitch **36 degrees** down (keep it within 32-40), fixed yaw, follows the player with a little lerp. Never orbit or let the player rotate it.
```ts
const PITCH = THREE.MathUtils.degToRad(36);
camera.position.set(p.x, p.y + Math.sin(PITCH) * dist, p.z + Math.cos(PITCH) * dist);
camera.lookAt(p.x, p.y + 0.5, p.z + 0.4);
```

## Recipe: rolling-log shader
Every world material goes through `applyGcShader(mat)`. It replaces `#include <project_vertex>` and bends **view space**: `mvPosition.y -= uCurve * (depth - uCenter)^2` where `depth = -mvPosition.z` and `uCenter` is the camera-to-player distance (set every frame by the rig), so the crest of the log stays under the player. The Dread colour shift runs in the **fragment** shader after map x vertex colour, so textured terrain shifts too. Opt-in flags: `{wave:true}` vertical swell, `{oil:true}` oil-slick iridescence. Rules:
- The bend is per-vertex. **Ground/water/plazas must be tessellated** (>= ~1 vertex per tile). A 4-vertex plane will not curve.
- **Anything that sits on the world uses the shader too** (blob shadows, decals, water). Otherwise it slides off its prop.
- One shared `gcUniforms` object. Per frame call `setGcLook(state.dread / 100, timeSec)`. Never recompile materials to change Dread.
- `customProgramCacheKey` is `gc-rolling-log-v10-<flags>`; bump it if you edit the GLSL.
- Characters use `gcActorMaterial()` / `asActor(root)` (same Lambert plus the `ACTOR` block: soft knee on direct light, cool rim/fill for dark cloth, strength `uActor`). World props keep `gcVertexMaterial()`. Do not clone either per character.
- Lineage anatomy is assembled by `kinRig.ts` from baked `kin_*` GLBs; `npcDress.ts` holds garments and hats only.
- Keep **light count constant** (player light + 2 pooled lights): changing the number of lights recompiles every Lambert material.
- **No puddle or water reflections.** Puddles/tidepools are plain wet decals. Only the Sanctum mirror eyes read `rc.history`; do not add mirror/stencil water passes.

## Recipe: textures (painted pixel-art, not PBR)
Draw 64x64 or 128x128 canvases (or PNGs) and wrap with `gcTexture()`: `NearestFilter` mag + min, no mipmaps, `SRGBColorSpace`, `RepeatWrapping`. Subjects: clover-speckled grass, hexagonal cobblestone plazas, weathered timber planks, corrugated tin roofs, wide-eyed chibi faces (big white eyes, dark pupils, blush dots). Props mostly need **no texture at all**: they use vertex colours. Character faces are the exception: features are painted into the face atlas (`charHeads.ts`), never modelled as protruding lid/brow/cheek geometry. Never use `LinearFilter`, mipmaps, normal maps, roughness/metalness maps, or textures larger than 128.

## Recipe: lighting
`MeshLambertMaterial` only (no Standard/Physical). One warm `DirectionalLight` (~`#fff1c9`) + a `HemisphereLight` sky/ground. Lantern pools = small warm `PointLight`s (cap ~4 active) or baked additive discs. **No shadow maps**: grounding is `makeBlobShadow()` under every character and tree. No bloom, SSAO or PBR post.

## Dread mapping (0-100 -> `uDread` 0-1)
| Dread | Look |
|---|---|
| 0-25 | Pure cozy diorama. Saturated palette, no wobble, no colour grade (identity). |
| 25-60 | Curvature tightens, faint wobble. Hue-shift begins: bruised teal-indigo fog and shadows, overcast slate mids, tarnished copper highlights and warm copper lantern pools. Saturation is retained. |
| 60-85 | Strongly warped horizon, bioluminescent chartreuse mids, deep violet-slate shadows, lantern-lit crimson highlights; eyes begin opening on tree bark and rooftops, choppier oil-slick water. |
| 85-100 | Maximum warp, chartreuse/violet/crimson grade at full weight, many eyes, darker choppy oil-slick water (no mirror reflections). Still no grayscale wash-out. |
`gcShader.ts` `FRAG_SHIFT` implements the Pass A hue-shifting grade (ramp + added albedo chroma; cache key `gc-rolling-log-v10`). `src/data/dreadLook.ts` holds the shared palette (`DREAD_LOOK`, `dreadLookAt`, `dreadGradeRgb` CPU twin) used by fog/sun/hemi lights, ocean tint, glints, lantern pools, wings and UI vignette. **Never** pull all colour toward a flat ochre/bone grey. Eyes are a separate system keyed off `gcUniforms.uDread`.

Pass B festival lanterns (`render3d/festivalFx.ts`) pair warm amber and crimson paper with the same ramp: `festivalLanternTint(kind, dread01)` blends the base paper toward `dreadLookAt(dread01).lantern`, keeps saturation >= 0.5 at every Dread, and the strings use unlit `MeshBasicMaterial` paper plus additive pool/glow discs so festival light stays readable under the Dread 0/50/100 grade (never washed out, never grey). `presence` (0..1) fades the whole rig in/out; `World3D.festivalPresence` and `World3D.festivalStats` expose it. Keep new festival props built once at `buildWorld` (merged geometry, pooled lights in `lightSources` with seeds < 100) and only update materials/uniforms per frame.

## Don'ts
No 2D sprites/billboards for characters or props (particles and eye overlays excepted). No smooth-shaded high-poly meshes. No `antialias` reliance for crispness. No per-frame allocations in the render loop. Do not import `three` from the legacy 2D renderer files (`src/render/*`) until the 3D scene replaces them.

## Done = verified
Run `npm run typecheck` then the `webgl-visual-gate` skill at Dread 0, 50 and 100, and **look at the screenshots** before pushing.
