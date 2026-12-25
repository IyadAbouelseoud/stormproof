"""Every shared tiling texture, from numbers. Output: web/public/textures/<set>/{color,normal,rough}.webp

    uv run --no-project --with numpy,scipy,pillow assets/textures/build.py                 all sets, then the contact sheet
    python assets/textures/build.py epoxy kapton    only these

color and rough are linear multipliers, 0.5 = unchanged. normal is OpenGL tangent space (+y up).
All fields live on a torus, so every edge meets itself. Seeds are fixed: same script, same files.
Needs numpy, scipy, pillow. Sheet: qa/play/shots/textures.jpg (ignored by git), lit from the left at a low angle.
"""
from __future__ import annotations

import json
import os
import sys
import zlib

import numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, "web", "public", "textures")
LIB = {k: v for f in sorted(os.listdir(os.path.join(ROOT, "assets", "materials"))) if f.endswith(".json") for k, v in json.load(open(os.path.join(ROOT, "assets", "materials", f), encoding="utf8"))["materials"].items()}


# ---- building blocks, all periodic -------------------------------------------------------------
class Field:
    def __init__(self, n: int, name: str):
        self.n = n
        self.r = np.random.default_rng(zlib.crc32(name.encode()))
        self.y, self.x = np.mgrid[0:n, 0:n] / n

    def noise(self, lo: float, hi: float, beta: float = 1.0, sx: float = 1.0, sy: float = 1.0) -> np.ndarray:
        """Unit-variance noise with lo..hi cycles per tile. sx or sy < 1 draws it out along that axis: 0.03 = streaks 33 times longer than wide."""
        n = self.n
        f = np.fft.fft2(self.r.standard_normal((n, n)))
        fy, fx = np.meshgrid(np.fft.fftfreq(n, 1 / n) / sy, np.fft.fftfreq(n, 1 / n) / sx, indexing="ij")
        k = np.hypot(fx, fy)
        band = np.where(k > 0, np.maximum(k, 1e-6) ** -beta, 0) * np.exp(-((k / hi) ** 4)) * (1 - np.exp(-((k / lo) ** 4)))
        g = np.fft.ifft2(f * band).real
        return g / (g.std() + 1e-9)

    def warp(self, a: np.ndarray, dx: np.ndarray, dy: np.ndarray) -> np.ndarray:
        """Sample a at offsets given in fractions of the tile."""
        n = self.n
        return map_coordinates(a, [self.y * n + dy * n, self.x * n + dx * n], order=1, mode="grid-wrap")

    def cells(self, count: int, jitter: float = 1.0):
        """Periodic Voronoi: nearest distance, second distance (tile units), nearest index."""
        if jitter >= 1:
            p = self.r.random((count, 2))
        else:
            g = int(round(count**0.5))
            gy, gx = np.mgrid[0:g, 0:g]
            p = np.stack([gx.ravel() + 0.5 * (gy.ravel() % 2), gy.ravel()], 1) + 0.5 + (self.r.random((g * g, 2)) - 0.5) * jitter
            p = (p / g) % 1.0
        d, i = cKDTree(p, boxsize=1.0).query(np.stack([self.x.ravel(), self.y.ravel()], 1), k=2, workers=8)
        return d[:, 0].reshape(self.x.shape), d[:, 1].reshape(self.x.shape), i[:, 0].reshape(self.x.shape)

    def facets(self, count: int) -> np.ndarray:
        """Crumpled sheet: random heights joined by flat triangles, so the creases are sharp and never line up."""
        p, z = self.r.random((count, 2)), self.r.standard_normal(count)
        o = [(a, b) for a in (-1, 0, 1) for b in (-1, 0, 1)]
        pts = np.concatenate([p + np.array(q) for q in o])
        keep = np.all((pts > -0.35) & (pts < 1.35), 1)
        f = LinearNDInterpolator(pts[keep], np.tile(z, 9)[keep])
        return f(np.stack([self.x, self.y], -1))

    def marks(self, lines: list, blur: float = 0.5) -> np.ndarray:
        """Strokes on the torus. Each: (points in tile units, width in px, strength 0..1). The strongest wins."""
        s, n = 2, self.n
        im = Image.new("L", (n * s, n * s), 0)
        for pts, w, a in sorted(lines, key=lambda q: q[2]):
            p = np.asarray(pts, float)
            lo, hi = np.floor(p.min(0) - 0.02).astype(int), np.floor(p.max(0) + 0.02).astype(int)
            d = ImageDraw.Draw(im)
            for oy in range(lo[1], hi[1] + 1):
                for ox in range(lo[0], hi[0] + 1):
                    q = (p - [ox, oy]) * n * s
                    d.line([tuple(v) for v in q], fill=int(255 * a), width=max(1, int(round(w * s))), joint="curve")
        a = np.asarray(im.resize((n, n), Image.BOX), float) / 255
        return gaussian_filter(a, blur, mode="wrap") if blur else a

    def scratch(self, count: int, length=(0.03, 0.2), width=(0.5, 1.0), strength=(0.2, 1.0), angle=None, spread=0.2, bend=0.15):
        r, out = self.r, []
        for _ in range(count):
            a = (r.random() * 2 * np.pi) if angle is None else angle + r.normal(0, spread)
            k = r.normal(0, bend) * 6
            l = r.uniform(*length)
            t = np.linspace(0, 1, 10)
            p = r.random(2)[None] + np.cumsum(np.stack([np.cos(a + k * t), np.sin(a + k * t)], 1) * l / 10, 0)
            out.append((p, r.uniform(*width), r.uniform(*strength) ** 1.5))
        return out

    def arcs(self, count: int, radius=(0.2, 0.4), sweep=(0.6, 1.6), width=(4, 14), strength=(0.2, 0.7)):
        r, out = self.r, []
        for _ in range(count):
            c, rad, a0, da = r.random(2), r.uniform(*radius), r.random() * 6.283, r.uniform(*sweep)
            t = np.linspace(a0, a0 + da, 40)
            out.append((c + rad * np.stack([np.cos(t), np.sin(t)], 1), r.uniform(*width), r.uniform(*strength)))
        return out


def rise(a, lo, hi):
    t = np.clip((a - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def normal(h: np.ndarray, strength: float) -> np.ndarray:
    """h in pixels of height; strength scales the slope."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    v = np.stack([-gx * strength, gy * strength, np.ones_like(h)], -1)  # image row runs down, +y runs up
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def tint(base: np.ndarray, *layers) -> np.ndarray:
    """Grey multiplier plus (mask, rgb multiplier) layers mixed on top."""
    c = np.repeat(base[..., None], 3, -1)
    for mask, rgb in layers:
        c = c + (np.asarray(rgb) - c) * np.clip(mask, 0, 1)[..., None]
    return c


# ---- the sets ----------------------------------------------------------------------------------
def brushed(f: Field):
    fine = f.noise(8, 500, 0.35, sx=0.03) * 0.6 + f.noise(4, 300, 0.5, sx=0.015) * 0.4
    uneven = rise(f.noise(1, 5, 1.2), -1.4, 1.6)                       # the pad pressed harder here than there
    wipe = f.marks(f.arcs(7, (0.25, 0.6), (0.5, 1.4), (14, 40), (0.3, 0.8)), 7)
    scr = f.marks(f.scratch(34, (0.03, 0.28), (0.5, 0.9), (0.2, 1), 0.0, 0.5))
    prints = fingerprints(f, 3, 0.115)
    h = fine * (0.3 + 0.7 * uneven) * 0.9 - scr * 1.6
    c = 0.5 + 0.030 * fine * uneven + 0.015 * f.noise(1, 6, 1) + scr * 0.09 - prints * 0.03
    r = 0.5 + 0.055 * fine + 0.10 * (uneven - 0.5) + 0.07 * wipe - 0.06 * scr + 0.13 * prints + 0.03 * f.noise(2, 20, 1)
    return c, normal(h, 0.22), r


def machined(f: Field):
    # Overlapping sweeps of a fly cutter: fine arcs, one feed step after another.
    ridge = np.zeros_like(f.x)
    for k, amp in ((82, 1.0), (41, 0.35)):
        ridge += amp * np.sin(2 * np.pi * (k * f.y + 0.045 * k * np.sin(np.pi * f.x) ** 2))
    ridge *= 0.45 + 0.55 * rise(f.noise(1, 9, 1, sx=0.4), -1.2, 1.2)
    chatter = f.noise(20, 220, 0.4, sx=0.12)
    scr = f.marks(f.scratch(22, (0.02, 0.14), (0.4, 0.8), (0.2, 0.9)))
    prints = fingerprints(f, 2, 0.13)
    h = ridge * 0.42 + chatter * 0.30 - scr
    c = 0.5 + 0.012 * ridge + 0.015 * chatter + 0.015 * f.noise(1, 5, 1) + 0.04 * scr - 0.03 * prints
    r = 0.5 + 0.03 * ridge + 0.05 * chatter + 0.05 * f.noise(1, 7, 1) + 0.16 * prints
    return c, normal(h, 0.25), r


def fingerprints(f: Field, count: int, size: float) -> np.ndarray:
    """Grease in ridges: a warped whorl under a soft uneven oval. size = length in tile units."""
    out = np.zeros_like(f.x)
    wx, wy = f.noise(2, 14, 1.4) * 0.012, f.noise(2, 14, 1.4) * 0.012
    patch = rise(f.noise(6, 40, 0.8), -1.2, 0.8)
    for _ in range(count):
        cx, cy, a, k = *f.r.random(2), f.r.random() * 6.283, f.r.uniform(0.45, 1.0)
        dx, dy = (f.x - cx + 0.5) % 1 - 0.5, (f.y - cy + 0.5) % 1 - 0.5
        u, v = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
        oval = np.hypot(u / (size * 0.5), v / (size * 0.36))
        ridge = 0.5 + 0.5 * np.sin(2 * np.pi * np.hypot((u + wx + size * 0.1) * 0.8, v + wy) / (size / 24))
        out = np.maximum(out, k * rise(1 - oval, 0.0, 0.35) * (0.35 + 0.65 * ridge) * (0.3 + 0.7 * patch))
    return out


def anodised(f: Field):
    grain = f.noise(60, 500, 0.2)
    cloud = f.noise(1, 8, 1.2)
    prints = fingerprints(f, 7, 0.15)
    wipe = f.marks(f.arcs(6, (0.2, 0.5), (0.5, 1.3), (16, 46), (0.3, 0.9)), 8)
    wear = rise(f.noise(3, 60, 0.9), 1.9, 3.0)                          # thin spots where a hand always lands
    scr = f.marks(f.scratch(26, (0.02, 0.22), (0.4, 0.9), (0.15, 0.8)))
    c = tint(0.5 + 0.02 * grain + 0.04 * cloud + 0.10 * prints, (wear * 0.5 + scr * 0.55, (0.95, 0.95, 0.97)))
    r = 0.5 + 0.05 * cloud + 0.03 * grain - 0.17 * prints + 0.09 * wipe - 0.10 * scr - 0.08 * wear
    return c, normal(grain * 0.35 - scr * 0.8, 0.22), r


def steel(f: Field):
    grain, cloud = f.noise(40, 250, 0.3), f.noise(1, 10, 1.1)
    scr = f.marks(f.scratch(40, (0.02, 0.2), (0.5, 1.0), (0.2, 1)))
    rub = rise(f.noise(2, 30, 1.0), 1.1, 2.4)
    stain = rise(f.noise(2, 24, 1.2), 1.2, 2.2)
    c = tint(0.5 + 0.03 * grain + 0.06 * cloud, (rub * 0.5 + scr * 0.4, (0.9, 0.9, 0.9)), (stain * 0.35, (0.42, 0.34, 0.28)))
    r = 0.5 + 0.08 * cloud + 0.04 * grain - 0.14 * rub - 0.08 * scr + 0.10 * stain
    return c, normal(grain * 0.4 - scr, 0.3), r


def kapton(f: Field):
    wx, wy = f.noise(1, 7, 1.6) * 0.012, f.noise(1, 7, 1.6) * 0.012
    h = f.warp(f.facets(26) * 30 + f.facets(110) * 8 + f.facets(520) * 1.5, wx, wy)
    h = gaussian_filter(h, 1.1, mode="wrap") * 0.75 + gaussian_filter(h, 5, mode="wrap") * 0.25
    lap = gaussian_filter(h, 1, mode="wrap") - gaussian_filter(h, 5, mode="wrap")
    crease = rise(np.abs(lap), 0.25, 1.6)
    cloud = f.noise(1, 8, 1.2)
    c = 0.5 + 0.035 * cloud - 0.05 * crease + 0.03 * np.tanh(h / 40)
    c = tint(c, (crease * 0.22, (0.60, 0.56, 0.50)))
    r = 0.44 + 0.05 * cloud + 0.17 * crease + 0.02 * f.noise(20, 200, 0.4)
    return c, normal(h, 0.60), r


def pcb(f: Field):
    """Traces on a 45 degree grid, in buses, with vias where they change layer."""
    g, r = 96, f.r
    used = np.zeros((g, g), bool)
    dirs = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]
    lines, dots = [], []
    for _ in range(620):
        bus, x, y, d = int(r.integers(1, 7)), int(r.integers(g)), int(r.integers(g)), int(r.integers(4)) * 2
        px, py = dirs[(d + 2) % 8]
        runs = [[(x + px * i, y + py * i)] for i in range(bus)]
        heads = [q[0] for q in runs]
        if any(used[b % g, a % g] for a, b in heads):
            continue
        for _seg in range(int(r.integers(2, 6))):
            step, n = dirs[d], int(r.integers(3, 16))
            for _s in range(n):
                nxt = [(a + step[0], b + step[1]) for a, b in heads]
                if any(used[b % g, a % g] for a, b in nxt):
                    break
                heads = nxt
                for q, p in zip(runs, heads):
                    q.append(p)
                    used[p[1] % g, p[0] % g] = True
            d = (d + int(r.choice([-1, 1]))) % 8
        for q in runs:
            if len(q) < 4:
                continue
            w = 2.2 if r.random() < 0.85 else 4.5
            lines.append((np.array(q) / g, w, 1.0))
            dots += [np.array(q[0]) / g, np.array(q[-1]) / g]
    trace = f.marks(lines, 0.6)
    dots = np.array(dots) % 1.0
    dist, _ = cKDTree(dots, boxsize=1.0).query(np.stack([f.x.ravel(), f.y.ravel()], 1), workers=8)
    px = dist.reshape(f.x.shape) * f.n
    ring, hole = 1 - rise(px, 3.4, 4.6), 1 - rise(px, 1.4, 2.4)
    weave = np.sin(2 * np.pi * 128 * f.x) * np.sin(2 * np.pi * 128 * f.y)
    cloud = f.noise(1, 8, 1.2)
    c = tint(0.42 + 0.02 * cloud + 0.012 * weave, (trace, (0.66, 0.70, 0.62)), (ring, (0.98, 0.92, 0.70)), (hole, (0.10, 0.10, 0.10)))
    h = trace * 1.3 + ring * 1.4 - hole * 3 + weave * 0.10
    rr = 0.5 + 0.06 * cloud - 0.04 * trace - 0.12 * ring + 0.10 * hole + 0.05 * fingerprints(f, 2, 0.16)
    return c, normal(gaussian_filter(h, 0.6, mode="wrap"), 0.55), rr


def plastic(f: Field):
    grain, cloud = f.noise(40, 240, 0.2), f.noise(1, 8, 1.2)
    scr = f.marks(f.scratch(40, (0.02, 0.18), (0.4, 0.9), (0.2, 1)))
    grime = rise(f.noise(2, 40, 1.1), 0.7, 2.4)
    c = tint(0.5 + 0.02 * cloud, (grime * 0.35, (0.36, 0.34, 0.30)), (scr * 0.25, (0.62, 0.62, 0.62)))
    return c, normal(grain * 0.45 - scr * 0.9, 0.28), 0.5 + 0.06 * cloud + 0.03 * grain + 0.09 * grime + 0.06 * scr


def vinyl(f: Field):
    ripple = f.noise(1, 9, 1.6, sy=0.25) * 5 + f.noise(4, 24, 1.6) * 0.9
    scr = f.marks(f.scratch(60, (0.03, 0.4), (0.4, 0.9), (0.1, 0.7), np.pi / 2, 0.6))
    dust = rise(f.noise(3, 200, 0.6), 1.2, 3.0)
    c = 0.5 + 0.10 * scr + 0.06 * dust + 0.02 * f.noise(1, 6, 1)
    return c, normal(ripple, 0.55), 0.5 + 0.25 * scr + 0.22 * dust + 0.09 * f.noise(1, 12, 1.1)


def epoxy(f: Field):
    # 3 m to the tile: 3 mm a pixel. Rolled resin, so it undulates; people, mops and wheels did the rest.
    roll = f.noise(3, 26, 1.3) * 1.0 + f.noise(26, 160, 0.9) * 0.45
    cloud, fleck = f.noise(1, 7, 1.3), f.noise(80, 500, 0.1)
    mop = f.marks(f.arcs(26, (0.13, 0.34), (0.7, 1.9), (10, 46), (0.15, 0.75)), 6) * rise(f.noise(8, 90, 0.7), -1.4, 0.6)
    drag = f.marks(f.scratch(26, (0.08, 0.34), (1.2, 4.5), (0.35, 0.95), None, 0, 0.22), 1.2) * rise(f.noise(12, 160, 0.5), -0.8, 0.9)
    streak = f.noise(6, 260, 0.6, sx=0.12, sy=1)
    scuff = f.marks(f.scratch(150, (0.012, 0.075), (1.4, 5.0), (0.3, 1.0), None, 0, 0.35), 0.8) * rise(f.noise(20, 220, 0.4), -0.9, 0.5)
    tyre = np.zeros_like(cloud)
    for c0, rad, a0, da, k in ((0.15, 0.62, 0.3, 1.5, 0.55), (0.75, 0.85, 3.5, 1.1, 0.4)):
        t = np.linspace(a0, a0 + da, 60)
        for off in (0, 0.052):
            pts = np.array([c0, 0.4]) + (rad + off) * np.stack([np.cos(t), np.sin(t)], 1)
            tyre = np.maximum(tyre, f.marks([(pts, 9, k)], 1.6))
    tyre *= rise(f.noise(5, 120, 0.7), -0.7, 1.1) * (0.7 + 0.3 * np.sin(2 * np.pi * 170 * (f.x + f.y)))
    chip = rise(f.noise(10, 140, 0.8), 3.05, 3.45)
    drip = rise(f.noise(3, 30, 1.2), 2.0, 2.5)
    scr = f.marks(f.scratch(45, (0.02, 0.3), (0.5, 0.9), (0.15, 0.7)))
    grime = rise(cloud, -0.2, 2.2)
    c = tint(0.5 + 0.022 * f.noise(2, 30, 1.1) + 0.012 * fleck,
             (grime * 0.38, (0.38, 0.355, 0.31)), (mop * 0.18, (0.42, 0.41, 0.385)), (drag * 0.42, (0.25, 0.245, 0.235)), (drip * 0.4, (0.36, 0.33, 0.28)), (tyre * 0.55, (0.20, 0.20, 0.21)),
             (scuff * 0.62, (0.17, 0.165, 0.16)), (scr * 0.25, (0.66, 0.66, 0.65)), (chip * 0.75, (0.30, 0.28, 0.25)))
    r = 0.5 + 0.06 * cloud + 0.17 * mop + 0.05 * streak * 0.6 + 0.12 * tyre + 0.10 * scuff + 0.09 * drag + 0.2 * chip - 0.10 * drip + 0.10 * scr
    return c, normal(roll * 0.85 - chip * 1.6 - scr * 0.5, 0.045 * 2.4), r


def paint(f: Field):
    peel, cloud = f.noise(24, 150, 0.7), f.noise(1, 8, 1.2)
    # Knocks come in a few clusters, not evenly: a wall of single specks reads as confetti.
    knocked = rise(f.noise(1, 5, 0.6), 1.35, 1.9)
    chips = rise(f.noise(5, 130, 1.15), 2.3, 2.6) * knocked
    halo = rise(gaussian_filter(chips, 5, mode="wrap"), 0.02, 0.5)
    runs = rise(f.noise(5, 260, 0.8, sy=0.05), 0.2, 2.2) * rise(f.noise(1, 6, 1.0), -0.6, 1.4)
    scr = f.marks(f.scratch(34, (0.02, 0.22), (0.5, 1.2), (0.15, 0.9)))
    grime = rise(f.noise(1, 24, 1.2), 0.2, 2.6)
    c = tint(0.5 + 0.02 * cloud, (grime * 0.30, (0.37, 0.35, 0.32)), (runs * 0.42, (0.33, 0.30, 0.26)),
             (scr * 0.35, (0.70, 0.70, 0.70)), (halo * 0.22, (0.36, 0.29, 0.22)), (chips * 0.6, (0.30, 0.21, 0.15)))
    r = 0.5 + 0.07 * cloud + 0.10 * grime + 0.08 * runs + 0.24 * chips + 0.02 * peel - 0.05 * scr
    edge = gaussian_filter(chips, 0.8, mode="wrap")
    return c, normal(peel * 0.5 - edge * 2.0 - scr * 0.6, 0.20), r


def paintworn(f: Field):
    # Alpha carries the wear: the floor shows through where feet and wheels took the line away.
    wear = f.noise(3, 180, 0.95) + 0.55 * f.noise(2, 12, 1.2)
    scr = f.marks(f.scratch(110, (0.02, 0.16), (0.6, 2.4), (0.2, 1), None, 0, 0.2), 0.6)
    alpha = np.clip(1 - rise(wear, 0.55, 1.35) * 0.96 - scr * 0.75, 0, 1)
    cloud = f.noise(2, 40, 1.1)
    c = tint(0.5 + 0.03 * cloud, (rise(cloud, 0.3, 2.4) * 0.4, (0.33, 0.32, 0.30)), (scr * 0.3, (0.3, 0.3, 0.3)))
    c = np.concatenate([c, alpha[..., None]], -1)
    return c, normal(f.noise(20, 200, 0.6) * 0.4 + gaussian_filter(alpha, 0.8, mode="wrap") * 1.0, 0.22), 0.5 + 0.06 * cloud + 0.08 * scr


def laminate(f: Field):
    grain, cloud = f.noise(60, 500, 0.2), f.noise(1, 7, 1.2)
    fleck = rise(f.noise(50, 300, 0.2), 1.4, 2.4) - rise(f.noise(50, 300, 0.2), 1.4, 2.4)
    scr = f.marks(f.scratch(150, (0.01, 0.24), (0.5, 1.3), (0.2, 1.0)))
    cuts = f.marks(f.scratch(9, (0.05, 0.2), (0.7, 1.2), (0.5, 1), 0.2, 0.3, 0.02))
    wipe = f.marks(f.arcs(12, (0.15, 0.42), (0.5, 1.4), (18, 60), (0.2, 0.8)), 9)
    stain = f.marks([(np.array([0.68, 0.3]) + 0.051 * np.stack([np.cos(t), np.sin(t)], 1), 2.4, 0.5) for t in [np.linspace(0.6, 5.6, 50)]], 1.1)
    grime = rise(f.noise(1, 30, 1.2), 0.5, 2.4)
    c = tint(0.5 + 0.02 * cloud + 0.035 * fleck, (grime * 0.25, (0.38, 0.35, 0.30)), (stain * 0.45, (0.30, 0.24, 0.18)),
             (scr * 0.42, (0.68, 0.67, 0.65)), (cuts * 0.6, (0.26, 0.24, 0.21)))
    r = 0.5 + 0.05 * cloud + 0.13 * wipe + 0.02 * grain + 0.08 * scr + 0.06 * grime - 0.12 * stain
    return c, normal(grain * 0.28 - scr * 0.5 - cuts * 1.4, 0.24), r


def rubber(f: Field):
    d, d2, _ = f.cells(52 * 52, 0.75)
    pebble = rise((d2 - d) * 52, 0.0, 0.7)
    cloud, dust = f.noise(1, 8, 1.2), rise(f.noise(3, 200, 0.7), 1.3, 3.0)
    scr = f.marks(f.scratch(30, (0.02, 0.2), (0.6, 1.4), (0.2, 0.9)))
    c = tint(0.47 + 0.05 * pebble + 0.025 * cloud, (dust * 0.45, (0.80, 0.78, 0.74)), (scr * 0.3, (0.70, 0.70, 0.70)))
    return c, normal(pebble * 1.5 - scr, 0.42), 0.5 + 0.04 * cloud + 0.05 * dust - 0.06 * pebble


def foam(f: Field):
    out = np.zeros_like(f.x)
    for k, a in ((60, 1.0), (100, 0.6)):
        d, d2, i = f.cells(k * k, 1.0)
        open_ = f.r.random(k * k)[i]
        out += a * rise((d2 - d) * k, 0.02, 0.55) * (0.35 + 0.65 * open_)
    pit = out / 1.6
    c = 0.62 - 0.38 * pit + 0.02 * f.noise(1, 8, 1)
    return c, normal(gaussian_filter(-pit * 3.4, 0.5, mode="wrap"), 0.55), 0.5 + 0.0 * pit


def cork(f: Field):
    wx, wy = f.noise(8, 60, 1) * 0.004, f.noise(8, 60, 1) * 0.004
    # 0.5 m to the tile, granules of 2 to 5 mm.
    n = 21000
    wx, wy = wx * 0.35, wy * 0.35
    d, d2, i = f.cells(n)
    tone = f.warp(f.r.normal(0, 1, n)[i], wx, wy)
    seam = 1 - rise(f.warp(d2 - d, wx, wy) * 145, 0.0, 0.3)
    dark = f.warp((f.r.random(n)[i] > 0.955).astype(float), wx, wy)
    pins = f.marks([(np.tile(p, (2, 1)) + [[0, 0], [0.001, 0]], 2.4, 1.0) for p in f.r.random((26, 2))], 0.5)
    c = tint(0.5 + 0.034 * tone + 0.018 * f.noise(1, 7, 1.2), (seam * 0.22, (0.34, 0.30, 0.26)), (dark * 0.42, (0.22, 0.18, 0.14)), (pins, (0.08, 0.07, 0.06)))
    return c, normal(tone * 0.22 - seam * 0.55 - pins * 2.5 + 0.3 * f.noise(40, 240, 0.4), 0.4), 0.5 + 0.02 * tone


def concrete(f: Field):
    cloud, grain = f.noise(1, 14, 1.2), f.noise(60, 250, 0.2)
    d, d2, _ = f.cells(26)
    w = f.noise(3, 60, 1.2) * 0.010
    crack = (1 - rise(f.warp(d2 - d, w, np.roll(w, 77, 0)), 0.0008, 0.0045)) * rise(f.noise(1, 5, 1), 0.3, 1.0)
    pits = rise(f.noise(30, 220, 0.5), 2.3, 2.9)
    stain = rise(f.noise(1, 20, 1.2), 0.5, 2.2)
    c = tint(0.5 + 0.055 * cloud + 0.03 * grain, (stain * 0.35, (0.34, 0.31, 0.27)), (crack * 0.75, (0.16, 0.15, 0.14)), (pits * 0.6, (0.24, 0.23, 0.22)))
    return c, normal(grain * 0.5 + f.noise(5, 60, 1) * 0.6 - crack * 2.4 - pits * 2, 0.35), 0.5 - 0.06 * stain + 0.02 * grain


def sand(f: Field):
    ph = 22 * f.y + 0.30 * f.noise(1, 8, 1.4, sx=0.5) + 0.05 * f.noise(6, 30, 1.2)
    ripple = np.sin(2 * np.pi * ph) * (0.45 + 0.55 * rise(f.noise(1, 5, 1.2), -1.2, 0.9))
    grain, cloud = f.noise(80, 250, 0.1), f.noise(1, 10, 1.2)
    c = 0.5 + 0.05 * ripple + 0.04 * grain + 0.035 * cloud
    return c, normal(ripple * 2.6 + grain * 0.6, 0.32), 0.5 + 0.01 * grain


def carpet(f: Field):
    k = 64
    lx, ly = f.x * k + 0.5 * (np.floor(f.y * k) % 2), f.y * k
    loop = np.clip(1 - np.hypot((lx % 1 - 0.5) * 2, (ly % 1 - 0.5) * 1.7), 0, 1) ** 0.6
    tone = f.r.normal(0, 1, (k, k))[(np.floor(ly) % k).astype(int), (np.floor(lx) % k).astype(int)]
    walk = f.noise(1, 7, 1.3)
    c = (0.30 + 0.26 * loop) * (1 + 0.10 * tone) + 0.03 * walk
    return c, normal(gaussian_filter(loop * 3.0, 0.6, mode="wrap") + 0.5 * f.noise(60, 240, 0.2), 0.5), 0.5 + 0.0 * loop


def wood(f: Field):
    w = f.noise(1, 5, 1.6, sx=0.3)
    ring = f.y * 9 + 0.55 * w + 0.05 * f.noise(4, 60, 1.0, sx=0.05)
    late = (ring % 1) ** 3
    pore = rise(f.noise(30, 260, 0.3, sx=0.05), 1.3, 2.6)
    scr = f.marks(f.scratch(20, (0.02, 0.16), (0.5, 0.9), (0.2, 0.8)))
    c = tint(0.58 - 0.15 * late + 0.03 * f.noise(1, 10, 1.0, sx=0.2), (pore * 0.55, (0.24, 0.21, 0.18)), (scr * 0.25, (0.72, 0.70, 0.66)))
    return c, normal(-pore * 1.2 - late * 0.5 - scr, 0.3), 0.5 + 0.06 * late + 0.10 * pore + 0.05 * f.noise(1, 8, 1.2)


SETS = {  # name: (maker, size, quality of color / normal / rough)
    "brushed": (brushed, 1024, (86, 86, 84)), "machined": (machined, 512, (88, 92, 88)), "anodised": (anodised, 1024, (84, 78, 88)),
    "steel": (steel, 512, (88, 88, 88)), "kapton": (kapton, 1024, (88, 96, 86)), "pcb": (pcb, 1024, (88, 92, 80)),
    "plastic": (plastic, 512, (86, 86, 86)), "vinyl": (vinyl, 512, (86, 96, 88)), "epoxy": (epoxy, 1024, (92, 92, 90)),
    "paint": (paint, 1024, (90, 86, 86)), "paintworn": (paintworn, 512, (90, 88, 86)), "laminate": (laminate, 1024, (86, 78, 86)),
    "rubber": (rubber, 512, (84, 88, 74)), "foam": (foam, 512, (84, 86, 0)), "cork": (cork, 1024, (62, 58, 0)),
    "concrete": (concrete, 512, (90, 88, 74)), "sand": (sand, 512, (84, 88, 0)), "carpet": (carpet, 512, (86, 86, 0)),
    "wood": (wood, 512, (92, 88, 86)),
}


def lanes():
    """assets/textures/<lane>.py may add sets: `from build import *` and `SETS["name"] = (maker, size, (q, q, q))`."""
    import importlib
    import sys as _s
    _s.modules.setdefault("build", _s.modules[__name__])
    _s.path.insert(0, HERE)
    for f in sorted(os.listdir(HERE)):
        if f.endswith(".py") and f != "build.py" and not f.startswith("_"):
            importlib.import_module(f[:-3])


def save(name: str):
    make, n, q = SETS[name]
    c, nrm, r = make(Field(n, name))
    if c.ndim == 2:
        c = np.repeat(c[..., None], 3, -1)
    os.makedirs(os.path.join(OUT, name), exist_ok=True)
    byte = lambda a: (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    # Hold the mean where the convention says: "unchanged" must really mean unchanged.
    r = r - r.mean() + (0.5 if name != "kapton" else r.mean())
    files = {"color": byte(c), "normal": byte(nrm * 0.5 + 0.5), "rough": byte(np.repeat(r[..., None], 3, -1)) if q[2] else None}
    size = 0
    for (kind, a), k in zip(files.items(), q):
        p = os.path.join(OUT, name, f"{kind}.webp")
        if a is None:
            if os.path.exists(p):
                os.remove(p)
            continue
        smooth = kind == "normal" and name in ("kapton", "vinyl")  # mirror-smooth facets show the blocks of lossy WebP
        Image.fromarray(a).save(p, quality=100 if smooth else k, method=6, exact=True, lossless=smooth)
        size += os.path.getsize(p)
    return size


def lit(name: str, px: int = 260, light=(-0.86, 0.35, 0.36)):
    """The set as its first library material, two tiles across, one raking light and a dim soft one."""
    d = next(v for v in LIB.values() if v.get("set") == name)
    get = lambda k: np.asarray(Image.open(os.path.join(OUT, name, k + ".webp")).convert("RGB"), float) / 255
    col = np.array([int(d["color"][i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2
    c = np.clip(col * get("color") * 2, 0, 1)
    n = get("normal") * 2 - 1
    rough = np.clip((get("rough")[..., 0] if os.path.exists(os.path.join(OUT, name, "rough.webp")) else 0.5) * 2 * d.get("rough", 0.5), 0.05, 1)
    c, n = np.tile(c, (2, 2, 1)), np.tile(n, (2, 2, 1))
    rough = np.tile(rough, (2, 2)) if np.ndim(rough) else np.full(c.shape[:2], rough)
    yy, xx = np.mgrid[0:c.shape[0], 0:c.shape[1]] / c.shape[0]
    v = np.stack([-(xx - 0.5) * 0.5, (yy - 0.5) * 0.5, np.ones_like(xx)], -1)
    v /= np.linalg.norm(v, axis=-1, keepdims=True)
    out, m = np.zeros_like(c), d.get("metal", 0)
    for L, e in ((np.array(light), 5.0), (np.array([0.35, 0.5, 0.8]), 1.0)):
        L = L / np.linalg.norm(L)
        hv = v + L
        hv /= np.linalg.norm(hv, axis=-1, keepdims=True)
        nl, nh, nv = np.clip((n * L).sum(-1), 0, 1), np.clip((n * hv).sum(-1), 0, 1), np.clip((n * v).sum(-1), 0.05, 1)
        a2 = np.maximum(rough, 0.18) ** 4
        D = a2 / (np.pi * (nh * nh * (a2 - 1) + 1) ** 2)
        F = 0.04 * (1 - m) + c * m
        out += e * nl[..., None] * (c * (1 - m) / np.pi + F * (D / (4 * np.maximum(nl * nv, 0.02)))[..., None] * nl[..., None])
    out = out / (1 + out * 0.6)
    im = Image.fromarray((np.clip(out * 1.5, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
    out = Image.new("RGB", (px * 2, px))
    out.paste(im.resize((px, px), Image.LANCZOS), (0, 0))
    out.paste(im.crop((300, 200, 300 + px, 200 + px)), (px, 0))
    return out


def sheet(names):
    names = [n for n in names if any(v.get("set") == n for v in LIB.values())]  # masks have no material of their own
    px, cols = 260, 4
    rows = -(-len(names) // cols)
    s = Image.new("RGB", (cols * px * 2, rows * px))
    for i, n in enumerate(names):
        im = lit(n, px)
        ImageDraw.Draw(im).text((8, 8), n, fill=(255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0))
        s.paste(im, ((i % cols) * px * 2, (i // cols) * px))
    p = os.path.join(ROOT, "qa", "play", "shots", "textures.jpg")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    s.save(p, quality=88)
    return p


if __name__ == "__main__":
    lanes()
    want = sys.argv[1:] or list(SETS)
    missing = {v["set"] for v in LIB.values() if "set" in v} - set(SETS)
    if missing:
        print("NO MAKER FOR", missing)
    for w in want:
        print(f"{w:10} {save(w) / 1024:7.0f} KB")
    total = sum(os.path.getsize(os.path.join(b, x)) for b, _, fs in os.walk(OUT) for x in fs)
    path = os.path.join(OUT, "manifest.json")
    old = json.load(open(path, encoding="utf8")) if os.path.exists(path) else {}  # other makers (launch.py, the control room) keep their entries
    json.dump({**old, "generatedBy": "assets/textures/build.py", "provenance": "procedural: numpy, fixed seeds, no photographs or AI pictures used",
               "convention": "color and rough are linear multipliers, 0.5 = unchanged; normal is OpenGL tangent space; paintworn/color carries coverage in alpha",
               "sets": {**old.get("sets", {}), **{k: v[1] for k, v in SETS.items()}}}, open(path, "w", newline="\n", encoding="utf8"), indent=2)
    print(f"total {total / 1048576:.2f} MB;", sheet(list(SETS) if len(want) > 5 or not sys.argv[1:] else want))
