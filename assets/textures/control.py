"""Texture sets of the control room. Loaded by build.py; alone: python assets/textures/control.py [set ...]

plaster, ceilingtile, carpettile tile like the others. `sheets` is one page of everything flat and printed that lies or
hangs in the room, `monitors` one page of what the screens show. Neither holds a word or a figure: script is drawn as
strokes nobody can read, scales as ticks. The four prints are NASA pictures of the two target areas (web/public/img/target,
credits in its manifest); the coastline on the monitors is traced from NASA's Blue Marble. Everything else is drawn here."""
import json
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
from build import OUT, ROOT, SETS, Field, normal, rise, tint

SMALL = 64


def plaster(f: Field):
    # 1.5 m to the tile. Rolled paint over plaster: orange peel, a trowel's low waves. Marks of use are baked per wall, not tiled.
    peel, wave = f.noise(26, 170, 0.55), f.noise(1, 7, 1.4)
    c = 0.5 + 0.010 * peel + 0.012 * wave
    return c[::2, ::2], normal(peel * 0.55 + wave * 5.0, 0.20), (0.5 + 0.018 * wave + 0.012 * peel)[::4, ::4]


def ceilingtile(f: Field):
    # 0.6 m: mineral fibre board, pin holes and worm-shaped fissures.
    pits = rise(f.noise(40, 210, 0.25), 1.55, 2.3)
    worm = rise(np.abs(f.noise(9, 90, 0.9, sx=0.55)), 0.0, 0.10)
    worm = (1 - worm) * rise(f.noise(5, 40, 0.8), 0.55, 1.3)
    hole = np.clip(pits + worm, 0, 1)
    c = tint(0.52 + 0.012 * f.noise(1, 12, 1.0), (hole * 0.72, (0.17, 0.16, 0.145)))
    return c, normal(gaussian_filter(-hole * 3.0, 0.7, mode="wrap") + f.noise(60, 250, 0.2) * 0.25, 0.4), np.full((SMALL, SMALL), 0.5)


def carpettile(f: Field):
    # 1 m of looped pile, dyed in long broken streaks. Each half-metre square on the floor takes its own piece and turn.
    k = 128
    lx, ly = f.x * k, f.y * k + 0.5 * (np.floor(f.x * k) % 2)
    loop = np.clip(1 - np.hypot((lx % 1 - 0.5) * 1.9, (ly % 1 - 0.5) * 1.5), 0, 1) ** 0.7
    streak = f.noise(6, 200, 0.5, sx=0.05) * 0.6 + f.noise(3, 60, 0.8, sx=0.12) * 0.5
    band = rise(f.noise(2, 26, 0.9, sx=0.16), -0.7, 1.1)
    c = (0.33 + 0.24 * loop) * (1 + 0.13 * streak * band)
    c = c * (0.5 / c.mean())
    c = tint(c, (rise(streak, 1.0, 2.2) * band * 0.26, (0.72, 0.77, 0.74)), (rise(-streak, 0.8, 2.0) * 0.20, (0.30, 0.31, 0.35)))
    return c, normal(gaussian_filter(loop * 2.2, 0.5, mode="wrap") + streak * 0.12, 0.42), np.full((SMALL, SMALL), 0.5)


# ---- printed things ------------------------------------------------------------------------------
N = 1024
PAGE = {  # name: x, y, w, h on the page, from the top left. assets/blender/control-room/_props.py reads this table.
    "river_dry": (0, 0, 256, 320), "river_green": (256, 0, 256, 320), "city_coast": (512, 0, 256, 320), "valleys": (768, 0, 256, 320),
    "plot": (0, 320, 384, 288), "calendar": (384, 320, 256, 288), "tide": (640, 320, 384, 144), "strip": (640, 464, 384, 144),
    "log": (0, 608, 208, 272), "check": (208, 608, 208, 272), "graph": (416, 608, 256, 192), "coast": (672, 608, 192, 192),
    "meter": (864, 608, 160, 96), "sticky_a": (864, 704, 80, 80), "sticky_b": (944, 704, 80, 80),
    "legend": (0, 880, 512, 144), "log_b": (512, 800, 176, 224), "schematic": (688, 800, 256, 224), "clock": (944, 800, 80, 80), "blank": (944, 880, 80, 144),
}
INK, PENCIL, BLUE, BRASSY = (38, 40, 48), (92, 90, 88), (52, 66, 128), (150, 112, 52)
SS = 3                                                             # drawn three times larger, then reduced


class Sheet:
    def __init__(self, name, paper=(228, 221, 206)):
        self.x, self.y, self.w, self.h = PAGE[name]
        self.r = np.random.default_rng(sum(map(ord, name)))
        self.im = Image.new("RGB", (self.w * SS, self.h * SS), paper)
        self.d = ImageDraw.Draw(self.im)

    def line(self, pts, c=INK, w=1.0):
        self.d.line([(x * SS, y * SS) for x, y in pts], fill=c, width=max(1, round(w * SS)), joint="curve")

    def rect(self, x, y, w, h, fill=None, line=None, lw=1.0):
        self.d.rectangle((x * SS, y * SS, (x + w) * SS, (y + h) * SS), fill=fill, outline=line, width=max(1, round(lw * SS)))

    def circle(self, x, y, r, c=INK, w=1.0, fill=None):
        self.d.ellipse(((x - r) * SS, (y - r) * SS, (x + r) * SS, (y + r) * SS), outline=c, width=max(1, round(w * SS)), fill=fill)

    def script(self, x, y, w, c=INK, size=3.2, lw=0.8):
        """A line of handwriting that says nothing."""
        r, px = self.r, x
        while px < x + w:
            n = r.uniform(8, 24) * size / 3
            t = np.linspace(0, 1, int(n * 1.6) + 3)
            yy = y - size * 0.45 * (np.sin(t * n * 1.5 + r.random() * 6) + 0.8 * np.sin(t * n * 0.63 + r.random() * 6) + (r.random(len(t)) - 0.5) * 0.7)
            self.line(list(zip(px + t * n, yy)), c, lw)
            px += n + size * 0.9

    def type(self, x, y, w, c=INK, h=2.0):
        """A printed line seen from too far to read."""
        px = x
        while px < x + w:
            n = min(self.r.uniform(4, 16), x + w - px)
            self.rect(px, y - h / 2, n, h * 0.62, fill=c)
            px += n + 2.4

    def array(self, age=0.5):
        a = np.asarray(self.im.resize((self.w, self.h), Image.LANCZOS), float) / 255
        g = np.random.default_rng(self.w)
        n = gaussian_filter(g.standard_normal((self.h, self.w)), 14)
        n = n / n.std()
        e = np.minimum.reduce(np.broadcast_arrays(*(np.arange(self.w)[None], np.arange(self.w)[::-1][None], np.arange(self.h)[:, None], np.arange(self.h)[::-1][:, None])))
        return a * (1 - age * (0.025 * np.clip(n, 0, 3)[..., None] * (0.5, 1.0, 1.9) + 0.10 * np.exp(-e / 5.0)[..., None] * (0.7, 1.0, 1.6)))


def picture(name, src, zoom=1.0, at=(0.5, 0.5)):
    """A real picture on photographic paper: white border, a little faded."""
    s = Sheet(name, (232, 228, 218))
    im = Image.open(os.path.join(ROOT, "web/public/img/target", src)).convert("RGB")
    w, h = (s.w - 16) * SS, (s.h - 34) * SS
    k = max(w / im.width, h / im.height) * zoom
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    dx, dy = int((im.width - w) * at[0]), int((im.height - h) * at[1])
    a = np.asarray(im.crop((dx, dy, dx + w, dy + h)), float) / 255
    a = np.clip(0.06 + 0.90 * a ** 0.85, 0, 1)
    s.im.paste(Image.fromarray((a * 255).astype(np.uint8)), (8 * SS, 8 * SS))
    return s


def plot():
    s = Sheet("plot", (222, 218, 204))
    cx, cy = 192, 144
    for r in range(20, 141, 20):
        s.circle(cx, cy, r, (150, 158, 170), 0.6)
    for a in range(0, 360, 15):
        c, q = math.cos(math.radians(a)), math.sin(math.radians(a))
        s.line([(cx + 20 * c, cy + 20 * q), (cx + 140 * c, cy + 140 * q)], (170, 176, 186), 0.4)
    for a in range(0, 360, 3):
        c, q = math.cos(math.radians(a)), math.sin(math.radians(a))
        s.line([(cx + 134 * c, cy + 134 * q), (cx + 140 * c, cy + 140 * q)], INK, 0.5)
    t = np.linspace(0, 2 * np.pi, 120)
    s.circle(cx, cy, 34, INK, 1.2, (204, 206, 204))
    for k, (e, c) in enumerate(((1.0, BLUE), (0.86, PENCIL), (0.72, PENCIL))):
        s.line(list(zip(cx + 92 * e * np.cos(t + k), cy + 84 * e * np.sin(t + k * 1.02) + 5 * k)), c, 1.4 if k == 0 else 0.8)
    for a in (0.6, 2.1, 4.4):
        s.line([(cx + 92 * math.cos(a) - 3, cy + 84 * math.sin(a) - 3), (cx + 92 * math.cos(a) + 3, cy + 84 * math.sin(a) + 3)], INK, 1)
        s.script(cx + 92 * math.cos(a) + 8, cy + 84 * math.sin(a) + 4, 26, PENCIL)
    for y in range(20, 270, 14):
        s.type(8, y, 28 + (y * 7) % 14, PENCIL, 1.6)
    return s


def calendar():
    s = Sheet("calendar", (232, 227, 214))
    s.rect(0, 0, 256, 54, fill=(44, 58, 78))
    s.type(76, 28, 104, (222, 214, 196), 8)
    x0, y0, w, h = 14, 82, 228 / 7, 190 / 5
    for i in range(7):
        s.type(x0 + i * w + 10, 70, 11, INK, 3)
    for i in range(8):
        s.line([(x0 + i * w, y0), (x0 + i * w, y0 + 5 * h)], (120, 120, 120), 0.6)
    for j in range(6):
        s.line([(x0, y0 + j * h), (x0 + 7 * w, y0 + j * h)], (120, 120, 120), 0.6)
    ring = (4, 3)                                                  # one date, ringed. The days before it are crossed off
    for j in range(5):
        for i in range(7):
            if (j, i) < (0, 2) or (j, i) > (4, 3):
                continue
            x, y = x0 + i * w, y0 + j * h
            s.type(x + 4, y + 7, 7, INK, 4)
            if j * 7 + i < 23:
                a = s.r.uniform(-2, 2, 4)
                s.line([(x + 8 + a[0], y + 12 + a[1]), (x + w - 7 + a[2], y + h - 6 + a[3])], PENCIL, 1.2)
    i, j = ring[1], 3
    t = np.linspace(0, 2 * np.pi * 1.12, 60)
    cx, cy = x0 + (i + 0.5) * w, y0 + (j + 0.5) * h
    s.line(list(zip(cx + (17 + 1.2 * t) * np.cos(t - 1.2), cy + (17.5 + 0.9 * t) * np.sin(t - 1.2))), BLUE, 2.6)
    return s


def tide():
    s = Sheet("tide", (214, 220, 218))
    for y in range(12, 140, 8):
        s.line([(8, y), (376, y)], (176, 188, 190), 0.4)
    for x in range(8, 380, 16):
        s.line([(x, 8), (x, 136)], (160, 174, 178) if (x // 16) % 4 else (110, 124, 130), 0.5)
    x = np.linspace(8, 376, 700)
    t = (x - 8) / 368
    y = 72 - (13 + 9 * np.cos(2 * np.pi * t)) * np.sin(2 * np.pi * t * 14) - 7 * np.sin(2 * np.pi * t * 7 + 0.7)
    s.d.polygon([(8 * SS, 136 * SS), *[(a * SS, b * SS) for a, b in zip(x, y)], (376 * SS, 136 * SS)], fill=(150, 172, 184))
    s.line(list(zip(x, y)), BLUE, 1.4)
    s.circle(262, 60, 9, BLUE, 1.6)
    return s


def strip():
    s = Sheet("strip", (226, 224, 206))
    for x in range(0, 384, 6):
        s.line([(x, 0), (x, 144)], (196, 208, 190) if x % 30 else (160, 182, 158), 0.4)
    for y in range(0, 144, 6):
        s.line([(0, y), (384, y)], (196, 208, 190) if y % 30 else (160, 182, 158), 0.4)
    x = np.linspace(0, 384, 900)
    for c, y0, a in ((INK, 40, 3.0), (BLUE, 76, 5.0), (PENCIL, 112, 2.0)):
        n = gaussian_filter(s.r.standard_normal(900), 5)
        b = np.exp(-(((x - 230) / 22) ** 2)) * 18
        s.line(list(zip(x, y0 - n / n.std() * a - b * (0.4 + 0.6 * np.abs(np.sin(x * 0.9))))), c, 0.9)
    return s


def page(name, ruled=True, ticks=False, c=INK):
    s = Sheet(name)
    s.type(16, 16, s.w * 0.45, INK, 4)
    s.line([(12, 26), (s.w - 12, 26)], INK, 0.8)
    step = 13
    for j, y in enumerate(range(44, s.h - 12, step)):
        if ruled:
            s.line([(12, y + 3), (s.w - 12, y + 3)], (170, 178, 190), 0.4)
        if ticks:
            s.rect(16, y - 5, 6.5, 6.5, line=INK, lw=0.6)
            if j < (s.h - 60) // step * 0.8:
                s.line([(17, y - 2), (19, y + 1), (25, y - 8)], BLUE, 1.2)
            s.type(30, y - 1, s.w * s.r.uniform(0.35, 0.66), INK, 2.2)
        elif j < (s.h - 60) // step * 0.85 and s.r.random() < 0.93:
            s.script(16, y, s.w * s.r.uniform(0.45, 0.8), c)
    return s


def graph():
    s = Sheet("graph", (228, 226, 214))
    for x in range(8, 250, 8):
        s.line([(x, 8), (x, 184)], (198, 206, 214) if (x - 8) % 40 else (160, 172, 186), 0.4)
    for y in range(8, 186, 8):
        s.line([(8, y), (248, y)], (198, 206, 214) if (y - 8) % 40 else (160, 172, 186), 0.4)
    s.line([(24, 14), (24, 168), (242, 168)], INK, 1.2)
    x = np.linspace(24, 236, 90)
    k = (x - 24) / 212
    s.line(list(zip(x, 34 + 110 * k ** 3.2)), BLUE, 1.6)
    for a in np.linspace(0.04, 0.8, 11):
        s.circle(24 + 212 * a, 34 + 126 * a ** 2.6 + s.r.normal(0, 2), 2.0, INK, 1.0)
    s.script(130, 40, 70, PENCIL)
    return s


def coast():
    s = Sheet("coast", (214, 214, 202))
    y, x = np.mgrid[0:192, 0:192] / 192
    f = Field(192, "coast")
    h = x * 1.5 - 0.62 + 0.13 * f.noise(1, 24, 1.5) + 0.05 * np.sin(y * 9)
    a = np.where((h > 0)[..., None], (218, 210, 188), (176, 194, 202)).astype(float)
    for lev in np.arange(-0.6, 1.2, 0.09):
        e = np.abs(h - lev) / (np.hypot(*np.gradient(h)) + 1e-6)
        a = a + (np.array((120, 110, 96)) - a) * (np.clip(1.0 - e, 0, 1) * (0.9 if abs(lev) < 0.03 else 0.4))[..., None]
    s.im = Image.fromarray(a.astype(np.uint8)).resize((192 * SS, 192 * SS), Image.BICUBIC)
    s.d = ImageDraw.Draw(s.im)
    s.circle(104, 92, 12, BLUE, 1.6)
    s.line([(104, 92), (150, 40)], PENCIL, 0.8)
    return s


def meter():
    s = Sheet("meter", (232, 224, 196))
    cx, cy, r = 80, 92, 66
    for i in range(41):
        a = math.radians(-140 + 100 * i / 40)
        k = 10 if i % 10 == 0 else 7 if i % 5 == 0 else 4
        s.line([(cx + r * math.cos(a), cy + r * math.sin(a)), (cx + (r + k) * math.cos(a), cy + (r + k) * math.sin(a))], INK, 1.5 if i % 10 == 0 else 0.8)
    t = np.radians(np.linspace(-140, -40, 40))
    s.line(list(zip(cx + r * np.cos(t), cy + r * np.sin(t))), INK, 1.0)
    t = np.radians(np.linspace(-62, -40, 12))
    s.line(list(zip(cx + (r - 4) * np.cos(t), cy + (r - 4) * np.sin(t))), BRASSY, 4)
    s.type(66, 66, 28, INK, 3)
    return s


def clock():
    s = Sheet("clock", (232, 228, 216))
    for i in range(60):
        a = math.radians(i * 6)
        k = 27 if i % 5 == 0 else 32
        s.line([(40 + k * math.cos(a), 40 + k * math.sin(a)), (40 + 35 * math.cos(a), 40 + 35 * math.sin(a))], INK, 2.4 if i % 5 == 0 else 0.8)
    return s


def legend():
    """The printed face of a switch panel: boxes round groups, a mark over each switch."""
    s = Sheet("legend", (207, 198, 174))
    g = (84, 78, 66)
    for x, w in ((14, 226), (252, 146), (410, 88)):
        s.rect(x, 12, w, 120, line=g, lw=1.4)
        s.rect(x + 10, 8, 46, 8, fill=(207, 198, 174))
        s.type(x + 14, 12, 38, g, 4)
    for j in range(3):
        for i in range(8):
            s.type(24 + i * 27, 26 + j * 38, 14, g, 2.4)
    for i in range(5):
        s.type(264 + i * 27, 26, 13, g, 2.4)
    return s


def schematic():
    s = Sheet("schematic", (198, 208, 222))
    w = (58, 74, 112)
    s.rect(8, 8, 240, 208, line=w, lw=1.2)
    for x, y, a, b in ((30, 34, 46, 30), (30, 96, 46, 40), (110, 60, 54, 44), (190, 34, 40, 34), (190, 104, 40, 40), (104, 150, 66, 34)):
        s.rect(x, y, a, b, line=w, lw=1.2)
        s.type(x + 6, y + b / 2, a * 0.6, w, 2.6)
    for p in ([(76, 49), (92, 49), (92, 74), (110, 74)], [(76, 116), (92, 116), (92, 90), (110, 90)], [(164, 72), (178, 72), (178, 50), (190, 50)], [(164, 92), (178, 92), (178, 124), (190, 124)], [(137, 104), (137, 150)]):
        s.line(p, w, 1.2)
    s.rect(170, 180, 72, 30, line=w, lw=1)
    return s


def sheets(_f: Field):
    a = np.full((N, N, 3), 0.85)
    todo = [picture("river_dry", "angola/river-2017-10-07.webp"), picture("river_green", "angola/river-2018-04-25.webp"),
            picture("city_coast", "jeddah-flood/target-2022-04-11.webp"), picture("valleys", "jeddah-flood/target-2020-01-07.webp", 2.2, (1.0, 0.12)),
            plot(), calendar(), tide(), strip(), page("log"), page("check", False, True), graph(), coast(), meter(), legend(), page("log_b", True, False, BLUE), schematic(), clock()]
    for n, c in (("sticky_a", (222, 200, 120)), ("sticky_b", (176, 192, 214))):
        s = Sheet(n, c)
        for y in (22, 36, 50):
            s.script(10, y, 44, INK, 4.4, 1.1)
        todo.append(s)
    for s in todo:
        a[s.y:s.y + s.h, s.x:s.x + s.w] = np.clip(s.array(), 0, 1)
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    flat = np.zeros((8, 8, 3))
    flat[..., 2] = 1
    return lin * 0.5, flat, np.full((8, 8), 0.5)                    # a multiplier: white paper is 0.5


# ---- what the screens show -------------------------------------------------------------------------
def monitors():
    """Six pictures on one page, 3 x 2, each 341 x 256. Scenery: no figures, and nothing the player should read a value from."""
    W, H = 1024, 512
    im = Image.new("RGB", (W * 2, H * 2), (8, 11, 17))
    lap, bone, brass, dim = (147, 166, 255), (214, 208, 196), (201, 161, 90), (44, 54, 84)
    r = np.random.default_rng(7)
    cell = lambda i, j: (i * W * 2 // 3, j * H)
    d = ImageDraw.Draw(im)
    cw, ch = W * 2 // 3, H

    def frame(x, y, tabs=3):
        d.rectangle((x, y, x + cw, y + 26), fill=(20, 26, 38))
        for k in range(tabs):
            d.rectangle((x + 16 + k * 92, y + 9, x + 16 + k * 92 + 60, y + 16), fill=lap if k == 0 else dim)

    # 0: the world with the ground track of a near-polar orbit
    x, y = cell(0, 0)
    src = os.path.join(ROOT, "web/public/img/earth/small/day-06.webp")
    mw, mh = cw - 24, ch - 26 - 40
    if os.path.exists(src):
        e = np.asarray(Image.open(src).convert("RGB").resize((mw, mh), Image.LANCZOS), float) / 255
        land = gaussian_filter((np.maximum(e[..., 0], e[..., 1]) > e[..., 2] * 1.02).astype(float), 1.0)
        edge = np.clip(np.hypot(*np.gradient(land)) * 3.2, 0, 1)
        a = np.array((10, 15, 27)) + land[..., None] * np.array((18, 24, 38)) + edge[..., None] * np.array((62, 76, 128))
        im.paste(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), (x + 12, y + 34))
    for k in range(1, 12):
        d.line((x + 12 + mw * k // 12, y + 34, x + 12 + mw * k // 12, y + 34 + mh), fill=(26, 33, 52))
    for k in range(1, 6):
        d.line((x + 12, y + 34 + mh * k // 6, x + 12 + mw, y + 34 + mh * k // 6), fill=(26, 33, 52))
    inc = math.radians(97.5)
    for n in range(3):
        u = np.linspace(0, 2 * np.pi, 500)
        lat = np.arcsin(np.sin(inc) * np.sin(u))
        lon = (np.arctan2(np.cos(inc) * np.sin(u), np.cos(u)) - u * 0.0657 - n * 0.413 + 0.3 + np.pi) % (2 * np.pi)
        px, py = x + 12 + lon / (2 * np.pi) * mw, y + 34 + (0.5 - lat / np.pi) * mh
        for i in range(499):
            if abs(px[i + 1] - px[i]) < 60:
                d.line((px[i], py[i], px[i + 1], py[i + 1]), fill=(lap, (92, 106, 176), (58, 68, 118))[n], width=5 - n)
    d.ellipse((x + 380, y + 210, x + 396, y + 226), fill=bone)
    frame(x, y)

    # 1: waterfall of a quiet radio channel
    x, y = cell(1, 0)
    n = r.random((ch - 60, cw - 24)) ** 3 * 0.30
    xs = np.arange(cw - 24)
    for c, w, g in ((300, 3, 0.9), (420, 2, 0.35), (150, 5, 0.25)):
        for j in range(n.shape[0]):
            n[j] += np.exp(-(((xs - c - 26 * math.sin(j / 150 + c)) / w) ** 2)) * g * (0.6 + 0.4 * r.random())
    n = np.clip(gaussian_filter(n, (0.6, 0.6)), 0, 1)[..., None]
    im.paste(Image.fromarray(np.clip(np.array((8, 12, 26)) + n * np.array((150, 172, 260)), 0, 255).astype(np.uint8)), (x + 12, y + 44))
    frame(x, y, 2)

    # 2: strips of housekeeping
    x, y = cell(2, 0)
    for k, c in enumerate((lap, bone, brass, lap)):
        y0 = y + 90 + k * 108
        d.line((x + 20, y0 + 34, x + cw - 20, y0 + 34), fill=dim)
        t = np.linspace(0, 1, 300)
        v = (np.clip(np.sin(t * 38 + k) * 3, -1, 1) if k in (0, 2) else np.sin(t * 38 + 1.3) * 0.6) * 26 + gaussian_filter(r.standard_normal(300), 2) * 5
        d.line([(x + 20 + a * (cw - 40), y0 - b) for a, b in zip(t, v)], fill=c, width=3, joint="curve")
    frame(x, y, 4)

    # 3: a pass over the station, as a sky plot
    x, y = cell(0, 1)
    cx, cy = x + cw * 0.36, y + ch * 0.54
    for q in (70, 130, 190):
        d.ellipse((cx - q, cy - q, cx + q, cy + q), outline=dim, width=2)
    for a in range(0, 180, 30):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        d.line((cx - 190 * c, cy - 190 * s, cx + 190 * c, cy + 190 * s), fill=(26, 33, 52), width=2)
    t = np.linspace(-1.25, 1.25, 60)
    d.line([(cx + 150 * a, cy + 60 - 118 * math.cos(a * 1.2)) for a in t], fill=lap, width=5, joint="curve")
    d.ellipse((cx + 34, cy - 70, cx + 52, cy - 52), fill=bone)
    for k in range(9):
        d.rectangle((x + cw * 0.72, y + 70 + k * 44, x + cw * 0.72 + r.uniform(60, 160), y + 80 + k * 44), fill=dim if k % 3 else brass)
    frame(x, y, 2)

    # 4: a schedule, now marked with a line
    x, y = cell(1, 1)
    for k in range(9):
        y0 = y + 60 + k * 46
        d.line((x + 110, y0 + 30, x + cw - 16, y0 + 30), fill=(24, 30, 46), width=2)
        d.rectangle((x + 16, y0 + 8, x + 16 + r.uniform(40, 80), y0 + 16), fill=dim)
        for _ in range(3):
            a = r.uniform(110, cw - 130)
            d.rectangle((x + a, y0, x + a + r.uniform(16, 90), y0 + 22), fill=[(60, 72, 130), (92, 106, 176), (110, 92, 58)][int(r.random() * 3)])
    d.line((x + 330, y + 40, x + 330, y + ch - 10), fill=bone, width=3)
    frame(x, y, 3)

    # 5: a log scrolling by
    x, y = cell(2, 1)
    for k in range(17):
        px, y0 = x + 20 + (0 if k % 5 else 0), y + 52 + k * 26
        d.rectangle((px, y0, px + 64, y0 + 9), fill=dim)
        px += 84
        stop = px + r.uniform(120, 480)
        while px < stop:
            q = r.uniform(16, 70)
            d.rectangle((px, y0, px + q, y0 + 9), fill=(120, 126, 150) if k % 6 else brass)
            px += q + 12
    frame(x, y, 1)
    im = im.resize((W, H), Image.LANCZOS)
    p = os.path.join(OUT, "monitors")
    os.makedirs(p, exist_ok=True)
    im.save(os.path.join(p, "color.webp"), quality=88, method=6)
    return im


SETS.update({"plaster": (plaster, 512, (88, 84, 84)), "ceilingtile": (ceilingtile, 512, (88, 84, 84)), "carpettile": (carpettile, 512, (88, 86, 84)), "sheets": (sheets, 512, (92, 90, 84))})

if __name__ == "__main__":
    import sys

    import build
    mine = ["plaster", "ceilingtile", "carpettile", "sheets"]
    for n in sys.argv[1:] or [*mine, "monitors"]:
        if n == "monitors":
            monitors().save(os.path.join(ROOT, "qa/play/shots/control/monitors.png"))
        else:
            print(n, build.save(n) // 1024, "KB")
    m = os.path.join(OUT, "manifest.json")
    d = json.load(open(m, encoding="utf8"))
    d["sets"].update({k: SETS[k][1] for k in mine} | {"monitors": 1024})
    d["control"] = "sheets/color holds four NASA pictures (HLS, NASA EOSDIS GIBS / Worldview; HLS: NASA/USGS Harmonized Landsat Sentinel-2): Cunene 2017-10-07 and 2018-04-25, Jeddah 2022-04-11 and 2020-01-07; monitors/color traces its coastline from NASA's Blue Marble. The rest is drawn by assets/textures/control.py."
    json.dump(d, open(m, "w", encoding="utf8", newline="\n"), indent=2)
