"""Computer: two stacked boards on standoffs. Origin = foot of the stack, +y up, connectors on the +z edge (seen through the cover window)."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _kit import *  # noqa: F401,F403,E402

begin()
c = Node("computer_standard")
g = np.random.default_rng(12)
W, D, ZC = 90.0, 80.0, -4.5
used: list = []


def board(y):
    c.add("pcb_green", plate(notched(W, D, 10.5, 10.5), [circle(1.7, 12, (a * 32, b * 26)) for a in (-1, 1) for b in (-1, 1)], y, y + 1.6, 0.2, dens=8), T=frame((0, 0, ZC), (0, 1, 0), (0, 0, 1)))
    for a in (-1, 1):
        for b in (-1, 1):
            c.add("kapton_gold", lathe([(3.1, y + 1.6), (3.1, y + 1.68), (1.7, y + 1.68)], 18, 0.02), T=frame((a * 32, 0, ZC - b * 26), (0, 1, 0)))


def free(x, z, w, d):
    return all(abs(x - a) > (w + p) / 2 + 0.6 or abs(z - b) > (d + q) / 2 + 0.6 for a, b, p, q in used)


def quad(x, y, z, s, h=1.4, legs=16, pitch=0.8):
    """Flat chip with bent legs on four sides, a dimple and a printed square instead of words."""
    used.append((x, z, s + 3, s + 3))
    c.add("chip_black", rbox((x, y + 0.2 + h / 2, z), (s, h, s), 0.18))
    c.add("alu_machined", lathe([(0.7, 0), (0.35, -0.1), (0, -0.12)][::-1], 10, 0), T=frame((x - s * 0.38, y + 0.22 + h, z - s * 0.38), (0, 1, 0)))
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
        c.add("chip_black" if k % 3 else "plastic_white", rbox((x, y + h / 2, z), (w * (0.6 if ax == 0 else 1), h, d * (0.6 if ax == 2 else 1)), 0.08))
        off[ax] = 0.8
        s1 = [w, h * 1.04, d]
        s1[ax] = 0.42
        for t in (-1, 1):
            c.add("alu_machined", slab(np.array((x, y + h / 2, z)) + off * t, s1))
        k += 1


# --- lower board
board(8)
y = 9.6
for x, n, m in ((-23, 9, "plastic_white"), (-8, 7, "plastic_white"), (6, 7, "chip_black"), (22, 10, "plastic_white")):  # edge connectors
    w = n * 1.25 + 2.4
    used.append((x, 31.4, w + 1, 9))
    c.add(m, plate(rrect(w, 5.2, 0.5), [rrect(w - 1.6, 3.6, 0.3)], 0, 6.0, 0.25), rbox((0, 0, 1.2), (w - 1.4, 3.4, 2.0), 0.1), T=frame((x, y + 2.7, 29.6), (0, 0, 1)))
    for k in range(n):
        c.add("kapton_gold", slab((x + (k - (n - 1) / 2) * 1.25, y + 2.7, 33.4), (0.4, 0.4, 3.4)))
        c.add("alu_machined", slab((x + (k - (n - 1) / 2) * 1.25, y + 0.25, 28.4), (0.5, 0.5, 2.4)))
quad(-14, y, 6, 15)
c.add("alu_machined", plate(rrect(18, 13, 1), z0=0, z1=2.6, ch=0.4), T=frame((14, y, 8), (0, 1, 0)))
used.append((14, 8, 19, 14))
small(y, 60, -40, 40, -22, 24)
# --- stacking connector between the boards
used.clear()
for row in (0, 1):
    c.add("chip_black", rbox((0, y + 5.6, -33 + row * 5.6), (54, 11.4, 5.0), 0.35))
    for k in range(26):
        for t in (-1, 1):
            c.add("kapton_gold", slab(((k - 12.5) * 2.0, 27.4, -33 + row * 5.6 + t * 1.2), (0.55, 4.2, 0.55)))
    c.add("chip_black", rbox((0, 24.6, -33 + row * 5.6), (54, 2.2, 5.0), 0.3))
    used.append((0, -33 + row * 5.6, 56, 6))
# --- upper board: processor under a shield frame, memory, radio crystal, coin of tantalum capacitors
board(22)
y = 23.6
quad(-18, y, 2, 17, 1.6, 18)
for z in (-8, 6):
    used.append((8, z, 12, 9))
    c.add("chip_black", rbox((8, y + 0.8, z), (11, 1.1, 8), 0.15))
    for k in range(7):
        for t in (-1, 1):
            c.add("alu_machined", slab((8 + (k - 3) * 1.4, y + 0.3, z + t * 4.6), (0.4, 0.4, 1.4)))
c.add("alu_brushed", plate(rrect(21, 24, 1.2), [circle(0.9, 10, (a * 6, b * 7)) for a in (-1, 0, 1) for b in (-1, 1)], 0, 3.2, 0.45, dens=7), T=frame((29, y, 0), (0, 1, 0), (0, 0, 1)))
used.append((29, 0, 22, 25))
c.add("alu_machined", rbox((-1, y + 0.9, 18), (7.2, 1.8, 3.2), 0.6))
used.append((-1, 18, 8, 4))
for k in range(4):
    used.append((-34 + 5 * k, 20, 5, 7))
    c.add("plastic_white" if k == 3 else "chip_black", rbox((-34 + 5 * k, y + 1.4, 20), (3.4, 2.8, 6), 0.35))
    c.add("alu_machined", rbox((-34 + 5 * k, y + 0.8, 20), (2.4, 1.4, 6.5), 0.2))
for x in (12, 26):
    used.append((x, 31, 12, 8))
    c.add("chip_black", plate(rrect(11, 4.6, 0.5), [rrect(9.6, 3.2, 0.3)], 0, 5.4, 0.25), T=frame((x, y + 2.4, 30.2), (0, 0, 1)))
    for k in range(6):
        c.add("kapton_gold", slab((x + (k - 2.5) * 1.4, y + 2.4, 33.4), (0.4, 0.4, 3.6)))
small(y, 80, -42, 42, -24, 28)
# --- standoffs and foot
for a in (-1, 1):
    for b in (-1, 1):
        T = frame((a * 32, 0, ZC - b * 26), (0, 1, 0))
        c.add("alu_machined", plate(circle(2.9, 6), z0=0, z1=8, ch=0.3), plate(circle(2.9, 6), z0=9.6, z1=22, ch=0.3), cap_screw((0, 0, 23.6), (0, 0, 1), 2.0, 1.8), T=T)
hand_over(finish("computer-standard", "two boards on standoffs: processor, memory, shields, stacking and edge connectors", "computer", tris_max=45000))
