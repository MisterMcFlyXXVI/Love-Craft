---
name: bpy-glb-modeler
description: "Author, change and validate Drowned Hollow's low-poly vertex-coloured GameCube-style .glb props with headless Blender (scripts/bpy/bake_eldritch_props.py), including baked vertex ambient occlusion, triangle budgets, and the GitHub Actions bake workflow. Use when adding or editing any 3D model asset."
---

# bpy GLB Modeler

Props are **code, not hand-made files**: `scripts/bpy/bake_eldritch_props.py` builds each one from boxes/cones/icospheres, paints palette colours, bakes AO into vertex colours, exports `public/models/<name>.glb`, and validates it. CI (`.github/workflows/bake-models.yml`) runs it with `blender -b -P ...` and commits the GLBs.

## Models
`cottage`, `reliquary`, `villager`, `pine_tree`, `altar`, `dock`. Budgets (triangles) live in `MODELS` in the baker (villager 1100, body only) and are enforced by the script. The villager is a recipe (`scripts/recipes/gen.mjs`): keep its limb shells inside the rig bands documented there (see `src/render3d/charRig.ts`).

Lineage anatomy (`kin_*`: fins, gills, mantle, plates, cape, beard, horns, tendrils) is baked from `scripts/recipes/kin.mjs` -> `src/render3d/recipes/kin.json`. To change one: edit the `.mjs`, `node scripts/recipes/kin.mjs`, bake that name, `npm test` (`tests/kin.test.mjs` checks sockets, clearances, thickness and stale GLBs).
- Shapes are `rings` ops (explicit cross-sections computed once in the `.mjs`), so GLB and procedural twin cannot drift. Skull, sockets and limb bands come from `recipes/rig.json`; never hard-code them.
- Colours are **tint masks**, not palette colours: `hide()` = red, `accent()` = green, `trim()` = blue. `kinRig.ts` recolours them per character, so do not paint a kin part with a real colour.

## Adding or changing a model
1. Write `model_<name>(k)` using the `Kit` helpers: `box(size, loc, color, rot)`, `cyl(radius, height, loc, color, segs, rot, top_radius)` (top_radius 0 = cone), `blob(radius, loc, color, scale, subdiv)`, `gable(w, d, h, loc, color, rot)`. Colours are keys of `PALETTE`.
2. Register it in `MODELS = {name: (builder, tri_budget)}`.
3. Add the **procedural twin** in `src/render3d/proceduralModels.ts` and `MODEL_NAMES` follows automatically. Same palette keys, same dimensions. (Blender is Z-up/front = -Y; three is Y-up/front = +Z.)
4. Bake locally, then run the visual gate (below).

## Hard rules (all enforced or verified)
- 1 unit = 1 tile; origin at footprint centre on the ground. Characters ~1.2 tall, trees ~2.4, cottage ~2.2.
- **Faceted, flat-shaded, chunky.** Cylinders 5-8 segments, icospheres subdiv 1-2. No smooth shading in the bake, no bevels, subdivision modifiers, or tiny greeble that vanishes at 480x320. (Character bodies get runtime `smoothNormals()` in `charRig.ts`; heads are runtime-only `charHeads.ts` meshes.)
- **Vertex colours only** for props, buildings, terrain, trees and character bodies. No UVs, no images, no texture slots. `validate_glb` fails the build on `TEXCOORD_0`, textures, a missing `COLOR_0`, or a blown budget.
- **Faces are the exception, and they are not baked.** Character heads are smooth runtime meshes (`src/render3d/charHeads.ts`) with a 64/128px NearestFilter expression atlas on a face shell; never sculpt eyes/brows/mouths into a GLB. If a head is ever baked, add it to `FACE_TEXTURED` in the baker: only those models may carry `TEXCOORD_0` and one Nearest-sampled atlas (COLOR_0 and the budget still apply).
- Colours are authored in sRGB hex and stored **linear** in a `FLOAT_COLOR` layer. Do not use bmesh's `color` layer (8-bit sRGB-encoded: it gets gamma-converted twice and the models export near-black; this bit us once).
- AO is multiplied into the colour (`bake_vertex_ao`: 32 deterministic hemisphere rays per face corner + a low-height ground-bounce darkening). It is deterministic, so unchanged models produce byte-identical GLBs and CI makes no spurious commits.
- Keep happy, warm, saturated palettes. The Dread shader (`gcShader.ts`) does the sickly ochre/bone shift at runtime; do not bake horror colours into the base models.

## Running it
- Real Blender: `npm run bake:models` (or `blender -b -P scripts/bpy/bake_eldritch_props.py -- cottage` for one model).
- No Blender available (e.g. a cloud sandbox): `python -m venv v && v/bin/pip install bpy` then `v/bin/python -I scripts/bpy/bake_eldritch_props.py`. `-I` matters because the script directory is itself named `bpy`. The script imports `bpy` before `bmesh` for the pip module.
- The exporter kwarg for vertex colours changed across Blender versions; `export_glb()` tries the variants in order. If a Blender upgrade breaks export, extend that list, do not drop validation.

## Verify
`npm run verify:models` renders the GLBs and `node scripts/verify_3d.mjs --page "models.html?source=procedural" --out verify_shots/proc` renders the fallbacks. They should look like twins. Read the PNGs.
