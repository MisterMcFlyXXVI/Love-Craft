"""
Headless Blender GLB baker for Drowned Hollow (Love-Craft).

    blender -b -P scripts/bpy/bake_eldritch_props.py            # all models
    blender -b -P scripts/bpy/bake_eldritch_props.py -- cottage # just one

Builds chunky, faceted, GameCube-era low-poly props with *vertex colours only*
(no image textures) and baked per-corner vertex ambient occlusion, then exports
each as a binary glTF into public/models/:

    cottage.glb  reliquary.glb  villager.glb  pine_tree.glb  altar.glb  dock.glb

Conventions (must match src/render3d/proceduralModels.ts and CLAUDE.md):
  * 1 Blender unit == 1 world tile. Origin sits at the centre of the footprint,
    on the ground (z = 0). glTF export converts to Y-up.
  * Faces are flat shaded. No smooth normals, no subdivision, no bevels.
  * The colour attribute "Col" is exported as COLOR_0 (AO already multiplied in).
  * Triangle budgets are enforced; the script exits non-zero if one is blown or
    a produced GLB fails validation, so CI goes red instead of shipping junk.

Only the Blender Python API + stdlib are used (works on Blender 3.6 - 5.x).
"""

import json
import math
import os
import struct
import sys

import bpy  # noqa: I001 - must precede bmesh when run as the `bpy` pip module
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "public", "models")

AO_RAYS = 32          # hemisphere samples per face corner
AO_DISTANCE = 0.85    # world units a ray may travel before it is "open sky"
AO_STRENGTH = 0.5     # 0 = no AO, 1 = fully black in a sealed crevice

# --------------------------------------------------------------------------
# Palette (sRGB hex, converted to linear for glTF). Warm cozy values; the
# Dread shader desaturates toward ochre/bone at runtime, so keep these happy.
# --------------------------------------------------------------------------
PALETTE = {
    "timber":      "#9a6a3e",
    "timber_dark": "#6b4528",
    "plank":       "#b58650",
    "stone":       "#9a9a8c",
    "stone_dark":  "#6d6e66",
    "cobble":      "#8c8f86",
    "roof_tin":    "#b8553c",
    "roof_tin_hi": "#d0694a",
    "plaster":     "#e6d6a8",
    "door":        "#7c3f2b",
    "glass_glow":  "#ffd877",
    "leaf_dark":   "#2f7a45",
    "leaf_mid":    "#3f9a53",
    "leaf_hi":     "#63b865",
    "bark":        "#6e4a2f",
    "skin":        "#f3c9a1",
    "cheek":       "#f08c7c",
    "eye_white":   "#fffdf2",
    "eye_dark":    "#2a1f2d",
    "hair":        "#5a3a26",
    "tunic":       "#3f7fb5",
    "tunic_trim":  "#f2e3a4",
    "boots":       "#4a3326",
    "bone":        "#efe4c4",
    "slate":       "#7b8da3",
    "rust":        "#a8532f",
    "flame":       "#ffcf5a",
    "wax":         "#f5ecd2",
    "rope":        "#c8b07a",
}


def _srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def color(name):
    h = PALETTE[name].lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (_srgb_to_linear(r), _srgb_to_linear(g), _srgb_to_linear(b), 1.0)


# --------------------------------------------------------------------------
# Tiny bmesh "kit": every helper appends closed, flat-shaded geometry and
# paints its faces one palette colour.
# --------------------------------------------------------------------------
class Kit:
    def __init__(self):
        self.bm = bmesh.new()
        # FLOAT_COLOR is linear (what glTF COLOR_0 wants). The older `color` layer is an
        # 8-bit *sRGB-encoded* BYTE_COLOR and would get gamma-converted a second time on export.
        layers = self.bm.loops.layers
        self.col = (layers.float_color if hasattr(layers, "float_color") else layers.color).new("Col")

    def _paint(self, verts, rgba):
        faces = {f for v in verts if hasattr(v, "link_faces") for f in v.link_faces}
        for f in faces:
            f.smooth = False
            for loop in f.loops:
                loop[self.col] = rgba
        return faces

    @staticmethod
    def _matrix(loc, rot=(0, 0, 0), scale=(1, 1, 1)):
        m = Matrix.Translation(loc)
        m = m @ Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X")
        m = m @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
        return m

    def box(self, size, loc, c, rot=(0, 0, 0)):
        """Axis-aligned-by-default box. `size` = (x, y, z) full extents."""
        res = bmesh.ops.create_cube(self.bm, size=1.0, matrix=self._matrix(loc, rot, size))
        self._paint(res["verts"], color(c))

    def cyl(self, radius, height, loc, c, segs=6, rot=(0, 0, 0), top_radius=None):
        """Faceted cylinder/cone frustum centred on `loc`. top_radius=0 -> cone."""
        top = radius if top_radius is None else top_radius
        res = bmesh.ops.create_cone(
            self.bm, cap_ends=True, cap_tris=False, segments=segs,
            radius1=radius, radius2=top, depth=height, matrix=self._matrix(loc, rot),
        )
        self._paint(res["verts"], color(c))

    def blob(self, radius, loc, c, scale=(1, 1, 1), subdiv=1):
        """Chunky icosphere (subdiv=1 -> 80 tris). Used for heads, bushes, flames."""
        try:
            res = bmesh.ops.create_icosphere(
                self.bm, subdivisions=subdiv, radius=radius, matrix=self._matrix(loc, (0, 0, 0), scale))
        except TypeError:  # Blender < 3.0 used `diameter`
            res = bmesh.ops.create_icosphere(
                self.bm, subdivisions=subdiv, diameter=radius, matrix=self._matrix(loc, (0, 0, 0), scale))
        self._paint(res["verts"], color(c))

    def gable(self, width, depth, height, loc, c, rot=(0, 0, 0), overhang_scale=1.0):
        """Triangular prism roof. Ridge runs along local Y; base centred on `loc`."""
        w, d, h = width * 0.5, depth * 0.5, height
        pts = [(-w, -d, 0), (w, -d, 0), (0, -d, h), (-w, d, 0), (w, d, 0), (0, d, h)]
        m = self._matrix(loc, rot, (overhang_scale, 1, 1))
        vs = [self.bm.verts.new(m @ Vector(p)) for p in pts]
        for idx in ((0, 1, 2), (3, 5, 4), (0, 2, 5, 3), (1, 4, 5, 2), (0, 3, 4, 1)):
            self.bm.faces.new([vs[i] for i in idx])
        self._paint(vs, color(c))

    def finish(self):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces[:])
        bmesh.ops.triangulate(self.bm, faces=self.bm.faces[:])
        return self.bm


# --------------------------------------------------------------------------
# Vertex ambient occlusion: shoot a fixed fan of rays from each face corner,
# darken by the fraction that hit something nearby. Deterministic (no RNG) so
# CI output only changes when the models do.
# --------------------------------------------------------------------------
def _hemisphere_dirs(n):
    golden = math.pi * (3.0 - math.sqrt(5.0))
    dirs = []
    for i in range(n):
        z = (i + 0.5) / n                      # cosine-ish weighting toward the pole
        r = math.sqrt(max(0.0, 1.0 - z * z))
        a = i * golden
        dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    return dirs


def bake_vertex_ao(bm, col_layer):
    bvh = BVHTree.FromBMesh(bm)
    dirs = _hemisphere_dirs(AO_RAYS)
    zs = [v.co.z for v in bm.verts]
    z_min, z_max = min(zs), max(zs)
    z_span = max(1e-4, z_max - z_min)
    cache = {}
    for face in bm.faces:
        n = face.normal.normalized()
        up = Vector((0, 0, 1)) if abs(n.z) < 0.99 else Vector((1, 0, 0))
        t = n.cross(up).normalized()
        b = n.cross(t)
        for loop in face.loops:
            p = loop.vert.co
            key = (round(p.x, 4), round(p.y, 4), round(p.z, 4), round(n.x, 3), round(n.y, 3), round(n.z, 3))
            if key not in cache:
                origin = p + n * 0.012
                hits = 0.0
                for d in dirs:
                    world_d = (t * d.x + b * d.y + n * d.z).normalized()
                    loc, _nrm, _idx, dist = bvh.ray_cast(origin, world_d, AO_DISTANCE)
                    if loc is not None:
                        hits += 1.0 - (dist / AO_DISTANCE) * 0.5   # near hits occlude more
                occ = hits / AO_RAYS
                ao = 1.0 - AO_STRENGTH * min(1.0, occ * 1.35)
                # Cheap GameCube "ground bounce": the lowest 20% of a prop sits in soft shade.
                low = max(0.0, 1.0 - (p.z - z_min) / (z_span * 0.2 + 1e-4))
                ao *= 1.0 - 0.18 * low
                cache[key] = ao
            ao = cache[key]
            r, g, b_, a = loop[col_layer]
            loop[col_layer] = (r * ao, g * ao, b_ * ao, a)


# --------------------------------------------------------------------------
# Models. Dimensions are in tiles; origin = footprint centre on the ground.
# --------------------------------------------------------------------------
def model_cottage(k):
    k.box((1.9, 1.5, 0.28), (0, 0, 0.14), "stone_dark")                       # foundation
    k.box((1.7, 1.3, 0.95), (0, 0, 0.28 + 0.475), "timber")                    # walls
    for i in range(-3, 4):                                                     # plank battens
        k.box((0.05, 1.34, 0.95), (i * 0.24, 0, 0.755), "timber_dark")
    k.box((0.36, 0.06, 0.62), (-0.45, -0.67, 0.78), "door")                    # door
    k.box((0.12, 0.08, 0.12), (-0.36, -0.7, 0.78), "tunic_trim")               # knob
    k.box((0.34, 0.06, 0.30), (0.42, -0.67, 0.88), "glass_glow")               # lit window
    k.box((0.42, 0.05, 0.06), (0.42, -0.68, 0.70), "plaster")                  # sill
    # corrugated-tin roof: gable plus ribs that run down each slope
    k.gable(2.1, 1.7, 0.78, (0, 0, 1.23), "roof_tin")
    slope = math.atan2(0.78, 1.05)
    slope_len = math.hypot(1.05, 0.78) + 0.04
    for side in (-1, 1):
        for j in range(-4, 5):
            tone = "roof_tin_hi" if j % 2 == 0 else "roof_tin"
            k.box((slope_len, 0.1, 0.05), (side * 0.525, j * 0.2, 1.23 + 0.39 + 0.03), tone,
                  rot=(0, side * slope, 0))
    k.box((0.3, 0.3, 0.55), (0.55, 0.35, 1.9), "stone")                        # chimney
    k.box((0.38, 0.38, 0.08), (0.55, 0.35, 2.2), "stone_dark")


def model_reliquary(k):
    k.box((1.5, 1.5, 0.12), (0, 0, 0.06), "stone_dark")
    k.box((1.2, 1.2, 0.12), (0, 0, 0.18), "stone")
    k.box((0.95, 0.95, 1.1), (0, 0, 0.79), "stone")
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box((0.14, 0.14, 1.14), (sx * 0.5, sy * 0.5, 0.8), "stone_dark")   # corner buttresses
    k.box((0.36, 0.06, 0.62), (0, -0.49, 0.72), "glass_glow")                  # lancet window
    k.box((0.2, 0.06, 0.18), (0, -0.5, 0.36), "bone")                          # sigil plaque
    k.cyl(0.78, 0.9, (0, 0, 1.79), "slate", segs=4, rot=(0, 0, math.radians(45)), top_radius=0.0)  # spire
    k.blob(0.1, (0, 0, 2.3), "glass_glow")                                     # finial
    k.box((0.7, 0.7, 0.1), (0, 0, 1.39), "slate")                              # eave ring


def model_villager(k):
    k.cyl(0.11, 0.26, (-0.1, 0, 0.13), "boots", segs=5)                        # legs
    k.cyl(0.11, 0.26, (0.1, 0, 0.13), "boots", segs=5)
    k.cyl(0.26, 0.38, (0, 0, 0.45), "tunic", segs=6, top_radius=0.2)           # body
    k.box((0.5, 0.52, 0.06), (0, 0, 0.3), "tunic_trim")                        # belt
    k.cyl(0.08, 0.26, (-0.3, 0, 0.45), "tunic", segs=5, rot=(0, math.radians(12), 0))   # arms
    k.cyl(0.08, 0.26, (0.3, 0, 0.45), "tunic", segs=5, rot=(0, math.radians(-12), 0))
    k.blob(0.38, (0, 0, 0.98), "skin", scale=(1.0, 0.95, 0.92), subdiv=2)      # big chibi head
    for sx in (-1, 1):
        k.blob(0.14, (sx * 0.16, -0.33, 1.0), "eye_white", scale=(0.9, 0.45, 1.25))     # wide eyes
        k.blob(0.085, (sx * 0.16, -0.395, 1.0), "eye_dark", scale=(0.9, 0.45, 1.25))
        k.blob(0.055, (sx * 0.27, -0.28, 0.86), "cheek", scale=(1, 0.4, 0.6))           # blush
    k.cyl(0.42, 0.17, (0, 0.04, 1.27), "hair", segs=7, top_radius=0.3)         # hair cap
    k.box((0.3, 0.08, 0.07), (0, -0.27, 1.24), "hair")                         # fringe


def model_pine_tree(k):
    k.cyl(0.2, 0.55, (0, 0, 0.275), "bark", segs=6, top_radius=0.15)
    for i, (r, h, z, c) in enumerate(((0.95, 0.85, 0.85, "leaf_dark"), (0.74, 0.8, 1.3, "leaf_mid"),
                                      (0.5, 0.75, 1.75, "leaf_hi"))):
        k.cyl(r, h, (0, 0, z), c, segs=7, rot=(0, 0, i * 0.35), top_radius=0.0)
    k.box((0.08, 0.08, 0.3), (0, 0, 2.28), "tunic_trim")                       # tiny star-nub, readable at 48px


def model_altar(k):
    k.cyl(0.95, 0.22, (0, 0, 0.11), "stone_dark", segs=8)
    k.cyl(0.62, 0.62, (0, 0, 0.53), "stone", segs=8, top_radius=0.52)
    k.cyl(0.9, 0.18, (0, 0, 0.93), "stone_dark", segs=8)
    k.cyl(0.46, 0.1, (0, 0, 1.07), "rust", segs=8, top_radius=0.5)             # offering basin
    for i in range(4):
        a = math.radians(45 + i * 90)
        cx, cy = 0.68 * math.cos(a), 0.68 * math.sin(a)
        h = 0.24 + (i % 2) * 0.1
        k.cyl(0.06, h, (cx, cy, 1.02 + h * 0.5), "wax", segs=5)
        k.blob(0.06, (cx, cy, 1.04 + h + 0.05), "flame", scale=(0.8, 0.8, 1.5), subdiv=1)


def model_dock(k):
    length, width = 3.0, 1.2
    for i in range(10):
        y = -length / 2 + 0.15 + i * 0.3
        tone = "plank" if i % 2 == 0 else "timber"
        k.box((width, 0.27, 0.1), (0, y + (0.015 if i % 3 == 0 else 0), 0.55), tone)
    for sx in (-1, 1):
        k.box((0.1, length, 0.12), (sx * 0.5, 0, 0.44), "timber_dark")        # stringers
        for sy in (-1, 0, 1):
            k.cyl(0.09, 0.9, (sx * (width / 2 - 0.02), sy * 1.25, 0.3), "bark", segs=5)   # piles
    k.cyl(0.08, 0.28, (0.52, 1.35, 0.74), "bark", segs=5)                     # bollard
    k.cyl(0.12, 0.05, (0.52, 1.35, 0.9), "rope", segs=6)


# name -> (builder, triangle budget)
MODELS = {
    "cottage":   (model_cottage, 700),
    "reliquary": (model_reliquary, 450),
    "villager":  (model_villager, 1100),
    "pine_tree": (model_pine_tree, 220),
    "altar":     (model_altar, 700),
    "dock":      (model_dock, 600),
}


# --------------------------------------------------------------------------
# Blender plumbing
# --------------------------------------------------------------------------
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def vertex_color_material():
    """Unlit-looking Principled material fed by the 'Col' attribute (so every
    Blender version's glTF exporter writes COLOR_0 + a material that uses it)."""
    mat = bpy.data.materials.new("GCVertexColor")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    if "Roughness" in bsdf.inputs:
        bsdf.inputs["Roughness"].default_value = 1.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.0
    elif "Specular" in bsdf.inputs:
        bsdf.inputs["Specular"].default_value = 0.0
    return mat


def build_object(name, builder):
    kit = Kit()
    builder(kit)
    bm = kit.finish()
    bake_vertex_ao(bm, kit.col)
    tris = len(bm.faces)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if "Col" in mesh.color_attributes:
        mesh.color_attributes.active_color = mesh.color_attributes["Col"]
        try:
            mesh.color_attributes.render_color_index = mesh.color_attributes.active_color_index
        except Exception:
            pass
    mesh.materials.append(vertex_color_material())
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj, tris


def export_glb(obj, path):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    base = dict(filepath=path, export_format="GLB", use_selection=True, export_apply=True,
                export_yup=True, export_cameras=False, export_lights=False, export_texcoords=False)
    # Colour-export flag changed across versions; try newest spelling first.
    variants = (
        dict(export_vertex_color="ACTIVE", export_active_vertex_color_when_no_material=True),
        dict(export_vertex_color="ACTIVE"),
        dict(export_colors=True),
        dict(),
    )
    last = None
    for extra in variants:
        try:
            bpy.ops.export_scene.gltf(**base, **extra)
            return
        except TypeError as exc:   # unknown kwarg on this Blender version
            last = exc
    raise last


# --------------------------------------------------------------------------
# GLB validation (stdlib only) - fail CI rather than commit a broken model.
# --------------------------------------------------------------------------
def validate_glb(path, tri_budget):
    with open(path, "rb") as fh:
        data = fh.read()
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF" or version != 2 or length != len(data):
        raise RuntimeError(f"{path}: bad GLB header")
    chunk_len, chunk_type = struct.unpack_from("<II", data, 12)
    if chunk_type != 0x4E4F534A:
        raise RuntimeError(f"{path}: first chunk is not JSON")
    gltf = json.loads(data[20:20 + chunk_len])
    prims = [p for m in gltf.get("meshes", []) for p in m["primitives"]]
    if not prims:
        raise RuntimeError(f"{path}: no mesh primitives")
    tris = 0
    for p in prims:
        attrs = p["attributes"]
        if "COLOR_0" not in attrs:
            raise RuntimeError(f"{path}: missing COLOR_0 vertex colours")
        if "TEXCOORD_0" in attrs:
            raise RuntimeError(f"{path}: unexpected UVs - models must be vertex-coloured only")
        tris += gltf["accessors"][p["indices"]]["count"] // 3
    if gltf.get("images") or gltf.get("textures"):
        raise RuntimeError(f"{path}: embeds textures - models must be vertex-coloured only")
    if tris > tri_budget:
        raise RuntimeError(f"{path}: {tris} tris exceeds budget {tri_budget}")
    return tris, len(data)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    wanted = argv or list(MODELS)
    unknown = [n for n in wanted if n not in MODELS]
    if unknown:
        raise SystemExit(f"Unknown model(s): {unknown}. Known: {list(MODELS)}")

    os.makedirs(OUT_DIR, exist_ok=True)
    print(f"Baking GameCube-style GLBs to {OUT_DIR}")
    failures = []
    for name in wanted:
        builder, budget = MODELS[name]
        reset_scene()
        obj, _ = build_object(name, builder)
        path = os.path.join(OUT_DIR, f"{name}.glb")
        try:
            export_glb(obj, path)
            tris, size = validate_glb(path, budget)
            print(f"  ok  {name:10s} {tris:5d} tris (budget {budget})  {size / 1024:.1f} KiB")
        except Exception as exc:  # keep going so one bad model reports alongside the rest
            failures.append(f"{name}: {exc}")
            print(f"  FAIL {name}: {exc}")
    if failures:
        print("\n".join(failures))
        sys.exit(1)
    print("All GLB models baked and validated.")


if __name__ == "__main__":
    main()
