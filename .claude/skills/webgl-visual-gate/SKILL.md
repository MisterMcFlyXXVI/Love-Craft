---
name: webgl-visual-gate
description: "Visually verify Drowned Hollow's 3D output before pushing: run the headless Playwright/SwiftShader screenshot gate (scripts/verify_3d.mjs) at 390x844 and 480x320 across Dread levels, then actually look at the PNGs and judge them against the GameCube look checklist. Use after any renderer, shader, model or lighting change, and before every push that touches visuals."
---

# WebGL Visual Gate

Typecheck passing says nothing about whether the scene looks right. This gate makes you look. (For broader QA, see `threejs-qa-release` and `threejs-debug-profiler`.)

## Run
```bash
npm run verify:3d                                  # the real game (autostarted), Dread 0,50,100 + close-up/turnaround sheets
npm run verify:models                              # GC model gallery (models.html), GLB-or-fallback, both viewports
node scripts/verify_3d.mjs --page "/?autostart=1&loc=reliquary&donate=codling,grave_moth"   # interiors / states via URL hooks
node scripts/verify_3d.mjs --page "models.html?source=procedural" --out verify_shots/proc
node scripts/verify_3d.mjs --url http://localhost:5173 --page "/?debug=1"   # reuse a running dev server
```
Output: `verify_shots/<page>-<portrait|landscape>-<WxH>[-dreadNNN].png` plus `report.json`.
On the game page the run also does the **character close-up pass** (skip with `--no-chars`, run alone with `--chars-only`):
`verify_shots/chars/<shot>-<viewport>-dreadNNN.png` (player front / three-quarter / side walk / back, Obediah, Keziah chanting,
Zadok sweeping and from behind, Lavinia walking, Armitage seated, a night lantern shot and Obediah tending a lamp) and one labelled
contact sheet per Dread x viewport: `verify_shots/chars/sheet-<viewport>-dreadNNN.png`, plus a 4-angle turnaround sheet per Dread x viewport (`verify_shots/chars/turn-<viewport>-dreadNNN.png`). Both viewports use touch emulation (`hasTouch: true`). The folder is git-ignored. It starts its own Vite server (port 5199) unless `--url` is given, and always stops it. Pass 1 recovery checks also run on the game page (skip with `--chars-only`), plus a HUD guardrail (`hud-currency-<viewport>.png` with `&teeth=1234567890`: comma formatting fits without overflow/clipping and at most one proximity cue is visible, never standing nameplates) and the Pass 18 UI pass (`ui-dialogue-*`, `ui-backpack-*`, `ui-storage-*`, `ui-tool-wheel-*` at Dread 0/100, `ui-hud-cue-*`, `ui-catch-card-*`: custom fonts loaded, shaped dialogue plaque, satchel inspection tag, storage tabs/search, astrolabe wheel, two-row landscape HUD buttons at >=10.2px, catch card clear of touch controls), plus the Pass 20/22 pass (`ui-arrival-intro-*`, `ui-tutorial-step-*`, `ui-tutorial-done-*`, `ui-obediah-menu-*`, `ui-firsttide-catch-*` at every Dread x viewport: intro plaque fonts/flourishes/navigation, First-Tide cue with Obediah arrow + clearance, Skip persistence and Ledger Replay Intro, post-tutorial HUD clearance, Obediah tiered menu/sub-menus + fixed speech height across pages + `▾` hide, First-Tide wheel hook and catch handoff toast), plus the Pass 21 passport pass (`ui-passport-arrival-*`, `ui-passport-mirror-*` at every Dread x viewport and `passport/player-<angle>-*` + `passport/turn-*` four-angle turnarounds of the staged wave-haired player: plaque fonts/no clipping/locked pack chips, live preview changing with hair and turn buttons, saved name/birthday/sigil, Sanctum mirror prompt + E re-open + Cancel/Keep persistence, Dread 0/50/100 player turnarounds), plus the Pass 21 movement pass (`ui-move-*`, `ui-move-skid-*`, `ui-move-skid-cam-*` at every Dread x viewport: walk baseline + ramp, hold-`b` sprint, release skid -> clean settle to walk/stop, reversal skid, touch `B` placement and press mapping; live speeds come from `window.__GC_MOVE__()`, the staged skid shots use `&moveshot=skid`). Open those PNGs with the recovery/currency shots before pushing UI or movement work.

The script exits **1** on: no `<canvas>`, WebGL unavailable, any `pageerror` or `console.error`, a near-blank frame (< 8 distinct colours), or a > 97 % near-black frame. A green run only proves the frame is not broken. **Judging quality is your job.**

Pass A (Dread colour guardrail + Reliquary living wings) is judged by eye on top of that green run: compare the Dread 0 / 50 / 100 outdoor shots (`<page>-<viewport>-dreadNNN.png`) and check that saturation stays alive (bruised teal/copper at 50, chartreuse/violet/crimson at 100) instead of a grey ochre/bone wash. For the Reliquary wings, open `/?autostart=1&minute=810&freeze=1&loc=reliquary&donate=<ids>&x=7.5&y=4.2` (Atrium: fluttering moths/butterflies over the jar rows), `...&x=9.6&y=5.2` (pelagic / coastal / abyssal tanks) and `...&exhibit=atrium` (catalogue wing counts + `In storage` overflow cards) at both viewports.

Pass B (Drowned Lantern Festival) adds a dock / water / Reliquary-approach pass: `ui-festival-dock-*`, `ui-festival-water-*`, `ui-festival-reliquary-*` at every Dread x viewport plus `ui-festival-off-*` at Dread 0, staged with the runtime-only `&festival=1` override at 20:00 (`minute=1200`, frozen clock). It asserts `window.__GC_FESTIVAL__()` reports `active` + `reason: 'debug'`, `presence > 0.6`, `hanging > 40`, `drifting >= 12`, the entry toast on the dock shot, `claimed === 0`, and a stored save that stays at v13 with no claimed nights; `&festival=0` must report inactive and `presence <= 0.1`. Judge the shots by eye: amber/crimson strings over pier, plaza and approaches, drifting tide-lanterns with glow halos on the water, all readable at Dread 0/50/100. Manual hooks: `/?autostart=1&minute=1200&freeze=1&festival=1&x=17.5&y=64.2` (dock), `...&x=17.5&y=64.4&zoom=6` (drifting lanterns), `...&x=24.5&y=50.2&unlock=all` (Reliquary approach).

## Game URL hooks (src/main.ts)
`/?autostart=1` skips the title screen. Optional: `dread=0..100`, `minute=0..1439` (420 dawn, 810 afternoon, 1140 dusk, 1500 witching), `x`,`y` player tile coords, `loc=sanctum|reliquary`, `donate=itemId,...`, `exhibit=coastal|pelagic|abyss|atrium|gallery` (open the Exhibit Catalogue at that wing), `tier=0..2`, `intro=1..4` (replay Arrival Intro plaque), `tutorial=0|1|2|3|done|off|skip` (stage or hide the First-Tide guide), `ftwheel=1` (First Specimen beat with wheel done), `ftcatch=1` (completed First-Tide + handoff toast over the catch card), `passport=1|mirror|0` (open the Arrival Passport creator, stage the player by the Sanctum mirror, or none), `plook=wave|hood|crest` (staged look with every pack), `packs=all`, `moveshot=skid|turn` (hold a staged skid pose + ground puffs for screenshots; `window.__GC_MOVE__()` reports live speed, sprint ramp, skid state and touch B), `festival=1|0|on|off|auto` (runtime-only Drowned Lantern Festival override, never saved; `window.__GC_FESTIVAL__()` reports schedule, presence, lantern counts, toast and debug state), `unlock=all` (all plots/buildings unlocked).

## Contract with the app
Set `window.__GC_READY__ = { ... }` (any truthy object) once the first 3D frame has been drawn; the script waits for it, prints it, and falls back to `--wait-ms` if it never appears. Honour `?dread=N` (0-100) so the gate can sweep Dread. Make the scene deterministic for screenshots (fixed time, no random motion at load) so diffs are meaningful.

## Character close-ups (mandatory before committing character, dress, pose or lighting work)
Open every `chars/sheet-*.png` (both viewports, every Dread level) and check:
- **Silhouette**: head, neck/collar or scarf, torso/coat, arms with hands, legs and boots all separate; no plug, bell or blob body.
- **Face**: both eyes, brows and the mouth visible from the front and three-quarter views; no hat brim, fringe or lid covering the eyes; nothing squashed.
- **Dark cloth**: dark coats/hats keep visible folds, lapels and cuffs (lifted by `liftDark`), never one flat black shape.
- **Poses**: walk has a real stride with opposite arm swing; sit/kneel bend at the hip; chant/sweep/lamp read from the arms; held props sit in the hand.
- **Light**: the held lantern lights the ground ahead, not a white-blown chest or face; night shots still read.
- **No clipping**: sleeves follow the arms, hats sit on the hair, kin traits (fins, plates, tendrils) do not float off the body.
Hook for ad-hoc close-ups: `/?autostart=1&charcam=player|<npcId>[:yaw[:dist]]&pose=<kind>&walk=1` (yaw 0 front, 40 three-quarter, 90 side, 180 back).

## Look at the images
Open every PNG with the Read tool and check:
1. **Camera**: fixed tilted perspective (~36 degrees), horizon visibly but gently curved, not a flat map and not top-down.
2. **Texels**: crisp, chunky, no blur or shimmering smear anywhere (NearestFilter, no mipmaps).
3. **Geometry**: faceted low-poly silhouettes, visible AO darkening in crevices and under eaves, **no flat 2D sprites or stick figures**.
4. **Light**: warm sun and lantern pools; soft blob shadows touching the base of every character and tree; nothing floating.
5. **Readable at 480x320**: props and villagers are identifiable at the small size, not mush.
6. **Dread 0**: cozy, saturated, charming. **Dread 50**: tighter curve, ochre drift. **Dread 100**: strongly warped horizon, bone/ochre desaturation, eyes on bark/roofs, darker choppy oil-slicked water (there are no mirror reflections). Dread 0 must never look sick; Dread 100 must never look cozy.
7. **Not black**: if props are near-black, suspect colour space (see `bpy-glb-modeler`: float colour layer) or missing lights.

State what you saw and what you fixed. Do not push visual changes you have not looked at.

## Environment notes
- Software GL: Chromium runs with `--use-angle=swiftshader`, so frames are slow-ish but pixel-faithful enough for layout/colour/shader checks. Do not judge frame rate here.
- Chromium lookup: Playwright's default, else `/opt/pw-browsers/chromium`, or set `VERIFY_CHROMIUM=/path/to/chrome`. Elsewhere run `npx playwright install chromium`.
- Use `--scale 2` only for shots a human will see; `1` (default) is fine for your own inspection.
- CI: `.github/workflows/verify.yml` runs tests, typecheck, build and `npm run verify:3d` (game + close-up pass) on code changes; the `verify-3d` job in `.github/workflows/bake-models.yml` runs the model gallery after each bake. Both upload screenshots as artifacts.
