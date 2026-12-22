"""Geometry kit for the integration hall: numpy in, glTF-ready meshes out.

Everything is authored in the GAME's axes (metres, y up, +x east, +z south) and turned to Blender's when a mesh is made.
Each primitive writes its own normals, UV0 and light-map chart, so there is no unwrap step and no bevel modifier:
  UV0  metres (1 unit = 1 m); the game divides by the material's `tile`. u runs along the length of a member.
  UV1  one light-map atlas per group of files, no overlaps, texel density set per part with `d` (relative texels per metre).
Bevels are one flat chamfer with the big faces' normals on both sides, which shades as a round edge for very few triangles.
"""
from __future__ import annotations

import math
from contextlib import contextmanager

import numpy as np

V = lambda *a: np.array(a, float)  # noqa: E731


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v) or 1)


def T(x=0, y=0, z=0):
    m = np.eye(4)
    m[:3, 3] = (x, y, z)
    return m


def R(axis, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    m = np.eye(4)
    i, j = {"x": (1, 2), "y": (2, 0), "z": (0, 1)}[axis]
    m[i, i] = m[j, j] = c
    m[i, j], m[j, i] = -s, s
    return m


def frame(origin, z, up=(0, 1, 0)):
    """Matrix whose local z points along `z` and local y is as near to `up` as it can be."""
    z = unit(z)
    up = np.asarray(up, float)
    if abs(np.dot(z, unit(up))) > 0.999:
        up = V(1, 0, 0) if abs(z[0]) < 0.9 else V(0, 0, 1)
    x = unit(np.cross(up, z))
    y = np.cross(z, x)
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, z, origin
    return m


# ---- 2D profiles, counter-clockwise ------------------------------------------------------------
def rect(w, h, cx=0.0, cy=0.0):
    return np.array([(cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2), (cx + w / 2, cy + h / 2), (cx - w / 2, cy + h / 2)])


def h_section(w, h, tf, tw):
    """Rolled H: flanges at +-y, web along y."""
    a, b, t = w / 2, h / 2, tw / 2
    return np.array([(-a, -b), (a, -b), (a, -b + tf), (t, -b + tf), (t, b - tf), (a, b - tf), (a, b), (-a, b), (-a, b - tf), (-t, b - tf), (-t, -b + tf), (-a, -b + tf)])


def c_section(w, h, t):
    """Channel open towards +x, back at x = 0."""
    a = h / 2
    return np.array([(0, -a), (w, -a), (w, -a + t), (t, -a + t), (t, a - t), (w, a - t), (w, a), (0, a)])


def l_section(a, b, t):
    return np.array([(0, 0), (a, 0), (a, t), (t, t), (t, b), (0, b)])


def tslot(s, slot=0.2, depth=0.17, lip=0.07):
    """Square aluminium extrusion with one T-slot in each face."""
    h, w, d = s / 2, s * slot / 2, s * depth
    side = [(-h, -h), (-w, -h), (-w, -h + s * lip), (-w * 1.9, -h + s * lip), (-w * 1.9, -h + d), (w * 1.9, -h + d), (w * 1.9, -h + s * lip), (w, -h + s * lip), (w, -h)]
    out = []
    for k in range(4):
        c, sn = [(1, 0), (0, 1), (-1, 0), (0, -1)][k]
        out += [(x * c - y * sn, x * sn + y * c) for x, y in side]
    return np.array(out)


def ngon(r, n, phase=0.0):
    a = np.arange(n) * 2 * math.pi / n + phase
    return np.stack([np.cos(a) * r, np.sin(a) * r], 1)


def round_rect(w, h, r, k=3):
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(k + 1):
            a = math.radians(a0 + 90 * i / k)
            out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return np.array(out)


def earclip(p):
    """Triangles of a simple counter-clockwise polygon."""
    n = len(p)
    x, y = p[:, 0], p[:, 1]
    e = np.roll(p, -1, 0) - p
    f = np.roll(e, -1, 0)
    if (e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0] >= -1e-10).all():
        return [(0, i, i + 1) for i in range(1, n - 1)]
    idx, out = list(range(n)), []

    def cross(a, b, c):
        return (x[b] - x[a]) * (y[c] - y[a]) - (y[b] - y[a]) * (x[c] - x[a])

    guard = 0
    while len(idx) > 3 and guard < 10000:
        guard += 1
        for k in range(len(idx)):
            a, b, c = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]
            if cross(a, b, c) <= 1e-14:
                if abs(cross(a, b, c)) <= 1e-14:
                    idx.pop(k)
                    break
                continue
            if any(q not in (a, b, c) and cross(a, b, q) >= -1e-14 and cross(b, c, q) >= -1e-14 and cross(c, a, q) >= -1e-14 for q in idx):
                continue
            out.append((a, b, c))
            idx.pop(k)
            break
    if len(idx) == 3:
        out.append(tuple(idx))
    return out


def fillet(points, r, k=5):
    """Polyline with its inner corners rounded: bent pipe and cable routes."""
    p = [np.asarray(q, float) for q in points]
    out = [p[0]]
    for a, b, c in zip(p, p[1:], p[2:]):
        u, w = unit(a - b), unit(c - b)
        cosang = float(np.clip(np.dot(u, w), -1, 1))
        if cosang < -0.9995:
            out.append(b)
            continue
        half = math.acos(cosang) / 2
        t = min(r / math.tan(half), np.linalg.norm(a - b) * 0.49, np.linalg.norm(c - b) * 0.49)
        s, e = b + u * t, b + w * t
        for i in range(k + 1):
            f = i / k
            out.append((1 - f) ** 2 * s + 2 * f * (1 - f) * b + f * f * e)
    out.append(p[-1])
    return np.array(out)


def catenary(a, b, sag, n=9):
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, n)[:, None]
    p = a + (b - a) * t
    p[:, 1] -= (4 * sag * t * (1 - t))[:, 0]
    return p


def spline(points, k=6):
    """Catmull-Rom through the points: cables that lie where they were dropped."""
    p = np.asarray(points, float)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1 : i + 3]
        for t in np.arange(k) / k:
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    return np.vstack([out, p[-1:]])


# ---- the builder -------------------------------------------------------------------------------
class Geo:
    """Collects geometry for one GLB. `atlas` names the light map its UV1 belongs to."""

    def __init__(self, file, atlas):
        self.file, self.atlas = file, atlas
        self.mat, self.d = "steel_paint_grey", 20.0
        self.m = np.eye(4)
        self.node_ = None
        self.nodes: dict = {}      # name -> (pivot, parent)
        self.parts: list = []      # (node, material, P, N, T, U0, U1, chart index)
        self.charts: list = []     # [w, h, density]
        self.rng = np.random.default_rng(sum(map(ord, file)))

    # state
    @contextmanager
    def at(self, *ms, mat=None, d=None):
        old = self.m, self.mat, self.d
        for m in ms:
            self.m = self.m @ m
        self.mat, self.d = mat or self.mat, d or self.d
        yield self
        self.m, self.mat, self.d = old

    @contextmanager
    def node(self, name, pivot=(0, 0, 0), parent=None):
        """Geometry inside goes under a named empty whose origin is `pivot` (given in the current frame)."""
        self.empty(name, pivot, parent or self.node_)
        old, self.node_ = self.node_, name
        yield self
        self.node_ = old

    def empty(self, name, pivot=(0, 0, 0), parent=None):
        assert name not in self.nodes, name
        self.nodes[name] = ((self.m @ np.append(np.asarray(pivot, float), 1))[:3], parent)

    def chart(self, w, h):
        self.charts.append((max(w, 1e-5), max(h, 1e-5), self.d))
        return len(self.charts) - 1

    def add(self, P, N, tris, U0, U1, ch, mat=None):
        P, N = np.asarray(P, float), np.asarray(N, float)
        if not len(tris):
            return
        P = P @ self.m[:3, :3].T + self.m[:3, 3]
        N = N @ np.linalg.inv(self.m[:3, :3])
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        tris = np.asarray(tris, int)
        if np.linalg.det(self.m[:3, :3]) < 0:
            tris = tris[:, ::-1]
        ch = np.full(len(P), ch) if np.isscalar(ch) else np.asarray(ch)
        self.parts.append((self.node_, mat or self.mat, P, N, tris, np.asarray(U0, float), np.asarray(U1, float), ch))

    def off(self):
        return np.round(self.rng.random(2) * 8, 2)

    # primitives
    def extrude(self, prof, length, bevel=0.0, cap=None, smooth=False, caps=(True, True), closed=True, mat=None):
        """Profile in local x,y, extruded along local z from 0. bevel chamfers convex corners, cap the two ends."""
        prof = np.asarray(prof, float)
        cap = bevel if cap is None else cap
        n = len(prof)
        a, b = prof.copy(), np.roll(prof, -1, 0)
        if not closed:
            a, b, n = a[:-1], b[:-1], n - 1
        t = b - a
        ln = np.linalg.norm(t, axis=1, keepdims=True)
        t = t / np.maximum(ln, 1e-12)
        nm = np.stack([t[:, 1], -t[:, 0]], 1)
        if bevel:
            nx = np.roll(t, -1, 0)
            conv = (t[:, 0] * nx[:, 1] - t[:, 1] * nx[:, 0]) > 0.3
            if not closed:
                conv[-1] = False
            cut = np.where(conv, bevel, 0.0)
            b = b - t * cut[:, None]
            a = a + t * np.roll(cut, 1)[:, None]
        na, nb = nm, nm
        if smooth:
            s = nm + np.roll(nm, 1, 0)
            if not closed:
                s[0] = nm[0]
            s /= np.linalg.norm(s, axis=1, keepdims=True)
            na, nb = s, np.roll(s, -1, 0)
            if not closed:
                nb = nb.copy()
                nb[-1] = nm[-1]
        z0, z1 = cap if caps[0] else 0.0, length - (cap if caps[1] else 0.0)
        P, N, F, S = [], [], [], []
        s = 0.0
        o = self.off()
        for i in range(n):
            k = len(P)
            w = math.hypot(*(b[i] - a[i]))
            P += [(*a[i], z0), (*b[i], z0), (*b[i], z1), (*a[i], z1)]
            N += [(*na[i], 0), (*nb[i], 0), (*nb[i], 0), (*na[i], 0)]
            S += [(z0, s), (z0, s + w), (z1, s + w), (z1, s)]
            F += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
            s += w
            last = i == n - 1
            j = 0 if last else i + 1
            g = math.hypot(*(a[j] - b[i])) if (closed or not last) else 0
            if g > 1e-7:
                if last:
                    q = len(P)
                    P += [(*a[0], z0), (*a[0], z1)]
                    N += [(*na[0], 0), (*na[0], 0)]
                    S += [(z0, s + g), (z1, s + g)]
                    F += [(k + 1, q, q + 1), (k + 1, q + 1, k + 2)]
                else:
                    F += [(k + 1, k + 4, k + 7), (k + 1, k + 7, k + 2)]
                s += g
        S = np.array(S)
        self.add(P, N, F, S + o, S - (z0, 0), self.chart(z1 - z0, s), mat)
        lo = prof.min(0) - cap
        for end in (0, 1):
            if not caps[end] or not closed:
                continue
            zc, zr, sg = (0.0, z0, -1) if end == 0 else (length, z1, 1)
            ia, ib = a - nm * cap, b - nm * cap
            if cap and not bevel:                    # plain corners: move in along the mitre
                prev = np.roll(nm, 1, 0)
                k = 1 / np.maximum(1 + (nm * prev).sum(1, keepdims=True), 0.3)
                ia = a - (nm + prev) * k * cap
                ib = np.roll(ia, -1, 0)
            poly, ref = [], []
            for i in range(n):
                for q in (ia[i], ib[i]):
                    if not poly or math.hypot(*(q - poly[-1])) > 1e-7:
                        poly.append(q)
                    ref.append(len(poly) - 1)
            if len(poly) > 1 and math.hypot(*(poly[0] - poly[-1])) < 1e-7:
                poly.pop()
                ref = [r % len(poly) for r in ref]
            poly = np.array(poly)
            m = len(poly)
            P = [(*q, zc) for q in poly]
            N = [(0, 0, sg)] * m
            U = [q for q in poly]
            F = [f if sg > 0 else f[::-1] for f in earclip(poly)]
            if cap:
                for i in range(n):
                    k = len(P)
                    P += [(*a[i], zr), (*b[i], zr)]
                    N += [(*nm[i], 0), (*nm[i], 0)]
                    U += [a[i], b[i]]
                    j = (i + 1) % n
                    kj = m + 2 * j
                    q = [(k, k + 1, ref[2 * i + 1]), (k, ref[2 * i + 1], ref[2 * i])]
                    if math.hypot(*(a[j] - b[i])) > 1e-7:
                        q += [(k + 1, kj, ref[2 * j]), (k + 1, ref[2 * j], ref[2 * i + 1])]
                    F += [f if sg > 0 else f[::-1] for f in q if len(set(f)) == 3]
            U = np.array(U) - lo
            self.add(P, N, F, U + o, U, self.chart(*U.max(0)), mat)

    def box(self, c, size, bevel=0.0, mat=None):
        """Axis-aligned box about `c`, extruded along its longest side."""
        size = V(*size)
        ax = int(np.argmax(size))
        i, j = [(1, 2), (2, 0), (0, 1)][ax]
        m = np.zeros((4, 4))
        m[i, 0] = m[j, 1] = m[ax, 2] = m[3, 3] = 1
        c = V(*c)
        c[ax] -= size[ax] / 2
        m[:3, 3] = c
        with self.at(m):
            self.extrude(rect(size[i], size[j]), size[ax], min(bevel, size.min() * 0.45), mat=mat)

    def beam(self, p0, p1, prof, up=(0, 1, 0), bevel=0.0, mat=None, caps=(True, True), smooth=False):
        p0, p1 = V(*p0), V(*p1)
        with self.at(frame(p0, p1 - p0, up)):
            self.extrude(prof, float(np.linalg.norm(p1 - p0)), bevel, mat=mat, caps=caps, smooth=smooth)

    def cyl(self, p0, p1, r, seg=16, bevel=0.0, mat=None, caps=(True, True)):
        """Round bar with crisp, slightly chamfered ends."""
        p0, p1 = V(*p0), V(*p1)
        L = float(np.linalg.norm(p1 - p0))
        b = min(bevel, L * 0.4, r * 0.6)
        prof = [(0, 0), (r - b, 0), (r, b), (r, L - b), (r - b, L), (0, L)] if b else [(0, 0), (r, 0), (r, L), (0, L)]
        if not caps[0]:
            prof = prof[1:]
        if not caps[1]:
            prof = prof[:-1]
        with self.at(frame(p0, p1 - p0) @ R("x", 90)):
            self.lathe(prof, seg, mat=mat)

    def lathe(self, prof, seg=24, crease=40, mat=None, arc=360.0):
        """Profile [(radius, y)] turned about local y. Walk it so that the outside is on the right going up."""
        prof = np.asarray(prof, float)
        d = np.diff(prof, axis=0)
        ln = np.hypot(d[:, 0], d[:, 1])
        keep = ln > 1e-9
        prof = np.vstack([prof[:1], prof[1:][keep]])
        d, ln = d[keep], ln[keep]
        nm = np.stack([d[:, 1], -d[:, 0]], 1) / ln[:, None]
        cc = math.cos(math.radians(crease))
        rows, s = [], 0.0
        for i in range(len(d)):
            n0 = n1 = nm[i]
            if i and np.dot(nm[i], nm[i - 1]) > cc:
                n0 = unit(nm[i] + nm[i - 1])
            if i < len(d) - 1 and np.dot(nm[i], nm[i + 1]) > cc:
                n1 = unit(nm[i] + nm[i + 1])
            rows.append((prof[i], n0, s, prof[i + 1], n1, s + ln[i]))
            s += ln[i]
        a = np.radians(np.linspace(0, arc, seg + 1))
        ca, sa = np.cos(a), np.sin(a)
        rmax = prof[:, 0].max()
        P, N, U, F = [], [], [], []
        w = math.radians(arc) * rmax
        for p0, n0, s0, p1, n1, s1 in rows:
            k = len(P) * (seg + 1)
            for p, n, ss in ((p0, n0, s0), (p1, n1, s1)):
                P.append(np.stack([p[0] * ca, np.full(seg + 1, p[1]), -p[0] * sa], 1))
                N.append(np.stack([n[0] * ca, np.full(seg + 1, n[1]), -n[0] * sa], 1))
                U.append(np.stack([np.linspace(0, w, seg + 1), np.full(seg + 1, ss)], 1))
            for i in range(seg):
                q, q1 = k + i, k + seg + 1 + i
                if p0[0] > 1e-7:
                    F.append((q, q + 1, q1 + 1) if p1[0] > 1e-7 else (q, q + 1, q1))
                if p1[0] > 1e-7:
                    F.append((q, q1 + 1, q1))
        U = np.concatenate(U)
        self.add(np.concatenate(P), np.concatenate(N), F, U + self.off(), U, self.chart(w, s), mat)

    def tube(self, path, r, seg=8, mat=None, caps=True, closed=False):
        """Round section swept along a polyline."""
        p = np.asarray(path, float)
        n = len(p)
        if closed:
            tg = np.array([unit(p[(i + 1) % n] - p[i - 1]) for i in range(n)])
        else:
            d = np.diff(p, axis=0)
            ud = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-12)
            tg = np.vstack([ud[:1], ud[:-1] + ud[1:], ud[-1:]])
            tg /= np.maximum(np.linalg.norm(tg, axis=1, keepdims=True), 1e-12)
        x = unit(np.cross(tg[0], V(0, 1, 0) if abs(tg[0][1]) < 0.9 else V(1, 0, 0)))
        r = np.broadcast_to(np.asarray(r, float), (n,))
        a = np.linspace(0, 2 * math.pi, seg + 1)
        P, N, U, s = [], [], [], 0.0
        order = list(range(n)) + ([0] if closed else [])
        for c, i in enumerate(order):
            if c:
                s += np.linalg.norm(p[i] - p[order[c - 1]])
            x = unit(x - tg[i] * np.dot(x, tg[i]))
            y = np.cross(tg[i], x)
            nn = np.outer(np.cos(a), x) + np.outer(np.sin(a), y)
            P.append(p[i] + nn * r[i])
            N.append(nn)
            U.append(np.stack([np.full(seg + 1, s), a * r.max()], 1))
        F = []
        for c in range(len(order) - 1):
            k = c * (seg + 1)
            for i in range(seg):
                F += [(k + i, k + i + 1, k + seg + 2 + i), (k + i, k + seg + 2 + i, k + seg + 1 + i)]
        U = np.concatenate(U)
        self.add(np.concatenate(P), np.concatenate(N), F, U + self.off(), U, self.chart(s, 2 * math.pi * r.max()), mat)
        if caps and not closed:
            for i, sg in ((0, -1), (n - 1, 1)):
                loc = np.stack([np.cos(a[:-1]), np.sin(a[:-1])], 1) * r[i] + r[i]
                f = [(0, j, j + 1) if sg > 0 else (0, j + 1, j) for j in range(1, seg - 1)]
                self.add(P[i][:-1], [tg[i] * sg] * seg, f, loc, loc, self.chart(2 * r[i], 2 * r[i]), mat)

    def sheet(self, G, mat=None, flip=False, normals=None):
        """Grid of points (nu, nv, 3) as one smooth surface; normal is du x dv."""
        G = np.asarray(G, float)
        nu, nv = G.shape[:2]
        if normals is None:
            normals = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1))
            normals /= np.maximum(np.linalg.norm(normals, axis=2, keepdims=True), 1e-12)
        if flip:
            normals = -normals
        su = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))])
        sv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2).mean(0))])
        U = np.stack(np.meshgrid(su, sv, indexing="ij"), 2).reshape(-1, 2)
        i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing="ij")
        k = (i * nv + j).ravel()
        F = np.concatenate([np.stack([k, k + nv, k + nv + 1], 1), np.stack([k, k + nv + 1, k + 1], 1)])
        self.add(G.reshape(-1, 3), normals.reshape(-1, 3), F[:, ::-1] if flip else F, U + self.off(), U, self.chart(su[-1], sv[-1]), mat)

    def quad(self, p0, u, v, mat=None, uv=None):
        """Flat rectangle from corner p0 along u and v; normal u x v. uv=(u0,v0,u1,v1) overrides UV0."""
        p0, u, v = V(*p0), V(*u), V(*v)
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        P = [p0, p0 + u, p0 + u + v, p0 + v]
        U = np.array([(0, 0), (lu, 0), (lu, lv), (0, lv)])
        U0 = U + self.off() if uv is None else np.array([(uv[0], uv[1]), (uv[2], uv[1]), (uv[2], uv[3]), (uv[0], uv[3])])
        self.add(P, [unit(np.cross(u, v))] * 4, [(0, 1, 2), (0, 2, 3)], U0, U, self.chart(lu, lv), mat)

    def bolt(self, p, axis, r=0.008, h=None, n=6, mat="steel_screw", washer=False):
        """Fastener head standing on a surface. One tiny chart: the top seen from above with the sides splayed out."""
        h = h or r * 0.75
        rs = [(r, 0.0, 0), (r, h * 0.75, 0), (r * 0.82, h, 1)]
        if washer:
            rs = [(r * 1.6, 0.0, 0), (r * 1.6, h * 0.2, 1), (r, h * 0.2, 0), (r, h * 0.8, 0), (r * 0.82, h, 1)]
        a = np.arange(n) * 2 * math.pi / n
        c = np.stack([np.cos(a), np.sin(a)], 1)
        P, N, U, F = [], [], [], []
        for k, (rr, z, top) in enumerate(rs):
            P += [(x * rr, y * rr, z) for x, y in c]
            N += [(0, 0, 1) if top else (x, y, 0.15) for x, y in c]
            U += list(c * (rs[-1][0] + (h - z) + max(0, rr - rs[-1][0])))
            if k:
                q = (k - 1) * n
                F += [t for i in range(n) for t in ((q + i, q + (i + 1) % n, q + n + (i + 1) % n), (q + i, q + n + (i + 1) % n, q + n + i))]
        q = (len(rs) - 1) * n
        F += [(q, q + i, q + i + 1) for i in range(1, n - 1)]
        U = np.array(U)
        U -= U.min(0)
        with self.at(frame(p, axis)):
            self.add(P, N, F, U, U, self.chart(*U.max(0)), mat)

    # finish
    def merged(self):
        """{(node, material): arrays} with chart indices kept."""
        out = {}
        for part in self.parts:
            out.setdefault((part[0], part[1]), []).append(part)
        res = {}
        for key, ps in out.items():
            base = np.cumsum([0] + [len(p[2]) for p in ps[:-1]])
            res[key] = [np.concatenate([p[2] for p in ps]), np.concatenate([p[3] for p in ps]), np.concatenate([p[4] + b for p, b in zip(ps, base)]),
                        np.concatenate([p[5] for p in ps]), np.concatenate([p[6] for p in ps]), np.concatenate([p[7] for p in ps])]
        return res


# ---- light-map packing ---------------------------------------------------------------------------
def pack(geos, size, pad=3, min_px=2):
    """Shelf-pack every chart of `geos` into one size x size atlas, as large as fits. Leaves geo.place for uv1()."""
    ch = np.concatenate([np.array(g.charts) for g in geos])
    w, h = ch[:, 0] * ch[:, 2], ch[:, 1] * ch[:, 2]
    rot = h > w
    w, h = np.where(rot, h, w), np.where(rot, w, h)

    def lay(s):
        W = np.maximum(np.ceil(w * s), min_px) + 2 * pad
        H = np.maximum(np.ceil(h * s), min_px) + 2 * pad
        if W.max() > size or (W * H).sum() > size * size:
            return None
        order = np.lexsort((-W, -H))
        X, Y = np.zeros(len(W)), np.zeros(len(W))
        shelves = []  # [x, y], first fit among the latest shelves
        top = 0
        for i in order:
            for sh in shelves[-60:]:
                if sh[0] + W[i] <= size:
                    X[i], Y[i] = sh
                    sh[0] += W[i]
                    break
            else:
                if top + H[i] > size:
                    return None
                X[i], Y[i] = 0, top
                shelves.append([W[i], top])
                top += H[i]
        return X, Y, W, H, top

    lo, hi = 1e-3, 64.0
    for _ in range(18):
        mid = math.sqrt(lo * hi)
        lo, hi = (mid, hi) if lay(mid) else (lo, mid)
    X, Y, W, H, top = lay(lo)
    fill = float(((W - 2 * pad) * (H - 2 * pad)).sum() / size / size)
    k = 0
    for g in geos:
        n = len(g.charts)
        g.place = dict(x=X[k:k + n], y=Y[k:k + n], w=W[k:k + n] - 2 * pad, h=H[k:k + n] - 2 * pad, rot=rot[k:k + n], size=size, pad=pad)
        k += n
    return dict(size=size, scale=round(lo, 4), charts=len(w), fill=round(fill, 3))


def uv1(g, U, ch):
    """Chart metres to atlas 0..1 (v up, as Blender). Each chart fills its cell from half a texel inside."""
    p = g.place
    c = np.array(g.charts)
    r = p["rot"][ch]
    u = np.clip(np.where(r, U[:, 1] / c[ch, 1], U[:, 0] / c[ch, 0]), 0, 1)
    v = np.clip(np.where(r, U[:, 0] / c[ch, 0], U[:, 1] / c[ch, 1]), 0, 1)
    x = p["x"][ch] + p["pad"] + u * p["w"][ch]
    y = p["y"][ch] + p["pad"] + v * p["h"][ch]
    return np.stack([x, y], 1) / p["size"]


# ---- Blender -----------------------------------------------------------------------------------
def to_objects(g, get_mat):
    """Blender objects of one Geo: `<file>__<material>` for still things, `<node>__<material>` under each named empty."""
    import bpy

    made = {}

    def bl(p):
        return (p[0], -p[2], p[1])

    for name in g.nodes:
        o = bpy.data.objects.new(name, None)
        o.empty_display_size = 0.02
        bpy.context.scene.collection.objects.link(o)
        made[name] = o
    for name, (piv, parent) in g.nodes.items():
        base = g.nodes[parent][0] if parent else np.zeros(3)
        made[name].parent = made.get(parent)
        made[name].location = bl(piv - base)
    objs = []
    for (node, mat), (P, N, F, U0, U1, ch) in sorted(g.merged().items(), key=lambda kv: (kv[0][0] or "", kv[0][1])):
        name = f"{node or g.file}__{mat}"
        P = P - (g.nodes[node][0] if node else 0)
        a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
        F = F[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-12]
        me = bpy.data.meshes.new(name)
        me.vertices.add(len(P))
        me.vertices.foreach_set("co", np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).astype(np.float32).ravel())
        me.loops.add(F.size)
        me.loops.foreach_set("vertex_index", F.ravel().astype(np.int32))
        me.polygons.add(len(F))
        me.polygons.foreach_set("loop_start", np.arange(0, F.size, 3, dtype=np.int32))
        me.polygons.foreach_set("use_smooth", np.ones(len(F), bool))
        me.update(calc_edges=True)
        for lay, uv in (("UVMap", U0), ("Lightmap", uv1(g, U1, ch))):
            me.uv_layers.new(name=lay).data.foreach_set("uv", uv[F.ravel()].astype(np.float32).ravel())
        me.normals_split_custom_set_from_vertices(np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1).astype(np.float32))
        me.materials.append(get_mat(mat))
        o = bpy.data.objects.new(name, me)
        o.parent = made.get(node)
        bpy.context.scene.collection.objects.link(o)
        objs.append(o)
    return objs


def faults(g):
    """Winding against the normals: a face that looks the wrong way disappears in the game."""
    bad = {}
    for (node, mat), (P, N, F, *_r) in g.merged().items():
        fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
        area = np.linalg.norm(fn, axis=1)
        k = ((fn * N[F].sum(1)).sum(1) < -1e-3 * area) & (area > 1e-10)
        if k.any():
            bad[f"{node or g.file}/{mat}"] = (int(k.sum()), np.round(P[F[k]].mean(1)[0], 2).tolist())
    return bad
