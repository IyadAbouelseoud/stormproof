"""Mesh kit for the satellite. Everything is written in the game's axes (x right, y up, z towards the viewer) and in
MILLIMETRES; `finish()` turns it into metres and Blender axes, bakes occlusion into the vertex colour `ao`, and exports.

Every primitive carries its own normals. A chamfer borrows the normals of the two faces it joins, so one strip of quads
shades like a rounded edge. UV0 is in metres. Named nodes are empties with a `<name>_m` mesh child: the meshopt step moves
the transform of mesh nodes, and an empty keeps its origin on the hinge line.
"""
from __future__ import annotations

import json
import math
import os
import sys

import bpy  # noqa: I001
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.geometry import delaunay_2d_cdt

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)
from common import out_dir, reset_scene, write_manifest_entry  # noqa: E402
from materials import LIBRARY, ROOT, mat  # noqa: E402

SHARP = math.cos(math.radians(35))
rng = np.random.default_rng(3)


# ------------------------------------------------------------------ transforms
def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def frame(pos=(0, 0, 0), d=(0, 0, 1), up=None, turn=0.0):
    """4x4 that puts local z along `d`, local y near `up`, turned by `turn` degrees about d."""
    z = unit(d)
    u = np.asarray(up if up is not None else ((0, 1, 0) if abs(z[1]) < 0.9 else (0, 0, -1 if z[1] > 0 else 1)), float)
    x = unit(np.cross(u, z))
    y = np.cross(z, x)
    a = math.radians(turn)
    T = np.eye(4)
    T[:3, 0], T[:3, 1], T[:3, 2], T[:3, 3] = x * math.cos(a) + y * math.sin(a), y * math.cos(a) - x * math.sin(a), z, pos
    return T


def move(x=0, y=0, z=0):
    T = np.eye(4)
    T[:3, 3] = x, y, z
    return T


def flip(axis):
    T = np.eye(4)
    T["xyz".index(axis), "xyz".index(axis)] = -1
    return T


def rot(axis, deg):
    T = np.eye(4)
    T[:3, :3] = np.array(Matrix.Rotation(math.radians(deg), 3, axis.upper()))
    return T


def quat_of(T):
    q = Matrix(T[:3, :3].tolist()).to_quaternion()
    return [round(v, 6) + 0.0 for v in (q.x, q.y, q.z, q.w)]


# ------------------------------------------------------------------ primitives: (V, N, UV, F)
def geo(V, N, F, UV=None):
    V, N, F = np.asarray(V, float), np.asarray(N, float), np.asarray(F, int).reshape(-1, 3)
    if UV is None:  # box projection by the vertex normal
        a = np.abs(N).argmax(1)
        UV = np.where((a == 0)[:, None], V[:, [2, 1]], np.where((a == 1)[:, None], V[:, [0, 2]], V[:, [0, 1]])) / 1000
    g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    keep = np.linalg.norm(g, axis=1) > 1e-9
    F, g = F[keep], g[keep]
    bad = (g * N[F].sum(1)).sum(1) < 0
    F[bad] = F[bad][:, ::-1]
    return V, N, np.asarray(UV, float), F


def join(*gs):
    out, n = [[], [], [], []], 0
    for g in gs:
        for i in range(3):
            out[i].append(g[i])
        out[3].append(g[3] + n)
        n += len(g[0])
    return tuple(np.concatenate(o) for o in out)


def put(g, T, uv=False):
    """Moves geometry. uv=True projects the UVs again in the new place."""
    V, N, UV, F = g
    V2, N2 = V @ T[:3, :3].T + T[:3, 3], N @ T[:3, :3].T
    N2 = N2 / np.maximum(np.linalg.norm(N2, axis=1), 1e-9)[:, None]
    if np.linalg.det(T[:3, :3]) < 0:
        F = F[:, ::-1]
    return geo(V2, N2, F.copy()) if uv else (V2, N2, UV, F)


def rbox(c, s, ch=0.4):
    """Box with soft chamfers: 24 corners, 44 triangles."""
    h, ch = np.asarray(s, float) / 2, min(ch, min(s) * 0.45)
    V, N, idx = [], [], {}
    for a in range(3):
        for k in range(8):
            sg = np.array([1 if k >> i & 1 else -1 for i in range(3)], float)
            p = sg * (h - ch)
            p[a] = sg[a] * h[a]
            n = np.zeros(3)
            n[a] = sg[a]
            idx[a, k] = len(V)
            V.append(p + c)
            N.append(n)
    F = []
    for a in range(3):
        b, d = 1 << (a + 1) % 3, 1 << (a + 2) % 3
        for s0 in (0, 1 << a):
            q = [idx[a, s0], idx[a, s0 | b], idx[a, s0 | b | d], idx[a, s0 | d]]
            F += [q[:3], [q[0], q[2], q[3]]]
        a2 = (a + 1) % 3  # the edges between faces a and a2 run along the third axis
        e = 1 << (a + 2) % 3
        for sa in (0, 1 << a):
            for sb in (0, 1 << a2):
                q = [idx[a, sa | sb], idx[a, sa | sb | e], idx[a2, sa | sb | e], idx[a2, sa | sb]]
                F += [q[:3], [q[0], q[2], q[3]]]
    F += [[idx[0, k], idx[1, k], idx[2, k]] for k in range(8)]
    return geo(V, N, F)


def slab(c, s):
    """Plain box, hard edges, 12 triangles."""
    V, N, F = [], [], []
    h = np.asarray(s) / 2
    for a in range(3):
        for sg in (-1, 1):
            k = len(V)
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p, n = np.zeros(3), np.zeros(3)
                p[a], p[(a + 1) % 3], p[(a + 2) % 3], n[a] = sg, i, j, sg
                V.append(p * h + c)
                N.append(n)
            F += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    return geo(V, N, F)


# 2D loops --------------------------------------------------------------
def rrect(w, h, r=2.0, c=(0, 0), n=5):
    r = min(r, w / 2 - 1e-3, h / 2 - 1e-3)
    if r <= 0:
        return np.array([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]) + c
    P = []
    for i, (sx, sy) in enumerate([(1, -1), (1, 1), (-1, 1), (-1, -1)]):
        for t in np.linspace(-90 + 90 * i, 90 * i, n):
            P.append((sx * (w / 2 - r) + r * math.cos(math.radians(t)), sy * (h / 2 - r) + r * math.sin(math.radians(t))))
    return np.array(P) + c


def circle(r, n=24, c=(0, 0), a0=0.0):
    t = np.arange(n) * 2 * np.pi / n + math.radians(a0)
    return np.stack([np.cos(t), np.sin(t)], 1) * r + c


def cut_square(w, h, cut):
    return np.array([(-w / 2 + cut, -h / 2), (w / 2 - cut, -h / 2), (w / 2, -h / 2 + cut), (w / 2, h / 2 - cut),
                     (w / 2 - cut, h / 2), (-w / 2 + cut, h / 2), (-w / 2, h / 2 - cut), (-w / 2, -h / 2 + cut)])


def notched(w, h, nx, ny):
    """Rectangle with square corners taken out, for boards and plates that pass between the rails."""
    a, b = w / 2, h / 2
    return np.array([(-a + nx, -b), (a - nx, -b), (a - nx, -b + ny), (a, -b + ny), (a, b - ny), (a - nx, b - ny), (a - nx, b),
                     (-a + nx, b), (-a + nx, b - ny), (-a, b - ny), (-a, -b + ny), (-a + nx, -b + ny)])


def round_poly(P, r, n=4):
    """Rounds every corner of a polygon."""
    P, out = np.asarray(P, float), []
    for i in range(len(P)):
        p, a, b = P[i], unit(P[i - 1] - P[i]), unit(P[(i + 1) % len(P)] - P[i])
        half = math.acos(np.clip(a @ b, -1, 1)) / 2
        d = r / math.tan(half)
        c = p + unit(a + b) * r / math.sin(half)
        s, e = p + a * d - c, p + b * d - c
        a0, a1 = math.atan2(s[1], s[0]), math.atan2(e[1], e[0])
        da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        out += [c + r * np.array([math.cos(a0 + da * t), math.sin(a0 + da * t)]) for t in np.linspace(0, 1, n)]
    return np.array(out)


def _ccw(P, want=True):
    x, y = P[:, 0], P[:, 1]
    return P if (np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y) > 0) == want else P[::-1]


def inside(pts, loops):
    r = np.zeros(len(pts), bool)
    for L in loops:
        a, b = L, np.roll(L, -1, 0)
        for s in range(0, len(pts), 4000):
            p = pts[s : s + 4000, None]
            c = (a[:, 1] > p[..., 1]) != (b[:, 1] > p[..., 1])
            with np.errstate(divide="ignore", invalid="ignore"):
                x = (b[:, 0] - a[:, 0]) * (p[..., 1] - a[:, 1]) / (b[:, 1] - a[:, 1]) + a[:, 0]
            r[s : s + 4000] ^= (c & (p[..., 0] < x)).sum(1) % 2 == 1
    return r


def fill(loops, dens=0):
    """Triangulates loops (even-odd). dens adds inner points every `dens` mm, so vertex occlusion has somewhere to live."""
    pts = np.concatenate(loops)
    E, n = [], 0
    for L in loops:
        E += [(n + i, n + (i + 1) % len(L)) for i in range(len(L))]
        n += len(L)
    if dens:
        lo, hi = loops[0].min(0), loops[0].max(0)
        gx, gy = (np.linspace(lo[i], hi[i], max(2, round((hi[i] - lo[i]) / dens)) + 1)[1:-1] for i in (0, 1))
        G = np.stack(np.meshgrid(gx, gy), -1).reshape(-1, 2)
        if len(G):
            G = G[inside(G, loops)]
            G = G[[np.min(np.linalg.norm(pts - g, axis=1)) > dens * 0.35 for g in G]] if len(G) else G
            pts = np.concatenate([pts, G])
    v, _, f, *_ = delaunay_2d_cdt([Vector(p) for p in pts], E, [], 0, 1e-6)
    v, f = np.array([tuple(p) for p in v]), np.array([t for t in f if len(t) == 3])
    return v, f[inside(v[f].mean(1), loops)]


def plate(outer, holes=(), z0=0.0, z1=1.0, ch=0.25, dens=0, top=True, bot=True, lite=False):
    """A 2D outline with holes, given thickness z0..z1 and soft chamfers. A hole may be (loop, top chamfer) to countersink it.
    lite: for thin sheet whose back is hardly seen: no chamfer and no inner points there."""
    loops = [(_ccw(np.asarray(outer, float)), ch, ch)]
    for h in holes:
        L, c = h if isinstance(h, tuple) else (h, min(ch, 0.2))
        loops.append((_ccw(np.asarray(L, float), False), c, min(ch, 0.2)))
    V, N, F = [], [], []
    caps = [[], []]
    n = 0
    lim = (z1 - z0) * 0.48
    for L, ct, cb in loops:
        cb = 0.0 if lite else min(cb, lim)
        ct = min(ct, z1 - z0 - 0.02 - cb)
        d = np.roll(L, -1, 0) - L
        e = np.stack([d[:, 1], -d[:, 0]], 1) / np.linalg.norm(d, axis=1)[:, None]  # outward normal of edge i
        p = np.roll(e, 1, 0)
        dot = (e * p).sum(1)
        off = -(e + p) / np.maximum(1 + dot, 0.35)[:, None]
        sm = dot > SHARP
        avg = (e + p) / np.maximum(np.linalg.norm(e + p, axis=1), 1e-9)[:, None]
        T, B = L + off * ct, L + off * cb
        caps[0].append(T)
        caps[1].append(B)
        for i in range(len(L)):
            j = (i + 1) % len(L)
            na, nb = avg[i] if sm[i] else e[i], avg[j] if sm[j] else e[i]
            V += [(*T[i], z1), (*T[j], z1), (*L[i], z1 - ct), (*L[j], z1 - ct), (*L[i], z0 + cb), (*L[j], z0 + cb), (*B[i], z0), (*B[j], z0)]
            N += [(0, 0, 1)] * 2 + [(*na, 0), (*nb, 0)] * 2 + [(0, 0, -1)] * 2
            for a in ((0, 2, 4) if bot and not lite else (0, 2)):
                F += [(n + a, n + a + 1, n + a + 3), (n + a, n + a + 3, n + a + 2)]
            n += 8
    gs = [geo(V, N, F)]
    for on, cap, z, s in ((top, caps[0], z1, 1), (bot, caps[1], z0, -1)):
        if on:
            v, f = fill(cap, dens if s > 0 or not lite else 0)
            gs.append(geo(np.c_[v, np.full(len(v), z)], np.tile((0, 0, s), (len(v), 1)), f))
    return join(*gs)


def lathe(profile, seg=32, ch=0.25, arc=None):
    """Turns (radius, z) points about z. Walk upwards on the outside. Sharp corners get soft chamfers of `ch`."""
    P = [np.asarray(p, float) for p in profile]
    pts, nrm = [], []
    d = [unit(P[i + 1] - P[i]) for i in range(len(P) - 1)]
    n = [np.array([v[1], -v[0]]) for v in d]
    ln = [np.linalg.norm(P[i + 1] - P[i]) for i in range(len(P) - 1)]
    for i, p in enumerate(P):
        if i in (0, len(P) - 1):
            pts.append(p)
            nrm.append(n[0] if i == 0 else n[-1])
        elif d[i - 1] @ d[i] > SHARP:
            pts.append(p)
            nrm.append(unit(n[i - 1] + n[i]))
        else:
            c = min(ch, ln[i - 1] * 0.45, ln[i] * 0.45)
            pts += [p - d[i - 1] * c, p + d[i] * c]
            nrm += [n[i - 1], n[i]]
    pts, nrm = np.array(pts), np.array(nrm)
    t = np.linspace(0, 2 * np.pi if arc is None else math.radians(arc), seg + 1)
    c, s = np.cos(t)[:, None], np.sin(t)[:, None]
    m, k = len(pts), seg + 1
    V = np.stack([c * pts[:, 0], s * pts[:, 0], np.tile(pts[:, 1], (k, 1))], -1).reshape(-1, 3)
    N = np.stack([c * nrm[:, 0], s * nrm[:, 0], np.tile(nrm[:, 1], (k, 1))], -1).reshape(-1, 3)
    al = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    UV = np.stack([np.repeat(t * pts[:, 0].max(), m), np.tile(al, k)], 1) / 1000
    i, j = np.meshgrid(np.arange(seg), np.arange(m - 1), indexing="ij")
    a = (i * m + j).ravel()
    F = np.concatenate([np.stack([a, a + m, a + m + 1], 1), np.stack([a, a + m + 1, a + 1], 1)])
    return geo(V, N, F, UV)


def spline(P, step=2.0, closed=False):
    """Catmull-Rom through the points, sampled about every `step` mm."""
    P = np.asarray(P, float)
    n = len(P)
    Q = np.concatenate([P[-1:], P, P[:2]]) if closed else np.concatenate([2 * P[:1] - P[1:2], P, 2 * P[-1:] - P[-2:-1]])
    out = []
    for i in range(n if closed else n - 1):
        a, b, c, d = Q[i : i + 4]
        k = max(1, round(np.linalg.norm(c - b) / step))
        t = (np.arange(k) / k)[:, None]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    return np.concatenate(out + ([] if closed else [P[-1:]]))


def _frames(C, closed=False):
    T = np.gradient(C, axis=0) if not closed else np.roll(C, -1, 0) - np.roll(C, 1, 0)
    T = T / np.maximum(np.linalg.norm(T, axis=1), 1e-9)[:, None]
    u = unit(np.cross(T[0], (0.31, 0.8, 0.52)))
    U = []
    for t in T:
        u = unit(u - t * (u @ t))
        U.append(u)
    U = np.array(U)
    return T, U, np.cross(T, U)


def tube(C, r, seg=8, caps=True, closed=False):
    C = np.asarray(C, float)
    _, U, W = _frames(C, closed)
    m, t = len(C), np.arange(seg) * 2 * np.pi / seg
    N = np.cos(t)[None, :, None] * U[:, None] + np.sin(t)[None, :, None] * W[:, None]
    R = np.broadcast_to(np.asarray(r, float), (m,))
    V = C[:, None] + N * R[:, None, None]
    al = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    UV = np.stack([np.tile(t * R.max(), m), np.repeat(al, seg)], 1) / 1000
    i, j = np.meshgrid(np.arange(m if closed else m - 1), np.arange(seg), indexing="ij")
    a, b, k = (i * seg).ravel(), ((i + 1) % m * seg).ravel(), ((j + 1) % seg).ravel()
    j = j.ravel()
    F = np.concatenate([np.stack([a + j, a + k, b + k], 1), np.stack([a + j, b + k, b + j], 1)])
    g = geo(V.reshape(-1, 3), N.reshape(-1, 3), F, UV)
    if caps and not closed:
        T = _frames(C)[0]
        fan = [(0, q, q + 1) for q in range(1, seg - 1)]
        g = join(g, geo(V[0], np.tile(-T[0], (seg, 1)), fan), geo(V[-1], np.tile(T[-1], (seg, 1)), fan))
    return g


def bundle(P, n=6, r=0.45, pitch=26.0, step=2.2, seg=6, spread=0.0, loose=0.12):
    """A twisted bundle of wires along the spline through P. `spread` fans the wires out at both ends (mm)."""
    C = spline(P, step)
    _, U, W = _frames(C)
    al = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    end = np.exp(-al / 5) + np.exp(-(al[-1] - al) / 5)
    R = (r / math.sin(math.pi / n) if n > 2 else r * 1.02) * 0.96
    gs = []
    for k in range(n):
        ph = 2 * np.pi * k / n + al * 2 * np.pi / pitch + rng.uniform(-0.12, 0.12)
        rad = R * (1 + loose * np.sin(al / 7 + k * 2.1)) + spread * end * (0.7 + 0.3 * (k % 2))
        gs.append(tube(C + (np.cos(ph) * rad)[:, None] * U + (np.sin(ph) * rad)[:, None] * W, r, seg))
    if n > 5:
        gs.append(tube(C, R - r * 0.9, 5))
    return join(*gs), C, R + r


def lacing(C, at, R, turns=3, r=0.22):
    """Waxed cord tied round a bundle at fraction `at` of its path, with a small knot."""
    T, U, W = _frames(C)
    i = int(np.clip(at * (len(C) - 1), 1, len(C) - 2))
    t = np.linspace(0, 2 * np.pi * turns, 6 * turns + 1)
    P = C[i] + (np.cos(t)[:, None] * U[i] + np.sin(t)[:, None] * W[i]) * (R + r * 0.6) + T[i] * ((t / (2 * np.pi) - turns / 2) * r * 2.1)[:, None]
    k = C[i] + U[i] * (R + r * 1.8)

    def tail(s):
        return tube(spline([k, k + U[i] * 0.8 + s * W[i] * 1.2, k + U[i] * 0.3 + s * W[i] * 2.4 + T[i] * 0.6], 1.3), r * 0.8, 3)

    return join(tube(P, r, 3, caps=False), put(rbox((0, 0, 0), (1.1, 0.9, 1.0), 0.3), frame(k, U[i])), tail(1), tail(-1))


# foil ------------------------------------------------------------------
def creases(w, h, seed, amp=1.0, n=None, anchors=()):
    """Height of crumpled foil: long sharp folds, many from the anchor points where it is pulled, over soft swelling."""
    g = np.random.default_rng(seed)
    n = n or int(8 + w * h / 90)
    L = []
    for k in range(n):
        if len(anchors) and k % 2:
            a = np.asarray(anchors[g.integers(len(anchors))], float)
            ang = math.atan2(-a[1] + g.normal(0, h * 0.3), -a[0] + g.normal(0, w * 0.3))
        else:
            a, ang = g.uniform((-w / 2, -h / 2), (w / 2, h / 2)), g.uniform(0, 2 * math.pi)
        L.append((a, np.array([math.cos(ang), math.sin(ang)]), g.uniform(0.25, 0.8) * max(w, h) * 0.6, g.uniform(1.2, 4.5), g.uniform(-0.45, 1) * amp))
    ph = g.uniform(0, 6.28, 6)
    big = float(np.clip(min(w, h) / 26, 0.35, 1))
    W = [(g.uniform(0, 2 * math.pi), big * lam * g.uniform(0.85, 1.2), sl * g.uniform(0.7, 1.2), g.uniform(0, 50, 2), g.uniform(0, 6.28, 4))
         for lam, sl in ((34, 0.26), (23, 0.24), (15, 0.22), (9.5, 0.16), (6, 0.10))]

    def height(p):
        x, y = p[..., 0], p[..., 1]
        H = 0.10 * amp * np.sin(x / 5.3 + ph[0]) * np.sin(y / 6.7 + ph[1])
        for ang, lam, sl, o, f in W:  # folded facets: warped triangle waves, flat faces meeting in sharp creases, strong in some places
            wx = x + 0.22 * lam * np.sin(y / lam * 2.1 + f[0]) + o[0]
            wy = y + 0.22 * lam * np.sin(x / lam * 1.7 + f[1]) + o[1]
            t = (wx * math.cos(ang) + wy * math.sin(ang)) / lam
            mask = 0.35 + 0.65 * np.clip(0.5 + 0.9 * np.sin(x / lam * 1.3 + f[2]) * np.cos(y / lam * 1.1 + f[3]), 0, 1)
            H = H + amp * sl * lam * 0.5 * np.abs((t % 1) - 0.5) * mask
        for a, d, ln, wd, am in L:
            q = p - a
            s, t = q @ d, q @ np.array([-d[1], d[0]])
            fold = np.maximum(0, 1 - np.abs(t) / wd) + 0.35 * np.maximum(0, 1 - np.abs(t + wd * 0.7) / wd)
            H = H + am * 0.34 * fold * np.clip(1 - np.abs(s / ln - 0.5) * 2, 0, 1) ** 0.6
        return H

    return height


def foil(w, h, seed=0, amp=1.0, cell=1.4, hold=1.6, anchors=None, outline=None, surface=None, period=False, cap=None):
    """Creased foil over a w x h patch, pinned at its edge. `cap(p)` limits the height, for foil that lies under something. `surface(p) -> (pos, normal)` wraps it over a shape."""
    if outline is None:
        nx, ny = max(3, round(w / cell)), max(3, round(h / cell))
        X, Y = np.meshgrid(np.linspace(-w / 2, w / 2, nx + 1), np.linspace(-h / 2, h / 2, ny + 1), indexing="ij")
        P = np.stack([X, Y], -1)
        g = np.random.default_rng(seed + 99)
        P[1:-1, 1:-1] += g.uniform(-0.3, 0.3, P[1:-1, 1:-1].shape) * cell
    else:  # cut to shape: a clean edge all round
        P, F = fill([np.asarray(o, float) for o in outline], cell)
    anchors = [(sx * w / 2, sy * h / 2) for sx in (-1, 1) for sy in (-1, 1)] if anchors is None else anchors
    H0 = creases(w, h, seed, amp, anchors=anchors)

    def H(p):
        e = h / 2 - np.abs(p[..., 1]) if period else np.minimum(w / 2 - np.abs(p[..., 0]), h / 2 - np.abs(p[..., 1]))
        v = H0(p)
        if period:  # blend the two ends so that the sleeve closes
            k = np.clip((p[..., 0] + w / 2) / 12, 0, 1)
            v = v * k + H0(p + np.array([w, 0])) * (1 - k)
        v = (v + 0.25 * amp) * np.clip(e / hold, 0, 1) + 0.12
        return v if cap is None else np.minimum(v, cap(p))

    def flat(p):
        return np.concatenate([p, np.zeros((*p.shape[:-1], 1))], -1), np.broadcast_to((0.0, 0, 1), (*p.shape[:-1], 3))

    S = surface or flat

    def pos(p):
        q, n = S(p)
        return q + n * H(p)[..., None]

    e = 0.18
    dx, dy = pos(P + (e, 0)) - pos(P - (e, 0)), pos(P + (0, e)) - pos(P - (0, e))
    N = np.cross(dx, dy)
    N /= np.linalg.norm(N, axis=-1)[..., None]
    if outline is not None:
        return geo(pos(P), N, F, P / 1000)
    k = ny + 1
    i, j = np.meshgrid(np.arange(nx), np.arange(ny), indexing="ij")
    a = (i * k + j).ravel()
    odd = ((i + j) % 2 == 1).ravel()
    f1 = np.where(odd[:, None], np.stack([a, a + k, a + k + 1], 1), np.stack([a, a + k, a + 1], 1))
    f2 = np.where(odd[:, None], np.stack([a, a + k + 1, a + 1], 1), np.stack([a + k, a + k + 1, a + 1], 1))
    F = np.concatenate([f1, f2])
    return geo(pos(P).reshape(-1, 3), N.reshape(-1, 3), F, P.reshape(-1, 2) / 1000)


# fasteners -------------------------------------------------------------
_cache: dict = {}


def screw_holes(P, r=1.9, n=8):
    """Countersunk holes for csk(): a real gap round the head, so every screw has its dark ring."""
    return [(circle(r + 0.3, n, p), 0.42) for p in P]


def on(T, u, v, w=0.0):
    return (T @ np.array([u, v, w, 1.0]))[:3]


def plug(d_end, d, w=6.0, h=4.2, ln=6.4):
    """Connector shell with strain relief and key, at the end of a lead pointing along d."""
    d = unit(d)
    return put(join(rbox((0, 0, ln / 2), (w, h, ln), 0.5), rbox((0, 0, -1.2), (w * 0.7, h * 0.8, 2.6), 0.5), rbox((0, h / 2 + 0.1, ln * 0.55), (w * 0.35, 0.8, ln * 0.6), 0.2)),
               frame(np.asarray(d_end) - d * 1.0, d, up=(0, 0, 1) if abs(d[2]) < 0.7 else (0, 1, 0)))


def _hexhead(r, h, socket, n, ch):
    key = ("hex", r, h, socket, n)
    if key not in _cache:
        dep = min(h * 0.75, 1.1) if h > 0.8 else 0.7
        hx = circle(socket, 6)
        v, f = fill([hx])
        floor = geo(np.c_[v, np.full(len(v), h - dep)], np.tile((0, 0, 1), (len(v), 1)), f)
        body = plate(circle(r, n), [], min(0, h - dep) - 0.02, h, ch, top=False, bot=False)
        cv, cf = fill([circle(r - ch, n), circle(socket + 0.08, 6)])
        cap = geo(np.c_[cv, np.full(len(cv), h)], np.tile((0, 0, 1), (len(cv), 1)), cf)
        W, WN, WF = [], [], []
        for i in range(6):
            a, b = hx[i], hx[(i + 1) % 6]
            m = -unit((a + b) / 2)
            k = len(W)
            W += [(*a, h - 0.06), (*b, h - 0.06), (*b, h - dep), (*a, h - dep), (*(a * (1 + 0.08 / socket)), h), (*(b * (1 + 0.08 / socket)), h)]
            WN += [(*m, 0)] * 4 + [(0, 0, 1)] * 2
            WF += [(k, k + 1, k + 2), (k, k + 2, k + 3), (k, k + 1, k + 5), (k, k + 5, k + 4)]
        _cache[key] = join(body, cap, floor, geo(W, WN, WF))
    return _cache[key]


def _flathead(r, n):
    """Only what shows of a sunk screw: a bevel, the face, the hex and its floor. 46 triangles."""
    key = ("flat", r, n)
    if key not in _cache:
        k, dep, bev = r * 0.5, 0.7, 0.16
        a, b, hx = circle(r, n), circle(r - bev, n), circle(k, 6)
        ring = lathe([(r + 0.05, -0.3), (r - bev, 0)], n, 0)
        cv, cf = fill([b, hx])
        fv, ff_ = fill([hx])
        W, WN, WF = [], [], []
        for i in range(6):
            p, q = hx[i], hx[(i + 1) % 6]
            m, j = -unit((p + q) / 2), len(W)
            W += [(*p, 0), (*q, 0), (*q, -dep), (*p, -dep)]
            WN += [(*m, 0)] * 4
            WF += [(j, j + 1, j + 2), (j, j + 2, j + 3)]
        up = (0, 0, 1)
        _cache[key] = join(ring, geo(np.c_[cv, np.zeros(len(cv))], np.tile(up, (len(cv), 1)), cf), geo(np.c_[fv, np.full(len(fv), -dep)], np.tile(up, (len(fv), 1)), ff_), geo(W, WN, WF))
    return _cache[key]


def csk(p, d, r=1.9, sink=0.22, n=10):
    """Flat-head hex screw sitting just below the surface at p, facing d, each turned to its own angle."""
    return put(_flathead(r, n), frame(np.asarray(p) - unit(d) * sink, d, turn=rng.uniform(0, 60)))


def cap_screw(p, d, r=1.9, h=None, washer=True, n=12):
    """Socket-head cap screw standing on the surface, on a washer."""
    h = h or r * 1.05
    T = frame(p, d, turn=rng.uniform(0, 60))
    g = put(_hexhead(r, h, r * 0.52, n, 0.16), T @ move(0, 0, 0.35 if washer else 0))
    return join(g, put(lathe([(r * 1.45, 0), (r * 1.45, 0.4), (r * 0.8, 0.4)], n, 0.1), T)) if washer else g


def hexnut(p, d, r=2.4, h=1.8):
    return put(plate(circle(r, 6), [], 0, h, 0.2, bot=False), frame(p, d, turn=rng.uniform(0, 60)))


# ------------------------------------------------------------------ nodes
class Node:
    """A named node holding geometry by material name, in its own local axes (mm)."""

    all: list["Node"] = []

    def __init__(self, name, parent=None, T=None):
        self.name, self.parent, self.T, self.geo = name, parent, np.eye(4) if T is None else np.asarray(T, float), {}
        self.extras: dict = {}
        Node.all.append(self)

    def add(self, material, *gs, T=None):
        if material not in LIBRARY:
            raise KeyError(material)
        for g in gs:
            self.geo.setdefault(material, []).append(put(g, T) if T is not None else g)

    def world(self):
        return self.T if self.parent is None else self.parent.world() @ self.T

    def tris(self):
        return sum(len(g[3]) for gs in self.geo.values() for g in gs)

    def verts(self):
        return np.concatenate([g[0] for gs in self.geo.values() for g in gs]) if self.geo else np.zeros((0, 3))


_C = Quaternion((1, 0, 0), math.pi / 2)  # game axes -> Blender axes


def _blend(V):
    return np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)


def _object(node):
    e = bpy.data.objects.new(node.name, None)
    e.rotation_mode = "QUATERNION"
    e.rotation_quaternion = _C @ Matrix(node.T[:3, :3].tolist()).to_quaternion() @ _C.inverted()
    e.location = _blend(node.T[None, :3, 3] / 1000)[0]
    for k, v in node.extras.items():
        e[k] = v
    if node.parent:
        e.parent = bpy.data.objects[node.parent.name]
    bpy.context.scene.collection.objects.link(e)
    if not node.geo:
        return
    V, N, UV, F, M = [], [], [], [], []
    n = 0
    names = sorted(node.geo)
    for mi, name in enumerate(names):
        v, no, uv, f = join(*node.geo[name])
        row = np.round(np.c_[v * 1e4, no * 500, uv * 1e6]).astype(np.int64)  # weld what is truly the same corner
        _, first, inv = np.unique(row, axis=0, return_index=True, return_inverse=True)
        f = inv.reshape(-1)[f]
        f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
        V.append(v[first]), N.append(no[first]), UV.append(uv[first]), F.append(f + n), M.append(np.full(len(f), mi))
        n += len(first)
    V, N, UV, F, M = _blend(np.concatenate(V)) / 1000, _blend(np.concatenate(N)), np.concatenate(UV), np.concatenate(F), np.concatenate(M)
    me = bpy.data.meshes.new(f"{node.name}_m")
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", V.astype(np.float32).ravel())
    me.loops.add(len(F) * 3)
    me.loops.foreach_set("vertex_index", F.astype(np.int32).ravel())
    me.polygons.add(len(F))
    me.polygons.foreach_set("loop_start", np.arange(0, len(F) * 3, 3, dtype=np.int32))
    for name in names:
        me.materials.append(mat(name, textured=False))
    me.polygons.foreach_set("material_index", M.astype(np.int32))
    me.update(calc_edges=True)
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", UV[F].astype(np.float32).ravel())
    me.normals_split_custom_set_from_vertices(N.astype(np.float32).tolist())
    ca = me.color_attributes.new("ao", "FLOAT_COLOR", "POINT")
    ca.data.foreach_set("color", np.ones(len(V) * 4, np.float32))
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = 0
    o = bpy.data.objects.new(f"{node.name}_m", me)
    o.parent = e
    bpy.context.scene.collection.objects.link(o)


def bake_ao(distance_mm=14, samples=48, floor=0.3):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device, sc.cycles.samples = "CPU", samples
    w = bpy.data.worlds.new("ao")
    sc.world = w
    w.light_settings.distance = distance_mm / 1000
    sc.render.bake.target = "VERTEX_COLORS"
    obs = [o for o in sc.objects if o.type == "MESH"]
    for o in obs:
        for x in obs:
            x.select_set(False)
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type="AO")
        d = o.data.color_attributes["ao"].data
        c = np.zeros(len(d) * 4, np.float32)
        d.foreach_get("color", c)
        c = c.reshape(-1, 4)
        c[:, :3] = floor + (1 - floor) * np.clip(c[:, :3] * 1.08, 0, 1)
        c[:, 3] = 1
        d.foreach_set("color", c.ravel())


def bounds(nodes):
    P = [n.verts() @ n.world()[:3, :3].T + n.world()[:3, 3] for n in nodes if n.geo]
    P = np.concatenate(P) / 1000
    lo, hi = P.min(0), P.max(0)

    def r(v):
        return [round(float(x), 4) + 0.0 for x in v]

    return {"min": r(lo), "max": r(hi), "size": r(hi - lo)}


def begin():
    global rng
    reset_scene()
    Node.all.clear()
    _cache.clear()
    rng = np.random.default_rng(3)


# shared small pieces ---------------------------------------------------
def tag(node, T, x=0.0, y=0.0, w=26.0, h=10.0, seed=4):
    """An etched plate with bars and lines instead of words, lying on T's xy."""
    node.add("alu_machined", plate(rrect(w, h, 1, n=3), [], 0, 0.4, 0.12), T=T @ move(x, y))
    g = np.random.default_rng(seed)
    u, end = -w * 0.38, w * 0.36
    while u < end:
        b = g.uniform(0.35, 1.1)
        node.add("anodised_black", slab((x + u + b / 2, y + h * 0.13, 0.42), (b, h * 0.4, 0.05)), T=T)
        u += b + g.uniform(0.4, 0.9)
    for k, f in enumerate((0.62, 0.44)):
        node.add("anodised_black", slab((x - w * 0.38 + w * f / 2, y - h * 0.2 - k * 1.3, 0.42), (w * f, 0.45, 0.05)), T=T)


def saddle(node, T, x, y, turn=0):
    """A strain-relief clamp over the end of a wire run."""
    M = T @ move(x, y) @ rot("z", turn)
    node.add("alu_machined", rbox((0, 0, 1.75), (5.6, 3.3, 3.5), 0.7), rbox((0, 0, 0.4), (9.6, 3.3, 0.8), 0.2), T=M)
    for s_ in (-1, 1):
        node.add("alu_machined", csk(on(M, s_ * 3.8, 0, 0.8), T[:3, 2], 0.75, sink=-0.04, n=8))


def wires(node, P, n, at=(), r=0.46, spread=0.0, plugged=False, step=3.2, mat_="wire_white"):
    """A laced run with its ties, and a plug on its end."""
    g, C, R = bundle(P, n, r, step=step, seg=4, spread=spread)
    node.add(mat_, g)
    for a in at:
        node.add("lacing_cord", lacing(C, a, R))
    if plugged:
        node.add("chip_black", plug(C[-1], C[-1] - C[-3], max(5.0, n * 1.15)))


def header(node, T, x, y, n, pitch=1.25, m="plastic_white", h=6.0):
    """A board connector lying on T's xy, its open side facing +y, with n gold pins."""
    w = n * pitch + 2.4
    M = T @ move(x, y, h * 0.48) @ rot("x", -90)
    node.add(m, plate(rrect(w, h * 0.86, 0.5, n=2), [rrect(w - 1.6, h * 0.6, 0.3, n=2)], 0, 6.0, 0.25), slab((0, 0, 1.2), (w - 1.4, h * 0.55, 2.0)), T=M)
    for k in range(n):
        node.add("gold_contact", slab(((k - (n - 1) / 2) * pitch, 0, 3.4), (0.45, 0.45, 3.2)), T=M)


def coil(r, n, ln, w=0.34, seg=8, wire=4):
    t = np.linspace(0, 2 * np.pi * n, int(seg * n))
    return tube(np.stack([np.cos(t) * r, np.sin(t) * r, (t / t[-1] - 0.5) * ln], 1), w, wire)


MERGE = {"lacing_cord": "wire_white", "solar_grid": "alu_machined"}
IN_MM = 1000.0


def finish(file, about, slot=None, ao=True, tris_max=None, merge=None, part=None, frame_ff=None, only_ff=None, **extra):
    """Builds the Blender objects, bakes, exports sat/<file>.glb and writes this model's part of sat.json.
    part = catalogue id (default: the file name) for parts, frame_ff = "6U" for a frame, only_ff = "1U" for a part made for one frame."""
    for n in Node.all:  # fewer draw calls: near-equal materials become one
        for a, b in {**MERGE, **(merge or {})}.items():
            if a in n.geo:
                n.geo.setdefault(b, []).extend(n.geo.pop(a))
    for n in Node.all:
        _object(n)
    bpy.context.view_layer.update()
    if ao:
        bake_ao(samples=int(os.environ.get("SAT_AO", "40")))
    path = os.path.join(out_dir(), "sat", f"{file}.glb")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_apply=False, export_extras=True, export_cameras=False,
                              export_lights=False, export_texcoords=True, export_normals=True, export_tangents=False, export_animations=False,
                              export_vertex_color="ACTIVE", export_image_format="NONE")
    tris = sum(n.tris() for n in Node.all)
    draws = sum(len(n.geo) for n in Node.all)
    b = bounds(Node.all)
    nodes = [n.name for n in Node.all]
    print(f"SAT {file}: {tris} tris, {draws} draws, x {b['min'][0]*1000:.1f}..{b['max'][0]*1000:.1f}  y {b['min'][1]*1000:.1f}..{b['max'][1]*1000:.1f}  z {b['min'][2]*1000:.1f}..{b['max'][2]*1000:.1f} mm")
    if os.environ.get("SAT_COUNT"):
        for n in Node.all:
            for m, gs in n.geo.items():
                big = sorted((len(g[3]) for g in gs), reverse=True)
                if sum(big) > 700:
                    print(f"SAT   {n.name} {m}: {sum(big)} in {len(gs)} pieces, largest {big[:5]}")
    if tris_max and tris > tris_max:
        raise RuntimeError(f"{file}: {tris} triangles, limit {tris_max}")
    from _layout import record

    record(file=file, about=about, slot=slot, part=part or file, frame_ff=frame_ff, only_ff=only_ff, triangles=tris, draws=draws, bounds=b, nodes=nodes, **extra)
    return {"id": f"sat-{file}", "file": f"sat/{file}.glb", "compress": "meshopt", "nodes": nodes, "clips": [], "boundsM": b, "lane": "satellite"}


def hand_over(*entries):
    write_manifest_entry({"entries": list(entries)})
