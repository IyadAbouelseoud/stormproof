"""The land round the pad and what grows on it. Run through `node assets/blender/build.mjs launch/ground.py`.

land.glb / land-low.glb  dunes, roads and beach as one surface in blocks. uv = (signed metres to the asphalt's edge / 24 + 0.5,
                         signed metres to the middle of a sand track / 20 + 0.5); colour = (sky seen, how thick the grass is, damp).
flora.glb                tuft, oats, shrub and their light versions, each standing at its own origin. colour = (light at the root..tip, dryness, sway)
web/public/models/launch/scatter.bin   where each plant stands: int16 x*40, z*40, y*200, uint8 kind, uint8 size. The game draws those near the view.
The shore and the roads are the same formulas in web/src/game/places/pad/land.ts and sea.ts."""
from __future__ import annotations

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _site import Geo, K, PAD, ROOT, export, hand_over, np, unit  # noqa: E402
import common  # noqa: E402

SEA = -3.0
CAM = np.array([-121.0, 101.0])                                  # the pad camera of the heavy rocket stands on the service road
ROADS = [([(13, 0), (440, 0)], 6.8),
         ([(500 + CAM[0] * t, CAM[1] * t) for t in (0.40, 1.0, 1.35)] + [(300, 166), (246, 170), (190, 146), (120, 92), (66, 30), (52, 0)], 3.7)]
TRACKS = [[(500 + math.cos(a) * 88, math.sin(a) * 80) for a in np.linspace(-2.75, 2.05, 40)],
          [(588, 6), (612, 14), (640, 8), (668, 18), (694, 16)], [(436, -14), (380, -40), (300, -52), (210, -110), (150, -190)]]


def shore(z):
    return 700 + 7 * np.sin(z * 0.0113 + 0.6) + 3 * np.sin(z * 0.031 + 2.0)


def value(x, z, seed):
    xi, zi = np.floor(x).astype(np.int64), np.floor(z).astype(np.int64)
    fx, fz = x - xi, z - zi
    fx, fz = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fz * fz * fz * (fz * (fz * 6 - 15) + 10)

    def h(a, b):
        n = (a * 374761393 + b * 668265263 + seed * 974711) & 0xFFFFFFFF
        n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0
    return (h(xi, zi) * (1 - fx) + h(xi + 1, zi) * fx) * (1 - fz) + (h(xi, zi + 1) * (1 - fx) + h(xi + 1, zi + 1) * fx) * fz


def fbm(x, z, size, seed, octaves=4, gain=0.5):
    s, a, t, f = 0.0, 1.0, 0.0, 1.0 / size
    for o in range(octaves):
        c, d = math.cos(o * 1.1), math.sin(o * 1.1)
        s = s + a * value((x * c - z * d) * f, (x * d + z * c) * f, seed + o * 17)
        t += a
        a *= gain
        f *= 2.03
    return s / t


def poly_distance(x, z, pts):
    best = np.full(np.shape(x), 1e9)
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        dx, dz = bx - ax, bz - az
        t = np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
        best = np.minimum(best, np.hypot(x - ax - dx * t, z - az - dz * t))
    return best


def signed_distance(x, z, pts):
    """To a polyline, minus on its left: the surface between two grid points then crosses nothing where the line runs."""
    best = np.full(np.shape(x), 1e9)
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        dx, dz = bx - ax, bz - az
        t = np.clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1)
        d = np.hypot(x - ax - dx * t, z - az - dz * t) * np.where((x - ax) * dz - (z - az) * dx >= 0, 1, -1)
        best = np.where(np.abs(d) < np.abs(best), d, best)
    return best


def smooth(a, lo, hi):
    t = np.clip((a - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


ROADS[1] = ([tuple(p[[0, 2]]) for p in K.fillet([(x, 0, z) for x, z in ROADS[1][0]], 40, 8)], ROADS[1][1])
TRACKS = [[tuple(p[[0, 2]]) for p in K.spline([(x, 0, z) for x, z in t], 4)] for t in TRACKS]


def fields(x, z):
    """Everything known about a place: height, distances, how thick the grass is, how damp."""
    road = np.min([poly_distance(x, z, p) - w for p, w in ROADS], 0)
    sides = np.array([signed_distance(x, z, t) for t in TRACKS])
    side = np.take_along_axis(sides, np.abs(sides).argmin(0)[None], 0)[0]
    track = np.abs(side)
    px, pz = np.abs(x - 500), np.abs(z)
    pad = np.max([px - 62, pz - 52, (px + pz - 98) / 1.4142], 0)
    home = np.maximum(np.abs(x + 1) - 17, np.abs(z + 2) - 17)
    d = x - shore(z)                                             # past the water's edge
    macro = fbm(x, z, 150, 3, 3)
    a, b = fbm(x + 14 * fbm(x, z, 60, 9, 2), z, 46, 21, 4), fbm(x, z + 30, 19, 33, 3)
    ridge = (1 - np.abs(2 * a - 1)) ** 2.2
    east = smooth(x, 560, 640)
    calm = np.min([smooth(road, 1.5, 15), smooth(pad, 4, 34), smooth(home, 4, 60)], 0) * (0.35 + 0.65 * smooth(track, 2, 9))
    amp = (0.35 + 1.15 * smooth(macro, 0.32, 0.68)) * (1 - 0.62 * east)
    h = -0.15 - 1.35 * east + calm * (0.15 + 2.9 * ridge * amp + 0.7 * (b - 0.4) * amp)
    # banks beside the service road where the camera stands, as wind leaves them against a road
    near = np.exp(-((np.hypot(x - 392, z - 92) / 46) ** 2))
    h = h + near * smooth(road, 1.8, 9) * (1 - smooth(road, 22, 40)) * (0.55 + 1.5 * fbm(x, z, 17, 51, 3))
    fore = np.exp(-(((d + 52) / 15) ** 2)) * smooth(fbm(x * 0.3, z, 34, 71, 3), 0.36, 0.62)
    h = h + 1.55 * fore
    h = h - 0.07 * np.exp(-(((track - 0.95) / 0.32) ** 2)) + 0.03 * np.exp(-((track / 0.3) ** 2))
    h = np.where(pad < 7, h + (0.17 - h) * (1 - smooth(pad, 0, 7)), h)
    h = np.where(road < 5.2, -0.02, np.where(road < 12, -0.02 + (h + 0.02) * smooth(road, 5.2, 12), h))
    h = np.where(home < 5, -0.12, h)
    beach = SEA - d * 0.05
    h = h + (beach - h) * smooth(d, -40, -16)
    # grass: thick on the backs of the dunes, thin on bare blowouts, none where wheels and water go
    blow = smooth(fbm(x, z, 27, 88, 3), 0.40, 0.62)
    wild = smooth(calm, 0.12, 0.6)
    g = (0.25 + 0.75 * blow) * (0.35 + 0.65 * smooth(ridge * amp, 0.05, 0.6)) * wild
    g = np.maximum(g, 0.75 * fore * blow)
    g = np.maximum(g, 0.30 * smooth(road, 0.5, 2.5) * (1 - smooth(road, 5, 10)) * smooth(b, 0.45, 0.7))
    # the crawlway runs between banks of turf: thick from a few metres off the edge, broken by bare sand
    lane = smooth(road, 3.5, 9) * (1 - smooth(road, 34, 60)) * smooth(x, 24, 60) * (1 - smooth(x, 425, 450))
    g = np.maximum(g, lane * smooth(fbm(x, z, 13, 91, 3), 0.33, 0.50))
    g = np.maximum(g, 0.26 * smooth(pad, 0.4, 2.5) * (1 - smooth(pad, 10, 25)) * smooth(b, 0.5, 0.72))
    g = np.maximum(g, 0.85 * near * smooth(road, 3.0, 9) * blow)
    g = g * smooth(track, 1.4, 3.6) * (1 - smooth(d, -46, -30)) * smooth(road, 0.0, 1.5) * smooth(home, 1.5, 5) * smooth(pad, 0, 1)
    damp = np.maximum(smooth(d, -13, -2), 0.35 * smooth(-h, 0.4, 1.6))
    return dict(h=h, road=road, track=track, side=side, pad=pad, home=home, grass=np.clip(g, 0, 1), damp=damp, d=d)


def axis(lo, hi, step, before, after):
    """Even steps from lo to hi, then growing ones out to the edges."""
    mid = list(np.arange(lo, hi + step / 2, step))
    out, s = [], step
    p = lo
    while p > before:
        s *= 1.32
        p -= s
        out.append(p)
    left = out[::-1]
    out, s, p = [], step, mid[-1]
    while p < after:
        s *= 1.32
        p += s
        out.append(p)
    return np.array(left + mid + out)


def land(name, step, blocks):
    xs = axis(20, 716, step, -4200, 800)
    zs = axis(-215, 215, step, -4600, 4600)
    X, Z = np.meshgrid(xs, zs, indexing="ij")
    F = fields(X, Z)
    H = np.where(F["pad"] < -2.7 * max(1, step / 2.5), -9.0, F["h"])
    H = np.where(F["home"] < -2.5, -0.5, H)
    # normals and hollow shade from the true surface, not from the drop under the slab
    e = 0.6
    nx = -(fields(X + e, Z)["h"] - fields(X - e, Z)["h"]) / (2 * e)
    nz = -(fields(X, Z + e)["h"] - fields(X, Z - e)["h"]) / (2 * e)
    N = np.stack([nx, np.ones_like(nx), nz], -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    around = np.mean([fields(X + math.cos(a) * r, Z + math.sin(a) * r)["h"] for r in (3.0, 7.0) for a in np.arange(6) * math.pi / 3], 0)
    ao = np.clip(1 - 0.42 * np.clip(around - F["h"], -0.35, 1.6), 0.3, 1.0)
    C = np.stack([np.sqrt(ao), F["grass"], F["damp"]], -1)
    U = np.stack([np.clip(F["road"] / 24 + 0.5, 0, 1), np.clip(F["side"] / 20 + 0.5, 0, 1)], -1)
    g = Geo(name, None)
    colors = {}
    # Even blocks where the grid is even, one more on each side for the outskirts: positions are stored as fractions
    # of a block, so a block kilometres wide is only good to half a metre. Curtains hang below every edge to hide that.
    def cuts(v, lo, hi, n):
        i0, i1 = int(np.searchsorted(v, lo - 0.01)), int(np.searchsorted(v, hi + 0.01)) - 1
        return sorted({0, len(v) - 1, *np.linspace(i0, i1, n + 1).astype(int).tolist()})
    ix, iz = cuts(xs, 20, 716, blocks[0]), cuts(zs, -215, 215, blocks[1])
    for a in range(len(ix) - 1):
        for b in range(len(iz) - 1):
            s = np.s_[ix[a]:ix[a + 1] + 1, iz[b]:iz[b + 1] + 1]
            P = np.stack([X[s], H[s], Z[s]], -1)
            nu, nv = P.shape[:2]
            i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing="ij")
            q = (i * nv + j).ravel()
            tri = np.concatenate([np.stack([q, q + 1, q + nv + 1], 1), np.stack([q, q + nv + 1, q + nv], 1)])
            y = P[..., 1].ravel()
            tri = tri[~((y[tri] < -8.5).all(1))]
            if not len(tri):
                continue
            ring = np.concatenate([np.arange(nv), np.arange(1, nu) * nv + nv - 1, (nu - 1) * nv + np.arange(nv - 2, -1, -1), np.arange(nu - 2, -1, -1) * nv])
            low = nu * nv + np.arange(len(ring))
            q0, q1, l0, l1 = ring[:-1], ring[1:], low[:-1], low[1:]
            hang = np.concatenate([np.stack([q0, l0, q1], 1), np.stack([q1, l0, l1], 1)])
            tri = np.concatenate([tri, hang])
            down = P.reshape(-1, 3)[ring] - (0, 1.2, 0)
            flat = lambda A: np.concatenate([A.reshape(nu * nv, -1), A.reshape(nu * nv, -1)[ring]])
            node = f"land_{a}_{b}"
            g.nodes[node] = (np.zeros(3), None)
            g.parts.append((node, "land", np.concatenate([P.reshape(-1, 3), down]), flat(N[s]), tri, flat(U[s]), flat(U[s]), np.zeros(nu * nv + len(ring), int)))
            colors[node] = flat(C[s])
    print(f"LAUNCH {name}: grid {len(xs)} x {len(zs)}, height {F['h'].min():.2f}..{F['h'].max():.2f}, at the pad camera {float(fields(np.array([379.0]), np.array([101.0]))['h'][0]):.2f}")
    return export(g, lambda P, N, m, node: colors[node], "ground.py")


# ---- plants ---------------------------------------------------------------------------------------
def blade(g, C, p, yaw, L, w, bend, segs, dry, root=0.35, up=0.0):
    """One arching blade: a tapering strip whose colour runs from the shaded root to the tip."""
    d, s = np.array([math.cos(yaw), 0, math.sin(yaw)]), np.array([-math.sin(yaw), 0, math.cos(yaw)])
    k = np.linspace(0, 1, segs + 1)
    lean = up + bend * k
    q = np.zeros((segs + 1, 3)) + np.asarray(p, float)
    for i in range(1, segs + 1):
        a = lean[i]
        q[i] = q[i - 1] + (d * math.sin(a) + np.array([0, 1.0, 0]) * math.cos(a)) * L / segs
    P, col = [], []
    for i in range(segs + 1):
        ww = w * (1 - k[i] ** 1.6) * (0.75 + 0.25 * min(1, k[i] * 4))
        c = (root + (1 - root) * k[i] ** 0.7, dry, k[i] ** 1.5)
        if i < segs:
            P += [q[i] - s * ww / 2, q[i] + s * ww / 2]
            col += [c, c]
        else:
            P.append(q[i])
            col.append(c)
    F = []
    for i in range(segs):
        a = 2 * i
        F += [(a, a + 1, a + 2)] if i == segs - 1 else [(a, a + 1, a + 3), (a, a + 3, a + 2)]
    n = unit(d * 0.55 + np.array([0, 0.9, 0]))                   # lit like the turf it belongs to, not like a card
    P = np.array(P)
    uv = np.zeros((len(P), 2))
    g.add(P, [n] * len(P), F, uv, uv, g.chart(1, 1), "grass")
    C.append(np.array(col))


def plants():
    g, cols = Geo("flora", None), {}
    r = np.random.default_rng(5)

    def tuft(name, n, segs, spread, L, w, bend, stems=0, heads=False):
        C = []
        with g.node(name):
            for i in range(n):
                yaw = i * 2.39996 + r.uniform(-0.5, 0.5)
                rad = spread * math.sqrt(r.random())
                a = r.random() * 6.283
                q = rad / spread
                blade(g, C, (math.cos(a) * rad, -0.04, math.sin(a) * rad), a * 0.55 + yaw * 0.45, L * r.uniform(0.55, 1.1), w * r.uniform(0.8, 1.3), bend * r.uniform(0.5, 1.35) * (0.5 + 0.5 * q), segs, r.uniform(0, 1) ** 1.5, up=0.12 + 0.3 * q)
            for i in range(stems):
                a = r.random() * 6.283
                H = r.uniform(1.05, 1.45)
                blade(g, C, (math.cos(a) * 0.05, 0, math.sin(a) * 0.05), a, H, 0.012 if segs > 2 else 0.03, 0.5, segs + 1, 0.95, up=0.03)
                if heads:
                    top = np.array([math.cos(a) * 0.05, 0, math.sin(a) * 0.05]) + np.array([math.cos(a) * 0.24, 0.93, math.sin(a) * 0.24]) * H
                    for j in range(14 if segs > 2 else 6):       # drooping seed heads
                        blade(g, C, top - np.array([math.cos(a) * 0.012 * j, 0.021 * j, math.sin(a) * 0.012 * j]) * (1 if segs > 2 else 2.2), a + (j % 2) * 2.4 - 1.2, 0.085 if segs > 2 else 0.11, 0.02 if segs > 2 else 0.032, 1.2, 1 if segs < 3 else 2, 1.0, root=0.8, up=1.0)
        cols[name] = np.concatenate(C)

    tuft("tuft", 26, 4, 0.13, 0.72, 0.011, 1.25)
    tuft("tuft_low", 9, 2, 0.16, 0.72, 0.034, 1.0)
    tuft("tuft_far", 6, 1, 0.34, 0.66, 0.15, 0.55)
    tuft("oats", 20, 4, 0.12, 0.80, 0.011, 1.1, 5, True)
    tuft("oats_low", 7, 2, 0.14, 0.80, 0.036, 0.9, 3, True)
    for name, n, w in (("shrub", 620, 0.075), ("shrub_low", 130, 0.15)):   # wax myrtle: a dark dome of small leaves
        C = []
        with g.node(name):
            G = np.array([[(math.cos(a) * math.sin(b) * 0.52, 0.68 * math.cos(b) ** 0.7 - 0.05, math.sin(a) * math.sin(b) * 0.52) for b in np.linspace(0.02, math.pi / 2 - 0.02, 5)] for a in np.linspace(0, 2 * math.pi, 10)])
            k = len(g.parts)
            g.sheet(G, mat="grass", flip=True)
            C.append(np.tile([0.42, 0.0, 0.0], (len(g.parts[k][2]), 1)))
            for i in range(n):
                a, b = r.random() * 6.283, math.acos(1 - r.random() * 0.98)
                bump = 1 + 0.22 * math.sin(a * 3 + 1) * math.sin(b * 2) + r.uniform(-0.12, 0.14)
                c = np.array([math.cos(a) * math.sin(b) * 0.7, 0.86 * math.cos(b), math.sin(a) * math.sin(b) * 0.7]) * bump * r.uniform(0.78, 1.04)
                n_ = unit(c + (0, 0.2, 0))
                t = unit(np.cross(n_, r.normal(size=3)))
                v = unit(np.cross(n_, t) + n_ * r.uniform(-0.2, 0.9))
                P = [c - t * w * 0.35, c + t * w * 0.35, c + v * w * 1.2]
                g.add(P, [unit(n_ + (0, 0.5, 0))] * 3, [(0, 1, 2)], np.zeros((3, 2)), np.zeros((3, 2)), g.chart(1, 1), "grass")
                s = 0.55 + 0.45 * min(1, max(0, c[1]) / 0.85)
                C.append(np.array([[s * 0.75, 0.05, 0.05], [s * 0.75, 0.05, 0.05], [s, 0.15 + 0.2 * r.random(), 0.12]]))
        cols[name] = np.concatenate(C)
    return export(g, lambda P, N, m, node: cols[node], "ground.py")


def scatter():
    """Plants by dart throwing against the grass map: crowded near the roads and the pad where we stand, thinner far out."""
    r = np.random.default_rng(12)
    out = []
    for (x0, x1, z0, z1), n in (((30, 440, -56, 56), 210000), ((330, 460, 30, 170), 62000), ((430, 700, -150, 150), 70000), ((20, 430, -130, 130), 60000), ((430, 710, -230, 230), 26000)):
        x, z = r.uniform(x0, x1, n), r.uniform(z0, z1, n)
        F = fields(x, z)
        clump = smooth(fbm(x, z, 2.6, 140, 2), 0.42, 0.66)
        keep = r.random(n) < np.clip(F["grass"] * (0.25 + 1.0 * clump), 0, 1) * 0.72
        keep &= (F["pad"] > 0.3) & (F["road"] > 0.2)
        x, z, g = x[keep], z[keep], F["grass"][keep]
        y = F["h"][keep]
        kind = np.zeros(len(x), int)
        oat = fbm(x, z, 21, 160, 2)
        kind[(r.random(len(x)) < 0.16 * smooth(oat, 0.5, 0.68)) & (g > 0.3)] = 1
        bush = fbm(x, z, 38, 170, 2)
        kind[(r.random(len(x)) < 0.10 * smooth(bush, 0.56, 0.7)) & (g > 0.4)] = 2
        size = np.clip(0.62 + 0.75 * g + r.normal(0, 0.16, len(x)), 0.35, 1.5)
        size[kind == 2] *= r.uniform(0.9, 1.7, int((kind == 2).sum()))
        out.append(np.stack([x, z, y, kind, size], 1))
    a = np.concatenate(out)
    a = a[r.permutation(len(a))]
    rec = np.zeros(len(a), dtype=[("x", "<i2"), ("z", "<i2"), ("y", "<i2"), ("k", "u1"), ("s", "u1")])
    rec["x"], rec["z"], rec["y"] = np.round(a[:, 0] * 40), np.round(a[:, 1] * 40), np.round(a[:, 2] * 200)
    rec["k"], rec["s"] = a[:, 3], np.clip(a[:, 4] * 100, 0, 255)
    path = os.path.join(ROOT, "web/public/models/launch/scatter.bin")
    rec.tofile(path)
    print(f"LAUNCH scatter: {len(a)} plants, {os.path.getsize(path) // 1024} KB, kinds {np.bincount(a[:, 3].astype(int)).tolist()}")


if __name__ == "__main__":
    entries = [land("land", 2.4, (5, 4)), land("land-low", 5.4, (3, 2)), plants()]
    scatter()
    hand_over(entries)
