"""
Generates atmospheric, painterly Lovecraftian 2D portraits and UI assets
into public/assets/portraits/ and public/assets/ui/ using Pillow.
Palette: muted bone (#d8cfb8), wet charcoal (#181a1c),
oxidized rust (#7a3b2a), and sickly ochre (#9e8647).
"""

import math
import os
import random
from PIL import Image, ImageDraw, ImageFilter

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PORTRAITS_DIR = os.path.join(REPO_ROOT, "public", "assets", "portraits")
UI_DIR = os.path.join(REPO_ROOT, "public", "assets", "ui")
os.makedirs(PORTRAITS_DIR, exist_ok=True)
os.makedirs(UI_DIR, exist_ok=True)

BONE = (216, 207, 184)
PALE_SKIN = (182, 178, 160)
CHARCOAL = (24, 26, 28)
DEEP_VOID = (12, 14, 16)
RUST = (122, 59, 42)
OCHRE = (158, 134, 71)
SLATE = (48, 54, 58)


def add_grain(img: Image.Image, strength=14, seed=42) -> Image.Image:
    rng = random.Random(seed)
    px = img.load()
    w, h = img.size
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            r, g, b, a = px[x, y]
            d = rng.randint(-strength, strength)
            nr = max(0, min(255, r + d))
            ng = max(0, min(255, g + d))
            nb = max(0, min(255, b + d))
            for dy in range(2):
                for dx in range(2):
                    if x + dx < w and y + dy < h:
                        px[x + dx, y + dy] = (nr, ng, nb, a)
    return img


def make_vignette_bg(size=(256, 256), tint=(30, 32, 34), glow=OCHRE) -> Image.Image:
    w, h = size
    img = Image.new("RGBA", size, (*CHARCOAL, 255))
    draw = ImageDraw.Draw(img)
    cx, cy = w // 2, int(h * 0.44)
    for r in range(max(w, h), 10, -6):
        t = 1.0 - min(1.0, r / (max(w, h) * 0.72))
        col = (
            int(DEEP_VOID[0] * (1 - t) + tint[0] * t + glow[0] * 0.14 * t * t),
            int(DEEP_VOID[1] * (1 - t) + tint[1] * t + glow[1] * 0.14 * t * t),
            int(DEEP_VOID[2] * (1 - t) + tint[2] * t + glow[2] * 0.14 * t * t),
            255,
        )
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=col)
    return img


def draw_portrait_base(
    filename: str,
    seed: int,
    coat_col: tuple[int, int, int],
    skin_col: tuple[int, int, int],
    eye_asym: int = 4,
    has_beard: bool = False,
    has_loupe: bool = False,
    has_gills: bool = False,
    has_spectacles: bool = False,
    shadow_face: bool = False,
    extra_fingers: bool = False,
):
    w, h = 256, 256
    img = make_vignette_bg((w, h), tint=(36, 38, 36), glow=RUST if shadow_face else OCHRE)
    draw = ImageDraw.Draw(img, "RGBA")
    rng = random.Random(seed)

    # Atmospheric mist streaks
    for _ in range(18):
        y = rng.randint(20, 240)
        x0 = rng.randint(-40, 120)
        x1 = x0 + rng.randint(90, 200)
        draw.line((x0, y, x1, y + rng.randint(-8, 8)), fill=(*BONE, 14), width=rng.randint(3, 9))

    # Shoulders & Coat
    draw.polygon([(18, 256), (48, 174), (128, 162), (208, 174), (238, 256)], fill=(*coat_col, 255))
    # High coat collar
    draw.polygon([(66, 178), (98, 146), (128, 176), (158, 146), (190, 178), (158, 212), (98, 212)],
                 fill=(max(10, coat_col[0] - 18), max(10, coat_col[1] - 18), max(10, coat_col[2] - 16), 255))

    # Gaunt neck (slightly elongated)
    draw.polygon([(108, 118), (148, 118), (154, 182), (102, 182)], fill=(*skin_col, 255))
    draw.polygon([(108, 118), (124, 118), (120, 182), (102, 182)], fill=(0, 0, 0, 58))

    if has_gills:
        for i in range(3):
            gy = 142 + i * 10
            draw.arc((103, gy, 118, gy + 7), 160, 350, fill=(*RUST, 210), width=2)
            draw.arc((138, gy, 153, gy + 7), 190, 20, fill=(*RUST, 210), width=2)

    # Head silhouette with subtle inverted jaw / angular tension
    head_pts = [
        (88, 72), (106, 46), (150, 46), (168, 72),
        (164, 116), (146, 144), (128, 152), (110, 144), (92, 116)
    ]
    draw.polygon(head_pts, fill=(*skin_col, 255))
    # Chiaroscuro side shadow + wet translucent specular highlight
    draw.polygon([(88, 72), (106, 46), (128, 46), (124, 152), (110, 144), (92, 116)], fill=(12, 14, 16, 72))
    draw.ellipse((134, 58, 158, 92), fill=(235, 232, 214, 34))

    if shadow_face:
        draw.polygon([(88, 72), (106, 46), (150, 46), (168, 72), (164, 108), (92, 108)], fill=(10, 11, 13, 185))

    # Hair / hood / cap
    if has_beard:
        # Mariner sou'wester hat shadow & gaunt hair
        draw.polygon([(74, 72), (128, 28), (182, 72), (166, 80), (90, 80)], fill=(44, 42, 34, 255))
        draw.polygon([(94, 120), (112, 168), (128, 178), (144, 168), (162, 120), (144, 136), (112, 136)],
                     fill=(128, 124, 112, 240))
    else:
        draw.polygon([(84, 76), (92, 42), (128, 34), (164, 42), (172, 76), (154, 58), (102, 58)],
                     fill=(30, 31, 33, 255))

    # Sunken eye hollows + subtle asymmetry
    ly = 92
    ry = 92 - eye_asym
    draw.ellipse((98, ly - 8, 122, ly + 10), fill=(22, 20, 22, 145))
    draw.ellipse((134, ry - 8, 158, ry + 10), fill=(22, 20, 22, 145))

    # Sclera & pale eerie irises (client overlays live tracking pupils on top too)
    if not shadow_face:
        draw.ellipse((101, ly - 4, 120, ly + 6), fill=(214, 208, 190, 235))
        draw.ellipse((136, ry - 4, 155, ry + 6), fill=(214, 208, 190, 235))
        draw.ellipse((107, ly - 3, 114, ly + 4), fill=(24, 26, 28, 255))
        draw.ellipse((142, ry - 3, 149, ry + 4), fill=(24, 26, 28, 255))
    else:
        # Faint double glint under shadow
        draw.ellipse((106, ly - 1, 112, ly + 3), fill=(*OCHRE, 210))
        draw.ellipse((143, ry - 1, 149, ry + 3), fill=(*OCHRE, 210))

    if has_spectacles:
        draw.ellipse((96, ly - 11, 124, ly + 11), outline=(*OCHRE, 230), width=2)
        draw.ellipse((132, ry - 11, 160, ry + 11), outline=(*OCHRE, 230), width=2)
        draw.line((124, ly, 132, ry), fill=(*OCHRE, 230), width=2)

    if has_loupe:
        draw.ellipse((130, ry - 14, 162, ry + 14), outline=(*RUST, 245), width=4)
        draw.ellipse((134, ry - 10, 158, ry + 10), fill=(*OCHRE, 55))
        # Barnacles on collar
        for bx, by in [(78, 184), (86, 190), (172, 182), (178, 192)]:
            draw.ellipse((bx - 4, by - 4, bx + 4, by + 4), fill=(*BONE, 220), outline=(*CHARCOAL, 200))

    # Nose bridge & unsettling mouth
    draw.line((128, 92, 125, 116), fill=(24, 24, 24, 130), width=2)
    draw.line((125, 116, 132, 117), fill=(24, 24, 24, 130), width=2)
    if shadow_face:
        draw.arc((106, 122, 150, 140), 10, 170, fill=(*BONE, 210), width=2)
    else:
        draw.line((114, 129, 142, 128), fill=(58, 36, 32, 210), width=2)

    # Elongated multi-jointed fingers near lapel
    if extra_fingers:
        for f in range(5):
            fx = 152 + f * 6
            fy = 178 + (f % 2) * 5
            draw.line((fx, 230, fx - 6, fy + 16, fx - 2, fy), fill=(*skin_col, 245), width=4)
            draw.ellipse((fx - 4, fy - 2, fx, fy + 2), fill=(*RUST, 190))

    # Painterly frame border
    img = img.filter(ImageFilter.GaussianBlur(radius=0.45))
    img = add_grain(img, strength=10, seed=seed)
    border = ImageDraw.Draw(img, "RGBA")
    border.rectangle((0, 0, w - 1, h - 1), outline=(*OCHRE, 140), width=3)
    border.rectangle((6, 6, w - 7, h - 7), outline=(*CHARCOAL, 200), width=2)
    img.save(os.path.join(PORTRAITS_DIR, filename))


def make_parchment_frame():
    w, h = 640, 360
    img = Image.new("RGBA", (w, h), (34, 31, 27, 255))
    draw = ImageDraw.Draw(img, "RGBA")
    rng = random.Random(77)

    # Aged inner vellum
    draw.rectangle((14, 14, w - 15, h - 15), fill=(48, 43, 36, 245))
    for _ in range(85):
        x = rng.randint(14, w - 15)
        y = rng.randint(14, h - 15)
        r = rng.randint(12, 65)
        draw.ellipse((x - r, y - r, x + r, y + r), fill=(*OCHRE, 8))

    # Salt-stained cracks and dark border
    for _ in range(18):
        x, y = rng.choice([(rng.randint(0, w), 10), (rng.randint(0, w), h - 10), (10, rng.randint(0, h)), (w - 10, rng.randint(0, h))])
        for _ in range(5):
            nx = x + rng.randint(-35, 35)
            ny = y + rng.randint(-35, 35)
            draw.line((x, y, nx, ny), fill=(*RUST, 90), width=1)
            x, y = nx, ny

    draw.rectangle((2, 2, w - 3, h - 3), outline=(*OCHRE, 180), width=3)
    draw.rectangle((10, 10, w - 11, h - 11), outline=(*RUST, 150), width=2)
    img = add_grain(img, strength=8, seed=77)
    img.save(os.path.join(UI_DIR, "parchment_frame.png"))


def make_eldritch_sigil():
    w, h = 256, 256
    img = Image.new("RGBA", (w, h), (*CHARCOAL, 255))
    draw = ImageDraw.Draw(img, "RGBA")
    cx, cy = w // 2, h // 2

    for rad, col, wid in [(104, OCHRE, 3), (90, RUST, 2), (56, BONE, 2), (24, OCHRE, 2)]:
        draw.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), outline=(*col, 220), width=wid)

    # Non-Euclidean 7-point star & maritime needles
    pts = []
    for i in range(7):
        a = math.radians(i * (360 / 7) - 90)
        pts.append((cx + 90 * math.cos(a), cy + 90 * math.sin(a)))
    for i in range(7):
        p1 = pts[i]
        p2 = pts[(i + 3) % 7]
        draw.line((p1[0], p1[1], p2[0], p2[1]), fill=(*BONE, 195), width=2)

    # Central watching eye slit
    draw.ellipse((cx - 18, cy - 10, cx + 18, cy + 10), fill=(*DEEP_VOID, 255), outline=(*OCHRE, 230), width=2)
    draw.ellipse((cx - 4, cy - 9, cx + 4, cy + 9), fill=(*RUST, 240))
    img = add_grain(img, strength=6, seed=19)
    img.save(os.path.join(UI_DIR, "eldritch_sigil.png"))


def make_title_splash():
    w, h = 960, 540
    img = Image.new("RGBA", (w, h), (*DEEP_VOID, 255))
    draw = ImageDraw.Draw(img, "RGBA")
    rng = random.Random(314)

    # Blood Dusk coastal sky gradient
    for y in range(0, 320):
        t = y / 320.0
        col = (
            int(20 + 68 * (t ** 1.6)),
            int(22 + 34 * t),
            int(25 + 22 * (1 - t)),
            255,
        )
        draw.line((0, y, w, y), fill=col)

    # Misty moon & lighthouse beam
    draw.ellipse((700, 74, 788, 162), fill=(*BONE, 55))
    draw.ellipse((716, 90, 772, 146), fill=(*BONE, 140))
    draw.polygon([(210, 170), (960, 40), (960, 245)], fill=(*OCHRE, 42))

    # Jagged peninsula cliff + crooked lighthouse
    draw.polygon([(0, 330), (140, 260), (290, 278), (440, 315), (560, 335), (0, 360)], fill=(22, 24, 26, 255))
    draw.polygon([(182, 272), (196, 152), (222, 152), (236, 272)], fill=(48, 46, 42, 255))
    draw.rectangle((193, 142, 225, 162), fill=(*OCHRE, 220))
    # Gothic manor silhouette
    draw.polygon([(310, 305), (310, 232), (345, 195), (380, 232), (420, 215), (455, 250), (455, 318)], fill=(18, 20, 22, 255))
    for wx, wy in [(335, 255), (365, 255), (412, 265)]:
        draw.rectangle((wx, wy, wx + 12, wy + 18), fill=(*OCHRE, 210))

    # Iridescent dark tidewater + colossal shadow silhouette beneath
    for y in range(320, h):
        t = (y - 320) / (h - 320)
        col = (int(14 + 14 * math.sin(t * 9)), int(18 + 12 * math.cos(t * 7)), int(22 + 16 * t), 255)
        draw.line((0, y, w, y), fill=col)

    # Submerged colossal silhouette
    draw.ellipse((540, 355, 860, 515), fill=(8, 10, 12, 175))
    for i in range(6):
        tx = 580 + i * 44
        draw.arc((tx - 20, 330, tx + 40, 480), 200, 340, fill=(10, 12, 14, 190), width=12)

    # Drifting fog layers
    for _ in range(36):
        y = rng.randint(240, 480)
        x = rng.randint(-80, w)
        draw.ellipse((x, y, x + rng.randint(140, 320), y + rng.randint(18, 44)), fill=(*BONE, 14))

    img = img.filter(ImageFilter.GaussianBlur(radius=0.6))
    img = add_grain(img, strength=7, seed=314)
    img.save(os.path.join(UI_DIR, "title_splash.png"))


def main():
    draw_portrait_base("barnaby.png", 101, coat_col=(136, 112, 54), skin_col=PALE_SKIN, eye_asym=5, has_beard=True)
    draw_portrait_base("vespera.png", 202, coat_col=(42, 40, 42), skin_col=(196, 190, 174), eye_asym=-3, has_spectacles=True, extra_fingers=True)
    draw_portrait_base("gideon.png", 303, coat_col=(58, 60, 62), skin_col=(172, 178, 168), eye_asym=2, has_gills=True)
    draw_portrait_base("mordecai.png", 404, coat_col=(72, 62, 50), skin_col=PALE_SKIN, eye_asym=6, has_loupe=True, extra_fingers=True)
    draw_portrait_base("malakor.png", 505, coat_col=(26, 28, 30), skin_col=(156, 152, 142), eye_asym=0, shadow_face=True)
    make_parchment_frame()
    make_eldritch_sigil()
    make_title_splash()
    print("Generated all 2D portraits and UI assets.")


if __name__ == "__main__":
    main()
