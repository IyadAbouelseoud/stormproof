"""What the radios share: the plate they hang from, the shielded can below it, and folded spring-tape antennas.
Local axes = mount: +y out of the end, origin on the end plate."""
from _kit import *  # noqa: F403
from _screws import screws

UP = frame((0, 0, 0), (0, 1, 0), (0, 0, 1))
SEATS = [(a * 38, 1.6, b * 38) for a in (-1, 1) for b in (-1, 1)]


def base(r, m="pcb_black", holes=()):
    r.add(m, plate(rrect(82, 82, 3), holes, 0, 1.6, 0.25, dens=16), T=UP)
    return screws(r, "radio", SEATS, 1.5)


def shield(r, depth, ribs=6, w=56, d=52):
    """Board on four posts and a milled can with a lid, below the plate."""
    r.add("pcb_black", plate(rrect(69, 69, 2, n=3), z0=-4.6, z1=-3.0, ch=0.2), T=UP)
    for a in (-1, 1):
        for b in (-1, 1):
            r.add("alu_machined", rbox((a * 31, -1.6, b * 31), (5, 3.4, 5), 0.5))
    r.add("alu_machined", plate(rrect(w, d, 3), z0=-depth + 2, z1=-4.6, ch=0.6, dens=0), plate(rrect(w + 2, d + 2, 3), z0=-depth, z1=-depth + 1.8, ch=0.5, dens=0), T=UP)
    for a in (-1, 0, 1):
        for b in (-1, 1):
            r.add("alu_machined", csk((a * (w / 2 - 2.5), -depth, b * (d / 2 - 2.5)), (0, -1, 0), 1.3))
    for k in range(ribs):
        for s in (-1, 1):
            r.add("alu_machined", rbox((0, -8.0 - 2.2 * k, s * (d / 2 + 0.2)), (w - 12, 0.9, 1.0), 0.25))


def coax(r, a, y=-15, z=26):
    T = frame((a * 14, y, z), (0, 0, 1))
    r.add("gold_contact", lathe([(3.4, 0), (3.4, 1.2), (2.6, 1.2), (2.6, 5.4), (2.9, 5.4), (2.9, 7.2), (0, 7.2)], 14, 0.25), T=T)
    r.add("anodised_black", tube(spline([(a * 14, y, z + 7), (a * 14, y, z + 9.4), (a * 17, y + 3, z + 9.6), (a * 25, y + 8.5, z + 8.8), (a * 30, -3, z + 7.6), (a * 31, -1, z + 7.4)], 2.4), 0.85, 6))


def tape(x0, x1, w=5.6, sag=0.55, y=0.0):
    """Carpenter's tape along x: a thin curved strip with a rounded tip at x1."""
    n, m = 10, 5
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


def folded(r, k, root, along, L=70.0, tip=64.0):
    """antenna_<k>: root block, keeper with the burn wire, tape and its folded end. Lies `along` when stowed."""
    d = np.asarray(along, float)
    M = np.eye(4)
    M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = d, (0, 1, 0), np.cross(d, (0, 1, 0)), (root[0], 4.2, root[1])
    for t in (-1, 1):
        r.add("alu_machined", rbox((0, -0.6, t * 3.9), (6, 4.2, 1.5), 0.35), T=M)
        r.add("anodised_black", rbox((L + 0.5, -0.8, t * 4.4), (5, 3.8, 1.8), 0.35), T=M)
    r.add("alu_machined", lathe([(0, -5.2), (0.9, -5.2), (0.9, 5.2), (0, 5.2)], 8, 0.2), T=M @ frame((0, 0, 0), (0, 0, 1)))
    # the node keeps the body's axes, so that the hinge axes in the manifest hold; the shape is turned inside it
    R = M.copy()
    R[:3, 3] = 0
    a = Node(f"antenna_{k}", r, move(root[0], 4.2, root[1]))
    a.add("tape_antenna", tape(1.0, L), T=R)
    a.add("alu_machined", rbox((2.6, 0.3, 0), (6.4, 1.5, 6.0), 0.35), lathe([(0.95, -3), (1.6, -3), (1.6, 3), (0.95, 3)], 10, 0.2), rbox((L - 0.8, 0.25, 0), (2.4, 0.9, 6.2), 0.25), T=R)
    b = Node(f"antenna_{k}_tip", a, move(*(d * (L + 0.4) + (0, 0.95, 0))))
    b.add("tape_antenna", tape(-0.4, -tip, y=0.45), lathe([(0, -3.1), (0.55, -3.1), (0.55, 3.1), (0, 3.1)], 8, 0.1), rbox((-1.8, 0.45, 0), (2.6, 0.8, 6.0), 0.2), T=R)


def patch(r, x, z, s=27.0, m="gold_contact"):
    T = UP @ move(x, -z)
    r.add("plastic_white", plate(rrect(s, s, 1, n=3), z0=1.6, z1=5.2, ch=0.35, bot=False), T=T)
    r.add(m, plate(cut_square(s * 0.76, s * 0.76, 2.2), z0=5.2, z1=5.35, ch=0.05, bot=False), T=T)
    r.add("alu_machined", lathe([(1.0, 5.3), (1.0, 5.6), (0.5, 5.9), (0, 5.95)], 10, 0.1), T=T @ move(2.5, -3))
