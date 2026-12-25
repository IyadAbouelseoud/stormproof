"""Texture sets of the pad and the rockets. Loaded by build.py: python assets/textures/build.py asphalt padconcrete hull carbon weathered sea breakup"""
import os
import sys

import numpy as np
from build import SETS, Field, normal, rise, tint
from scipy.ndimage import gaussian_filter

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "blender", "launch"))
import _skin  # noqa: E402


def asphalt(f: Field):
    # 5 m to the tile. Old aggregate with the binder worn off it, alligator cracks where wheels ran, tar that filled some of them.
    d, d2, i = f.cells(26000)
    stone = f.r.random(26000)[i]
    edge = rise(d2 - d, 0.0002, 0.0016)
    bare = rise(f.noise(2, 40, 1.0) + 0.5 * f.noise(1, 5, 1.2), -0.9, 1.3)
    w = f.noise(3, 90, 1.1) * 0.009
    k, k2, _ = f.cells(16)
    big = 1 - rise(f.warp(k2 - k, w, np.roll(w, 211, 1)), 0.0006, 0.0034)
    q, q2, _ = f.cells(620)
    small = (1 - rise(f.warp(q2 - q, w * 0.4, np.roll(w, 91, 0) * 0.4), 0.0004, 0.0022)) * rise(f.noise(1, 7, 1.1), 0.75, 1.5)
    crack = np.maximum(big, small)
    tar = rise(f.noise(2, 9, 1.4), 1.25, 1.5) * 0.6
    pale = rise(stone, 0.80, 1.0) * edge * bare
    cloud = f.noise(1, 16, 1.2)
    c = 0.40 + 0.14 * stone * edge * (0.35 + 0.65 * bare) + 0.045 * cloud
    c = tint(c, (pale * 0.55, (0.86, 0.83, 0.78)), (crack * 0.85, (0.12, 0.115, 0.11)), (tar, (0.24, 0.24, 0.25)))
    c = tint(c.mean(-1) * 0 + 1, (np.ones_like(d), (0, 0, 0))) + c * (0.5 / c.mean())
    h = stone * edge * 1.6 * (0.4 + 0.6 * bare) * (1 - tar) - crack * 5
    return c, normal(h, 0.42), 0.5 + 0.03 * cloud - 0.10 * tar + 0.05 * bare - 0.03 * pale


def padconcrete(f: Field):
    # 8 m to the tile. Broomed slab: fine lines one way, old water marks, hairlines, patched pits, scorched grey.
    broom = f.noise(30, 500, 0.3, sx=0.05)
    cloud, mid = f.noise(1, 10, 1.3), f.noise(6, 60, 1.0)
    d, d2, _ = f.cells(9)
    w = f.noise(3, 90, 1.15) * 0.012
    hair = (1 - rise(f.warp(d2 - d, w, np.roll(w, 77, 0)), 0.0003, 0.0018)) * rise(f.noise(1, 6, 1), -0.1, 0.8)
    pits = rise(f.noise(40, 300, 0.4), 2.5, 3.1)
    tide = f.noise(1, 9, 1.5)
    ring = np.exp(-(((tide % 0.55) - 0.27) / 0.035) ** 2) * rise(f.noise(1, 6, 1.0), 0.2, 1.2)
    oil = rise(f.noise(2, 30, 1.3), 1.5, 2.7)
    tyre = f.marks([(p, wd, a) for p, wd, a in f.scratch(16, (0.3, 0.9), (16, 26), (0.3, 0.8), 0.15, 0.5, 0.03)], 3) * (0.55 + 0.45 * rise(f.noise(20, 200, 0.4), -1, 1))
    c = 0.5 + 0.045 * cloud + 0.03 * mid + 0.012 * broom
    c = tint(c, (ring * 0.4, (0.60, 0.59, 0.56)), (oil * 0.6, (0.25, 0.24, 0.22)), (tyre * 0.45, (0.27, 0.27, 0.27)), (hair * 0.8, (0.17, 0.16, 0.15)), (pits * 0.6, (0.28, 0.27, 0.26)))
    return c, normal(broom * 0.45 + mid * 0.3 - hair * 3 - pits * 2.4, 0.3), 0.5 + 0.05 * mid + 0.03 * broom - 0.13 * oil - 0.05 * tyre


def hull(f: Field):
    # 3.6 m to the tile, v up the rocket: two barrel welds, one long seam, orange peel, hand-sanded patches, streaks from rain and frost.
    peel, cloud = f.noise(60, 300, 0.5), f.noise(1, 9, 1.2)
    y = np.minimum(np.abs(f.y - 0.25), np.abs(f.y - 0.75)) * f.n
    weld = np.exp(-((y / 1.6) ** 2)) * (0.75 + 0.25 * np.sin(2 * np.pi * 220 * f.x))
    band = np.exp(-((y / 16) ** 2))
    seam = np.exp(-((np.abs(f.x - 0.4) * f.n / 1.4) ** 2)) * (f.y > 0.25) * (f.y < 0.75)
    run = rise(f.noise(3, 220, 0.8, sy=0.03) + 0.5 * f.noise(1, 8, 1), 0.7, 2.6)
    scuff = f.marks(f.scratch(18, (0.02, 0.10), (0.6, 2.2), (0.1, 0.5)))
    patch = rise(f.noise(2, 10, 1.5), 1.1, 1.25)
    c = 0.5 + 0.018 * cloud - 0.03 * band - 0.02 * patch
    c = tint(c, (run * 0.24, (0.36, 0.35, 0.33)), ((weld + seam) * 0.25, (0.38, 0.38, 0.38)), (scuff * 0.3, (0.34, 0.33, 0.32)))
    r = 0.5 + 0.05 * cloud + 0.10 * band + 0.10 * patch + 0.10 * run + 0.06 * scuff
    return c, normal(peel * 0.22 + (weld + seam) * 2.2 + cloud * 2.0, 0.22), r


def carbon(f: Field):
    # 1.2 m to the tile: filament-wound shell. Broad bands crossing at a shallow angle under clear resin.
    a, b = 6 * f.x + 24 * f.y, -6 * f.x + 24 * f.y
    over = np.sin(2 * np.pi * 3 * (f.x + f.y)) * np.sin(2 * np.pi * 3 * (f.x - f.y)) > 0
    tow = np.where(over, a, b) % 1.0
    line = 1 - rise(np.minimum(tow, 1 - tow), 0.0, 0.10)
    fibre = np.where(over, f.noise(60, 500, 0.2, sy=0.2), f.noise(60, 500, 0.2, sx=0.6, sy=0.2))
    cloud, run = f.noise(1, 8, 1.2), rise(f.noise(2, 160, 0.9, sy=0.04), 1.0, 2.8)
    c = tint(0.5 + 0.05 * np.where(over, 1, -1) + 0.03 * fibre + 0.05 * cloud, (line * 0.4, (0.30, 0.30, 0.31)), (run * 0.35, (0.85, 0.85, 0.86)))
    return c, normal(-line * 0.8 + fibre * 0.12, 0.3), 0.5 + 0.06 * np.where(over, 1, -1) + 0.05 * cloud + 0.12 * run


def weathered(f: Field):
    # 6 m to the tile, v up: painted metal by the sea. Chalked, with rust that starts at a flaw and runs down.
    cloud, grain = f.noise(1, 12, 1.2), f.noise(40, 250, 0.3)
    seeds = rise(f.noise(8, 120, 0.7), 2.55, 3.2)
    run, n = np.zeros_like(seeds), f.n
    acc = seeds.copy()
    for step in range(int(n * 0.35)):
        acc = np.roll(acc, 1, 0) * 0.986
        run = np.maximum(run, acc * (1 if step else 1))
    run = np.maximum(run * (0.5 + 0.5 * rise(f.noise(4, 300, 0.5, sy=0.05), -1.2, 1.2)), 0)
    dirt = rise(f.noise(3, 200, 0.8, sy=0.05) + 0.6 * f.noise(1, 6, 1.2), 0.4, 2.6)
    chip = rise(f.noise(20, 160, 0.7), 2.7, 2.95)
    c = tint(0.5 + 0.03 * cloud, (dirt * 0.35, (0.33, 0.31, 0.28)), (run * 0.75, (0.30, 0.175, 0.095)), (np.maximum(seeds, chip) * 0.9, (0.20, 0.11, 0.06)))
    return c, normal(grain * 0.25 - chip * 1.5 + f.noise(2, 20, 1.3), 0.25), 0.5 + 0.08 * cloud + 0.10 * dirt + 0.25 * np.maximum(run, chip)


def sea(f: Field):
    h = f.noise(2, 60, 1.9) * 6 + f.noise(20, 200, 1.1) * 0.7
    return 0.5 + 0.1 * f.noise(1, 30, 1.0), normal(h, 0.35), np.full_like(h, 0.5)


def breakup(f: Field):
    """Not a surface: three noises the shaders read as masks. red = slow clouds, green = finer, blue = clumps."""
    d, _, i = f.cells(180)
    clump = np.exp(-((d * 13) ** 2) * (0.5 + 1.5 * f.r.random(180)[i]))
    c = np.stack([0.5 + 0.2 * f.noise(1, 24, 1.6), 0.5 + 0.2 * f.noise(6, 120, 1.0), clump], -1)
    return c, normal(f.noise(2, 40, 1.5) * 3, 0.3), np.full_like(d, 0.5)


# ---- the skins of the two rockets: not tiles, one picture wrapped round each (assets/blender/launch/_skin.py) --------------------
class Wrap:
    """One column of a skin: bearing a and height y at every pixel, noise in metres that closes round the hull."""

    def __init__(self, kind: str, col: int, seed: int):
        self.s = _skin.SKIN[kind]
        self.a, self.y = _skin.grid(kind, col)
        self.r = np.random.default_rng(seed)
        lo, hi = _skin.spans(kind)[col]
        self.rad = self.s["r"] if col == 0 else np.where(self.y < self.s["fairing"], self.s["r"], self.s["rf"])
        self.dy = (hi - lo) / (_skin.N - 2 * _skin.PAD)
        self.dx = 2 * np.pi * self.s["r"] / self.a.shape[1]

    def noise(self, big: float, small: float, beta=1.0, tall=1.0):
        """Unit-variance noise with features from `big` down to `small` metres; tall = how much longer than wide."""
        h, w = self.a.shape
        f = np.fft.fft2(self.r.standard_normal((h, w)))
        ky, kx = np.meshgrid(np.fft.fftfreq(h, self.dy) * tall, np.fft.fftfreq(w, self.dx), indexing="ij")
        k = np.hypot(kx, ky)
        g = np.fft.ifft2(f * np.maximum(k, 1e-6) ** -beta * np.exp(-((k * small) ** 4)) * (1 - np.exp(-((k * big) ** 4)))).real
        return g / (g.std() + 1e-9)

    def off(self, a):
        """Metres round the hull from bearing a."""
        return ((self.a - a + np.pi) % (2 * np.pi) - np.pi) * self.rad

    def ring(self, y, half, soft=None):
        soft = soft or self.dy
        return 1 - rise(np.abs(self.y - y), half, half + soft)

    def between(self, a, b, soft=None):
        soft = soft or self.dy
        return rise(self.y, a - soft / 2, a + soft / 2) * (1 - rise(self.y, b - soft / 2, b + soft / 2))

    def box(self, a, y, w, h, soft=None):
        soft = soft or 1.5 * max(self.dx, self.dy)
        d = np.maximum(np.abs(self.off(a)) - w / 2, np.abs(self.y - y) - h / 2)
        return 1 - rise(d, 0, soft)

    def frame(self, a, y, w, h, t):
        """The dark line round a door."""
        d = np.maximum(np.abs(self.off(a)) - w / 2, np.abs(self.y - y) - h / 2)
        return 1 - rise(np.abs(d), t / 2, t / 2 + max(self.dx, self.dy))

    def below(self, a, y, w, length, fine):
        """What rain and leaks draw under a fitting: narrow at the end, broken by streaks."""
        d = np.maximum(y - self.y, 0)
        return (self.y < y) * np.exp(-d / length) * np.exp(-((self.off(a) / (w / 2 * (1 - 0.5 * np.clip(d / (3 * length), 0, 1)))) ** 4)) * rise(fine, -0.6, 1.2)


def slopes(w: Wrap, h):
    """Normals from height in metres, true to scale in both directions; skins store them steep, the shader lays them down again. u and the image's x agree; rows run down."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * w.dx)
    gy = -np.gradient(h, w.dy, axis=0)
    v = np.stack([-gx, -gy, np.ones_like(h)], -1)
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def lay(c, m, rgb):
    return c + (np.asarray(rgb, float) - c) * np.clip(m, 0, 1)[..., None]


def crust(w: Wrap, lo, hi, k, soft=1.0, most=1.0):
    """Ice on a cold tank, 0..1: how long each spot keeps it. Sharp where the dome is, ragged at the top, thin over the ribs inside."""
    rag = w.noise(1.2 * k, 0.03 * k, 0.8, 6.0)
    shape = rise(w.y + (0.05 if soft == 1 else 0.02) * k * rag, lo - 0.06 * k, lo + 0.14 * k + (soft - 1) * 0.35 * k) * (1 - rise(w.y + (0.22 if soft == 1 else 0.09) * k * rag, hi - 1.7 * k, hi - 0.05 * k))
    depth = 1 - 0.32 * rise(w.y, lo + 0.45 * (hi - lo), hi)
    grain = 0.035 * w.noise(0.16 * k, 0.03 * k, 0.6) + 0.12 * w.noise(3.0 * k, 0.1 * k, 1.2, 5.0) + 0.05 * w.noise(0.5 * k, 0.05 * k, 0.8)
    ribs = np.maximum(np.exp(-((((w.y - lo) / (0.62 * k)) % 1 - 0.5) * 0.62 * k / (0.035 * k)) ** 2), np.exp(-(((w.a * 15 / np.pi) % 1 - 0.5) * w.rad * np.pi / 15 / (0.03 * k)) ** 2))
    flaked = rise(w.noise(1.4 * k, 0.06 * k, 1.1, 3.0), 2.5, 3.2)          # a sheet has already dropped off here
    for y in w.s["welds"] + w.s["welds2"]:          # thick metal conducts: a thinner line over every weld
        ribs = np.maximum(ribs, 1.9 * w.ring(y, 0.05 * k, 0.05 * k))
    return np.clip(shape * most * (0.80 * depth + grain * (1 if soft == 1 else 0.5) - (0.13 if soft == 1 else 0.055) * ribs - (0.45 if soft == 1 else 0) * flaked), 0, 1)


def close(cols):
    """Two columns side by side, each repeated a little past its edges."""
    e = _skin.EDGE
    return np.concatenate([np.concatenate([c[:, -e:], c, c[:, :e]], 1) for c in cols], 1)


def painted(w: Wrap, c, welds, col, soot, heavy=True):
    """Barrel sections, their welds and what flight leaves on white paint. Returns colour, height, roughness."""
    s = w.s
    h = np.zeros_like(w.a)
    # sections never come out of the shop in the same white
    edges = [w.y.min() - 1, *welds, w.y.max() + 1]
    seam = np.zeros_like(h)
    for i, (lo, hi) in enumerate(zip(edges, edges[1:])):
        inside = (w.y >= lo) & (w.y < hi)
        n, a0 = 3 + i % 2, w.r.random() * 6.28
        q = np.floor(((w.a - a0) % (2 * np.pi)) / (2 * np.pi) * n).astype(int) % n
        tone = 1 + w.r.normal(0, 0.020) + w.r.normal(0, 0.016, n)[q]
        warm = w.r.normal(0, 0.004)
        c = np.where(inside[..., None], c * tone[..., None] * np.array([1 + warm, 1, 1 - warm]), c)
        for j in range(n):
            seam = np.maximum(seam, inside * (1 - rise(np.abs(w.off(a0 + j * 2 * np.pi / n)), 0.012, 0.03)))
    land = np.zeros_like(h)
    for y in welds:
        land = np.maximum(land, w.ring(y, 0.055, 0.02))
    line = np.zeros_like(h)
    for y in welds:
        line = np.maximum(line, w.ring(y + 0.075, 0.004, 0.02) + w.ring(y - 0.075, 0.004, 0.02))
    # the thin wall breathes between its rings and stringers: seen only in a long reflection
    near = np.min([np.abs(w.y - y) for y in welds], 0)
    can = w.noise(1.6, 0.28, 1.4, 1.6) * 0.0036 * rise(near, 0.0, 0.7)
    rib = (0.5 + 0.5 * np.cos(w.a * 30)) ** 6 * 0.0012 + np.exp(-((((w.y - welds[0]) / 0.62) % 1 - 0.5) * 0.62 / 0.05) ** 2) * 0.0012
    h += can + rib + land * 0.0024 + seam * 0.0007 - np.minimum(near, 0.5) ** 2 * 0.004
    fine = w.noise(0.5, 0.025, 0.7, 14.0)
    run = w.noise(1.6, 0.035, 0.9, 22.0)
    cloud = w.noise(5.0, 0.4, 1.3)
    c = c * (1 + 0.018 * cloud + 0.010 * w.noise(0.6, 0.04, 0.8))[..., None]
    c = lay(c, np.minimum(line, 1) * 0.42, (0.30, 0.29, 0.27))
    c = lay(c, land * 0.10 + seam * 0.14, (0.42, 0.41, 0.39))
    # every ring sheds a thread of dirt
    for y in welds:
        d = np.maximum(y - w.y, 0)
        c = lay(c, (w.y < y) * np.exp(-d / 0.55) * rise(fine + 0.5 * run, 0.5, 2.4) * 0.32, (0.36, 0.33, 0.28))
    c = lay(c, rise(run, 0.8, 2.8) * 0.20, (0.40, 0.37, 0.31))
    rough = 0.40 + 0.03 * cloud + 0.05 * land + 0.06 * rise(run, 0.4, 2.4)
    if soot is not None:
        amount, streaky = soot
        c = lay(c, amount * (0.72 + 0.28 * streaky), (0.105, 0.095, 0.083))
        rough = rough + 0.34 * amount
    return c, h, rough, fine, run


def fittings(w: Wrap, c, h, rough, doors, k, fine, dark=(0.10, 0.095, 0.09), under=0.45, placard=True, lid=(0.80, 0.79, 0.76)):
    for i, (a, y, wd, ht) in enumerate(doors):
        c = lay(c, w.below(a, y - ht / 2, wd * 1.15, 1.3 * k, fine) * under, (0.24, 0.215, 0.18))
        c = lay(c, w.box(a, y, wd, ht) * 0.16, np.asarray(lid) * (0.62 if i % 2 else 1))
        c = lay(c, w.frame(a, y, wd + 0.02 * k, ht + 0.02 * k, 0.012 * k) * 0.8, dark)
        if placard:      # plain blocks where a notice would be
            low = y - ht / 2 - 0.13 * k
            c = lay(c, w.box(a, low, 0.17 * k, 0.09 * k), (0.55, 0.36, 0.055) if i % 3 == 0 else (0.03, 0.032, 0.035) if lid[0] > 0.5 else (0.30, 0.30, 0.29))
            c = lay(c, w.box(a, low - 0.09 * k, 0.17 * k, 0.025 * k), (0.03, 0.032, 0.035) if lid[0] > 0.5 else (0.30, 0.30, 0.29))
    return c, h, rough


GRAPHITE, OCHRE = (0.018, 0.020, 0.024), (0.42, 0.25, 0.055)


def laid(w: Wrap, tape, angle):
    """Carbon tape wound at +-angle to the ring: which way each patch runs, the gaps between tapes. All in metres."""
    n = 6 * max(1, round(2 * np.pi * w.s["r"] * np.sin(angle) / tape / 6))          # whole number of tapes, so that it closes
    p = w.a / (2 * np.pi) * n
    q = w.y * np.cos(angle) / tape
    m = n // 6
    over = np.sin(2 * np.pi * (w.a / (2 * np.pi) * m + q * m / n)) * np.sin(2 * np.pi * (w.a / (2 * np.pi) * m - q * m / n)) > 0
    t = np.where(over, p + q, q - p)
    id_ = np.floor(t).astype(int)
    f = t - np.floor(t)
    tone = w.r.normal(0, 1, 4096)[(id_ * 2 + over) % 4096]
    return over, tone, 1 - rise(np.minimum(f, 1 - f) * tape, 0.0, max(w.dx, w.dy) * 1.1)


def finish(cols, name):
    col, nor, rou = [close([c[i] for c in cols]) for i in range(3)]
    ice = close([c[3] for c in cols])
    mean = float(rou.mean())
    print(f"    {name}: material rough = {mean:.3f}")
    # colour is stored as its square root: a black hull needs the room at the dark end
    return np.concatenate([np.sqrt(np.clip(col, 0, 1)), ice[..., None]], -1), nor, rou / (2 * mean)


def skinheavy(f: Field):
    out = []
    # --- first stage: flown before. The fuel tank kept its soot, the oxygen tank's ice kept the paint above it clean.
    w = Wrap("heavy", 0, 11)
    s = w.s
    streak, broad, cloud = w.noise(1.2, 0.03, 0.8, 26.0), w.noise(5, 0.5, 1.2, 7.0), w.noise(6, 0.25, 1.3, 1.3)
    foot = np.exp(-w.y / 4.5)
    edge = rise(w.y + 0.05 * w.noise(0.8, 0.05, 1.0), 20.42, 20.60)
    am = np.clip(0.50 + 0.10 * broad + 0.07 * cloud + 0.10 * streak + 0.30 * foot, 0.05, 0.94) * (1 - edge)
    # above the line: thin smoke that ran past the ice, thicker again at the top where the fins stand
    am += edge * np.clip(0.035 + 0.05 * rise(broad, 0.0, 2.0) + 0.09 * rise(streak + 0.6 * broad, 0.6, 2.8) + 0.26 * rise(w.y, 34.5, 37.3) * (0.7 + 0.3 * streak), 0, 0.7)
    for q in range(4):       # the legs shield a tall wedge of paint each; a scorched line beside it
        a = np.pi / 4 + q * np.pi / 2
        d = np.abs(w.off(a)) - np.interp(w.y, [0.7, 9.9], [0.92, 0.22])
        am = am * (1 - 0.55 * (1 - rise(d, 0.0, 0.10)) * (1 - rise(w.y, 8.6, 10.2))) + 0.16 * np.exp(-((d - 0.12) / 0.10) ** 2) * (1 - rise(w.y, 8.0, 10.6)) * (1 - edge)
        am += 0.20 * w.below(a + 0.2, 37.3, 0.9, 2.6, streak)
    white = np.ones((*w.a.shape, 3)) * (0.70, 0.685, 0.635)
    c, h, rough, fine, run = painted(w, white, s["welds"], 0, None)
    # marks: a pair of rings at the dome, sooted like the rest
    c = lay(c, w.between(20.75, 21.35), GRAPHITE)
    c = lay(c, w.between(21.50, 21.62), OCHRE)
    amount = np.clip(am, 0, 0.95)
    c = lay(c, amount * (0.80 + 0.20 * rise(streak, -1.5, 1.5)), (0.115, 0.103, 0.089))
    washed = rise(w.noise(0.9, 0.03, 0.8, 18.0), 1.5, 2.6) * (1 - edge) * rise(broad, -0.5, 1.0)
    c = lay(c, washed * 0.35, (0.52, 0.50, 0.46))
    rough += 0.30 * amount
    c, h, rough = fittings(w, c, h, rough, s["doors"], 1.0, fine)
    for a, y, k in s["ports"]:
        c = lay(c, w.below(a, y - 0.4 * k, 0.8, 1.6, fine) * 0.5, (0.2, 0.18, 0.15))
    out.append((c, slopes(w, h * 4), rough, crust(w, *s["lox"], 1.0)))
    # --- above: carbon interstage, second stage straight from the paint shop, fairing in a cooler white
    w = Wrap("heavy", 1, 12)
    white = np.ones((*w.a.shape, 3)) * (0.74, 0.725, 0.675)
    c, h, rough, fine, run = painted(w, white, s["welds2"], 1, None)
    # roll marks: two rows of blocks, half a turn each way
    tick = (np.floor(w.a / (np.pi / 4)).astype(int) + (w.y > 46.8)) % 2 == 0
    c = lay(c, w.between(45.55, 48.05) * tick, GRAPHITE)
    rough = rough - 0.03 * w.between(45.55, 48.05) * tick
    c = lay(c, w.between(54.62, 54.74), OCHRE)
    c, h, rough = fittings(w, c, h, rough, s["doors2"], 1.0, fine, under=0.16)
    # fairing: composite sandwich, painted after assembly; cork over the bolts, faint cores telegraphing through
    f_ = w.y > 56.74
    fc = np.ones((*w.a.shape, 3)) * (0.715, 0.725, 0.715)
    cloud = w.noise(4, 0.3, 1.3)
    fh = w.noise(2.4, 0.5, 1.4) * 0.0030
    fc = fc * (1 + 0.016 * cloud)[..., None]
    frr = 0.36 + 0.025 * cloud
    for y in (59.9, 63.3, 66.4):
        fc = lay(fc, w.ring(y, 0.006, 0.02) * 0.35, (0.3, 0.3, 0.3))
        fh = fh + w.ring(y, 0.05, 0.03) * 0.0008
    for i in range(6):
        d = np.abs(w.off(np.pi / 6 + i * np.pi / 3))
        fc = lay(fc, (1 - rise(d, 0.006, 0.025)) * (w.y < 66.4) * 0.22, (0.32, 0.32, 0.32))
    for a in (np.pi / 2, 3 * np.pi / 2):       # beside the split
        d = np.abs(w.off(a))
        fc = lay(fc, (1 - rise(d, 0.16, 0.19)) * 0.35, (0.56, 0.545, 0.50))
        fc = lay(fc, (1 - rise(d, 0.012, 0.035)) * 0.9, (0.05, 0.05, 0.05))
        dots = (1 - rise(np.hypot(d - 0.12, ((w.y / 0.24) % 1 - 0.5) * 0.24), 0.018, 0.04))
        fc = lay(fc, dots * 0.55 * (w.y < 68.5), (0.25, 0.24, 0.22))
    fc = lay(fc, w.between(56.8, 57.15), GRAPHITE)
    fc = lay(fc, rise(run, 1.0, 3.0) * 0.12, (0.45, 0.43, 0.39))
    fc, fh, frr = fittings(w, fc, fh, frr, s["nose_doors"], 1.0, fine, under=0.12)
    # carbon: interstage and boat-tail
    dark = (w.y < 42.56) | ((w.y > 55.32) & ~f_)
    over, tone, gap = laid(w, 0.16, 0.8)
    cc = np.ones((*w.a.shape, 3)) * (0.021, 0.0215, 0.0235) * (1 + 0.07 * np.where(over, 1, -1) + 0.09 * tone + 0.12 * cloud)[..., None]
    cc = lay(cc, gap * 0.4, (0.010, 0.010, 0.011))
    ch = -gap * 0.0004 + w.noise(1.5, 0.3, 1.3) * 0.0020
    cr = 0.40 + 0.035 * np.where(over, 1, -1) + 0.02 * tone + 0.04 * rise(run, 0, 2)
    st = w.y < 42.6
    ash = np.clip(0.10 + 0.22 * rise(run, -0.2, 2.4) + 0.03 * cloud, 0, 1) * st
    cc = lay(cc, ash, (0.13, 0.12, 0.105))
    cr = cr + 0.5 * ash
    for i in range(8):       # panel joints
        d = np.abs(w.off(i * np.pi / 4 + 0.39))
        cc = lay(cc, (1 - rise(d, 0.05, 0.06)) * st * 0.5, (0.045, 0.045, 0.048))
        dots = (1 - rise(np.hypot(d - 0.035, ((w.y / 0.12) % 1 - 0.5) * 0.12), 0.008, 0.02))
        cc = lay(cc, dots * st * 0.7, (0.20, 0.20, 0.20))
    c = np.where(f_[..., None], fc, np.where(dark[..., None], cc, c))
    h, rough = np.where(f_, fh, np.where(dark, ch, h)), np.where(f_, frr, np.where(dark, cr, rough))
    ice = crust(w, *s["lox2"], 1.0) * 0.94
    out.append((c, slopes(w, h * 4), rough, ice))
    return finish(out, "skin_heavy")


def skinlight(f: Field):
    out = []
    for col in (0, 1):
        w = Wrap("light", col, 21 + col)
        s = w.s
        over, tone, gap = laid(w, 0.075, 0.42)
        cloud, run, fine = w.noise(2.0, 0.2, 1.2), w.noise(0.6, 0.012, 0.9, 24.0), w.noise(0.2, 0.008, 0.7, 14.0)
        c = np.ones((*w.a.shape, 3)) * (0.0125, 0.0130, 0.0145) * (1 + 0.07 * np.where(over, 1, -1) + 0.09 * tone + 0.06 * cloud)[..., None]
        c = lay(c, gap * 0.35, (0.006, 0.006, 0.007))
        h = -gap * 0.00008 + w.noise(0.7, 0.12, 1.4) * 0.00050
        rough = 0.30 + 0.018 * np.where(over, 1, -1) + 0.018 * tone + 0.03 * cloud
        # bonded rings: a narrow hoop of tape, satin
        for y in (s["welds"] if col == 0 else s["welds2"]):
            m = w.ring(y, 0.035, 0.008)
            c = lay(c, m * 0.85, (0.026, 0.026, 0.028))
            rough = rough + 0.14 * m
            c = lay(c, (w.ring(y - 0.041, 0.002, 0.006) + w.ring(y + 0.041, 0.002, 0.006)) * 0.6, (0.09, 0.09, 0.09))
            h = h + m * 0.0004
        white = np.array((0.72, 0.715, 0.69)) * (1 + 0.012 * cloud)[..., None]
        if col == 0:
            # one tidy band, with its roll marks
            m = w.between(3.35, 4.45)
            block = w.between(3.62, 4.18) * (np.floor(w.a / (np.pi / 4)).astype(int) % 2 == 0)
            c, rough = c + (white - c) * m[..., None], rough + 0.06 * m
            c = lay(c, block, GRAPHITE)
            c = lay(c, w.between(3.22, 3.27) + w.between(4.53, 4.58), white.mean((0, 1)))
            scorch = np.clip(np.exp(-w.y / 0.7) * (0.5 + 0.25 * run), 0, 0.8)
            c, rough = lay(c, scorch * 0.5, (0.075, 0.066, 0.056)), rough + 0.25 * scorch
        else:
            m = w.between(15.0, 15.14)
            c = c + (white - c) * m[..., None]
            c = lay(c, w.between(12.30, 12.36), OCHRE)
            tip = w.y > 15.5
            c = np.where(tip[..., None], c * 1.15, c)
            # the nose takes the heat of the climb, so it is painted: white from a thin line up, satin
            m = np.maximum(w.between(16.34, 16.37), rise(w.y, 16.44, 16.448))
            c, rough = c + (white - c) * m[..., None], rough + 0.10 * m
            for a in (np.pi / 2, 3 * np.pi / 2):
                d = np.abs(w.off(a))
                c = lay(c, (1 - rise(d, 0.004, 0.012)) * tip, (0.004, 0.004, 0.004))
                c = lay(c, (1 - rise(np.hypot(d - 0.035, ((w.y / 0.08) % 1 - 0.5) * 0.08), 0.005, 0.012)) * tip * (w.y < 17.6) * 0.7, (0.22, 0.22, 0.22))
        # handling: dust in the runs, wiped patches
        c = lay(c, rise(run, 1.2, 3.2) * 0.10, (0.16, 0.155, 0.145))
        rough = rough + 0.08 * rise(run, 0.8, 2.8) + 0.05 * rise(cloud, 0.8, 2)
        c, h, rough = fittings(w, c, h, rough, s["doors"] if col == 0 else s["doors2"] + s["nose_doors"], 0.36, fine, dark=(0.09, 0.09, 0.09), under=0.10, lid=(0.035, 0.035, 0.038))
        ice = crust(w, *(s["lox"] if col == 0 else s["lox2"]), 0.4, 3.0, 1.12)
        out.append((c, slopes(w, h * 4), rough, ice))
    return finish(out, "skin_light")


SETS.update({"asphalt": (asphalt, 1024, (88, 86, 80)), "padconcrete": (padconcrete, 1024, (88, 84, 82)), "hull": (hull, 1024, (90, 88, 84)),
             "carbon": (carbon, 512, (88, 88, 84)), "weathered": (weathered, 1024, (88, 80, 80)), "sea": (sea, 512, (60, 92, 0)), "breakup": (breakup, 512, (90, 60, 0)),
             "skinheavy": (skinheavy, 2048, (84, 90, 82)), "skinlight": (skinlight, 2048, (82, 90, 80))})
