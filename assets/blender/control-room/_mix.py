"""Weighs the lights of _bake.py into the game's three maps, night | lamp | work, and multiplies in the wear that no tiling texture
can carry: feet, chairs, hands, dust, an old leak. No Blender needed; a few seconds.

    uv run --no-project --with numpy,pillow assets/blender/control-room/_mix.py
Writes web/public/models/control/light/<group>.webp = sqrt(value / range) and `light` in web/public/models/manifests/control.json."""
from __future__ import annotations

import json
import os

import numpy as np
from PIL import Image

import _scene
from _scene import MANIFEST, ROOT

RAW = os.path.join(ROOT, "qa/play/shots/control/bake")
OUT = os.path.join(ROOT, "web", "public", "models", "control", "light")
# light: strength. group: map size, and the value the brightest places close in on: a soft shoulder, as an eye in this room has,
# so a desk right under its lamp keeps its shape while the walls stay readable
MIX = {"night": {"sky": 5.0, "hall": 5.0}, "lamp": {"desk": 3.0, "picture": 1.7}, "work": {"earth": 4.0, "sun": 5.0}}
KEEP = {"night": (1024, 0.9), "lamp": (2048, 1.3), "work": (1024, 0.8)}
room = _scene._room


def noise(x, y, f, seed):
    """Smooth value noise, 0..1."""
    r = np.random.default_rng(seed).random((64, 64))
    x, y = x * f + 100.3, y * f + 100.7
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    a, b = x - i, y - j
    a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
    g = lambda p, q: r[p % 64, q % 64]  # noqa: E731
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b


def wear(p):
    """How much light a surface keeps, from where it is in the room."""
    x, y, z = p[..., 0], p[..., 2], -p[..., 1]                # Blender to game axes
    k = np.ones(x.shape, np.float32)
    y0 = room.Y0
    fbm = lambda a, b, f, s: 0.5 * noise(a, b, f, s) + 0.3 * noise(a, b, f * 2.7, s + 1) + 0.2 * noise(a, b, f * 7.1, s + 2)  # noqa: E731
    near = lambda d, w: np.exp(-(d / w) ** 2)  # noqa: E731
    # floor: the way everybody walks, the ring round the table, castor wear at the desks, one old coffee stain
    fl = y < y0 + 0.004
    tx, _, tz = room.TABLE
    ring = near(np.hypot(x - tx, z - tz) - 1.45, 0.34)

    def seg(a, b, w):
        ax, az, bx, bz = *a, *b
        t = np.clip(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1)
        return near(np.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)), w)

    path = np.maximum.reduce([ring, seg((10.08, -15), (8.9, -13.2), 0.38), seg((8.9, -13.2), (7.7, -12.4), 0.36), seg((5.0, -11.4), (3.5, -9.9), 0.33), seg((5.4, -12.5), (3.4, -13.6), 0.33), seg((8.0, -11.3), (9.6, -11.5), 0.33)])
    castor = np.maximum.reduce([near(np.hypot(x - 3.25, z + 9.5), 0.42), near(np.hypot(x - 3.24, z + 13.72), 0.42), near(np.hypot(x - 9.72, z + 11.62), 0.42)])
    n = fbm(x, z, 1.3, 3)
    f = (1.05 - 0.24 * path * (0.55 + 0.9 * n) - 0.16 * castor * (0.6 + n)) * (0.92 + 0.16 * n)
    for cx, cz, r, d in ((8.62, -9.5, 0.085, 0.24), (8.75, -9.38, 0.03, 0.2), (4.6, -13.1, 0.06, 0.16)):
        q = np.hypot(x - cx, z - cz) + 0.02 * (fbm(x, z, 16, 9) - 0.5)
        f *= 1 - d * (0.45 / (1 + np.exp(np.clip((q - r) / 0.006, -50, 50))) + 0.55 * near(q - r, 0.008))
    edge = np.minimum(np.minimum(x - room.X0, room.X1 - x), np.minimum(z - room.Z0, room.Z1 - z))
    f *= 1 - 0.18 * np.exp(-np.maximum(edge - 0.02, 0) / 0.10)
    k = np.where(fl, f, k)
    # walls: grey above the skirting, chair-back rubs, hands by the door and the switches, a breath of soot over the vents
    d = {"w": x - room.X0, "e": room.X1 - x, "n": z - room.Z0, "s": room.Z1 - z}
    wall = (np.minimum.reduce(list(d.values())) < 0.004) & ~fl
    s = np.where((d["w"] < 0.004) | (d["e"] < 0.004), z, x)
    h = y - y0
    n = fbm(s, h, 1.7, 21)
    f = (0.93 + 0.14 * n) * (1 - 0.20 * np.exp(-np.maximum(h - 0.10, 0) / 0.16) * (0.5 + n))
    rub = near(h - 0.83 - 0.05 * noise(s, h * 0, 0.9, 5), 0.045) * np.clip(3.2 * fbm(s, h * 6, 2.4, 33) - 1.45, 0, 1)
    f *= 1 - 0.26 * rub
    f *= 1 - 0.13 * near(h - 0.42, 0.10) * np.clip(4 * fbm(s, h * 9, 3.1, 41) - 2.1, 0, 1)
    dx0 = room.DOOR[0]
    f = np.where(d["n"] < 0.004, f * (1 - 0.20 * near(np.hypot(x - dx0 + 0.20, h - 1.22), 0.13) * (0.5 + n)), f)
    f *= 1 - 0.12 * np.exp(-(room.H - h) / 0.05)
    k = np.where(wall, f, k)
    # ceiling: tiles gone uneven, a ring where the roof once leaked, soot round the vents
    ce = y > room.Y1 - 0.001
    ti, tj = np.floor((x - room.X0) / room.GRID), np.floor((z - room.Z0) / room.GRID)
    f = 0.93 + 0.09 * np.random.default_rng(4).random((40, 40))[ti.astype(int) % 40, tj.astype(int) % 40]
    q = np.hypot(x - 3.35, z + 13.75) + 0.16 * (fbm(x, z, 3.0, 50) - 0.5)
    f *= 1 - 0.17 * near(q - 0.30, 0.018) - 0.07 / (1 + np.exp(np.clip((q - 0.30) / 0.02, -50, 50)))
    for i, j in room.VENTS:
        e = np.maximum(np.abs(x - room.X0 - room.GRID * (i + 0.5)), np.abs(z - room.Z0 - room.GRID * (j + 0.5)))
        f *= 1 - 0.22 * np.exp(-np.maximum(e - 0.30, 0) / 0.09) * (0.5 + fbm(x, z, 5, 60))
    k = np.where(ce, f, k)
    # cork: darker where cards have kept the light off it for years, handled along the bottom
    (cx, cy, cz), (cw, ch) = room.CORK
    ck = (np.abs(z - (cz - 0.012)) < 0.002) & (np.abs(x - cx) < cw / 2) & (np.abs(y - cy) < ch / 2)
    f = 0.88 + 0.24 * fbm(x, y, 2.2, 70)
    for i, (px, py, _z) in enumerate(room.CARDS):
        e = np.maximum(np.abs(x - px) - 0.30, np.abs(y - py) - 0.22)
        f *= 1 - (0.10 + 0.05 * (i % 3)) / (1 + np.exp(np.clip(e / 0.004, -50, 50)))
    k = np.where(ck, f, k)
    return np.clip(k, 0.45, 1.1).astype(np.float32)


def dilate(img, mask, n):
    img, mask = img.copy(), mask.copy()
    for _ in range(n):
        acc, cnt = np.zeros_like(img), np.zeros(mask.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            m = np.roll(mask, (dy, dx), (0, 1))
            acc += np.roll(img, (dy, dx), (0, 1)) * m[..., None]
            cnt += m
        new = ~mask & (cnt > 0)
        img[new] = acc[new] / cnt[new][:, None]
        mask |= new
    return img


def main():
    load = lambda n: np.load(os.path.join(RAW, n + ".npy"))  # noqa: E731
    pos, mask = load("pos"), load("mask")
    keep = np.where(mask, wear(pos), 1)[..., None]
    size = mask.shape[0]
    rng = np.random.default_rng(5)
    man = json.load(open(MANIFEST, encoding="utf8"))
    os.makedirs(OUT, exist_ok=True)
    out = {}
    for group, parts in MIX.items():
        v = sum(load(n).astype(np.float32) * w for n, w in parts.items())
        px, top = KEEP[group]
        peak = np.maximum(v.max(2, keepdims=True), 1e-6)
        v = v * (top * (1 - np.exp(-peak / top)) / peak) * keep
        lit = v[mask].max(1)
        v = dilate(v, mask, 8)
        s = size // px
        if s > 1:
            v = v.reshape(px, s, px, s, 3).mean((1, 3))
        a = np.sqrt(np.clip(v / top, 0, 1)) * 255 + rng.random((px, px, 1)) - 0.5       # the noise keeps slow gradients from stepping
        f = os.path.join(OUT, group + ".webp")
        Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8)[::-1]).save(f, quality=95, method=6)
        out[group] = round(top, 5)
        print(f"MIX {group}: median {np.median(lit):.4f}, p90 {np.percentile(lit, 90):.3f}, range {top:.3f}, {os.path.getsize(f) / 1e3:.0f} kB")
    man["light"] = {"size": {g: KEEP[g][0] for g in out}, "range": out, "files": {g: f"models/control/light/{g}.webp" for g in out}}
    with open(MANIFEST, "w", encoding="utf8", newline="\n") as f:
        json.dump(man, f, indent=1, ensure_ascii=False)
        f.write("\n")


main()
