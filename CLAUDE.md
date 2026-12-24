# Drowned Hollow (Love-Craft)

A cozy coastal life-sim with creeping Lovecraftian dread. **The visual direction is a pivot from flat 2D to authentic
Nintendo GameCube-era 3D** (think the original 2001/2002 Animal Crossing) fused with cosmic horror. The legacy 2D canvas
renderer has been **removed**: `/` is now the Three.js GameCube diorama (`src/render3d/`). Gameplay (`gameState.ts`, inventory,
crafting, fishing, Reliquary, tithes, Web Audio, touch controls) is renderer-agnostic and lives in `src/main.ts` + `src/state/`.

## Stack and commands
- TypeScript + Vite + **Three.js r186** (`three`, `@types/three`). Game state/types live in `src/state`, `src/types.ts`.
- `npm run dev` · `npm test` · `npm run typecheck` · `npm run build` (typecheck + vite build).
- `npm run bake:models`: headless Blender -> `public/models/*.glb` (CI does this automatically on push to `scripts/bpy/**`, `scripts/recipes/**` or `src/render3d/recipes/**`).
- `npm run verify:3d`: headless WebGL screenshots of the real game (autostarted at `minute=810&freeze=1`) into `verify_shots/` (git-ignored), defaulting to Dread 0, 50 and 100 at 390x844 and 480x320 with touch emulation. It also runs the character close-up pass and writes `verify_shots/chars/` (sheets and 4-angle turnaround sheets). Flags: `--dread 0,50,100`, `--no-chars`, `--chars-only`, `--page`, `--url`, `--out`.
  `npm run verify:models`: same for the dev model gallery (`models.html`); `--page "models.html?source=procedural"` renders the procedural fallbacks.
- CI: `.github/workflows/verify.yml` runs `npm test`, `npm run typecheck`, `npm run build` and `npm run verify:3d` on code, UI, state, test and script changes; the verify job allows 90 minutes because the full SwiftShader gate (UI passes, intro/tutorial, close-ups/turnarounds) can take 45+ minutes on CI runners. `.github/workflows/bake-models.yml` bakes and validates GLBs on baker/recipe changes, then renders the model gallery.
- Game debug URL hooks: `/?autostart=1&dread=50&minute=1140&x=16.5&y=14.5&loc=sanctum|reliquary&donate=codling,...&tier=2`.
- Pass-1 hooks: `&season=spring|summer|autumn|winter` `&rod=0..2` `&caught=id,id` `&guide=fish|bugs` `&debug=1` (shows the season button; `T` also advances a season)
  `&fishdemo=shadows|float|nibble|bite|catch[&fish=id]` stages fishing visuals without waiting for a bite.
- `models.html` is the **dev-only** GC model gallery (served by `vite dev`, not part of the production build).

## Agent skills (`.claude/skills/`)
Project skills, use them: **`gc-threejs-renderer`** (how to build the look), **`bpy-glb-modeler`** (Blender GLB pipeline),
**`webgl-visual-gate`** (screenshot + judge before push). Vendored upstream Three.js skills (`threejs-*`, see
`.claude/skills/README.md`) supply API detail; **where they conflict with this file (PBR, shadow maps, bloom, orbit
camera, high-poly), this file wins.**

## GameCube 3D Visual Rules (strict)

### 1. Camera & Rolling-Log Shader
- **Fixed tilted perspective camera, ~36 degrees pitch** (lowered from 50 in the Visual Pass 1; keep it within 32-40), fixed yaw, fov ~40,
  leading slightly ahead of the player outdoors. It follows the player; it never orbits, zooms freely, or goes orthographic/top-down.
- A **custom GLSL vertex shader curves the world along a subtle cylindrical "rolling log" horizon** as the player moves:
  bend in *view space* (`mvPosition.y -= uCurve * (depth - uCenter)^2`, default `uCurve ~ 0.0085` at the 36 degree pitch, `uCenter` = camera
  distance to the player), so the crest of the log is always under the player and the world falls away around them.
  Implemented in `src/render3d/gcShader.ts` (`applyGcShader`); `projectBent()` is its CPU twin (nameplates, tile picking).
- **Every material in the world uses it**, including ground, water, blob shadows and decals. Puddles and tidepools are plain wet decals: the water has **no mirror/stencil reflections** (only the Sanctum mirror eyes use the render-history buffer).
  Ground/water must be tessellated (~1 vertex per tile) or they will not bend. DOM labels use `projectBent`.

### 2. Textures & Filtering
- Painted pixel-art textures at exactly **64x64 or 128x128**: clover grass, hexagonal cobblestone plazas, weathered timber
  planks, corrugated roofs, and the character **face/expression atlases** (`charHeads.ts`, 128px = four 64px expression cells).
- **`THREE.NearestFilter` for both mag and min filter, mipmaps off** (`gcTexture()` in `src/render3d/gcMaterial.ts`).
  Texels must look authentically GameCube, never blurry. No `LinearFilter`, no normal/roughness/metalness maps, nothing
  larger than 128px.

### 3. Geometry & Lighting
- Chunky **low-poly faceted `.glb` meshes** with **baked vertex ambient occlusion** (linear `FLOAT_COLOR`) and vertex colours (no UVs/textures
  on props, buildings, terrain, cliffs, trees or character bodies). Flat shaded. Triangle budgets are enforced in `scripts/bpy/bake_eldritch_props.py`.
- **Characters are the one exception** (two classes, keep them apart): heads are smooth-shaded runtime meshes (`charHeads.ts`), and the face is a
  crisp 64/128px `NearestFilter` expression atlas (`gcTexture`) on a thin shell hugging the skull. **Never model eyes, brows, cheeks or mouths as
  geometry** (that is what made the old poly-cage faces with protruding slabs). Bodies/dress keep vertex colours but get `smoothNormals()`.
  The baker's `FACE_TEXTURED` set is the only place a baked GLB may carry `TEXCOORD_0` + one Nearest-sampled atlas (empty today: faces are never baked).
- **Warm directional sunlight + lantern pools** (`MeshLambertMaterial`, one `DirectionalLight` + `HemisphereLight`, a few
  warm point lights). No PBR, no real-time shadow maps, no bloom/SSAO.
- **Soft circular blob shadows** (`makeBlobShadow`) under every character and tree.
- **Zero flat 2D stick-figure sprites.** Characters, props and buildings are 3D meshes. (Particles and the Dread "eye"
  overlays are the only allowed billboards.)

### 4. Lovecraftian Twist (driven by Dread, `state.dread / 100` -> `uDread`)
- **Low Dread = pure charm**: saturated, tactile GameCube diorama. Nothing may look wrong at Dread 0.
- **Rising Dread**: progressively warp the rolling-log curvature (tighter radius + slow roll/ripple); desaturate and shift
  vertex colours toward **sickly ochre and bone**; **open eyes on tree bark and roofs**; darken and chop the water and push
  the oil-slick iridescence (`uChop`, `uOil`). Do not add mirror reflections to puddles or water.
- Do it with uniforms (`gcUniforms`, `setGcLook()`), never by recompiling materials or swapping asset sets. Base models
  stay cheerful; the horror is applied at runtime.

## Asset pipeline
Source of truth is code: `scripts/bpy/bake_eldritch_props.py` builds `cottage`, `reliquary`, `villager`, `pine_tree`,
`altar`, `dock` plus the Pass-2 placeables `totem`, `brazier`, `bench`, `gravestone`, `specimen_jar`, `archway` and the Pass-16 hero props (`lighthouse`, `workbench`, `sea_stack`, `ruin_arch`, `cairn`, `wreck`, `pole_rack`, `trophy_plinth`, `gramophone`) and the Visual-Pass-1 cult props (`tithe_shrine`, `ritual_lantern`, `sigil_stone`) and the Pass-25 `kin_*` lineage anatomy -> `public/models/*.glb`.
New props are authored in Three space via the `TK` adapter in the baker (numbers match `proceduralModels.ts` line for line). `pip install bpy` runs the baker locally: `python scripts/bpy/bake_eldritch_props.py [-- name]`. `.github/workflows/bake-models.yml` bakes on push to `scripts/bpy/**`, `scripts/recipes/**` and `src/render3d/recipes/**`, validates
(COLOR_0 present, no UVs/textures except names in `FACE_TEXTURED`, which is empty today because faces are runtime-only, plus the triangle budget), commits the GLBs, then runs a headless render job.
`src/render3d/models.ts` `loadModel()` loads the GLB and **falls back to the procedural mesh in
`src/render3d/proceduralModels.ts`** if it is missing or broken. Keep each Blender model and its procedural twin in sync
(same palette keys and proportions). Units: 1 = one tile, origin at footprint centre on the ground.

## Verification (mandatory for visual work)
Typecheck is not enough. Before pushing any renderer/shader/model/lighting change:
1. `npm test`, `npm run typecheck` and `npm run build`
2. `npm run verify:3d` (Dread 0, 50, 100 at 390x844 and 480x320, touch enabled; includes the Pass 1 recovery UI checks and the character close-up pass). Run `npm run verify:models` when a `.glb` or baker/recipe script changes.
3. **Open the PNGs in `verify_shots/` and look at them** (checklist in `webgl-visual-gate`), at both 390x844 and 480x320, including the Pass 1 recovery shots.
4. **Character close-ups are mandatory**: `npm run verify:3d` writes `verify_shots/chars/` with labelled contact sheets (`chars/sheet-*.png`) and 4-angle turnaround sheets (`chars/turn-*.png`, `chars/turn-visitors-*.png`) per Dread x viewport. Open every sheet before committing or pushing anything that touches characters, dress, poses, wearables or lighting near them.
The game sets `window.__GC_READY__` after its first in-game 3D frame and honours `?autostart=1&dread=N` (see Stack).
Also check short landscape (480x320): the HUD has a compact media query so the 3D world stays visible.

## Conventions
- No new dependencies without a reason; the production bundle should stay small (three is tree-shaken per import).
- Do not commit `verify_shots/`, `dist/`, `node_modules/`.
- Commits that only change baked GLBs are made by CI (`chore(assets): ...`); do not hand-edit `.glb` files.

## Seasons & fishing (Pass 1)
- Four seasons (`DAYS_PER_SEASON = 7`, `src/data/fishCatalog.ts`; `getSeason/setSeason` in `gameState.ts`). Looks live in `src/render3d/seasonFx.ts`
  and the season uniforms of `gcShader.ts` (recolour runs *before* the Dread ochre/bone shift, so Dread bleaches every season).
  Bump the `gc-rolling-log-vN` cache key when changing shader snippets.
- Fishing is a renderer-agnostic sim (`src/state/fishSim.ts`: shadows, cast, nibble, bite, scare); visuals in `fishFx.ts`/`fishModels.ts`;
  roster + Field Guide data in `fishCatalog.ts`, UI in `src/ui/fieldGuide.ts`. Saves are v2 (v1 migrates).

## Crafting, props and decoration (Pass 2)
- Recipe Book: `src/data/craftCatalog.ts` (materials, props + `PropBehavior`, consumables, generated Mounted Trophy / Specimen Jar recipes per Field Guide species);
  `RecipeDef.category` picks one of four Workbench tabs, `manorReq` gates on the Sanctum tier. Save v3 adds `craftedRecipes` (older saves migrate).
- Placement: `canPlaceProp()` (never on water/piers/doors/NPCs/player), ghost with facing arrow in `world3d.updateGhost`, `R` rotates, `X` or `E` (Hand tool) stashes,
  `E` on a `prop.seat` sits. `prop.light` adds a flickering pool + point light, `prop.whisper` nudges Dread.
- Hooks: `&give=id:n,...` `&props=id@tx.ty.rot;...` `&place=id&rot=n` `&craft=tools|outdoor|sanctum|trophies[&craftnow=1]` `&sit=1`.

## Tools & land expansion (Pass 3)
- World is **92x68** since Pass 15 (`src/data/worldMap.ts`: `WORLD_W/H`, `buildIsland`, `SECTORS`/`sectorAt`, `LAYOUT`, `LADDER_SPOTS`, `RAMPS`, harvest `NODES`, `GROVES`; see Pass 15). `channel` tiles are fresh/tidal water (never walkable, fishable). Terraces use `PENINSULA_ELEV` / `tileElev` / `tileHeight`
  (`TERRACE_H = 1.35`); **walking between elevations is blocked** (`canStep`), only a ladder or the Stairs (`RAMPS`) join tiers. `canPlaceProp` requires the player's elevation.
- Traversal (`src/state/traversal.ts` `planTraverse`, animated in `main.ts` `updateTraverse`, drawn via `RenderContext.playerH/traverse`): **Vaulting Pole** crosses 1-3 channel tiles
  (teal pennant signs), **Portable Ladder** climbs bracketed terrace faces (brass hooks always drawn, ladder mesh appears once owned). Both are passive inventory tools: E/Space/ACT
  when facing a valid crossing; the HUD context prompt tells you what is missing. Particles: `traverseFx.ts` (`world.burst(kind,...)`).
- Tool tiers are **derived from owned items** (`data/toolCatalog.ts`, `toolTier()`): Net (Woven Reed free -> Salt-Brass -> Whisper; reach/catch count), Shovel (Driftwood Spade -> Brass-Tooth -> Grave-Iron;
  dig depth 0/1/2 needs tier 0/1/2) and Axe (Driftwood Hatchet -> Whalebone -> Void-Edge; 4/3/2 swings, brush needs tier >= II). Shovel/Axe hotbar buttons (keys 5/6) appear when owned.
  E near a dig spot / pine / brush auto-uses the matching tool when Hand or that tool is equipped. Harvested nodes live in `save.nodeDay` and regrow (dig 1 day, tree 3, brush 6).
- Blueprints (`save.blueprints`, `BLUEPRINTS` table): Vaulting Pole (Malakor 40 Teeth), Ladder (Barnaby: 3 driftwood + 1 relic), Whisper Net (Malakor 60, manor I), Grave-Iron (Mordecai: 2 ancient coins),
  Void-Edge (Malakor 90, manor I). `RecipeDef.blueprint` gates a recipe with a lock line. Sector discovery toasts use `save.discovered`. The sealed **Grotto** (43,29) is the hook to the future Abyssal Grotto.
- Saves are **v4** (v1-v3 migrate; new fields `nodeDay`, `blueprints`, `discovered`).
- Hooks: `&tools=vault,ladder,net1,net2,shovel0..2,axe0..2` `&bp=1` (all blueprints) `&tool=net|shovel|axe` `&day=N` `&trav=vault|ladder[&travp=0..1]` (stages/freeze a traversal pose).
- Sea-stacks keep a stone pedestal tile; wrecks/cairn/grotto are solid but sit on normal ground (see `FLAT_SOLID` in `terrain.ts`).

## Villagers, visitors and community projects (Pass 4)
- **No puddle reflections.** The old stencil "false reflection" (delayed player silhouette) was removed; puddles/tidepools are plain wet decals. The Sanctum mirror eyes still use `history`.
  Dread oil iridescence was toned down (`uOil = 0.03 + dread01 * 0.26`, softer shader mix; cache key `gc-rolling-log-v4`).
- Villagers (`src/data/villagers.ts`): archetype `PROFILES` (laid-back, refined, theatrical, earnest, gruff), per-day `moodOf`, Dread-banded greetings, gift loves/likes/dislikes (`giftLevel`),
  daily `errandFor` requests, friendship `MILESTONES` (items, then blueprints), and scheduled idle hobbies (`hobbyAt`/`spotOf`: rest, tend, hum, gaze, study, patrol) that the renderer animates
  (`world3d.updateNpcs`) and talk-range uses (`main.npcSpot`). Everything is a pure function of the save/day/minute.
- Rotating visitors (`src/data/visitors.ts`, `isVisitorHere`): **Quillon Vane** (curio trader, day%4==1, 08:00-18:00), **Marrow** (castaway, 3-step lost-relic quest, day%6==3),
  **The Lamplighter** (night/tide ward, day%3==2, 18:00-05:00). Dialogue builders live in `main.visitorChoices`; portraits fall back to the dark frame (no PNGs for visitors).
- Village Ledger (`L`, button, or Malakor): today's requests, visitor schedule, and multi-step **community projects** (`src/data/projects.ts`): Causeway Lamps, Tidewatcher's Obelisk,
  Unseal the Abyssal Grotto (needs both plus tier-III Net/Shovel/Axe; opens the grotto mouth, see Pass 5). Built structures are drawn in `world3d.syncProjects`.
- Saves are **v5** (`giftDay`, `errandDone`, `milestones`, `visitors`, `projects`; v1-v4 migrate).
- Hooks: `&talk=npcId` `&ledger=1` `&affinity=N` `&proj=causeway_lamps,tidewatch_obelisk,abyssal_seal` `&day=N&minute=M` (Quillon: day 1,5,9..; Marrow: day 3,9..; Lamplighter: day 2,5,8.. at night).

## Abyssal Grotto & Reliquary exhibits (Pass 5)
- **Grotto** is a 4th scene location `'grotto'` (`SceneLocation`): data in `src/data/grotto.ts` (26x20 grid built from ellipses/rects, `GROTTO_NODES`, spawn/exit/surface coords, `PRESSURE`),
  scene in `src/render3d/grottoScene.ts` (`buildGrotto`: floor/walls/recessed pool, ruins, colossus, glow-kelp, bubbles, caustic currents; all via `applyGcShader`). Entry: E at the Grotto mouth once
  `projectDone('abyssal_seal')`; exit via the stairs (E). Below, Dread creeps (`PRESSURE`) except near the stairs; `.grotto-vignette` is the HUD squeeze.
- Nodes (`g_<kind>_<tx>_<ty>` in `save.nodeDay`, regrow 1-4 days): crystal / kelp / clam / relic -> `data/abyssCatalog.ts` (`NODE_YIELDS`, items, 3 recipes). Nodes and the colossus plates need Hand (rod equipped = cast).
- **Abyss fishing**: `FishZone 'abyss'`; `FishSim` now holds a water *arena* (`PEN`/`GROT`, `env.arena`) and swaps shadows on location change. 7 new species in `fishCatalog.ts` (4 real, 3 horrors incl. The Sleeper Below, minDread 60), models in `fishModels.ts`.
- **Reliquary**: `data/museum.ts` (3 exhibits: Grand Coastal Tank, Abyssal Tank, North Gallery; `exhibitOf`, `plaqueFor`, `TANK_RECT`) + `render3d/museumExhibits.ts` (`MuseumExhibits`: big glass tanks, schooling/bottom/eel/horror animation,
  heartbeat + pulsing eyes + tendril chains, critter wall cases, relic pedestals; sours as horrors accumulate). UI: Museum modal tabs Donate / Exhibits (`ui/exhibits.ts`) / Fish / Critters / Relics. E beside an exhibit opens its plaques.
  Display space is capped at **70 of 193 entries** (16 coastal + 12 pelagic + 14 abyss + 24 atrium + 4 gallery, `EXHIBIT_DISPLAY_CAP`; Pass A). Donations past an exhibit's cap stay preserved and are labelled **`In storage`** (`exhibitDisplayStatus`), never `On display`; progress still counts the full roster. `exhibitDonations/exhibitShown/exhibitStored/exhibitPopulation` are the single source of truth for both the renderer and the plaques (first `cap` donations in donation order are placed).
- Saves are **v6** (`grottoVisits`; v1-v5 migrate). Hooks: `&loc=grotto` (auto-unseals) `&exhibit=coastal|abyss|gallery` `&guide=relics`, plus `&donate=` / `&give=` to stock tanks and bags.

## Pass A: Dread colour guardrail & Reliquary living wings
- **Dread hue-shifts, never bleaches.** `src/data/dreadLook.ts` (`DREAD_LOOK`, `dreadLookAt`, `dreadGradeRgb` CPU twin) and `gcShader.ts` `FRAG_SHIFT` (cache key `gc-rolling-log-v9`) grade luminance along a hue ramp and ADD the albedo chroma back, so saturation rises instead of washing out: Dread 0 warm amber/bone/clear sea (identity, no grade); Dread 50 bruised teal-indigo shadows, overcast slate mids, tarnished copper highlights and crisp copper lantern pools; Dread 100 bioluminescent chartreuse mids, deep violet-slate shadows, lantern-lit crimson highlights. Fog/sky, sun/hemi lights, ocean tint (`terrain.ts`), water glints (`ambientFx.ts`), butterfly/moth wing colours (`ambientLife.ts`), lantern pool lights (`world3d.ts`), the CSS `.dread-vignette` and the UI accents (`acnhUi.css`) all read the same palette. `tests/dread.test.mjs` proves saturation never falls below 90% of the source colour at Dread 50/100.
- **Reliquary living wings** (still **v13**, no save change): 5 exhibits in `data/museum.ts` (`EXHIBITS`, `TANK_RECT`, `ATRIUM_RECT`, `PEDESTAL_X/Z`, `EXHIBIT_DISPLAY_CAP = 70`, `WING_CAP`): Grand Coastal Tank (ordinary fish, 16), Tidewater Pelagic Tank (centre tank: sea creatures, jellies, rays, 12), Abyssal Tank (horrors + deep-pool fish + deep/eldritch sea creatures, 14), Butterfly & Critter Atrium (north-wall glass house: donated moths/butterflies/dragonflies flutter on bounded figure-eight paths; beetles, spiders and shore bugs sit in two rows of corked jars; 24), Relic Gallery (relics on 4 pedestals, 4). `isFlutteringCritter` picks the fliers; `exhibitOf` routes `isSea` non-deep/non-eldritch items to `pelagic`. `MuseumExhibits.update(t, { night, dread })` scales flight speed with Dread, favours moths / slows butterflies at dusk and Dread, and wakes 6 glowing wisps in the atrium; horror dominance still sours the tanks, glass, kelp and tendrils. Walk-blocking tile in `gameState.ts`: pelagic tank x5..8, y5..7. The Exhibit Catalogue now shows per-wing counts (`on display 70/70 (Tanks · Atrium · Gallery) · N in storage`) and every stored card says `In storage`. Hooks: `&exhibit=coastal|pelagic|abyss|atrium|gallery`.

## Pass B: Drowned Lantern Festival (evening high-tide event, still v13)
- **Schedule** (`src/data/festival.ts`, pure): evening window 17:30-23:30 (`FESTIVAL_EVENING_START=1050`, `FESTIVAL_EVENING_END=1410`). Active on any evening with `tideHeightAt >= 0.62` (`FESTIVAL_TIDE_MIN`, reason `tide`), on the last night of each 7-day season (`seasonDayOf(day) === 7`, reason `season`), or when the local date is the 1st or last day of a month (`calendarAnchor`, reason `calendar`). `festivalAt(day, minute, ms)` returns `{ active, reason, evening, anchor, tideHigh, seasonDay, key }` with `key = d<day>`; `nextFestival(day, minute, ms)` returns the next window (day, minute, inMin, reason).
- **Debug hook (runtime-only, never saved)**: `festivalDebug.force` (`null | true | false`) set via `?festival=1|0|on|off|auto` on autostart (`festivalDread`/`festCache` include it, so the cache invalidates). A forced festival reports `reason: 'debug'`, never claims the keepsake, never writes to the save. `window.__GC_FESTIVAL__()` (autostart only) returns `{ ...currentFestival(), presence, hanging, drifting, next, claimed, debug, toast, toastVisible }`.
- **Save stays v13**: `SaveState.festival = { claimed: string[] }` (`FestivalSave`), default `defaultFestival()`, normalized by `normalizeFestival` (only `/^d\d+$/`, deduped, last 40 = `FESTIVAL_CLAIM_MAX`); old v13 saves without the block load unchanged with no reset and no backup.
- **Reward**: `festival_lantern` ("Drowned Lantern Keepsake", craftable, uncommon, placeable, warm light pool `prop.light`, devotionBonus 8) and event recipe `craft_festival_lantern` (outdoor tab, driftwood 1 + sea_glass 2 + shell_chitin 1, `event: 'drowned-lantern-festival'`); `festivalRecipeLock(event, active)` locks event recipes outside the festival (used by `recipeStatus` in `main.ts`). Entering a real (non-debug) festival night claims one free keepsake (`claimFestivalKeepsake`) with a fanfare and toast.
- **Lanterns** (`render3d/festivalFx.ts`, built in `World3D.buildWorld` under the peninsula root): 18 posts and 22 spans (plaza perimeter + diagonals, sanctuary approach posts 6/7 `(8.4,52.6)-(10.6,52.6)`, reliquary approach posts 8/9 `(23.4,49.8)-(25.6,49.8)`, dock-path posts 16/17 `(16.6,53.4)-(18.4,53.4)`, shore poles, pier poles, dock end) with hanging octahedron lanterns merged per colour (amber/crimson, unlit paper + additive pools + glow discs), 8 ground light pools and 19 drifting tide-lanterns from `waterAnchorList()` (up to 7 per water region around the pier/coast, orbit 0.33/0.27 inside their own tile, shallow lift follows tide). `presence` eases at 2.4/s and drives 4 pooled-light sources (seeds 60-63, `World3D.lightSources`). Lantern paper colour is refreshed each frame by `festivalLanternTint(kind, dread01)` so it keeps Pass A's amber -> copper -> crimson ramp at Dread 0/50/100 and stays saturated (>= 0.5). `World3D.festivalPresence` / `festivalStats` and `RenderContext.festival?` expose it.
- **Voice**: entry/exit toasts (`festivalEntryToast`, `festivalExitToast`), festival barks via `barkFor({ ...ctx, festival: true })`, cast-specific `festivalGreeting(npcId, archetype)` lines for Malakor, Mordecai, Barnaby, Vespera, Gideon and the visitors; the Ledger shows a festival section (active/next, claimed nights, debug override notice). `tests/festival.test.mjs` covers scheduling, seasonal/calendar anchors, next window, debug toggle, claim rules, normalization, v13 save round-trip, item/recipe + lock, lantern tints, barks/toasts.

## Special NPC roster (Pass 6)
- **Save v7**: new `roster` block (`RosterSave` in `types.ts`, defaults/migration in `data/roster.ts` `defaultRoster/normalizeRoster`; v1-v6 migrate, malformed fields fall back).
- **Data**: `data/roster.ts` (pure logic: stock, forgeries, tangents, Malakor plan, Gideon tracks, Vespera nights, finishes, Wisp motes) and `data/rosterItems.ts` (items/recipes, no ITEMS dependency).
  UI lives in `ui/rosterUi.ts` (shop modal `openModal('shop')`, dialogue extensions, Ledger sections); visuals in `render3d/rosterFx.ts` (stalls, Wisp, wearables, rugs, `SanctumFinishFx`, `MoteFx`).
- **Rotating specialists** (`data/visitors.ts`, same `isVisitorHere` mechanism, `twin`/`stall` fields on `VisitorDef`): Pip & Pym (day%5==2, twin shop, `Pip:`/`Pym:` alternating voice blips),
  Maren & Selene (day%7==4; Selene rapport grows per visit and unlocks custom vestments at 2/4/6), Salt-Draper (day%9==5; rugs, floors and walls incl. shifting-eye / weeping variants),
  Vex (day%6==5, critters x1.5, jar commissions), Orin (day%6==0, fish x1.5, mount commissions), Hollow Wisp (night%7==6, 21:00-04:00, 5 Soul-Motes, "Something New" / "Something Unsettling").
- **Deepened cast**: Mordecai (skippable tangents, rattled/enthusiastic donation banner, curator notes on plaques, appraises Quillon pieces and rejects forgeries), Malakor (milestone plan in the Ledger,
  reactive Dread/Grotto greeting, tithe instalments), Quillon (2 rare pieces per visit, ~45% forgeries; inspect with the loupe: SVG + three marks vs Mordecai's catalogue), Vespera (celestial night every 7th night
  teaches Astral Lantern / Void Orrery / Tidal Censer blueprints), Gideon (evening set 19:00-21:00 on the plaza, learn tracks by listening; request them in dialogue; `soundEngine.playTune`).
- Finishes: `roster.finish.floor/wall` tint the Sanctum meshes (`sanctum-floor`/`sanctum-walls`); rugs are `prop.rug` (walkable). Bait: `FishSim.baitBoost`. Wearables: `ItemDef.wear`, `roster.worn`.
- Hooks: `&day=N&minute=M` for schedules (Pip day 2, Maren 4, Draper 5, Vex 5, Orin 6, Wisp 6 @ 23:00, Vespera night day 7 @ 21:00, Gideon set minute 1200), `&talk=id`, `&shop=quillon|pip_pym|maren_selene|salt_draper|vex|orin`,
  `&inspect=piece[:fake]`, `&wear=id,id`, `&finish=floorId,wallId`, `&rapport=N`, `&lessons=N`, `&tracks=all|id,id`, `&motes=N`. No Leif / Kicks yet.

## Content roster expansion (Pass 7)
- **No new save version**: everything extends the v7 `roster` block via `normalizeRoster` (`worn` gained `top` + `accessory`; old saves default them to empty; unknown finish ids fall back to the default floor/wall).
- **Fauna** (`data/contentFauna.ts`, compact tuple tables -> ItemDef/FishDef/BugDef, merged in `fishCatalog.ts`): +45 fish (habitat labels River Mouth / Brackish Pond / Clifftop Pool / Pier / Open Surf / Abyssal Grotto map onto the four real `FishZone`s; availability = season/phase/tide/Dread; weather only shifts spawn weights and bite speed, see Pass 8),
  +49 critters (`BUG_FORM` body forms), +37 sea creatures (`SEA_FORM`; `category 'bug'` so the net/records flow works, `museumWing 'ichthyology'` so they live in the Reliquary tanks; shore ones spawn as pickups at the waterline except on High tide, deep ones drop from Grotto harvest nodes).
  Meshes: `render3d/creatureModels.ts` (`bugFormRig`, `seaMesh`; `fishMesh` dispatches sea ids). Field Guide has a **Sea** tab (`&guide=sea`). Netted/dug critters now write `state.records` (Vex commissions need it). Tank caps: coastal 16, abyss 14; gallery cases/pedestals show the newest donations.
- **Commissions**: `trophyId('model', id)` figurines (plinth + species) from Orin (fish) and Vex (critters, sea creatures), alongside mounts/jars; each species card has both buttons.
- **Art** (`data/artGen.ts`): 16 new pieces (22 total, 15 forgeable) with `motif` + two `tells` (inverted sigil, six fingers, blinking eye, miscounted row...), `genericPieceSvg` draws the tells in the loupe; Quillon offers 3 pieces/visit; genuine-only pieces never have fakes. Piece ids stay `[a-z]+` (regexes depend on it).
- **Wardrobe** (`data/wardrobe.ts`): 84 generated garments `wear_<style>_<palette>` in 4 slots (hat/top/cloak/accessory) + the original 9; drawn by `buildCloak/buildHat/buildTop/buildAccessory` in `rosterFx.ts`; Wardrobe modal = shop id `wardrobe` (Bag button, Maren's dialogue); Maren stocks 2 per slot per day.
- **Furniture** (`data/furniture.ts` + `render3d/furnitureModels.ts`): 24 shapes x 6 sets = 144 `furn_<set>_<shape>` (seats, lights, whispers derived; half craftable at the Workbench, all can show on Pip & Pym's stall). Props remain vertex-coloured (no textures on props, per the rules above).
- **Finishes** (`data/finishes.ts` + `render3d/finishTextures.ts`): 31 wall + 25 floor finishes, each a 64x64 NearestFilter pixel pattern swapped into the Sanctum material (`sanctum-floor/walls`), with weeping/eyes Dread variants; 22 rugs (`woven|braid|stripe|diamond|round|eye|weeping`).
- **Music**: 12 tracks in `TRACKS` (own `tempo`, drone `bass`, shanties stomp); `playTrack`. Gideon sells a Sanctum **gramophone** (90 Teeth; also craftable / on Pip's stall): E beside it opens the track picker (shop id `gramophone`).
- Hooks: `&teeth=N`, `&guide=sea`, `&shop=wardrobe|gramophone`, `&wear=<any wear_ids>`, `&props=furn_coastal_chair@5.7.0;model_<species>@..`, `&give=gramophone:1`, `&finish=<floorId>,<wallId>` (new ids), `&inspect=gull:fake|kraken|mask|...`.

## Real-time clock, tide & weather (Pass 8)
- **The calendar is the real wall clock** (ACNH style). `state/clock.ts`: `state.day`/`minuteOfDay` are refreshed from the local date/time every frame (`syncClock` in `main.ts`);
  a new day is a real midnight. Save **v8** adds `clock {anchorDay, anchorDate, lastSeenAt, lastSeenDay, restDay}`: an old save keeps its own day number and continues from it on the date it is first loaded.
  `resumeClock` (at load) and `stepClock` (per frame) cap catch-up at `MAX_CATCHUP_DAYS` (28), never let `day` go backwards if the system clock does, and `welcomeBack` (main.ts) eases Dread/Sanity and pays out
  cultist chores (max 3 shifts) after a break. `saveState` stamps `lastSeenAt`. Resting in the Sanctum no longer skips time: it restores Sanity/Dread, chores pay once per day (`clock.restDay`).
  Witching Hour is hours long now, so its passive Dread drift stops at 55 (`main.ts` tick).
- **Tide** (`data/weather.ts`): 12h24m cycle over `day*1440+minute` -> `low | rising | high | falling` (`tideInfo`, `getTideLevel` is re-exported from `gameState`, `tideHeightAt` 0..1). Catalog `tides` arrays still use three words:
  `tideIn(list, tide)` treats `rising` as mid-tide, so `falling` matches it. Shallows are never walkable since Pass 15 (no wading anywhere); the renderer lifts the shallow layer continuously (`terrain.update(tide01, ...)`).
  Shore wash-ups depend on the tide (low all, falling most, rising some, high none) and pickups respawn at every tide/weather turn.
- **Weather** (`data/weather.ts`): `clear | fog | rain | storm`, 6-hour blocks hashed from the day (seasonal weights; fronts last about half a day); Dread >= 55 upgrades rain to a Storm Tide
  (labelled "Blood Tide Squall" at >= 60), >= 85 fog too. Pure function of (day, minute, season, dread): nothing extra is saved. `WEATHER_LOOK` table drives `render3d/weatherFx.ts` (eased fog/light/grey/chop/rain, rain streaks,
  blood-red storm sky + water), `uChop` in `gcShader.ts` (wave amplitude; cache key `gc-rolling-log-v5`), `soundEngine.updateWeather` (rain/wind beds, surf follows the tide) and storm lightning.
  Gameplay: `fishWeatherWeight`/`biteWaitMul` (FishSim `env.weather`), rain/fog bring more critters, Storm Tide throws extra goods up the strand, `weatherDrift` (storm raises Dread outdoors, clear days calm it),
  villager/visitor weather + tide small talk (`weatherRemark`/`tideRemark` in `openDialogue`), HUD (date, time, tide arrow, weather; tooltip has the next shift) and a Ledger "Tide & Weather" table with tide times and outlook.
- Hooks: `&day=N&minute=M` offset the runtime-only clock (it keeps running from there), `&freeze=1` pins it (use for deterministic screenshots; `npm run verify:3d` now defaults to `minute=810&freeze=1`),
  `&weather=clear|fog|rain|storm`, `&tide=low|rising|high|falling` (forced, never saved). Without `minute`, an autostart game uses your real local time.

## UI cleanup, character & ACNH polish (Pass 9)
- **No new save version.** HUD is a compact pill + Bag/Craft/Ledger/Reliquary + a **Menu ☰** popover (`#btn-menu`: Sigil, Mute, Save, debug Season). Sticky `.modal-header`/`.guide-tabs`; landscape overrides in the Pass 9 block of `style.css`.
- Workbench has search (`#craft-search`), chip filters (Type, Kind on Trophies) and a "Show more" pager (`CRAFT_PAGE = 24`) in `main.renderCraft`/`craftCard`.
- Gramophone: "Now playing" card with **Stop / Skip**; `soundEngine.playTune` owns a `tuneBus`, `stopTune()` fades it.
- Barks: `data/banter.ts` `barkFor` (archetype x phase x Dread, reuses weather/tide remarks); `main.updateBarks` shows ~6.5s speech under NPC labels (`RenderContext.barks`).
- Graphics: `render3d/ambientFx.ts` (cloud shadows, water glints), wet-sand strip in `terrain.ts` (tide/rain driven), `.sky-haze` CSS gradient fed by `--sky/--haze`, pulsing rings under sea/storm wash-up pickups, 1.5x face wearables (eyepatch/spectacles/mask), larger figurines on a brass-plated plinth.

## Multi-room Sanctum (Pass 10)
- **One interior scene, a floorplan of rooms** (`src/data/sanctumRooms.ts`, 32x21 tiles, location stays `'sanctum'`). The Main Hall keeps its old coordinates (x1..12,y2..10, front door tile 7,11) so old props never move;
  Study & Archive (x14..21) and Kitchen & Larder (x23..30) open at manor tier 1, Bedchamber (below the Study) and Ritual Cellar (below the Kitchen) at tier 2. `DOORS` are one-tile gaps (`doorOpen` = both rooms unlocked; a locked door is
  non-walkable, drawn as a barred slab, E toasts what to buy). `roomAt/roomNear`, `FIXTURES` (solid furniture, never walkable or placeable), `ROOM_SPOTS` (one E interaction per room: Archive Desk, Salt Stove, Four-Poster, Chalk Circle; daily ones pay once per real day via `sanctum.daily`).
- **Save v9**: `sanctum {finish, target, visited, daily}` (`normalizeSanctum`); `PlacedProp.room` stamped on load for old props (`stampRoom` -> `roomAt ?? 'hall'`). The Hall's floor/wall finish stays in `roster.finish`; other rooms use `sanctum.finish[room]` (`finishOf/setFinish`).
  Salt-Draper / Pip shops show a "Decorate:" room chip row (`sanctum.target`). Placement, rotate and stash are unchanged (coordinate-based, any room).
- **Render**: `render3d/sanctumPlan.ts` builds a group per room (`sanctum-floor-<room>` / `sanctum-walls-<room>`, default tint per room in `ROOM_LOOK`, vertex-coloured Kit furniture, archway/barred-door meshes) and `plan.setTier()` hides locked rooms.
  `SanctumFinishFx` is one instance per room (rect-aware eyes/weeping). Camera frames the current room (centre + 45% follow, `curRoom`); `ROOMS[].mood` eases sun/hemi/tint per room and drives passive Dread/Sanity drift in `main.tickRoom`
  (kitchen/bedchamber soothe, cellar creeps Dread up to 48 and opens wall eyes at Dread 38/52/66). Room banner + fade in `main.enterRoom`.
- Hooks: `&room=hall|study|kitchen|bedchamber|cellar` (raises the tier as needed, stands you in the room), `&roomfinish=study:floorId:wallId;cellar::wallId`, plus `&tier=0..2`.

## Economy, selling, storage & orchard (Pass 11)
- **Save v10.** Teeth are Bell-scaled (ACNH). Old balances are multiplied once by `TEETH_MIGRATION_X = 100` in `loadState` (v<10 only; tiers/blueprints already bought are kept). New games start with `START_TEETH = 500`.
  `src/data/economy.ts` holds `COSTS` (cottage 98,000 / manor 248,000 / Grotto seal 150,000 / blueprints 2,500-8,000 / tithe 2,000 / gramophone 2,400 / sapling 400), `fmtT` (comma format, use it for every Teeth display),
  `nice`/`shopPrice` (old price x24, rounded), `rescaleBaseValues` (forage 50-150, common fish/critters 150-400, uncommon 600-1,800, eldritch/abyssal 2,500-15,000, relics 400-4,000) and `rescaleCraftedValues`, both run in `catalog.ts` before/after `buildTrophies`.
  Vex/Orin keep 1.5x and Quillon 2x on the new base values; shop prices are derived from `valueTeeth` so buying never beats selling back.
- **Sell counter**: Pip & Pym's shop has Buy | Sell Items tabs (`ui/storageUi.ts` `renderSellCounter`: category chips, search, sort, Sell 1 / Sell stack / Sell all in view, "Sold ...: +N Teeth" readout, `'coin'` sfx). Tools, worn garments and `piece_*` art are never sellable. The Bag Tithe still works.
- **Storage chest**: Main Hall tile 5,2 (`FIXTURES` + `ROOM_SPOTS` id `chest`, mesh in `sanctumPlan.ts` `hallFurniture`), modal = shop id `storage`, `save.storage` (itemId -> count, `STORAGE_CAP = 3,000` units). Tools and worn clothes cannot be stored.
- **Orchard** (`data/orchard.ts`, `render3d/orchardModels.ts`): `sapling_<species>` items are placed props with `prop.tree`; `PlacedProp.plantedDay/harvestDay`. A tree is ripe `TREE_DAYS = 3` real days after planting/last harvest, E (Hand tool) picks 1-3 `fruit_<species>`
  (native 100T, Veil-Pomegranate 500T; eat from the Bag, gift, or sell). Grass-only, max 24, trees block walking. Three wild starter trees (`wild_tree_*`, always mature) are given to new games and added once to migrating saves where the tiles are free.
  Pip & Pym stock the three native saplings (3/day each); Quillon offers the exotic one on even days.
- Hooks: `&teeth=N` `&shop=pip_pym&sell=1` `&shop=storage` `&store=id:n,...` `&give=sapling_pale_fig:2,fruit_brine_plum:5`.

## Organic forms, new cast & staggered unlocks (Pass 12)
- **Save v11** adds `unlocks {legacy, sold, clothesBought, seen}` (`src/data/unlocks.ts`). Saves from before v11 get `legacy: true` (every gate open, no toasts); new games are gated. Gates are pure functions of the save:
  `reliquaryStage` (0 tent/field table, 1 field post at 5 unique donations, 2 permanent building at 15), `pipFull` (sold 2,500 Teeth or manor tier I; before that the shop is a small staples-and-saplings stall), `atelierBuilt`
  (tier I + 5 garments bought; the Stitch-Sisters then keep a daily plot at `ATELIER_POS`), `npcUnlocked`/`visitorUnlocked` (Lavinia needs tier I, Keziah devotion 30 or the repaired bridge; visitors per `visitorUnlocked`). `npcHome` / `TENT_SPOT`: Armitage works outdoors at the tent until stage 2.
  `newMilestones` toasts each unlock once. Hooks: `&unlock=all|reliquary1|reliquary2|pip|atelier`.
- **Cast renamed, ids unchanged** (so saves need no id migration): Obediah Marsh (malakor), Curator Armitage (mordecai), Zadok (barnaby), Keziah (vespera), Lavinia (gideon); visitors Pickman (quillon), Johansen (marrow), Kuranes (lamplighter),
  Wilbur & Whate (pip_pym), Asenath & Waite (maren_selene), Delapore (salt_draper), Tillinghast (vex), Wilcox (orin), Hollow Wisp. Hook/URL ids are still the old ones.
- **Recipes**: `scripts/recipes/gen.mjs` writes `src/render3d/recipes/{villager,pine_tree}.json`; the TS `playRecipe` and the Python `Kit.play()` both interpret them, so the GLB and its procedural twin cannot drift. Ops: `tube`, `loft`, `lump`.
  Kit organic primitives: `tube/loft/lump/bevbox`; `new Kit()` auto-bevels boxes, baked-twin builders must use `new Kit(false)`.
- `npcDress.ts` dresses each NPC (hats/robes + `kin`: deep-one fins, cephalopod mantle, carapace plates, dreamlands mantle, bioluminescent `glow`). Trees (`orchardModels.ts`), puddles (`terrain.ts poolGeo`) and beach pickups (`propModels.ts`) are sculpted.
- Roaming: `world3d.roamTarget` (idle villagers amble <=1.7 tiles around their spot, collision-safe, stop and face the player when approached). Camera `W` widened; Reliquary moved to x21.5.

## Clean world, tool wheel & ACNH-creepy UI (Pass 13)
- **No standing nameplates.** `world3d.updateLabels` shows exactly one small `.gc-label.cue` ([E] or ACT on touch + verb + target: Talk, Enter, Craft, Gather, Net, Inspect, Use, Rest) for the nearest actionable thing within reach; barks are plain `.speech` bubbles with no name.
  The old "Press E / Click to ..." context prompt is suppressed (the cue says it). Identity comes from silhouettes, kin traits, stalls and buildings.
- **NPC awareness** (`updateNpcs`): a small nod when you come within ~3 tiles, turn and lean to watch while you fish (roaming pauses, `FISH_WATCH` barks in `main.updateBarks`), a hunch in rain/storm, and at Dread > 65 they turn away and shiver.
- **Tool wheel** (`ui/toolWheel.ts`): a round chip (`#tool-chip`, left of the placement buttons) shows the active tool; Q / Tab / tap pops an SVG radial wheel (hover/arrows/click to select, Esc closes). Passive Vaulting Pole / Ladder wedges appear when owned.
  The old hotbar buttons stay in the DOM (hidden by CSS) so `selectTool` and number keys 1-6 are unchanged. Hook: `&wheel=1`.
- **UI skin** (`ui/acnhUi.css`, loaded after `style.css`): slate frame + stitched seam, bone ribbon titles, folder tabs, striped-badge cards, pill buttons; accent colour shifts with `--dread` (set by `main.ts` from `state.dread`).

## Fresh frontier: organic map, plots & overgrowth (Pass 14)
## Fresh frontier: plots, overgrowth & groves (Pass 14; map replaced in Pass 15)
- **Pass 14's 88x64 frontier map was replaced by the 92x68 island in Pass 15.** `carveSectors`, `riverX`, `BRIDGE_ROWS`, `WATERFALL` and the old land layout no longer exist; what remains from Pass 14 is the plot/overgrowth/grove system and the save v12 migration below.
- **Plots** (`PLOT_SITES`): Town Hall (27..29,8..9, Obediah's `OVERLOOK` post), Wilbur & Whate's store, Zadok / Keziah / Lavinia homes. Fresh games start as overgrown ruins; `plotBuilt()` (`data/unlocks.ts`) restores them from `clearedCount()` (weeds/branch piles/boulders cleared by hand: 6 hall, 8 Zadok, 12 store, 16 Keziah + devotion/crossing, 20 Lavinia + tier I). Armitage appears at 4 cleared, Asenath & Waite at 10. A built plot is solid in `isTileWalkable`. Villagers stand at their plot (`homeTile`); only Obediah is present on day 1. Reliquary / Atelier sites are unchanged.
- **Overgrowth nodes** (`weed|branch|boulder`, generated in `generateOvergrowth`, permanent once cleared, `nodeDay` only, boulders block until heaved 3x) + static **scenery** (flowers, spore patches, reeds, stepping stones, driftwood fences, lantern posts). Both draw as ONE merged mesh each (`render3d/frontier.ts`; the overgrowth mesh re-merges only when something is cleared). E near a ruin shows what restores it.
- **Orchard groves**: `GROVES` x `GROVE_OFFS` wild mature trees (Brine-Plum, Pale Fig, Lantern-Spore, Veil-Pomegranate) seeded once via `unlocks.groves`; wild trees do not count toward `MAX_TREES`.
- **Save v12** (`unlocks.groves`). v11 games keep what they met (`clearNearest` 12 or 20 patches). v10 and older stay `legacy` (all plots built). A player saved in what is now sea is moved to the nearest dry tile (`rescuePlayer`).
- Hooks: `&clear=N` (clear the N patches nearest the Town Hall), `&overview=N` hides the whole HUD (`body.no-hud`) and centres on the map; use `&overview=124&x=46&y=34` for the whole 92x68 map.

## Island map rework (Pass 15)
- **The Pass 3/14 map is gone.** `worldMap.ts` now generates one organic **92x68** island from superellipse lobes, bays, curved tier boundaries and river polylines (`buildIsland`; old `carveSectors`, `WATERFALL`, `riverX`, `BRIDGE_ROWS` removed).
  Tiers: 0 = Area 1 (Lighthouse Shore, SW) + Area 2 (Expansion Flats, S/SE); 1 = Mid-Ledge, Area 4 (Hardwood Forest, between the rivers), Area 3 (High Meadow, E, with its fish pond); 2 = Area 5 (Cliff Terraces), the NE 2 ht Pond ledge;
  3 = Summit (NW, summit pond). Anchors live in `LAYOUT`; `SECTORS`/`sectorAt` use the generated area grid. `TERRACE_H = 1.35`.
- Water: `channel` tiles carry a water level in `PENINSULA_ELEV` (ponds/upper rivers sit at tier 1-3 and are fresh water, never tidal); `waterLevelAt`, `groundHeight`. Every drop between water levels is a `FALLS` edge, drawn as merged scrolling curtains in `frontier.ts`.
  The south river runs at sea level under the **Broken Bridge** (`bridge_gap`, repair at the Workbench for 2 Pearls) between Area 1 and Area 2.
- Traversal: ladders (`LADDER_SPOTS`, snapped to straight cliff faces at build) only join tiers that differ by exactly 1 (0-1 Mid-Ledge, 1-2 Area 5 x2, 2-3 Summit, 1-2 Pond). Vault crossings (`VAULT_CROSSINGS`) span the rivers incl. Area 4 <-> Area 3 both ways;
  the Vaulting Pole is taken from the rack in Area 2 (`LAYOUT.poleRack`). Stairs (`RAMPS`, continuous height, `canStep` uses edge heights) join Area 2 to the SE 1 ht terrace for free. The Ladder blueprint/recipe need **Hollow Hardwood** from Area 4's hardwood trees.
  **Ladders**: no ladder stands on any cliff at the start (brass brackets only). The Portable Ladder is a carried tool (blueprint with your first Hardwood) and only appears during a climb.
  Later, the **Fixed Ladder Kit** (blueprint from Zadok once the Cottage stands; Workbench, 6 Hardwood + 2 Brass + 2 Timber) is installed with E at a bracketed cliff: `save.installedLadders`
  (`ladderKey` = lower tile), a permanent ladder anyone can climb without the tool. Hook `&ladders=all|0,2`.
  **No wading**: shallows, rivers and ponds are never walkable. Rounded (cut) land corners are water too: `cornerCuts`/`inCutCorner` in `gameState.ts` are shared by `terrain.ts` and movement,
  which also probes a 0.32-tile body radius so the avatar never hangs over water. `pruneUnreachable` drops nodes in cut-off pockets and exports `REACH` (pickups spawn only on reachable tiles).
- Terrain (`terrain.ts`): cliff walls down to the lower ground/water, chamfered convex corners and filled concave corners (also on the shallow rim), stepped stone stairs, raised fresh-water mesh, broken vs repaired bridge.
- **Save v13 & reset recovery**: saves older than v13 (`MAP_REWORK_VERSION`) or unreadable saves reset to a fresh game, after the raw save is first copied unchanged to `SAVE_BACKUP_KEY` (`drowned_hollow_save_backup_v1`). The reset notice (`#save-notice`, `saveResetNotice`) offers **Export backup**, **Restore to slot** (`restoreSaveBackup`; never deletes the raw backup) and **Continue fresh**; the title **Continue** button is hidden after a reset. If backup storage fails, the notice shows that error and tells the player to export. Failed saves, backups or restores surface the persistent `#save-warning` (and a toast), and save again clears it. Hooks: `&trav=ladder|vault&travat=<index|crossingId>&travrev=1&travp=0..1`; whole map: `&overview=124&x=46&y=34`.

## Decoration & cosmetic polish (Pass 16)
- **Hero props are shared recipes**: `scripts/recipes/heroes.mjs` writes `src/render3d/recipes/heroes.json` (ops `box`/`cyl`/`blob` + the Pass-12 organic ops). The baker (`_hero(name)`, `Kit.play` via `TK`) and the
  procedural twin (`proceduralModels.ts` `hero(name)` -> `playRecipe(new Kit(false), ...)`) both play it, so GLB and fallback cannot drift. Edit the `.mjs`, run `node scripts/recipes/heroes.mjs`, then bake; CI also bakes on `src/render3d/recipes/**`.
  Landmarks are built before GLBs load: `WorldDecor.slot(name)` holds the procedural twin and `decor.upgrade(models)` swaps in the GLB clone after `loadModels()`.
- Figurines (`trophyKind 'model'`) stand on the baked `trophy_plinth` (top at y ~0.255); critter rigs are normalised to fill the plinth (`0.82 / span`, clamped 2.6-4.8). Shore sea-creature pickups are 0.74 (x1.8) with a larger blob shadow + wash-up ring.
- Wearables stay procedural (each garment is recoloured per palette): hats are scaled 1.2 about the head centre and lifted so they sit on the sculpted hair; face pieces 1.7 (mask 1.55) and pushed forward to the eye plane.
- UI: sticky `.modal-header` / `.guide-tabs` / `.craft-tabs` are opaque; tabs dock under the header via `--tabs-top` (ResizeObserver in `main.ts`), so a wrapping ribbon title never overlaps. Reliquary title is `Reliquary · N preserved`.
- Debug hooks: `&zoom=N` (N tiles across, still follows the player) for close-ups; `window.__GC_PICKUPS__()` lists live pickups (autostart only).

## Visual Pass 1: camera, edges, cozy vs cult
- **Camera** 36 degree pitch, `W` 11.2 portrait / 14.2 landscape tiles, a small forward lead outdoors, fog pushed back (`near 1.45 - d*0.3`, `far 3.1 - d*0.9` x distance).
- **Sightline clearance**: `uPlayerView` (player in view space + ground height) and `uSight` (eased 0..1; 0 in the model gallery, overview and traversals) make `applyGcShader` dither-discard
  (4x4 Bayer) fragments that sit between the camera and the player, above the player's feet, inside a screen ellipse round them. Cache key `gc-rolling-log-v6`.
- **Edges**: grass meets sand/cobble with a tufted fringe strip (`terrain-fringe`, `tuftMaskTexture()` alpha mask on uv1, grass colour on uv); cliff texture is warmer/lighter; daytime fog `#cdd6c6`, warmer hemi ground;
  the player lantern is a faint glow by day and a real pool at night.
- **Cult contrast**: `CULT_SITES` / `CULT_AT` in `worldMap.ts` (not in the grid: no RNG or save impact; the tiles are solid in `isTileWalkable`): a tithe shrine with two ritual lanterns in the river meadow (28,43) and sigil stones.
  Drawn by `WorldDecor.addCult` / `updateCult` (crimson pool decals + a point light that wake at night and with Dread). **Sea tentacles** (`render3d/seaTentacles.ts`): rosy-violet jointed arms with pale suckers
  that rise and curl out of the deep water off the south-west shore; at calm one or two wave lazily, with Dread more surface, taller and tighter.
- No save change.

## Visual Pass 2: living island (critters, wind, villager outings)
- **Wind sway** is per-vertex: geometry carries an `aSway` amplitude (object units; missing attribute = 0 = rigid) and the gc shader's `SWAY` block moves it by `uWind` / `uWindDir`
  (World3D: weather `wl.wind` with slow gusts outdoors, 0.3 "current" in the grotto, 0 indoors). Dread makes plants writhe against the wind. Cache key `gc-rolling-log-v7`.
  Helpers in `render3d/sway.ts` (`setSway`, `heightSway`, `boxSway`, `ensureSway` for rigid parts that are merged with swaying ones). `MODEL_SWAY` is applied to GLB **and** procedural twin
  in `models.ts` / `WorldDecor.slot` (pine crowns, the tithe cloth, the ritual lamp + tag). Also: flowers/reeds/spores/weeds (`SWAY_KIND` in `frontier.ts`), grass-tuft fringe tips, hardwood and orchard crowns, vault pennants, grotto kelp.
- **Ambient life** (`render3d/ambientLife.ts`): pooled butterflies + moths (instanced two-wing rigs), fireflies and spores (point clouds) and violet tentacle-wisps (instanced). Each agent
  roams a bounded loop round an anchor (flower beds, trees, groves, lamps, shore, cult sites; open grass as fallback) near the player, avoids the player, and fades out/re-seats when left behind.
  Counts are a pure function of time, season, weather and Dread (`want()`); about 8 draw calls in total. Catchable flying bug pickups now loop a figure-eight over their tile and startle upward near the player.
- **Villager outings** (`state/outings.ts`, no save change): 30-minute slots 08:30-17:30 pick `sit` (driftwood `REST_LOGS` or placed seat props), `sniff`, `water`, `bark`, `pool`, `sweep` from per-villager `PREFS`;
  dusk 17:30-18:55 the devout (`DEVOUT`: Obediah, Keziah) `lamp` / `kneel` / `chant` at the cult sites; rain keeps everyone home except the devout; Dread >= 65 sends villagers to the shrine.
  Sites come from a BFS over walkable tiles from home (`buildSites`), `walkRoute` gives the renderer a path (walk speed capped at ~1.5 tiles/s). `main.npcSpot` and `world3d.updateNpcs` both use
  `villagerOuting`, so talk range follows the villager. Poses + held props (broom / watering can / taper, `heldProp`) and small bursts in `world3d.heldProps`; busy villagers only turn to you within ~2 tiles.
- Debug: `window.__GC_LIFE__()` (autostart) returns live critter counts and each visible villager's activity/position.

## Character sculpting & close-up gate
- **Body** = `villager` recipe (`scripts/recipes/gen.mjs` -> `recipes/villager.json`; GLB and procedural twin both play it). Chibi proportions with clear parts:
  cuffed boots, trousered legs, a short tunic with belt and buckle, a shirt collar and a visible neck, rounded shoulders, sleeved arms with cuffs, hands with a thumb,
  ending at the neck. Never go back to one tapered torso loft. `villager.glb` is the **body only** (budget 1100).
- **Heads** (`render3d/charHeads.ts`, built at runtime): ACNH volume (`HEAD_C` 0,1.11,0.02; wide, flatter front, soft chin), smooth normals, no slabs.
  `headLookFor(id)` picks skin (`KIN_SKIN` per kin), hair style (`headShell` cap/bob/bun/tuft/long/bald, rim above the brows), ears (round/fin/long/pointed),
  snout, antennae, eye style (round/sleepy/beady/goggle/slit/wide) and mouth. The face atlas has 4 cells (neutral/blink/happy/worried); `setExpr()` shifts
  the texture offset (blinks, happy when nodding/humming/catching, worried when averting or Dread > 72). Dread still bleaches faces through the shader.
- **Wearable hats** (`rosterFx.buildHat`) are skull-hugging `capMesh` shells (outer cloth + darker lining) whose front rim stays above the brows, with short
  brims; nothing may hang in front of the eyes. Face pieces (eyepatch/spectacles/mask) sit just in front of the face shell at eye height (y ~1.16).
- **Wearable garments** (`rosterFx.buildTop/buildCloak`) are torso-following lofts (`bodice()` over the villager torso rings, `backCape()`), never cylinder plugs;
  sleeves are `sleeveN/sleeveP` shells that `World3D.updateRoster` moves onto the player's arm pivots (`wearSleeves`).
- **Dialogue portraits** are painted live from the same look + face atlas (`facePortrait` in `charHeads.ts`, used by `ui/portraitCanvas.ts`); the old PNGs in
  `public/assets/portraits/` are no longer drawn. Short landscape: the dialogue box scrolls and compacts (`acnhUi.css`), the speaker line always stays visible.
- Charcam close-ups hold a steady face (`expr`, `blink` fields), hide the player for NPC targets (and their lantern light), hide other villagers and push the
  camera near plane to ~1 tile in front of the subject so walls never block a profile shot.
- **Rig** (`render3d/charRig.ts`): no skinning and no extra bake data. `rigBody()` splits the merged body into recipe shells (union-find on shared positions) and
  classifies each by its centre: legs below y 0.30, arms at |x| > 0.20 between y 0.28 and 0.72; pivots at the shoulders (+-0.235, 0.655) and hips (+-0.1, 0.36).
  Keep new body shells inside those bands. `toLimb()` moves body-space parts onto a pivot (dress sleeves named `sleeveN/sleeveP`, held outing props, the player's
  lantern in the -X hand and tools in the +X hand). `pose()` sets forward swing / outward spread; the player stride, fishing, sitting, ladder and vault poses are in
  `World3D.update`, villager poses per activity in `limbPose()` (walk, sit/rest, tend, hum, gaze, study, sniff, water, bark, pool, sweep, kneel, lamp, chant, perform,
  plus watching, a small wave on the first glance, and arms hugged in when averting at high Dread).
- **Dress** (`npcDress.ts`): coats/robes follow the nipped torso, with lighter lapels, buttons and cuffs; dark cloth is lifted by `liftDark()` (never a flat black blob);
  hats sit on `hatMount()` (pivot at the head centre, lifted 0.05, tipped back 0.16) with brims narrow enough that the 36 degree game camera still sees both eyes.
  The player wears a hanging back cape, a hood bunched at the nape, a knitted scarf and a peaked cap on the same mount. Kin traits sit on the new shoulders/back.
- **Lantern light** sits 0.9 tiles ahead of the held lantern at lantern height (2.2 by day, up to ~32 at night) so it pools on the ground instead of blowing out the wearer.
- **Close-up hook**: `&charcam=player|<npcId>[:yaw[:dist]]&pose=<kind>&walk=1` (or `window.__GC_CHARCAM`): yaw relative to the character's facing, NPC staged 1.8 tiles
  east of the player, rolling-log bend, sightline fade, ambient critters and HUD off. The verify script stages everything at `x=30.5&y=50.5&unlock=all`.
- **Turnaround gate**: `verify_3d.mjs` also writes `chars/turn-<viewport>-dreadNNN.png` (rows = player bare / in hood+mask+habit / tricorn+eyepatch+coat / at night,
  Obediah, Keziah, Zadok, Armitage, Lavinia; columns = front, 3/4, profile, back). Open every turnaround sheet before pushing character work.

## Weather, tide & diegetic polish (Pass 17)
- **Readable tide states** (`data/weather.ts`): `TideInfo` carries `hint` (`TIDE_HINTS`) and `phase01`. `tideEffect(level)` says whether tidepools are bared (`low`/`falling`) and the strand gives wash-ups (`!= high`); `shoreWashupKeep` is the single rule used by `spawnPickups`. `fishingMood(kind, tide)` feeds the HUD tooltip and the Ledger.
- **Weather fronts ease in**: `WeatherInfo` adds `prev`, `progress`, `transition`; `weatherLookAt()` blends the previous front's `WEATHER_LOOK` into the new one over the first 24 minutes of a block (`WEATHER_BLEND_MIN`). `WeatherFx.update` takes that look, so sky/fog, `uChop`, wind and rain roll in from the old front instead of popping. Debug `&weather=` still snaps.
- **Fishing & shore**: `fishWeatherWeight` favours tidepools at low/falling tide, surf at rising/high and the dock at high; `biteWaitMul` is unchanged. Wash-ups still list via `window.__GC_PICKUPS__()`.
- **Organic shore**: `terrain.ts` adds two merged low-tide wrack decals (sparse kelp clumps + broken foam lace) on sand waterline tiles, exposed as the tide falls. `world3d.updatePickups` uses a broken scalloped foam-lace geometry (`washFoamGeo`) instead of a uniform ring for sea/storm wash-ups; puddles and tidepools stay multi-lobed (`poolGeo`), never uniform circles. No save change (v13, backups and reset/export flows are untouched).
- **Diegetic readability**: no standing nameplates; `updateLabels` still draws only one proximity `.gc-label.cue` (verb + target within reach) plus plain `.speech` barks. Cue text truncates safely at 480x320.
- **NPC weather/tide**: villagers only take `pool` outings when tidepools are bared, and low tide pulls `pool`-lovers to the shore (`state/outings.ts`; weather + tide are in the outing memo key). Rotating visitors get `visitorReaction(id, weather, tide)` (`data/visitors.ts`: per-visitor line + `open` / `brisk` / `hunkered` stance); `main.openDialogue` appends the line and `world3d.updateNpcs` hunches hunkered visitors.
- **HUD/currency guardrail**: `.hud-wallet` is a wrapping flex row of nowrap spans with tabular numerals, `#val-pearls` uses `fmtT`, and the wallet `title` holds full Devotion/Teeth/Pearls; `#hud-wx` has `data-tide` and a tooltip with tide hint, next turn and `fishingMood`. `scripts/verify_3d.mjs` captures `hud-currency-<viewport>.png` with `&teeth=1234567890`, asserts `1,234,567,890` renders without overflow/clipping, and checks at most one visible proximity cue (no standing nameplates).
- Tests: `tests/weather.test.mjs` covers tide states/hints, tide effect and wash-up keep rules, front blending, fishing weights, visitor reactions and `fmtT`.

## UI art & typography overhaul (Pass 18)
- **Bundled fonts**: `public/fonts/fraunces-latin.woff2` (OFL variable display serif) and `public/fonts/nunito-latin.woff2` (OFL variable body sans) are declared with `@font-face` in `src/ui/style.css`; `--font-display` (Fraunces) is used for titles, modal ribbons, speaker ribbons, catch names and carved labels, and `--font-body` (Nunito) for body, dialogue, buttons and numbers. No third-party font host is contacted at runtime.
- **Dialogue silhouette**: `#dialogue-box` is a transparent wrapper around `.dialogue-plaque` / `.dialogue-plaque-inner` (chamfered coffin/plaque `clip-path` with a brass rim), four `.dlg-flourish` tentacle/barnacle corner SVGs, and a tilted bone `.dialogue-speaker` ribbon with a wax-seal `::before`. Typewriter flow (`#dlg-text`), choices, portrait canvas and weather/tide visitor lines are unchanged.
- **Diegetic cues & wheel**: `.gc-label.cue` is a hanging wooden tag with a rope loop and wax-scrap `.cue-key`; `.gc-label.speech` stays a parchment bark. `toolWheel.ts` adds an astrolabe SVG rim (24 graduation ticks, 4 studs, 3 rings, vanes, bone hub ring) tinted through `--astro-tint` / `--wheel-bone` by `--dread`.
- **Backpack**: `openModal('inventory')` renders `.satchel-wrap` with a `.satchel-grid` of stitched `.satchel-pouch` buttons (large `itemIconSvg` glyphs from `ui/itemIcon.ts`, qty badge, selection bounce/glow) and a floating parchment `#satchel-tag` inspection tag with description, comma-formatted stack value (`fmtT`), and quick actions (Place / Equip / Use / Wear / Load bait / Inspect / Tithe). `satchelSelectedId` keeps the selected pouch across re-renders.
- **Home Inventory**: `renderStorage` (`ui/storageUi.ts`) renders the steamer trunk / apothecary cabinet with chunky icon category tabs (All, Furniture, Tools, Critters/Fish, Relics, Wardrobe, Walls/Floors, Materials), a brass-framed search input that filters without losing focus, sort chips, and a cozy `.storage-grid` of icon cards with 1 / 10 / All move actions. Tools, worn clothes and walls/floors stay out of storage (gameplay rules unchanged); those tabs explain where they live.
- **Guardrails**: `scripts/verify_3d.mjs` adds the Pass 18 UI pass (`ui-dialogue-*`, `ui-backpack-*`, `ui-storage-*`, `ui-tool-wheel-*` at Dread 0/100, `ui-hud-cue-*`, `ui-catch-card-*`): asserts fonts loaded, no horizontal clipping, comma values, search focus, astrolabe parts, landscape HUD buttons in two rows at >=10.2px, and the catch card clear of joystick/ACT/tool dock. Pass 1 recovery banners, save v13 flows, touch controls and weather/tide tooltips are unchanged.

## Arrival intro & First-Tide guide (Pass 20/22)
- **No new save version**: still **v13**, and save backups are never rewritten on load or new game. `SaveState.tutorial` (`TutorialSave` in `types.ts`) is normalized by `normalizeTutorial` (`data/tutorial.ts`); a missing/malformed block or a Pass 20 Shoreline Guide block (no `arc: 'first-tide'`) becomes `legacyTutorial()` (hidden, `step: 4`, all flags true), so existing v13 saves and backups keep working untouched.
  New games start `introSeen: false`; `?autostart=1` passes `skipIntro` and sets the legacy tutorial state so screenshots stay clean.
- **Arrival Intro** (`data/arrivalIntro.ts` four plaques: Washed Ashore, A Hollow to Restore, Trust Takes Root, The Door Below) is a skippable overlay on new games (and on Continue while `introSeen` is false) that pauses input and discovery toasts until finished (`Step Ashore`) or skipped (`Close`).
  The Ledger has a **First-Tide** section showing the current beat (or Complete / Skipped) with **Skip First-Tide** or **Restart First-Tide**, and a `Groundskeeper's Journal` section with **Replay Intro**.
- **First-Tide** (`data/tutorial.ts`, rendered by `ui/tutorialPlaque.ts` into `#quest-plaque`): four beats after the Passport creator — (0) Meet Obediah Marsh at his overlook post with a rotated HUD arrow + distance cue and camera pull toward him, (1) Storage & Starter Gear (place or stow an item, or open the Sanctum storage chest), (2) Gather & Sell (2 forage/fruit picks plus first Teeth from a sale or Satchel tithe), (3) First Specimen (open the radial tool wheel, then land a rod/net catch; ends with the Curator Armitage / Reliquary handoff toast). Beats settle in order even if notes arrive out of order; **Skip** hides the guide and persists; Restart clears every beat. It never locks exploration.
  Layout clears the HUD pill, action buttons, joystick, ACT, touch B, tool dock and toasts at 390x844 and 480x320.
- **Obediah dialogue**: speech is paginated by `paginateSpeech` (`data/dialogue.ts`, `SPEECH_PAGE_MAX = 138`) into a fixed-height clamped region (portrait 8.8em ≈ 6 lines, landscape 5.5em ≈ 4 lines, scroll fallback) so typewriter text and page turns never move the choice rows; a `▾` button (and E / Space / tapping the plaque) finishes typing then turns the page and hides on the last page. The flat button stack is now ACNH tiers in `renderMalakorChoices`: **Talk / Ledger**, **Upgrades & Land ▸** (tithe, manor, broken bridge, `← Back`), **Blueprints ▸** (unlearned Obediah blueprints or a disabled all-learned row, `← Back`), **Give a Gift...** (disabled after today's gift), **Leave**. Obediah's opener is trimmed of weather/errand filler; visitor openers, HUD tips and toasts are shortened for mobile.
- **Hooks**: `&intro=1..4` (replay plaque in close mode), `&tutorial=0|1|2|3` (stage step with earlier First-Tide flags preset), `&tutorial=done|off|skip` (hidden legacy state), `&ftwheel=1` (step 3 with wheel done, catch pending), `&ftcatch=1` (completed arc + handoff toast over the catch card); `window.__GC_TUTORIAL_REFRESH__()` and `window.__GC_STATE__` on autostart.
- **Tests/gate**: `tests/tutorial.test.mjs` covers First-Tide defaults, legacy/malformed/old-guide normalization, beat progression and out-of-order settle, Obediah beat openers, skip/restart, v13 migration and untouched backups + new-game reset; `tests/dialogue.test.mjs` covers pagination caps, sentence and word wrapping and the four Obediah openers. `verify_3d.mjs` checks `ui-arrival-intro-*`, `ui-tutorial-step-*`, `ui-tutorial-done-*`, `ui-obediah-menu-*` (tiers, sub-menus, `← Back`, fixed speech height across pages, `▾` hide, beat-one advance) and `ui-firsttide-catch-*` (wheel hook + catch handoff) at every Dread x viewport.

## ACNH-style Arrival Passport creator (Pass 21)
- **No new save version**: still **v13**. `SaveState.passport` (`PassportSave` in `types.ts`) is normalized by `normalizePassport` (`data/passport.ts`); a missing/malformed block becomes `legacyPassport()` (`creatorSeen: true`, name `Groundskeeper`, cap hair, round eyes, button nose, smile, `#f6cfa8` skin, packs `['shore']`) so v13 saves keep the current player head and never see the creator. A partial block without `creatorSeen` defaults to `true`.
  New games start `creatorSeen: false`; `?autostart=1` sets the legacy block.
- **Arrival flow**: when the Arrival Intro plaques finish (non-replay) a new game opens the Passport overlay (`openPassport('arrival')`) before free roam; Continue with `introSeen && !creatorSeen` opens it too. `Done` saves the draft with `creatorSeen: true`; `Cancel` / `Skip` apply `defaultPassport()` and mark it seen. The overlay pauses movement, camera drag, HUD prompts, discovery toasts, barks and the First-Tide guide while open (Escape closes without applying).
- **Identity & appearance**: name (trimmed, control-stripped, 16 chars max, fallback `Groundskeeper`), birthday month/day (day clamps to the month length) with a `tideSign(month, day)` tide-sign label; skin/brine tone, hair/hood/crest style (cap, bob, bun, tuft, long, bald, wave, hood, crest) and colour, eye shape (round, sleepy, beady, wide, goggle, slit) and colour, nose (button, soft, freckle), mouth (smile, flat, cat), cheek blush and sigil (none, wave, eye, star, rune) with sigil colour. `charHeads.ts` paints nose, freckles and sigil into the 128px face atlas; `disposeHead()` frees non-shared geometry and the face material; `World3D.setPlayerLook(look)` rebuilds `playerHead` in place; the Groundskeeper peaked cap belongs to the default `cap` style, so every other style hides it (unless a worn hat replaces it).
- **Live preview**: `render3d/passportPreview.ts` runs a small alpha WebGL renderer on `#pp-canvas` with the shared `villager` body (`loadModel` + `rigBody` + `pose`), `buildHead`, blob shadow, warm/cool lights, auto-spin and pointer drag (`#pp-turn-l` / `#pp-turn-r` nudge it); it follows the shared Dread cues and falls back to the 2D `facePortrait` (`#pp-fallback`) if WebGL is unavailable. The canvas is replaced per open and the renderer is disposed on close.
- **Sanctum mirror & vanities**: `nearSanctumMirror()` (the hall mirror at tile 7,2) or any placed `mirror` furniture opens `openPassport('mirror')` with `Keep` / `Cancel` (`Cancel` keeps the current look, `Keep` saves). The proximity prompt names the Mirror with `(Passport)`.
- **Unlockable packs** (`PASSPORT_PACKS`): `shore` always; `devotion` at 20 Devotion (a new save starts at 12); `tithe` after a first tithe instalment; `visitors` after any visitor / friendship milestone, track or lesson; `abyss` after the first Grotto visit or 5 Reliquary donations. `refreshPassportUnlocks` runs on load, open and close; locked chips show a lock and are disabled, and the pack list explains how to earn each pack. Newly earned packs toast `Passport packs unlocked: ...`.
- **Hooks**: `&passport=1` (open the creator in arrival mode), `&passport=mirror` (place the player by the Sanctum mirror, press E), `&passport=0`; `&plook=wave|hood|crest` (stage Wren / Brine / Marrow with every pack and the creator marked seen), `&packs=all`.
- **Tests/gate**: `tests/passport.test.mjs` covers legacy defaults, normalization/clamping, tide signs, pack unlocks, head look/staged looks and the v13 round-trip. `verify_3d.mjs` adds the Pass 21 pass at every Dread x viewport: `ui-passport-arrival-*` (fonts, chips, lock state, live preview reacting to hair and turn buttons, name/birthday/sigil save, pack gating), `ui-passport-mirror-*` (prompt, E opens, Cancel keeps, Keep saves and persists on re-open) and `passport/player-<angle>-*` / `passport/turn-*` four-angle turnarounds of the staged wave-haired player.
## Movement feel: walk, hold-B sprint & ACNH skid (Pass 21)
- **No save changes** (still v13) and **no traversal/collision rule changes**: `src/main.ts` drives the player with planar velocity (`velX, velY`) instead of `playerX += n * speed * dt`. The same `canStep` tile check, peninsula body-radius probe (`R=0.32`), rounded-corner `okAt` and per-axis sliding are applied per axis; a blocked axis zeroes that velocity component (walls still slide). `startTraverse` resets momentum so door/dock/ladder/vaulting-pole arcs stay exact.
- **Walk baseline**: `WALK_SPEED = 4.2` tiles/s with exponential steering (rate `11.5` moving, `15` stopping), giving a short ease-in and natural turn-in; partial joystick tilt scales the target speed (`inMag`, floored at `0.35` past the dead zone). Keyboard facing still snaps to the input heading.
- **Hold-B sprint**: hold `B`, `Shift`, or the round **B** touch button to ramp over `SPRINT_RAMP = 0.42` s (smoothstepped) to `SPRINT_SPEED = 6.6` tiles/s; the ramp eases back down over `0.24` s when released. Outdoors while sprinting the camera leads `0.62` tiles along `playerFacing` and loosens follow damping `7 - 1.8 * camSprint`; walk damping is unchanged.
- **ACNH skid**: releasing the sprint input above `5.0` tiles/s starts a release skid (`SKID_RELEASE = 0.30` s: braking brace, body lean `0.22` rad, dust or wet `splash` puffs behind the feet, `playSkid` foley). A sharp reversal (`> 2.0` rad) above `3.2` tiles/s starts a short pivot skid (`SKID_TURN = 0.20` s, lean `0.11` rad). Steering drops to `5.8` while skidding so the slide carries a little, then velocity eases back to walk or idle.
- **Tactile sync**: `charRig.ts` exports `strideCadence(speed, sprint01)` (step cadence) and `skidPose(base, skid, turn)`; `world3d.ts` drives limb swing, body bob/scale and `moveBlend`/`skidBlend` from the **actual** post-collision ground speed (`playerSpeed`, `playerSkid`, `playerSkidKind` on `RenderContext`), so the rig never mimes motion against a wall. `soundEngine.ts` adds `StepSurface = 'grass'|'stone'|'wood'|'wet'|'sand'|'cobble'`; `playStep(surface, power)` layers a per-surface tone + noise layer (`cobble` aliases to stone) and `playSkid(surface, power)` adds a filtered slide with grit. Footsteps are distance-based (`strideLen = 1.05..1.60` tiles by speed) and the surface comes from `stepSurface()` (sanctum plank -> wood, reliquary/grotto -> stone, peninsula plank/cobble/sand/tidepool/water -> wood/stone/sand/wet/grass).
- **Touch B**: `.touch-sprint-btn` sits left of ACT inside `.touch-controls` (portrait `right:94px; bottom:84px; 50px`; landscape `right:58px; bottom:20px; 38px`). `pointerdown/up/cancel` press it (`touchSprint`, `.held`, `aria-pressed`); window `blur` releases it; joystick `setPointerCapture` is guarded for synthetic events.
- **Hooks/gate**: `&moveshot=skid|turn` holds a staged skid pose and puffs for screenshots; `window.__GC_MOVE__()` returns position, actual speed, sprint ramp, skid timers/kind, facing and touch state. `verify_3d.mjs` Pass 21 runs at every Dread x viewport: walk baseline + acceleration ramp, hold-`b` sprint, release skid -> clean settle to walk and full stop, reversal skid, touch `B` placement (label, size, font, clear of ACT / joystick / tool dock / HUD pill / HUD actions, plus catch-card and tutorial-plaque clearance) and touch `B` press -> sprint -> release skid; captures `ui-move-*`, `ui-move-skid-*` and close-up `ui-move-skid-cam-*` (`charcam`).

## Polish pass: action juice, secondary motion & acoustic depth (Pass 22)
- **No save change (v13), no new gameplay.** Everything below is presentation only.
- **Action beats** (`world3d.actionJuice`): tool swings get anticipation (small crouch, lean back), contact (forward squash, 3 chips/dirt/dust at the tool tip at ~0.14s) and a damped settle; vault gets a take-off crouch and a landing rebound after the arc (`landT`), ladders a lighter one. Body scale/lean only (+-5-12%, <0.15 rad): the camera never moves. Placement: new placed props drop in 0.22 tiles with a contact squash and a dust puff, rotated props ease to the new yaw with a kick (`animatePlaced`, driven by `userData.popT`; bulk changes such as loads never pop); the ghost eases its yaw and squashes on `R`.
- **Menus** (end of `acnhUi.css`): modal/dialogue enter animations (0.2s, `backwards` fill so no retained transform), choice rows stagger in, wheel opens in 0.16s with wedge hover lift/press, satchel/storage hover only on `(hover: hover)`, visible `:focus-visible` rings, all off under `prefers-reduced-motion`.
- **Secondary motion**: festival lanterns carry `aSway` (the shader phases it by world position, Dread makes it writhe); `SmokeFx` (`ambientFx.ts`) breathes wind-driven smoke from placed braziers and the cult sites (pure function of time, 4-component vertex alpha, capped low, bone -> ochre with Dread, flattened by rain); `terrain.ts` foam has a slow surf-set swell scaled by chop and a Dread tint that stays bright, tidepools ripple.
- **Audio** (`soundEngine.ts`): `setSpace('outdoor'|'sanctum'|'reliquary'|'grotto', dread)` each frame eases the outdoor bed bus (surf/rain/wind) down and low-passes it indoors, opens a short feedback-delay room tail for footsteps/skids/voices/chimes (`out()`), and fades in a quiet room tone whose fifth sours with Dread. New `rug` step surface (placed rugs in the Sanctum). Footsteps, coin/pickup/craft/sigil chimes and voices share `dreadPitch()` (flatter and wobblier with Dread, beating detune above 0.3).

## Final graphics & spawn polish (Pass 23)
- **No save change (v13).** Pickup spawns (`PICKUP_SPOTS`) share one cross-category `taken` pool with a 2.4-tile gap (`tests/spawn.test.mjs`), so wash-ups never stack on forage. Harvest tree (32,46) and starter `wild_tree_2` (24,46, new games only) moved off the cult shrine sightline.
- **Silhouette floor**: end of `FRAG_SHIFT` lifts near-black albedo (luminance < 0.115) by a warm (Dread 0) to cool-violet (Dread 100) tint; cache key `gc-rolling-log-v9`.
- **Smoke** (`SmokeFx`): three size tiers of textured `THREE.Points` using a lumpy 64px posterised puff (`puffTexture`). Point sizes are ~5x world units because the gc point shader scales them down; `window.__GC_LIFE__().smoke` returns the live puff count.
- **Exit transitions**: `showPanel/hidePanel` in `main.ts` (130 ms `.closing` class, instant under `prefers-reduced-motion`) for modals and dialogue plaques.
- **Curator notes** (`data/curatorSpecies.ts` holds a short hand-written line for all 193 donatable items, `data/roster.ts` `curatorNote` falls back to generated notes) vary by item: horror/abyss/sea form/critter form/relic/fish traits (size, zone, bite time, rod tier); deterministic per item (`tests/curator.test.mjs`).

## Villager kin anatomy (Pass 24; geometry moved to recipes in Pass 25)
- **No save change (v13), no GLB/recipe change.** Kin traits live in `npcDress.ts` (runtime `Kit` meshes layered over the shared villager body), so no rebake is needed; face legibility is in `charHeads.ts`.
- `skullPt(az, lat, off)` samples the smooth head in body space so anatomy hugs the skull. **Deep**: three curved gill ridges per cheek tinted from the kin skin (`headLookFor(id).skin`), a thin webbed dorsal fin from nape to lower back with raised rays (crown crest only when no hat), ear fins stay in `charHeads`; beards are a single chin-hugging loft (no loose lumps). **Cephalopod**: a mantle teardrop behind the head with pale pores plus six separated strands that swing outside the robe's back/shoulders and curl at the tips. **Carapace**: three overlapping pauldrons a side with dark rims, a five-segment elytra back with a spine ridge, a bevelled brow ridge above the eyes. **Dream**: one lofted back mantle (lighter than the coat), a pale hem band and fraying threads, replacing the old striped tubes.
- Faces: brows are 3 px and darkened until they separate from the skin (`browInk`), flat/cat mouths are 2 px thick. Player lantern: scale 0.8, base clears the boots; its light sits 1.25 tiles ahead and lower (`world3d`) so it pools on the ground instead of washing the face.

## Kin anatomy as shared recipes, actor lighting (Pass 25; supersedes the geometry notes of Pass 24)
- **No save change (v13).** Lineage anatomy is no longer runtime `Kit` code. `scripts/recipes/kin.mjs` -> `src/render3d/recipes/kin.json` -> 11 baked `kin_*.glb` (+ procedural twins):
  `kin_deep` (spine fin), `kin_deep_nape` (skull fin, **bald heads only**), `kin_gills`, `kin_cephalopod`, `kin_carapace`, `kin_pauldrons`, `kin_dream`, `kin_beard`, `kin_horn_curl`, `kin_horn_antler`, `kin_tendrils`.
  Edit the `.mjs`, run it, bake (`python scripts/bpy/bake_eldritch_props.py -- kin_deep ...` with `pip install bpy`), then `npm test`: `tests/kin.test.mjs` fails on a stale GLB.
- **Who owns what**: `recipes/rig.json` = skull proportions, lineage jaw widths, limb pivots/bands, hat mount, attachment sockets, horn seats per hat (read by `charRig.ts`, `charHeads.ts`, `kinRig.ts`, `npcDress.ts` and the recipe script).
  `kinRig.ts` = which parts a character wears (`kinPlan`, pure data), palettes, and assembly. `npcDress.ts` = garments, hats, glasses, barnacles only. Heads and faces stay runtime (`charHeads.ts`). Runtime code only changes state: Dread, pose, expression, held props.
  Never add fins, plates, capes, beards or horns to `npcDress.ts`.
- **Tint masks**: kin vertex colours are R = hide, G = accent, B = trim (linear brightness x baked AO); `tintKin()` decodes them to the character's own palette, so one GLB serves every villager of a lineage. The dev gallery uses `galleryPalette()`; `--page "models.html?only=kin_"` frames just these parts.
- Op `rings` (explicit cross-sections) in `Kit` (TS) and the baker: all shape maths happens once in the `.mjs`, both players only sweep. `limb()` there is a parallel-transported Catmull-Rom sweep; use it for tentacles and horns (the old `tube` op pinches at bends).
- **Actor material** (`gcActorMaterial()`, `asActor()`): characters share a second vertex-coloured Lambert whose shader has the `ACTOR` block, driven by `uActor` (night, or 0.4 x Dread by day; 0 = plain Lambert): a soft knee on direct light so the lantern cannot blow out or stain a face,
  and a cool rim + fill weighted to dark cloth. World props and ground keep `gcVertexMaterial()`, so lantern pools are unchanged. Cache key `gc-rolling-log-v10`.
- **Expressions**: `moodFor()` (`charHeads.ts`) is the one rule (worried above Dread 72 or when averting). Worried brows are a stepped 3 px slant in dark ink; the carapace brow shelf must stay above y 1.30 so it never hides them. The atlas cache key includes the skin.
- **Material and texture constraints (deliberate, do not "fix")**: `gcTexture()` throws on anything but 64x64 or 128x128 and forces Nearest mag/min, no mipmaps, anisotropy 1; the character face atlas is the only texture on a character; bodies, dress, kin parts and props are vertex-coloured (linear `FLOAT_COLOR`, no UVs);
  materials are Lambert or Basic through `applyGcShader`, shared per kind, never cloned per villager (recolour with vertex colours, animate with uniforms); no PBR, normal maps, shadow maps or bloom.
- **Gate**: turnaround sheets add Obediah/Armitage at night, both worn outfits by lantern light, and a second sheet `chars/turn-visitors-*.png` with every rotating visitor.
