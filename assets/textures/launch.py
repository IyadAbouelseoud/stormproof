"""Texture sets of the pad and the rockets. Loaded by build.py: python assets/textures/build.py asphalt padconcrete hull carbon weathered sea breakup"""
import numpy as np
from build import SETS, Field, normal, rise, tint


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


SETS.update({"asphalt": (asphalt, 1024, (88, 86, 80)), "padconcrete": (padconcrete, 1024, (88, 84, 82)), "hull": (hull, 1024, (90, 88, 84)),
             "carbon": (carbon, 512, (88, 88, 84)), "weathered": (weathered, 1024, (88, 80, 80)), "sea": (sea, 512, (60, 92, 0)), "breakup": (breakup, 512, (90, 60, 0))})
