"""Pieces the cameras share. Local axes of a camera: +y out of the end of the satellite, origin on the flange."""
from _kit import *  # noqa: F403


def ay(y):
    return frame((0, y, 0), (0, 1, 0), (0, 0, 1))


UP_ = ay(0)


def dome(r, sag, n=9):
    """Profile of a lens face, from rim to middle."""
    R = (r * r + sag * sag) / (2 * sag)
    return [(r * math.cos(t), math.sqrt(R * R - (r * math.cos(t)) ** 2) - (R - sag)) for t in np.linspace(0, math.pi / 2, n)]


def screws4(c, xz, y, r=2.7):
    """The four screws that hold a part down, each its own node with its origin at the seat."""
    names = []
    for i, (x, z) in enumerate(xz):
        s = Node(f"screw_{i + 1}", c, move(x, y, z))
        s.add("steel_screw", cap_screw((0, 0, 0), (0, 1, 0), r, r * 1.07, n=18), put(lathe([(0, -7), (r * 0.44, -7), (r * 0.55, -6.4), (r * 0.55, 0.5)], 10, 0.2), UP_))
        names.append(s.name)
    return names


CORNERS = [(-36.4, -36.4), (36.4, -36.4), (36.4, 36.4), (-36.4, 36.4)]


def flange(c, hole, seg=40, extra=()):
    """The common 83 mm interface plate with four corner tabs."""
    c.add("alu_machined", plate(round_poly(cut_square(83, 83, 5), 2.5), [circle(hole, seg)] + [(circle(1.3, 8, (a * 37, b * 12)), 0.3) for a in (-1, 1) for b in (-1, 1)] + list(extra), 0, 2.2, 0.35, dens=11), T=UP_)
    for x, z in CORNERS:
        c.add("alu_machined", plate(rrect(11, 11, 2.2, n=4), [circle(2.0, 12)], 2.0, 4.0, 0.4), T=frame((x, 0, z), (0, 1, 0)))
    return screws4(c, CORNERS, 4.0)


def knurl(r0, r1, k):
    return np.array([(math.cos(t) * R, math.sin(t) * R) for i in range(k) for o, R in ((0, r0), (0.22, r1), (0.5, r1), (0.72, r0)) for t in [2 * math.pi * (i + o) / k]])


def box_wrap(B, rad=5.0):
    """(perimeter, surface) of a rounded square housing: x of the sheet runs round it, y of the sheet is its height."""
    per = 4 * (B - 2 * rad) + 2 * math.pi * rad

    def wrap(p):
        s = (p[..., 0] + per / 2) % per
        st, ar = B - 2 * rad, math.pi / 2 * rad
        side = np.minimum((s // (st + ar)).astype(int), 3)
        t = s - side * (st + ar)
        line = t < st
        a = np.where(line, 0, (t - st) / rad)
        x = np.where(line, t - st / 2, st / 2 + rad * np.sin(a))
        zz = np.where(line, st / 2 + rad, st / 2 + rad * np.cos(a))
        nx, nz = np.sin(a), np.cos(a)
        cs, sn = np.cos(side * math.pi / 2), np.sin(side * math.pi / 2)
        return np.stack([x * cs + zz * sn, p[..., 1], -x * sn + zz * cs], -1), np.stack([nx * cs + nz * sn, np.zeros_like(nx), -nx * sn + nz * cs], -1)

    return per, wrap


def tube_wrap(R):
    """The same for a round tube."""
    def wrap(p):
        a = p[..., 0] / R
        n = np.stack([np.sin(a), np.zeros_like(a), np.cos(a)], -1)
        return n * R + np.stack([np.zeros_like(a), p[..., 1], np.zeros_like(a)], -1), n

    return 2 * math.pi * R, wrap
