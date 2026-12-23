"""Computers: one board, two, or a sealed box of cards. Origin = foot of the stack, +y up, connectors on the +z edge (seen
through the cover window)."""
from _kit import *  # noqa: F403
from _screws import screws

W, D, ZC = 90.0, 80.0, -4.5
c = None
g = None
used: list = []


def board(y):
    c.add("pcb_green", plate(notched(W, D, 10.5, 10.5), [circle(1.7, 12, (a * 32, b * 26)) for a in (-1, 1) for b in (-1, 1)], y, y + 1.6, 0.2, dens=14), T=frame((0, 0, ZC), (0, 1, 0), (0, 0, 1)))
    for a in (-1, 1):
        for b in (-1, 1):
            c.add("gold_contact", lathe([(3.1, y + 1.6), (3.1, y + 1.68), (1.7, y + 1.68)], 12, 0), T=frame((a * 32, 0, ZC - b * 26), (0, 1, 0)))


def free(x, z, w, d):
    return all(abs(x - a) > (w + p) / 2 + 0.6 or abs(z - b) > (d + q) / 2 + 0.6 for a, b, p, q in used)


def quad(x, y, z, s, h=1.4, legs=12, pitch=1.0):
    """Flat chip with bent legs on four sides, a dimple and a printed square instead of words."""
    used.append((x, z, s + 3, s + 3))
    c.add("chip_black", rbox((x, y + 0.2 + h / 2, z), (s, h, s), 0.18))
    c.add("alu_machined", lathe([(0.7, 0), (0.35, -0.1), (0, -0.12)][::-1], 6, 0), T=frame((x - s * 0.38, y + 0.22 + h, z - s * 0.38), (0, 1, 0)))
    for k in range(legs):
        t = (k - (legs - 1) / 2) * pitch
        for sx, sz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            p = (x + sx * (s / 2 + 0.65) + (t if sz else 0), y + 0.35, z + sz * (s / 2 + 0.65) + (t if sx else 0))
            c.add("alu_machined", slab(p, (1.4 if sx else 0.36, 0.5, 1.4 if sz else 0.36)))


def small(y, n, x0, x1, z0, z1):
    """Resistors and capacitors in ordered rows, as a layout tool leaves them."""
    k = tries = 0
    while k < n and tries < 900:
        tries += 1
        x, z = round(g.uniform(x0, x1) / 1.6) * 1.6, round(g.uniform(z0, z1) / 2.8) * 2.8
        r = g.random() < 0.35
        w, d = (1.0, 2.0) if r else (2.0, 1.0)
        if not free(x, z, w, d):
            continue
        used.append((x, z, w, d))
        h = g.choice([0.5, 0.7, 0.95])
        ax = 2 if r else 0
        s1, off = [0.0, 0, 0], np.zeros(3)
        c.add("chip_black" if k % 3 else "plastic_white", slab((x, y + h / 2, z), (w * (0.6 if ax == 0 else 1), h, d * (0.6 if ax == 2 else 1))))
        off[ax] = 0.8
        s1 = [w, h * 1.04, d]
        s1[ax] = 0.42
        for t in (-1, 1):
            c.add("alu_machined", slab(np.array((x, y + h / 2, z)) + off * t, s1))
        k += 1



def start(name):
    global c, g
    begin()
    used.clear()
    g = np.random.default_rng(12)
    c = Node(f"computer_{name}")
    return c


def edge_connectors(y, spec, h=6.0):
    for x, n, m in spec:
        w = n * 1.25 + 2.4
        used.append((x, 31.4, w + 1, 9))
        c.add(m, plate(rrect(w, 5.2, 0.5, n=2), [rrect(w - 1.6, 3.6, 0.3, n=2)], 0, h, 0.25), slab((0, 0, 1.2), (w - 1.4, 3.4, 2.0)), T=frame((x, y + 2.7, 29.6), (0, 0, 1)))
        for k in range(n):
            u = x + (k - (n - 1) / 2) * 1.25
            c.add("gold_contact", slab((u, y + 2.7, 33.4), (0.4, 0.4, 3.4)))
            c.add("alu_machined", slab((u, y + 0.25, 28.4), (0.5, 0.5, 2.4)))


def stacking(y0, y1):
    """Two rows of long pins that carry power and data from board to board."""
    for row in (0, 1):
        z = -33 + row * 5.6
        c.add("chip_black", rbox((0, (y0 + y1) / 2, z), (54, y1 - y0 - 0.6, 5.0), 0.35))
        used.append((0, z, 56, 6))
        for k in range(26):
            for t in (-1, 1):
                c.add("gold_contact", slab(((k - 12.5) * 2.0, y1 + 2.4, z + t * 1.2), (0.55, 3.0, 0.55)))


def can(x, y, z, w, d, h=3.2, m="alu_brushed"):
    used.append((x, z, w + 1, d + 1))
    c.add(m, plate(rrect(w, d, 1.2, n=3), [circle(0.9, 8, (a * w * 0.28, b * d * 0.29)) for a in (-1, 0, 1) for b in (-1, 1)], 0, h, 0.45), T=frame((x, y, z), (0, 1, 0), (0, 0, 1)))


def memory(x, y, z):
    used.append((x, z, 12, 9))
    c.add("chip_black", rbox((x, y + 0.8, z), (11, 1.1, 8), 0.15))
    for k in range(7):
        for t in (-1, 1):
            c.add("alu_machined", slab((x + (k - 3) * 1.4, y + 0.3, z + t * 4.6), (0.4, 0.4, 1.4)))


def tantalum(x, y, z, light):
    used.append((x, z, 5, 7))
    c.add("plastic_white" if light else "chip_black", rbox((x, y + 1.4, z), (3.4, 2.8, 6), 0.35))
    c.add("alu_machined", rbox((x, y + 0.8, z), (2.4, 1.4, 6.5), 0.2))


def posts(levels, top):
    """Hex stand-offs between the levels (y pairs) and the four screws on top that hold the stack down."""
    P = []
    for a in (-1, 1):
        for b in (-1, 1):
            T = frame((a * 32, 0, ZC - b * 26), (0, 1, 0))
            for y0, y1 in levels:
                c.add("alu_machined", plate(circle(2.9, 6), z0=y0, z1=y1, ch=0.3, bot=False), T=T)
            P.append((a * 32, top, ZC - b * 26))
    return screws(c, "computer", P, 1.7)
