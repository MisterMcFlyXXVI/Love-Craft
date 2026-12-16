---
name: webgl-visual-gate
description: "Visually verify Drowned Hollow's 3D output before pushing: run the headless Playwright/SwiftShader screenshot gate (scripts/verify_3d.mjs) at 390x844 and 480x320 across Dread levels, then actually look at the PNGs and judge them against the GameCube look checklist. Use after any renderer, shader, model or lighting change, and before every push that touches visuals."
---

# WebGL Visual Gate

Typecheck passing says nothing about whether the scene looks right. This gate makes you look. (For broader QA, see `threejs-qa-release` and `threejs-debug-profiler`.)

## Run
```bash
npm run verify:3d -- --dread 0,50,100              # the real game (autostarted), one shot set per Dread level
npm run verify:models                              # GC model gallery (models.html), GLB-or-fallback, both viewports
node scripts/verify_3d.mjs --page "/?autostart=1&loc=reliquary&donate=codling,grave_moth"   # interiors / states via URL hooks
node scripts/verify_3d.mjs --page "models.html?source=procedural" --out verify_shots/proc
node scripts/verify_3d.mjs --url http://localhost:5173 --page "/?debug=1"   # reuse a running dev server
```
Output: `verify_shots/<page>-<portrait|landscape>-<WxH>[-dreadNNN].png` plus `report.json`. The folder is git-ignored. It starts its own Vite server (port 5199) unless `--url` is given, and always stops it.

The script exits **1** on: no `<canvas>`, WebGL unavailable, any `pageerror` or `console.error`, a near-blank frame (< 8 distinct colours), or a > 97 % near-black frame. A green run only proves the frame is not broken. **Judging quality is your job.**

## Game URL hooks (src/main.ts)
`/?autostart=1` skips the title screen. Optional: `dread=0..100`, `minute=0..1439` (420 dawn, 810 afternoon, 1140 dusk, 1500 witching), `x`,`y` player tile coords, `loc=sanctum|reliquary`, `donate=itemId,...`, `tier=0..2`.

## Contract with the app
Set `window.__GC_READY__ = { ... }` (any truthy object) once the first 3D frame has been drawn; the script waits for it, prints it, and falls back to `--wait-ms` if it never appears. Honour `?dread=N` (0-100) so the gate can sweep Dread. Make the scene deterministic for screenshots (fixed time, no random motion at load) so diffs are meaningful.

## Look at the images
Open every PNG with the Read tool and check:
1. **Camera**: fixed high-angle perspective (~50 degrees), horizon visibly but gently curved, not a flat map and not top-down.
2. **Texels**: crisp, chunky, no blur or shimmering smear anywhere (NearestFilter, no mipmaps).
3. **Geometry**: faceted low-poly silhouettes, visible AO darkening in crevices and under eaves, **no flat 2D sprites or stick figures**.
4. **Light**: warm sun and lantern pools; soft blob shadows touching the base of every character and tree; nothing floating.
5. **Readable at 480x320**: props and villagers are identifiable at the small size, not mush.
6. **Dread 0**: cozy, saturated, charming. **Dread 50**: tighter curve, ochre drift. **Dread 100**: strongly warped horizon, bone/ochre desaturation, eyes on bark/roofs, lagging reflections. Dread 0 must never look sick; Dread 100 must never look cozy.
7. **Not black**: if props are near-black, suspect colour space (see `bpy-glb-modeler`: float colour layer) or missing lights.

State what you saw and what you fixed. Do not push visual changes you have not looked at.

## Environment notes
- Software GL: Chromium runs with `--use-angle=swiftshader`, so frames are slow-ish but pixel-faithful enough for layout/colour/shader checks. Do not judge frame rate here.
- Chromium lookup: Playwright's default, else `/opt/pw-browsers/chromium`, or set `VERIFY_CHROMIUM=/path/to/chrome`. Elsewhere run `npx playwright install chromium`.
- Use `--scale 2` only for shots a human will see; `1` (default) is fine for your own inspection.
- CI: the `verify-3d` job in `.github/workflows/bake-models.yml` runs the gallery after each bake and uploads `verify-shots` as an artifact.
