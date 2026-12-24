"""
Headless Blender GLB baker for Drowned Hollow (Love-Craft).

    blender -b -P scripts/bpy/bake_eldritch_props.py            # all models
    blender -b -P scripts/bpy/bake_eldritch_props.py -- cottage # just one

Builds chunky, faceted, GameCube-era low-poly props with *vertex colours only*
(no image textures) and baked per-corner vertex ambient occlusion, then exports
each as a binary glTF into public/models/:

    cottage.glb  reliquary.glb  villager.glb  pine_tree.glb  altar.glb  dock.glb
    totem.glb  brazier.glb  bench.glb  gravestone.glb  specimen_jar.glb  archway.glb   (Pass 2 placeables)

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
    "iron":        "#3c4347",
    "ember":       "#ff7a2e",
    "brass":       "#b8963f",
    "glass":       "#9fd6d8",
    "moss":        "#5f8a45",
    "soil":        "#5a4430",
}


def _srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def color(name):
    h = (name if name.startswith("#") else PALETTE[name]).lstrip("#")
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

    def box(self, size, loc, c, rot=(0, 0, 0), mat=None):
        """Axis-aligned-by-default box. `size` = (x, y, z) full extents. `mat` = optional rot+loc matrix."""
        m = self._matrix(loc, rot, size) if mat is None else mat @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
        res = bmesh.ops.create_cube(self.bm, size=1.0, matrix=m)
        self._paint(res["verts"], color(c))

    def cyl(self, radius, height, loc, c, segs=6, rot=(0, 0, 0), top_radius=None, mat=None):
        """Faceted cylinder/cone frustum centred on `loc`. top_radius=0 -> cone."""
        top = radius if top_radius is None else top_radius
        res = bmesh.ops.create_cone(
            self.bm, cap_ends=True, cap_tris=False, segments=segs,
            radius1=radius, radius2=top, depth=height, matrix=self._matrix(loc, rot) if mat is None else mat,
        )
        self._paint(res["verts"], color(c))

    def blob(self, radius, loc, c, scale=(1, 1, 1), subdiv=1, mat=None):
        """Chunky icosphere (subdiv=1 -> 20 tris, 2 -> 80). Used for heads, bushes, flames."""
        m = self._matrix(loc, (0, 0, 0), scale) if mat is None else mat @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
        try:
            res = bmesh.ops.create_icosphere(self.bm, subdivisions=subdiv, radius=radius, matrix=m)
        except TypeError:  # Blender < 3.0 used `diameter`
            res = bmesh.ops.create_icosphere(self.bm, subdivisions=subdiv, diameter=radius, matrix=m)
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

    # ------------------------------------------------------------------
    # Organic primitives (Pass 12). Inputs are THREE-space numbers (Y up, front +Z) so a JSON recipe in
    # src/render3d/recipes/ plays identically here and in proceduralModels.ts (`Kit.tube/loft/lump`).
    # ------------------------------------------------------------------
    @staticmethod
    def _b(p):
        """three (x, y, z) -> blender (x, -z, y); a proper rotation, so winding is preserved."""
        return Vector((p[0], -p[2], p[1]))

    def _sweep(self, rings, c, e0, e1):
        bm = self.bm
        vr = [[bm.verts.new(v) for v in ring] for ring in rings]
        n = len(vr[0])
        faces = []
        for i in range(len(vr) - 1):
            for j in range(n):
                a, b, cc, d = vr[i][j], vr[i][(j + 1) % n], vr[i + 1][(j + 1) % n], vr[i + 1][j]
                faces += [(a, cc, b), (a, d, cc)]
        v0, v1 = bm.verts.new(e0), bm.verts.new(e1)
        for j in range(n):
            faces.append((v0, vr[0][j], vr[0][(j + 1) % n]))
            faces.append((v1, vr[-1][(j + 1) % n], vr[-1][j]))
        verts = [v for ring in vr for v in ring] + [v0, v1]
        for f in faces:
            try:
                bm.faces.new(f)
            except ValueError:
                pass
        self._paint(verts, color(c))

    def tube(self, pts, c, segs=5):
        """Swept ring along a polyline. pts = [x, y, z, radius]."""
        rings = []
        for i, p in enumerate(pts):
            a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
            t = Vector((b[0] - a[0], b[1] - a[1], b[2] - a[2])).normalized()
            h = Vector((0, 0, 1)) if abs(t.y) > 0.9 else Vector((0, 1, 0))
            u = h.cross(t).normalized()
            v = u.cross(t)
            ring = []
            for j in range(segs):
                an = j / segs * math.pi * 2
                ring.append(self._b(Vector((p[0], p[1], p[2])) + u * (math.cos(an) * p[3]) + v * (math.sin(an) * p[3])))
            rings.append(ring)
        self._sweep(rings, c, self._b(pts[0]), self._b(pts[-1]))

    def loft(self, rings, c, segs=7, fold=(0, 0), phase=0.0):
        """Stacked elliptical rings, bottom to top. ring = [y, rx, rz, ox, oz]."""
        rs = []
        for r in rings:
            ring = []
            for j in range(segs):
                an = j / segs * math.pi * 2
                f = 1 + fold[1] * math.sin(an * fold[0] + phase)
                ring.append(self._b((r[3] + math.cos(an) * r[1] * f, r[0], r[4] + math.sin(an) * r[2] * f)))
            rs.append(ring)
        f0, f1 = rings[0], rings[-1]
        self._sweep(rs, c, self._b((f0[3], f0[0], f0[4])), self._b((f1[3], f1[0], f1[4])))

    def lump(self, radius, p, c, seed=0.0, scale=(1, 1, 1), amp=0.22, detail=1):
        """Icosphere pushed in/out by a smooth position-keyed wobble (matches Kit.lump)."""
        res = bmesh.ops.create_icosphere(self.bm, subdivisions=detail + 1, radius=1.0)
        loc = self._b(p)
        for v in res["verts"]:
            x, y, z = v.co.x, v.co.z, -v.co.y          # back to three space
            w = 1 + amp * (math.sin(7.1 * x + seed) + math.sin(5.3 * y + seed * 1.7) + math.sin(6.7 * z + seed * 2.3)) / 3
            v.co = self._b((x * w * radius * scale[0], y * w * radius * scale[1], z * w * radius * scale[2])) + loc
        self._paint(res["verts"], color(c))

    def play(self, ops):
        t = TK(self)
        for op in ops:
            if op["o"] == "box":
                t.box(op["s"], op["p"], op["c"], op["r"])
                continue
            if op["o"] == "cyl":
                t.cyl(op["r"], op["h"], op["p"], op["c"], op["s"], op["t"], op["rot"])
                continue
            if op["o"] == "blob":
                t.blob(op["r"], op["p"], op["c"], op["sc"], (0, 0, 0), op["d"])
                continue
            if op["o"] == "rings":     # explicit cross-sections (scripts/recipes/kin.mjs): nothing to interpret, so nothing can drift
                rs, n = op["rings"], len(op["rings"][0])
                mid = lambda r: self._b([sum(p[k] for p in r) / n for k in range(3)])
                self._sweep([[self._b(p) for p in r] for r in rs], op["c"], mid(rs[0]), mid(rs[-1]))
            elif op["o"] == "tube":
                self.tube(op["pts"], op["c"], op["s"])
            elif op["o"] == "loft":
                self.loft(op["rings"], op["c"], op["s"], tuple(op["fold"]), op.get("ph", 0))
            elif op["o"] == "lump":
                self.lump(op["r"], op["p"], op["c"], op["seed"], tuple(op["sc"]), op["amp"], op["d"])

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


def _recipe(name):
    with open(os.path.join(REPO_ROOT, "src", "render3d", "recipes", name + ".json")) as fh:
        return json.load(fh)["ops"]


def model_villager(k):
    """Sculpted chibi: tapered torso, lofted limbs, recessed eye sockets with lids and brows. Source: recipes/villager.json."""
    k.play(_recipe("villager"))


def model_pine_tree(k):
    """Root flare, ridged trunk, three drooping scalloped tiers. Source: recipes/pine_tree.json."""
    k.play(_recipe("pine_tree"))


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


# --------------------------------------------------------------------------
# Pass 2 placeables. Authored in *Three.js space* (Y-up, front = +Z) through the `TK` adapter so the
# numbers match src/render3d/proceduralModels.ts line for line; the adapter converts to Blender's Z-up
# (x, y, z)_three -> (x, -z, y)_blender and conjugates rotations, and the glTF exporter flips it back.
# --------------------------------------------------------------------------
_M3 = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # three -> blender
_M3I = _M3.inverted()


class TK:
    def __init__(self, kit):
        self.k = kit

    @staticmethod
    def _mat(p, r):
        rot = Matrix.Rotation(r[0], 4, "X") @ Matrix.Rotation(r[1], 4, "Y") @ Matrix.Rotation(r[2], 4, "Z")  # three Euler XYZ
        return _M3 @ Matrix.Translation(p) @ rot @ _M3I

    def box(self, size, p, c, r=(0, 0, 0)):
        self.k.box((size[0], size[2], size[1]), (0, 0, 0), c, mat=self._mat(p, r)); return self

    def cyl(self, radius, h, p, c, segs=6, top=None, r=(0, 0, 0)):
        self.k.cyl(radius, h, (0, 0, 0), c, segs=segs, top_radius=top, mat=self._mat(p, r)); return self

    def blob(self, radius, p, c, scale=(1, 1, 1), r=(0, 0, 0), detail=0):
        # THREE IcosahedronGeometry detail d == Blender icosphere subdivisions d + 1
        self.k.blob(radius, (0, 0, 0), c, scale=(scale[0], scale[2], scale[1]), subdiv=detail + 1, mat=self._mat(p, r)); return self


def model_totem(k):
    t = TK(k)
    t.box((0.8, 0.14, 0.8), (0, 0.07, 0), "stone_dark")
    t.cyl(0.3, 0.62, (0, 0.45, 0), "bark", 6, 0.27)                              # barnacle-crusted trunk
    for i, (x, y, z) in enumerate(((0.2, 0.3, 0.2), (-0.22, 0.45, 0.14), (0.05, 0.62, 0.27), (-0.12, 0.24, 0.26), (0.26, 0.55, -0.05))):
        t.blob(0.07, (x, y, z), "bone", (1.1, 0.8, 1.1))
    t.cyl(0.3, 0.5, (0, 1.01, 0), "timber", 6, 0.28)                            # face segment
    for sx in (-1, 1):
        t.box((0.15, 0.11, 0.06), (sx * 0.13, 1.08, 0.27), "eye_white")
        t.box((0.07, 0.07, 0.07), (sx * 0.13, 1.08, 0.3), "eye_dark")
    t.box((0.26, 0.07, 0.06), (0, 0.9, 0.28), "rust")                           # grim mouth
    t.cyl(0.27, 0.46, (0, 1.49, 0), "timber_dark", 6, 0.24)                     # crown segment
    t.blob(0.13, (0, 1.5, 0.2), "glass_glow", (1, 1, 0.55))                       # the third eye
    t.blob(0.06, (0, 1.5, 0.3), "eye_dark", (1, 1, 0.5))
    for sx in (-1, 1):
        t.cyl(0.08, 0.4, (sx * 0.2, 1.88, 0), "bone", 5, 0.0, (0, 0, -sx * 0.4))  # bone horns


def model_brazier(k):
    t = TK(k)
    for i in range(3):
        a = i * math.tau / 3 + 0.4
        x, z = 0.2 * math.cos(a), 0.2 * math.sin(a)
        # splayed iron legs: tilt away from the axis (rotation about Z and X in three space)
        t.cyl(0.04, 0.78, (x * 1.25, 0.37, z * 1.25), "iron", 5, 0.05, (-z * 1.6, 0, x * 1.6))
    t.cyl(0.2, 0.3, (0, 0.78, 0), "iron", 7, 0.44)                              # bowl
    t.cyl(0.46, 0.06, (0, 0.95, 0), "rust", 7)                                  # rim
    t.blob(0.27, (0, 0.95, 0), "ember", (1, 0.45, 1))                           # bed of embers
    t.blob(0.17, (0.04, 1.14, 0), "flame", (0.9, 1.9, 0.9))
    t.blob(0.1, (-0.14, 1.08, 0.06), "flame", (0.9, 1.7, 0.9))
    t.blob(0.08, (0.1, 1.04, -0.1), "ember", (1, 1.4, 1))


def model_bench(k):
    t = TK(k)
    for i, z in enumerate((-0.15, 0.0, 0.15)):
        t.box((1.3, 0.07, 0.14), (0, 0.42 + (0.01 if i == 1 else 0), z), "plank" if i % 2 == 0 else "timber", (0, 0.025 * (i - 1), 0))
    for sx in (-1, 1):
        t.cyl(0.06, 0.46, (sx * 0.52, 0.2, 0.0), "bone", 5, 0.05, (0, 0, sx * 0.1))   # whalebone legs
        t.blob(0.075, (sx * 0.52, 0.0, 0.0), "bone", (1, 0.6, 1))
        t.cyl(0.045, 0.5, (sx * 0.5, 0.7, -0.2), "bone", 5, 0.04, (-0.2, 0, sx * 0.05))  # rib back-posts
    t.box((1.25, 0.1, 0.05), (0, 0.78, -0.24), "timber_dark", (-0.2, 0, 0.04))   # crooked back plank
    t.box((0.9, 0.06, 0.05), (0.05, 0.64, -0.22), "plank", (-0.2, 0, -0.03))


def _rz(p, a):
    return (p[0] * math.cos(a) - p[1] * math.sin(a), p[0] * math.sin(a) + p[1] * math.cos(a), p[2])


def model_gravestone(k):
    t = TK(k)
    a = 0.11                                                                     # the tilt
    t.box((0.8, 0.12, 1.0), (0, 0.06, 0.05), "stone_dark")                       # kerb
    t.blob(0.3, (0, 0.14, 0.42), "soil", (1.0, 0.4, 1.1))                       # burial mound
    t.box((0.58, 0.8, 0.14), _rz((0, 0.55, 0), a), "slate", (0, 0, a))           # slab
    t.cyl(0.29, 0.14, _rz((0, 0.95, 0), a), "slate", 6, 0.29, (math.pi / 2, 0, a))   # rounded shoulder
    t.box((0.14, 0.14, 0.03), _rz((0, 0.78, 0.08), a), "eye_dark", (0, 0, a + math.pi / 4))   # carved sigil: diamond...
    t.blob(0.045, _rz((0, 0.78, 0.1), a), "rust", (1, 1, 0.5))                   # ...with a pupil
    t.box((0.3, 0.03, 0.03), _rz((0, 0.6, 0.08), a), "eye_dark", (0, 0, a))
    t.blob(0.13, (-0.2, 0.12, 0.06), "moss", (1.2, 0.6, 1.0))                     # moss
    t.blob(0.1, _rz((0.17, 1.05, 0.05), a), "moss", (1.0, 0.55, 0.9))


def model_specimen_jar(k):
    t = TK(k)
    t.cyl(0.3, 0.1, (0, 0.05, 0), "stone_dark", 8)
    t.cyl(0.26, 0.06, (0, 0.13, 0), "brass", 8)                                 # brass foot
    for i in range(6):
        a = i * math.tau / 6
        t.box((0.03, 0.78, 0.13), (0.23 * math.cos(a), 0.55, 0.23 * math.sin(a)), "glass", (0, -a, 0))   # glass slats
    t.cyl(0.27, 0.05, (0, 0.38, 0), "brass", 8)                                 # brass band
    t.cyl(0.27, 0.06, (0, 0.95, 0), "brass", 8)                                 # lid
    t.cyl(0.16, 0.08, (0, 1.02, 0), "brass", 6, 0.1)
    t.blob(0.04, (0, 1.09, 0), "brass")
    # the specimen is added at runtime (species trophies / generic pale thing), so the jar bakes empty


def model_archway(k):
    t = TK(k)
    for sx in (-1, 1):
        t.box((0.5, 0.18, 0.55), (sx * 0.55, 0.09, 0), "stone_dark")            # plinths
        t.box((0.34, 1.4, 0.4), (sx * 0.55, 0.88, 0), "stone")                  # pillars
        t.box((0.4, 0.1, 0.46), (sx * 0.55, 1.62, 0), "stone_dark")
        t.blob(0.09, (sx * 0.55, 1.78, 0.0), "moss", (1.4, 0.7, 1.2))
        t.box((0.12, 0.12, 0.04), (sx * 0.55, 1.1, 0.21), "bone")                 # tide-mark plaques
    t.box((0.8, 0.2, 0.42), (-0.27, 1.82, 0), "stone", (0, 0, -0.28))           # keystone arc: two leaning blocks + cap
    t.box((0.8, 0.2, 0.42), (0.27, 1.82, 0), "stone", (0, 0, 0.28))
    t.box((0.4, 0.26, 0.44), (0, 1.98, 0), "stone_dark")
    t.blob(0.08, (0, 2.14, 0), "glass_glow")                                     # tide-lantern at the apex
    t.box((0.1, 0.2, 0.05), (0, 1.98, 0.23), "rust")
    for i in range(4):                                                           # barnacles low on the pillars
        t.blob(0.045, (-0.55 + (i % 2) * 1.1 + (0.06 if i > 1 else -0.06), 0.3 + 0.12 * i, 0.2), "bone", (1, 0.6, 1))


# Decoration pass: hero landmarks + decorations, one shared JSON recipe each (scripts/recipes/heroes.mjs).
def _hero(name, book="heroes.json"):
    def build(k):
        with open(os.path.join(REPO_ROOT, "src", "render3d", "recipes", book)) as fh:
            k.play(json.load(fh)[name]["ops"])
    return build


# Pass 25: lineage anatomy (scripts/recipes/kin.mjs). Vertex colours are tint masks (R = hide, G = accent, B = trim) that
# src/render3d/kinRig.ts turns into each villager's own colours; AO is baked in as usual (it scales all channels alike).
def _kin(name):
    return _hero(name, "kin.json")


# name -> (builder, triangle budget)
MODELS = {
    "cottage":   (model_cottage, 700),
    "reliquary": (model_reliquary, 450),
    "villager":  (model_villager, 1100),   # body only: the head is built at runtime (src/render3d/charHeads.ts)
    "pine_tree": (model_pine_tree, 520),
    "altar":     (model_altar, 700),
    "dock":      (model_dock, 600),
    "totem":     (model_totem, 420),
    "brazier":   (model_brazier, 260),
    "bench":     (model_bench, 330),
    "gravestone": (model_gravestone, 260),
    "specimen_jar": (model_specimen_jar, 330),
    "archway":   (model_archway, 330),
    "lighthouse":    (_hero("lighthouse"), 1100),
    "workbench":     (_hero("workbench"), 520),
    "sea_stack":     (_hero("sea_stack"), 760),
    "ruin_arch":     (_hero("ruin_arch"), 520),
    "cairn":         (_hero("cairn"), 420),
    "wreck":         (_hero("wreck"), 640),
    "pole_rack":     (_hero("pole_rack"), 260),
    "trophy_plinth": (_hero("trophy_plinth"), 300),
    "gramophone":    (_hero("gramophone"), 520),
    "tithe_shrine":  (_hero("tithe_shrine"), 1100),
    "ritual_lantern": (_hero("ritual_lantern"), 320),
    "sigil_stone":   (_hero("sigil_stone"), 700),
    "kin_deep": (_kin("kin_deep"), 720),
    "kin_deep_nape": (_kin("kin_deep_nape"), 560),
    "kin_gills": (_kin("kin_gills"), 440),
    "kin_cephalopod": (_kin("kin_cephalopod"), 1250),
    "kin_carapace": (_kin("kin_carapace"), 1000),
    "kin_pauldrons": (_kin("kin_pauldrons"), 960),
    "kin_dream": (_kin("kin_dream"), 1050),
    "kin_beard": (_kin("kin_beard"), 560),
    "kin_horn_curl": (_kin("kin_horn_curl"), 480),
    "kin_horn_antler": (_kin("kin_horn_antler"), 560),
    "kin_tendrils": (_kin("kin_tendrils"), 440),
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
# Texture rule, two classes (see CLAUDE.md "GameCube 3D Visual Rules" 2/3):
#  * Props, buildings, terrain pieces, trees and character BODIES: vertex colours + baked AO only. No UVs, no images.
#  * Character FACES: a 64/128 px NearestFilter expression atlas on a smooth face shell is allowed. Today faces are built
#    at runtime (charHeads.ts) and never baked, so this set is empty; if a head GLB is ever baked, list it here and it may
#    carry TEXCOORD_0 + one embedded <=128 px image. It must still have COLOR_0 and stay inside its triangle budget.
FACE_TEXTURED = set()


def validate_glb(path, tri_budget, name=""):
    uv_ok = name in FACE_TEXTURED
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
        if "TEXCOORD_0" in attrs and not uv_ok:
            raise RuntimeError(f"{path}: unexpected UVs - props and bodies must be vertex-coloured only (face atlases: FACE_TEXTURED)")
        tris += gltf["accessors"][p["indices"]]["count"] // 3
    if (gltf.get("images") or gltf.get("textures")) and not uv_ok:
        raise RuntimeError(f"{path}: embeds textures - props and bodies must be vertex-coloured only (face atlases: FACE_TEXTURED)")
    if uv_ok:
        if len(gltf.get("images", [])) > 1:
            raise RuntimeError(f"{path}: a face model may embed one expression atlas, found {len(gltf['images'])}")
        for smp in gltf.get("samplers", []):
            if smp.get("magFilter", 9728) != 9728 or smp.get("minFilter", 9728) != 9728:
                raise RuntimeError(f"{path}: face atlas sampler must be NEAREST (9728) for mag and min")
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
            tris, size = validate_glb(path, budget, name)
            print(f"  ok  {name:12s} {tris:5d} tris (budget {budget})  {size / 1024:.1f} KiB")
        except Exception as exc:  # keep going so one bad model reports alongside the rest
            failures.append(f"{name}: {exc}")
            print(f"  FAIL {name}: {exc}")
    if failures:
        print("\n".join(failures))
        sys.exit(1)
    print("All GLB models baked and validated.")


if __name__ == "__main__":
    main()
