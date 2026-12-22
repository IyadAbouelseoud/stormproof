"""Radio: board and shielded can hanging through the end plate, two folded spring-tape antennas on top.
Local axes = mount: +y out of the end, origin on the end plate."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _kit import *  # noqa: F401,F403,E402

begin()
r = Node("radio_standard")
UP = frame((0, 0, 0), (0, 1, 0), (0, 0, 1))
q = [(a * 38, b * 38) for a in (-1, 1) for b in (-1, 1)]
r.add("pcb_black", plate(rrect(82, 82, 3), screw_holes(q, 1.6), 0, 1.6, 0.25, dens=8), T=UP)
for x, y in q:
    r.add("alu_machined", put(csk((x, y, 1.6), (0, 0, 1), 1.6), UP))
# underside: board, can with lid, coax
r.add("pcb_black", plate(rrect(69, 69, 2), z0=-4.6, z1=-3.0, ch=0.2, dens=9), T=UP)
for a in (-1, 1):
    for b in (-1, 1):
        r.add("alu_machined", rbox((a * 31, -1.6, b * 31), (5, 3.4, 5), 0.5))
r.add("alu_brushed", plate(rrect(56, 52, 3), z0=-22, z1=-4.6, ch=0.6, dens=9), plate(rrect(58, 54, 3), z0=-24, z1=-22.2, ch=0.5, dens=9), T=UP)
for a in (-1, 0, 1):
    for b in (-1, 1):
        r.add("alu_machined", csk((a * 25.5, -24, b * 23.5), (0, -1, 0), 1.3, n=14))
for k in range(6):  # stiffening ribs on the can
    r.add("alu_brushed", rbox((0, -8.0 - 2.2 * k, 26.2), (44, 0.9, 1.0), 0.25), rbox((0, -8.0 - 2.2 * k, -26.2), (44, 0.9, 1.0), 0.25))
for a in (-1, 1):
    T = frame((a * 14, -15, 26), (0, 0, 1))
    r.add("kapton_gold", lathe([(3.4, 0), (3.4, 1.2), (2.6, 1.2), (2.6, 5.4), (2.9, 5.4), (2.9, 7.2), (0, 7.2)], 20, 0.25), T=T)
    r.add("anodised_black", tube(spline([(a * 14, -15, 33), (a * 14, -15, 35.4), (a * 17, -12, 35.6), (a * 25, -6.5, 34.8), (a * 30, -3, 33.6), (a * 31, -1, 33.4)], 1.6), 0.85, 8))
# top: patch antenna, tuning can, silver feed lines, keepers
r.add("plastic_white", plate(rrect(27, 27, 1), z0=1.6, z1=5.2, ch=0.35, dens=9), T=UP)
r.add("alu_brushed", plate(cut_square(20.5, 20.5, 2.2), z0=5.2, z1=5.35, ch=0.05), T=UP)
r.add("alu_machined", lathe([(1.0, 5.3), (1.0, 5.6), (0.5, 5.9), (0, 5.95)], 14, 0.1), T=UP @ move(2.5, -3))
for s in (-1, 1):
    r.add("alu_brushed", rbox((s * 25, 2.9, s * 6), (11, 2.6, 14), 0.4))
    r.add("kapton_gold", rbox((s * 39 - s * 7, 1.68, s * 24), (1.2, 0.12, 15), 0.03), rbox((s * 28, 1.68, s * 16.5), (9, 0.12, 1.2), 0.03))
    for k in range(5):
        r.add("anodised_black", rbox((s * (-17 - 3.2 * k), 2.0, s * 18), (1.8, 0.8, 1.0), 0.12))
        r.add("alu_machined", rbox((s * (-17 - 3.2 * k) - 0.95, 1.9, s * 18), (0.3, 0.6, 1.0), 0.05), rbox((s * (-17 - 3.2 * k) + 0.95, 1.9, s * 18), (0.3, 0.6, 1.0), 0.05))


def tape(x0, x1, w=5.6, sag=0.55, y=0.0):
    """Carpenter's tape along x: a thin curved strip with a rounded tip at x1."""
    n, m = 14, 7
    s = np.linspace(0, 1, n)
    v = np.linspace(-1, 1, m)
    L = abs(x1 - x0)
    d = np.sign(x1 - x0)
    X = x0 + d * s[:, None] * L * np.ones(m)
    tip = np.clip((L - s * L) / (w * 0.5), 0, 1)
    half = w / 2 * np.sqrt(np.clip(1 - (1 - tip) ** 2, 0.03, 1))
    Zc = half[:, None] * v
    Y = y + sag * (1 - (Zc / (w / 2)) ** 2)
    sl = sag * 2 * Zc / (w / 2) ** 2
    N = np.stack([np.zeros_like(X), np.ones_like(X), sl], -1)
    N /= np.linalg.norm(N, axis=-1)[..., None]
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing="ij")
    a = (i * m + j).ravel()
    F = np.concatenate([np.stack([a, a + m, a + m + 1], 1), np.stack([a, a + m + 1, a + 1], 1)])
    V = np.stack([X, Y, Zc], -1)
    return join(geo((V + N * 0.08).reshape(-1, 3), N.reshape(-1, 3), F), geo((V - N * 0.08).reshape(-1, 3), -N.reshape(-1, 3), F))


for k, s in ((1, 1), (2, -1)):  # antenna_1 lies towards -x, antenna_2 towards +x
    at = (s * 35.5, 4.2, -s * 35)
    # root block and pin
    for t in (-1, 1):
        r.add("alu_machined", rbox((at[0], 3.6, at[2] + t * 3.9), (6, 4.2, 1.5), 0.35))
    r.add("alu_machined", lathe([(0, -5.2), (0.9, -5.2), (0.9, 5.2), (0, 5.2)], 12, 0.2), T=frame(at, (0, 0, 1)))
    # keeper with the burn wire over the folded end
    r.add("anodised_black", rbox((-s * 36, 3.4, at[2] + 4.4), (5, 3.8, 1.8), 0.35), rbox((-s * 36, 3.4, at[2] - 4.4), (5, 3.8, 1.8), 0.35))
    a = Node(f"antenna_{k}", r, move(*at))
    a.add("tape_antenna", tape(-s * 1.0, -s * 71.0))
    a.add("alu_machined", rbox((-s * 2.6, 0.3, 0), (6.4, 1.5, 6.0), 0.35), lathe([(0.95, -3), (1.6, -3), (1.6, 3), (0.95, 3)], 14, 0.2),
          rbox((-s * 70.2, 0.25, 0), (2.4, 0.9, 6.2), 0.25))
    b = Node(f"antenna_{k}_tip", a, move(-s * 71.4, 0.95, 0))
    b.add("tape_antenna", tape(s * 0.4, s * 64.0, y=0.45))
    b.add("tape_antenna", lathe([(0, -3.1), (0.55, -3.1), (0.55, 3.1), (0, 3.1)], 10, 0.1), rbox((s * 1.8, 0.45, 0), (2.6, 0.8, 6.0), 0.2))
hand_over(finish("radio-standard", "shielded can on a board, patch antenna, two folded tape antennas", "radio", tris_max=30000, merge={"alu_brushed": "alu_machined"}))
