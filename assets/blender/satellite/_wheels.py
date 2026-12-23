"""Pointing units. Origin behind the cover, +y out through its window, z = down the body."""
from _kit import *  # noqa: F403
from _screws import screws


def axis_frame(pos, axis):
    y = unit(axis)
    up = np.array((0.0, 0, 1)) if abs(y[2]) < 0.9 else np.array((1.0, 0, 0))
    up = unit(up - y * (up @ y))
    M = np.eye(4)
    M[:3, 1], M[:3, 2], M[:3, 0], M[:3, 3] = y, up, np.cross(y, up), pos
    return M


def housing(p, T, R=18.6, h=12.0, k=6):
    """Open cup with windows and a rim; the wheel turns inside. T puts local z on the wheel axis, floor at z=0."""
    p.add("alu_machined", lathe([(0, -1.2), (R + 1.4, -1.2), (R + 1.4, 1.4), (R + 0.3, 1.4), (R + 0.3, 0.6), (5, 0.6), (5, 2.2), (0, 2.2)], 32, 0.3), T=T)
    p.add("alu_machined", lathe([(R + 0.3, h - 2.2), (R + 1.6, h - 2.2), (R + 1.6, h), (R + 0.3, h), (R + 0.3, h - 2.2)], 32, 0.3), T=T)
    for i in range(k):
        a = math.radians(30 + 360 / k * i)
        p.add("alu_machined", rbox((R + 0.95, 0, h / 2 - 0.4), (1.3, 5.2, h - 2.6), 0.25), T=T @ rot("z", math.degrees(a)))
        p.add("alu_machined", csk((math.cos(a) * (R + 0.95), math.sin(a) * (R + 0.95), h), (0, 0, 1), 0.62, sink=-0.02, n=6), T=T)


def wheel(p, name, pos, axis, R=17.4, seg=48):
    """Heavy brass rim, dished web with holes, motor hub. The node's y is the spin axis."""
    n = Node(name, p, axis_frame(pos, axis))
    L = frame((0, 0, 0), (0, 1, 0), (0, 0, 1))
    n.add("brass", lathe([(R - 4.2, 1.6), (R - 4.2, 0.4), (R - 0.4, 0), (R, 0.6), (R, 7.2), (R - 0.5, 7.8), (R - 3.6, 7.8), (R - 4.2, 7.0), (R - 4.2, 4.6)], seg, 0.25), T=L)
    q = R * 0.51
    n.add("alu_machined", plate(circle(R - 3.9, seg), [circle(R * 0.155, 14, (q * math.cos(a), q * math.sin(a))) for a in np.arange(6) * math.pi / 3], 2.6, 4.8, 0.35), T=L)
    s = R / 17.4
    n.add("alu_machined", lathe([(5.6 * s, 2.2), (5.6 * s, 6.2), (4.6 * s, 7.0), (2.4 * s, 7.0), (2.4 * s, 6.4), (0, 6.4)], 28, 0.3), T=L)
    for k in range(3):
        a = k * 2 * math.pi / 3
        n.add("alu_machined", csk((3.7 * s * math.cos(a), 3.7 * s * math.sin(a), 7.0), (0, 0, 1), 0.7, sink=0, n=6), T=L)
    n.add("alu_machined", rbox((R - 2.1, 0, 7.82), (2.2, 1.1, 0.1), 0.02), T=L)  # the mark that lets the eye see it turn
    return n


FEET = [(a * 36, -1.0, b * 21) for a in (-1, 1) for b in (-1, 1)]


def feet(p, y0=-4.0):
    """Four lugs behind the cover, and the screws that go into them."""
    for x, _, z in FEET:
        p.add("alu_machined", plate(rrect(11, 9, 2, n=3), z0=y0, z1=-1.0, ch=0.35), T=frame((x - np.sign(x) * 1.0, 0, z), (0, 1, 0), (0, 0, 1)))
    return screws(p, "pointing", FEET, 1.5)
