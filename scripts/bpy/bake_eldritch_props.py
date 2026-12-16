"""
Headless Blender sprite baker for Drowned Hollow (Love-Craft).
Run via: blender -b -P scripts/bpy/bake_eldritch_props.py

Procedurally models and renders 2.5D orthographic RGBA sprites with
harsh directional rim lighting, ambient occlusion, and transparent backgrounds
into public/assets/sprites/.
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "public", "assets", "sprites")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_render(size=256, samples=24):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2

    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"

    # Muted dark ambient world
    world = bpy.data.worlds.new("DrownedWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.04, 0.045, 0.05, 1.0)
        bg.inputs["Strength"].default_value = 0.6

    # AO via view layer
    scene.view_layers[0].use_pass_ambient_occlusion = True
    return scene


def setup_camera_and_lights(ortho_scale=3.4):
    scene = bpy.context.scene

    # 2.5D tilted orthographic camera
    cam_data = bpy.data.cameras.new("OrthoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam_obj = bpy.data.objects.new("OrthoCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (6.0, -6.0, 6.2)
    direction = Vector((0.0, 0.0, 0.65)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    # Key lantern light (sickly ochre)
    key_data = bpy.data.lights.new("LanternKey", type="AREA")
    key_data.energy = 180.0
    key_data.color = (0.85, 0.72, 0.42)
    key_data.size = 2.0
    key_obj = bpy.data.objects.new("LanternKey", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.location = (3.5, -3.0, 4.5)
    key_obj.rotation_euler = (Vector((0, 0, 0.5)) - key_obj.location).to_track_quat("-Z", "Y").to_euler()

    # Harsh cold rim light from behind
    rim_data = bpy.data.lights.new("SeaRim", type="SUN")
    rim_data.energy = 3.2
    rim_data.color = (0.55, 0.68, 0.72)
    rim_data.angle = math.radians(8.0)
    rim_obj = bpy.data.objects.new("SeaRim", rim_data)
    scene.collection.objects.link(rim_obj)
    rim_obj.location = (-4.0, 4.0, 3.0)
    rim_obj.rotation_euler = (Vector((0, 0, 0.4)) - rim_obj.location).to_track_quat("-Z", "Y").to_euler()

    # Oxidized rust under-glow
    fill_data = bpy.data.lights.new("RustFill", type="POINT")
    fill_data.energy = 45.0
    fill_data.color = (0.65, 0.28, 0.18)
    fill_obj = bpy.data.objects.new("RustFill", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = (-2.2, -2.5, 0.9)


def make_material(name, base_color, roughness=0.75, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        elif emission and "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = (*emission, 1.0)
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = emission_strength

        # Subtle procedural noise bump for weathered stone/wood grain
        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 14.0
        noise.inputs["Detail"].default_value = 6.0
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.25
        nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def add_box(name, loc, scale, rot=(0, 0, 0), mat=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_cyl(name, loc, radius, depth, verts=12, rot=(0, 0, 0), mat=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_sphere(name, loc, radius, scale=(1, 1, 1), mat=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    if mat:
        obj.data.materials.append(mat)
    return obj


def render_to(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"Baked sprite: {path}")


def bake_stone_idol():
    clear_scene()
    setup_render(256, 24)
    setup_camera_and_lights(3.2)

    stone = make_material("WeatheredStone", (0.19, 0.20, 0.19), roughness=0.88)
    bone = make_material("SaltBone", (0.58, 0.54, 0.44), roughness=0.72)
    ochre_glow = make_material("IdolEye", (0.62, 0.52, 0.22), roughness=0.4, emission=(0.75, 0.58, 0.20), emission_strength=2.2)

    add_box("PlinthBase", (0, 0, 0.18), (1.35, 1.35, 0.36), mat=stone)
    add_box("PlinthStep", (0, 0, 0.46), (1.0, 1.0, 0.22), rot=(0, 0, math.radians(12)), mat=stone)
    add_box("Torso", (0, 0, 1.15), (0.68, 0.58, 1.2), rot=(math.radians(-4), math.radians(3), math.radians(6)), mat=stone)
    add_sphere("HeadDome", (0, 0, 1.88), 0.38, scale=(0.9, 0.85, 1.25), mat=stone)

    # Ribbed tentacle reliefs
    for i in range(4):
        ang = math.radians(-30 + i * 20)
        add_cyl(f"Tendril_{i}", (0.28 * math.sin(ang), -0.32, 1.38 - i * 0.08), 0.065, 0.72, verts=8,
                rot=(math.radians(18), ang * 0.5, 0), mat=bone)

    # Hollow sunken eyes
    add_sphere("EyeL", (-0.13, -0.32, 1.92), 0.06, mat=ochre_glow)
    add_sphere("EyeR", (0.14, -0.30, 1.95), 0.048, mat=ochre_glow)

    render_to("stone_idol.png")


def bake_ritual_altar():
    clear_scene()
    setup_render(256, 24)
    setup_camera_and_lights(3.2)

    slate = make_material("DarkSlate", (0.12, 0.13, 0.14), roughness=0.82)
    rust = make_material("OxidizedRust", (0.38, 0.17, 0.11), roughness=0.65, metallic=0.45)
    bone = make_material("CandleBone", (0.76, 0.71, 0.59), roughness=0.6)
    flame = make_material("CandleFlame", (0.85, 0.65, 0.25), roughness=0.2, emission=(0.9, 0.68, 0.25), emission_strength=4.5)

    add_cyl("AltarBase", (0, 0, 0.15), 0.95, 0.30, verts=8, mat=slate)
    add_cyl("AltarPillar", (0, 0, 0.58), 0.62, 0.58, verts=8, mat=slate)
    add_cyl("AltarSlab", (0, 0, 0.96), 0.92, 0.20, verts=8, mat=slate)
    add_cyl("RustBasin", (0, 0, 1.09), 0.50, 0.10, verts=12, mat=rust)

    # Four corner bone candles
    for i in range(4):
        a = math.radians(45 + i * 90)
        cx, cy = 0.66 * math.cos(a), 0.66 * math.sin(a)
        h = 0.22 + (i % 2) * 0.08
        add_cyl(f"Candle_{i}", (cx, cy, 1.06 + h * 0.5), 0.055, h, verts=10, mat=bone)
        add_sphere(f"Flame_{i}", (cx, cy, 1.09 + h), 0.045, scale=(0.7, 0.7, 1.4), mat=flame)

    render_to("ritual_altar.png")


def bake_sunken_boat():
    clear_scene()
    setup_render(256, 24)
    setup_camera_and_lights(3.5)

    wood = make_material("RottedWood", (0.20, 0.16, 0.12), roughness=0.92)
    barnacle = make_material("Barnacles", (0.64, 0.60, 0.50), roughness=0.80)
    rust = make_material("RustChain", (0.42, 0.19, 0.12), roughness=0.70, metallic=0.55)

    # Tilted hull body
    hull = add_box("Hull", (0, 0, 0.40), (1.7, 0.78, 0.48), rot=(math.radians(16), math.radians(-12), math.radians(10)), mat=wood)
    # Exposed ribs
    for i in range(-3, 4):
        add_box(f"Rib_{i}", (i * 0.22, 0, 0.62), (0.06, 0.82, 0.36), rot=(math.radians(16), math.radians(-12), math.radians(10)), mat=wood)
    # Broken mast stump + iron anchor ring
    add_cyl("MastStump", (-0.25, 0.05, 0.92), 0.07, 0.85, verts=10, rot=(math.radians(12), math.radians(-18), 0), mat=wood)
    add_cyl("Anchor", (0.85, -0.35, 0.22), 0.14, 0.08, verts=8, rot=(math.radians(70), 0, math.radians(25)), mat=rust)
    for j in range(6):
        add_sphere(f"Barnacle_{j}", (-0.5 + j * 0.2, -0.35 + (j % 2) * 0.12, 0.26 + (j % 3) * 0.08), 0.07, mat=barnacle)

    render_to("sunken_boat.png")


def bake_eldritch_obelisk():
    clear_scene()
    setup_render(256, 24)
    setup_camera_and_lights(3.6)

    basalt = make_material("Basalt", (0.10, 0.11, 0.13), roughness=0.78)
    sigil = make_material("OchreSigil", (0.68, 0.53, 0.22), roughness=0.35, emission=(0.75, 0.58, 0.22), emission_strength=2.8)

    add_box("ObeliskPedestal", (0, 0, 0.22), (1.15, 1.15, 0.44), mat=basalt)
    add_box("ShaftLower", (0, 0, 1.05), (0.64, 0.64, 1.25), rot=(0, 0, math.radians(4)), mat=basalt)
    add_box("SigilRing", (0, 0, 1.72), (0.68, 0.68, 0.10), mat=sigil)
    # Floating non-Euclidean capstone tilted impossibly
    add_box("Capstone", (0.04, -0.03, 2.25), (0.46, 0.46, 0.58), rot=(math.radians(14), math.radians(-11), math.radians(28)), mat=basalt)

    render_to("eldritch_obelisk.png")


def bake_stained_shrine():
    clear_scene()
    setup_render(256, 24)
    setup_camera_and_lights(3.3)

    wood = make_material("DarkTimber", (0.17, 0.14, 0.12), roughness=0.88)
    slate = make_material("RoofSlate", (0.13, 0.15, 0.17), roughness=0.80)
    glass = make_material("OchreGlass", (0.72, 0.58, 0.26), roughness=0.25, emission=(0.82, 0.62, 0.24), emission_strength=3.0)

    add_box("Post", (0, 0, 0.60), (0.28, 0.28, 1.20), mat=wood)
    add_box("ShrineBox", (0, 0, 1.45), (0.76, 0.66, 0.78), mat=wood)
    add_box("LancetPane", (0, -0.34, 1.48), (0.34, 0.05, 0.48), mat=glass)
    add_box("RoofL", (-0.28, 0, 1.98), (0.62, 0.84, 0.10), rot=(0, math.radians(-38), 0), mat=slate)
    add_box("RoofR", (0.28, 0, 1.98), (0.62, 0.84, 0.10), rot=(0, math.radians(38), 0), mat=slate)

    render_to("stained_shrine.png")


def bake_void_egg_frames():
    for frame in range(4):
        clear_scene()
        setup_render(256, 24)
        setup_camera_and_lights(2.8)

        phase = frame * (math.pi / 2.0)
        pulse = 1.0 + 0.09 * math.sin(phase)
        shell = make_material("VoidShell", (0.11, 0.12, 0.15), roughness=0.22, metallic=0.65)
        vein = make_material("VoidVein", (0.58, 0.26, 0.18), roughness=0.35,
                             emission=(0.72, 0.34, 0.22), emission_strength=1.5 + 1.2 * (0.5 + 0.5 * math.sin(phase)))
        tendril = make_material("PaleTendril", (0.72, 0.67, 0.56), roughness=0.6)

        add_sphere("VoidEgg", (0, 0, 0.72), 0.52, scale=(0.88 * pulse, 0.88 * pulse, 1.22 / pulse), mat=shell)
        # Pulsing ring veins
        for k in range(3):
            z = 0.48 + k * 0.24
            add_cyl(f"Vein_{k}", (0, 0, z), 0.46 * (1.0 - abs(k - 1) * 0.18) * pulse, 0.05, verts=16,
                    rot=(math.radians(8 * math.sin(phase + k)), math.radians(6 * math.cos(phase)), 0), mat=vein)
        # Writhing basal tendrils
        for t in range(5):
            ang = math.radians(t * 72 + frame * 15)
            add_cyl(f"Root_{t}", (0.38 * math.cos(ang), 0.38 * math.sin(ang), 0.22), 0.055, 0.55, verts=8,
                    rot=(math.radians(52) * math.sin(ang), math.radians(-52) * math.cos(ang), 0), mat=tendril)

        render_to(f"void_egg_{frame}.png")


def bake_tendril_frames():
    for frame in range(4):
        clear_scene()
        setup_render(256, 24)
        setup_camera_and_lights(2.9)

        phase = frame * (math.pi / 2.0)
        stone = make_material("MireStone", (0.16, 0.17, 0.16), roughness=0.9)
        tendril = make_material("CreepingTendril", (0.68, 0.62, 0.50), roughness=0.55)
        sucker = make_material("RustSucker", (0.48, 0.22, 0.16), roughness=0.45)

        add_cyl("Mound", (0, 0, 0.14), 0.68, 0.28, verts=12, mat=stone)
        for i in range(6):
            ang = math.radians(i * 60)
            sway = math.sin(phase + i * 1.1) * 14.0
            rx = math.cos(ang) * 0.28
            ry = math.sin(ang) * 0.28
            seg_h = 0.65 + (i % 3) * 0.22
            add_cyl(f"T_{i}", (rx, ry, 0.25 + seg_h * 0.45), 0.065, seg_h, verts=10,
                    rot=(math.radians(15 + sway), math.radians(-12 + sway * 0.5), ang), mat=tendril)
            add_sphere(f"Tip_{i}", (rx * 1.35, ry * 1.35, 0.25 + seg_h * 0.92), 0.055, mat=sucker)

        render_to(f"tendril_cluster_{frame}.png")


def main():
    print(f"Baking Drowned Hollow sprites to {OUT_DIR}")
    bake_stone_idol()
    bake_ritual_altar()
    bake_sunken_boat()
    bake_eldritch_obelisk()
    bake_stained_shrine()
    bake_void_egg_frames()
    bake_tendril_frames()
    print("All sprites baked successfully.")


if __name__ == "__main__":
    main()
