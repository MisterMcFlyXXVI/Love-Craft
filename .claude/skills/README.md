# Third-party agent skills

Vendored (MIT) from public repositories. Markdown instructions and reference docs only; the upstream
helper scripts that call external APIs or read credentials were deliberately **not** copied.

| Skills | Source | Commit | License |
|---|---|---|---|
| `threejs-fundamentals`, `-geometry`, `-materials`, `-textures`, `-lighting`, `-shaders`, `-animation`, `-loaders`, `-postprocessing`, `-performance`, `-interaction`, `-asset-pipeline` | github.com/cloudai-x/threejs-skills | `0e18186` | `LICENSE-cloudai-x-threejs-skills.txt` |
| `threejs-aaa-graphics-builder`, `threejs-qa-release`, `threejs-debug-profiler` | github.com/majidmanzarpour/threejs-game-skills | `def2d5b` | `LICENSE-majidmanzarpour-threejs-game-skills.txt` |

Skipped on purpose: `threejs-game-director` (probes for API keys), the image/3D/audio generator skills (call paid
external APIs), `threejs-gameplay-systems` (project scaffolder), and `threejs-react-three-fiber` (this repo has no React).

Local skills (ours): `gc-threejs-renderer`, `bpy-glb-modeler`, `webgl-visual-gate`.

Upstream skills describe generic Three.js work. Where they conflict with `CLAUDE.md` (e.g. PBR, shadow maps, bloom,
orbit cameras, high-poly meshes), **`CLAUDE.md` wins**.
