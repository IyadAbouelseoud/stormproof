"""The three bodies from one set of pieces: rails, end plates, cross members, trussed sides, cell faces, covers, harness.
build("1U" | "3U" | "6U") makes the whole frame; every number that differs is in the branch of that frame."""
from _cells import add_module
from _kit import *  # noqa: F403
from _layout import *  # noqa: F403
from _layout import _table  # noqa: F401


def inset(P, d):
    P = np.asarray(P, float)
    e = np.roll(P, -1, 0) - P
    n = np.stack([-e[:, 1], e[:, 0]], 1) / np.linalg.norm(e, axis=1)[:, None]
    m = np.roll(n, 1, 0)
    return P + (n + m) / (1 + (n * m).sum(1))[:, None] * d


def truss(cx, cy, w, h, bar=6.5, r=3.0):
    """Four rounded triangles that leave an X."""
    a, b, o = w / 2 + bar / 2, h / 2 + bar / 2, np.array([cx, cy], float)
    c = [np.array(p) + o for p in ((-a, -b), (a, -b), (a, b), (-a, b))]
    return [round_poly(inset([c[i], c[(i + 1) % 4], o], bar / 2), r, n=3) for i in range(4)]


# ---- pieces that lie on a face: T has z out of the body, x and y along it --------------------------------------------
def skin(node, T, w, h, P=(), holes=(), c=(0, 0), z0=0.0, t=PLATE, r=1.7, dens=14, m="alu_brushed", corner=1.4):
    """A plate w x h about c with its countersunk screws at P (both in T's x and y)."""
    node.add(m, plate(rrect(w, h, corner, c, n=3), [*holes, *screw_holes(P, r)], z0, z0 + t, 0.26, dens=dens and dens + 6, lite=True), T=T)
    for u, v in P:
        node.add("alu_machined", csk(on(T, u, v, z0 + t), T[:3, 2], r))


def edge(w, h, nx, ny, c=(0, 0), d=4.4):
    """Screw places round a plate."""
    a, b = w / 2 - d, h / 2 - d
    P = [(x, s * b) for s in (-1, 1) for x in np.linspace(-a, a, nx)] + [(s * a, y) for s in (-1, 1) for y in np.linspace(-b, b, ny)[1:-1]]
    return [(c[0] + x, c[1] + y) for x, y in P]


def cell_plate(node, T, x, y, seed, w=74.0, h=74.0):
    q = [(x + a * (w / 2 + 0.2), y + b * (h / 2 + 3.6)) for a in (-1, 1) for b in (-1, 1)]
    skin(node, T, w + 8, h + 14, q, c=(x, y), t=1.0, r=2.0, dens=20, corner=2.2)
    add_module(node, T @ move(x, y, 1.0), w=w, h=h, seed=seed)


def sun_sensor(node, T, x, y):
    M = T @ move(x, y)
    node.add("anodised_black", rbox((0, 0, 2.2), (24, 19, 4.4), 0.7), T=M)
    node.add("brass", lathe([(7.6, 4.3), (7.6, 5.2), (6.0, 5.2), (6.0, 4.3)], 24, 0.2), T=M)
    node.add("glass_lens", lathe([(6.1, 4.8), (0, 4.9)], 24, 0), T=M)
    for a in (-1, 1):
        node.add("alu_machined", csk(on(M, a * 9.8, 0, 4.4), T[:3, 2], 1.1, sink=0))


def patch_antenna(node, T, x, y, s=30.0):
    M = T @ move(x, y)
    node.add("anodised_black", rbox((0, 0, 0.9), (s + 8, s + 8, 1.8), 0.5), T=M)
    node.add("plastic_white", rbox((0, 0, 3.6), (s, s, 4.0), 0.5), T=M)
    node.add("gold_contact", plate(cut_square(s * 0.72, s * 0.72, 2.4), z0=5.6, z1=5.8, ch=0.05, bot=False), lathe([(1.0, 5.8), (0.7, 6.2), (0, 6.3)], 10, 0.05), T=M)
    for a in (-1, 1):
        for b in (-1, 1):
            node.add("alu_machined", csk(on(M, a * (s / 2 + 2.2), b * (s / 2 + 2.2), 1.8), T[:3, 2], 1.0, sink=0))


def handle(node, T, x, y, ln=62.0, turn=0, h=13.0):
    M = T @ move(x, y) @ rot("z", turn)
    a = ln / 2
    node.add("anodised_black", tube(spline([(0, -a, 0.6), (0, -a, h - 5), (0, -a + 1.4, h - 1.4), (0, -a + 5, h), (0, 0, h), (0, a - 5, h), (0, a - 1.4, h - 1.4), (0, a, h - 5), (0, a, 0.6)], 5), 2.3, 9), T=M)
    for s in (-1, 1):
        node.add("alu_machined", plate(rrect(9, 15, 2, n=3), z0=0, z1=2.0, ch=0.4, bot=False), T=M @ move(0, s * (a + 1)))
        node.add("alu_machined", cap_screw(on(M, 0, s * (a + 5.4), 2.0), T[:3, 2], 1.4, 1.4, washer=False))


def pull_pin(node, T, x, y):
    """A pin that is pulled before flight: brass, with its ring and a white ribbon tied through it."""
    M = T @ move(x, y)
    node.add("alu_machined", lathe([(4.2, 0), (4.2, 1.4), (2.6, 1.8), (2.6, 0)], 20, 0.25), T=M)
    node.add("brass", lathe([(2.0, 0), (2.0, 7.0), (3.0, 7.6), (3.0, 9.2), (0, 9.6)], 18, 0.25), T=M)
    t = np.linspace(0, 2 * np.pi, 20)[:-1]
    node.add("brass", tube(np.stack([np.cos(t) * 5.6, np.full_like(t, 0) - 4.8, 8.4 + np.sin(t) * 1.2 + 0.4], 1) + np.stack([0 * t, np.sin(t) * 5.6, 0 * t], 1), 0.55, 6, closed=True), T=M)
    P = np.array([(0, -10.6, 8.4), (1.5, -14, 5.0), (3.0, -19, 1.6), (3.6, -26, 1.2), (3.0, -33, 1.8)])
    C = spline(P, 3)
    V = np.concatenate([C + (-2.6, 0, 0), C + (2.6, 0, 0)])
    n = len(C)
    F = [f for i in range(n - 1) for f in ((i, i + 1, n + i + 1), (i, n + i + 1, n + i))]
    N = np.tile((0.0, 0.25, 0.97), (2 * n, 1))
    node.add("plastic_white", geo(V, N, F), geo(V - (0, 0, 0.15), -N, F), T=M)


def port(node, T, x, y, r=3.4):
    """A gold coax test port."""
    node.add("gold_contact", lathe([(r, -1.2), (r, 1.8), (r - 0.7, 1.8), (r - 0.7, -0.6), (1.0, -0.6), (1.0, 0.8), (0, 0.8)], 18, 0.2), T=T @ move(x, y))


def d_connector(node, T, x, y):
    D = round_poly([(-7.9, -3.6), (7.9, -3.6), (9.2, 3.6), (-9.2, 3.6)], 1.3, n=3)
    M = T @ move(x, y)
    node.add("alu_machined", plate(rrect(31, 11.6, 2, n=3), [D * 0.93], 0, 0.8, 0.25), plate(D, [D * 0.93], 0.6, 5.0, 0.25), T=M)
    node.add("anodised_black", plate(D * 0.93, z0=-1.5, z1=3.0, ch=0.2), T=M)
    for k in range(9):
        r = k < 5
        node.add("gold_contact", lathe([(0.75, 3), (0.75, 3.25), (0, 3.2)], 8, 0.05), T=M @ move((k - 2) * 2.75 if r else (k - 6.5) * 2.75, 1.35 if r else -1.35))
    for a in (-1, 1):
        node.add("alu_machined", hexnut(on(M, a * 12.6, 0, 0.8), T[:3, 2], 2.3, 3.2))


def wheel_window(node, T, x, y, R=20.0):
    node.add("alu_machined", lathe([(R, 0), (R + 5.4, 0), (R + 5.4, 1.1), (R + 1.2, 1.1), (R, 0.4), (R, -1.2)], 36, 0.25), T=T @ move(x, y))
    for a in range(8):
        c = math.radians(22.5 + 45 * a)
        node.add("alu_machined", cap_screw(on(T, x + math.cos(c) * (R + 3.2), y + math.sin(c) * (R + 3.2), 1.05), T[:3, 2], 1.15, 0.9, washer=False, n=10))


def board_window(node, T, x, y):
    node.add("anodised_black", plate(rrect(64, 20, 4), [rrect(57, 13, 2.6)], 0, 0.9, 0.3), T=T @ move(x, y))
    for a in (-1, 1):
        node.add("alu_machined", csk(on(T, x + a * 30.4, y, 0.9), T[:3, 2], 1.0))


def blanket(node, T, x, y, w, h, seed, socks=(), screws=True):
    """Gold foil held by screws, with the board connectors that stand on it."""
    def cap(p):
        d = [0.5 + np.maximum(0, np.maximum(np.abs(p[..., 0] + x - a) - 6.4, np.abs(p[..., 1] + y - b) - 4.2)) for a, b in socks]
        return np.min(d, 0) if d else np.full(p.shape[:-1], 9.0)
    node.add("kapton_gold", foil(w, h, seed, 1.15, 2.0, cap=cap), T=T @ move(x, y))
    if screws:
        for sx in (-1, 1):
            for sy in (-1, 1):
                node.add("alu_machined", cap_screw(on(T, x + sx * (w / 2 - 3.4), y + sy * (h / 2 - 3.6), 0.3), T[:3, 2], 1.6, 1.1))
    for a, b in socks:
        node.add("anodised_black", plate(rrect(12, 7.6, 1, n=3), [rrect(9.4, 5, 0.6, n=2)], 0.2, 4.8, 0.3), rbox((0, 0, 1.6), (9.6, 5.2, 2.8), 0.2), T=T @ move(a, b))


def nozzle_port(node, T, x, y, w, h, seed):
    """Foil round the hole that the thruster looks out of, and the ring that seals it."""
    node.add("kapton_gold", foil(w, h, seed, 0.9, 2.2, outline=[rrect(w, h, 0.4, n=2), circle(9.8, 24)], cap=lambda p: 0.15 + np.maximum(0, np.hypot(p[..., 0], p[..., 1]) - 9.8) * 0.5), T=T @ move(x, y))
    node.add("alu_machined", lathe([(7.0, 0), (10.6, 0), (10.6, 1.3), (7.0, 1.3), (7.0, -1.15)], 32, 0.25), T=T @ move(x, y))
    for a in range(4):
        c = math.radians(45 + 90 * a)
        node.add("alu_machined", csk(on(T, x + math.cos(c) * 8.8, y + math.sin(c) * 8.8, 1.3), T[:3, 2], 0.95, sink=0, n=8))


def mirror_tiles(node, T, x, y, nx, ny, s=20.0, gap=0.8):
    """A radiator of second-surface mirrors on a white frame."""
    p = s + gap
    w, h = nx * p + 5, ny * p + 5
    node.add("radiator_white", plate(rrect(w, h, 2, n=3), z0=0, z1=1.0, ch=0.3, bot=False), T=T @ move(x, y))
    for i in range(nx):
        for j in range(ny):
            q = rrect(s, s, 0.6, n=2)
            node.add("osr_silver", plate(q, z0=0.9, z1=1.35, ch=0.12, bot=False), T=T @ move(x + (i - (nx - 1) / 2) * p, y + (j - (ny - 1) / 2) * p))
    return w, h


def lights(root, T, y, x0=0.0):
    """The strip over the covers: status lights, test plug, arming pin."""
    P = [(x0 - 37.5, y), (x0 + 37.5, y)]
    node = root
    for x in (-27, -19):
        node.add("anodised_black", lathe([(2.5, 0), (2.5, 0.7), (1.5, 0.7), (1.35, -1.2)], 18, 0.2), T=T @ move(x0 + x, y, PLATE))
    node.add("anodised_black", rbox((x0 + 8, y, -0.6), (16.6, 4.8, 3), 0.3), T=T)
    for k in range(12):
        node.add("gold_contact", rbox((x0 + 8 + (k % 6 - 2.5) * 2.4, y + (k // 6 - 0.5) * 1.7, 0.95), (0.7, 0.7, 0.4), 0.15), T=T)
    for name, m, x in (("led_power", "led_green", -27), ("led_radio", "led_blue", -19)):
        Node(name, root, T @ move(x0 + x, y, PLATE)).add(m, lathe([(1.4, -0.9), (1.4, 0.3), (1.15, 0.8), (0.65, 1.12), (0, 1.22)], 14, 0.1))
    holes = [circle(1.5, 12, (x0 - 27, y)), circle(1.5, 12, (x0 - 19, y)), rrect(17, 5.2, 0.8, (x0 + 8, y), n=2), circle(2.0, 12, (x0 + 26, y))]
    return P, holes


# ---- the bodies ------------------------------------------------------------------------------------------------------
def build(ff):
    X, Hh = HALF[ff]
    E = END[ff]
    begin()
    root = Node(f"frame_{ff.lower()}")
    add = root.add
    front, back = frame((0, 0, SKIN - PLATE), (0, 0, 1)), frame((0, 0, -SKIN + PLATE), (0, 0, -1))  # on back, x runs towards -x of the body
    F0, B0 = front @ move(0, 0, PLATE), back @ move(0, 0, PLATE)
    inner = X - RAIL - 0.3   # half width between the rails
    long = ff != "1U"

    # --- rails
    ys = (-146, -124, -98, -14, 14, 98, 124, 152) if long else (-44, -14, 14, 40)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (X - RAIL / 2), sz * 45.75
            add("anodised_black", plate(rrect(RAIL, RAIL, 0.75, n=2), z0=-E + 0.2, z1=E - 0.2, ch=0.35), T=frame((x, 0, z), (0, 1, 0)))
            for sy in (-1, 1):
                add("anodised_black", rbox((x, sy * (Hh - 3.1), z), (RAIL, 6.2, RAIL), 1.15), rbox((x, sy * E, z), (RAIL - 0.9, 1.4, RAIL - 0.9), 0.1))
                tip = frame((x, sy * Hh, z), (0, sy, 0))
                if sy > 0 and sx == sz:  # two spring plungers push the satellites apart
                    add("alu_machined", lathe([(2.5, -0.3), (2.5, 0.25), (1.6, 0.25), (1.6, 0.7), (0.9, 1.25), (0, 1.35)], 16, 0.12), T=tip)
                else:
                    add("alu_machined", csk((0, 0, 0.16), (0, 0, 1), 1.6), T=tip)
            for y in ys:
                add("alu_machined", csk((x, y, z + sz * 4.25), (0, 0, sz), 1.5, sink=-0.05))
                if abs(y) not in (14, 98):
                    add("alu_machined", csk((x + sx * 4.25, y, z), (sx, 0, 0), 1.5, sink=-0.05))

    # --- cross members
    rings = {"1U": (-7, 38), "3U": (-80, -35, 24, 66, 121), "6U": (-86, -11, 60, 125)}[ff]
    for y in rings:
        for s in (-1, 1):
            add("alu_machined", rbox((s * (X - 4.2), y, 0), (3.4, 5, 82.6), 0.4))
            if ff != "6U" or y < 0:
                add("alu_machined", rbox((0, y, s * 45.8), (2 * X - 17.4, 5, 3.4), 0.4))
            for t in (-1, 1):
                if ff == "6U" and s > 0 and y > 100:
                    continue  # the tanks' plate and pipe pass here: the rods of this column end at the ring under them
                add("alu_machined", rbox((s * (X - 9.6), y, t * 36.6), (13, 2.4, 5.4), 0.5), hexnut((s * (X - 13), y + 1.2, t * ROD), (0, 1, 0)), hexnut((s * (X - 13), y - 1.2, t * ROD), (0, -1, 0)))
    if long:
        lo, hi = (-83, 124) if ff == "3U" else (-13, 128)
        for sx in (-1, 1):
            for sz in (-1, 1):
                T = frame((sx * (X - 13), 0, sz * ROD), (0, 1, 0))
                top = 63 if ff == "6U" and sx > 0 else hi
                add("alu_machined", lathe([(0, lo), (1.5, lo), (1.5, top), (0, top)], 8, 0.4), T=T)
                if ff == "3U":
                    for a, b in ((-32, 21), (27, 35), (51.5, 63), (69, 118)):
                        add("alu_machined", lathe([(1.55, a), (2.7, a), (2.7, b), (1.55, b)], 10, 0.25), T=T)

    # --- trussed sides
    if long:
        edge_y = [-152, -128, -104, -80, -35, 0, 24, 66, 104, 121, 152]
        cells_y, strips = (-105, 0, 105), ((-52.5, 4), (52.5, 7))
    else:
        edge_y, cells_y, strips = [-44, -22, 0, 22, 44], (0,), ()
    for s in (-1, 1):
        T = frame((s * (X - 2.4), 0, 0), (s, 0, 0))
        P = [(a * 38.4, y) for a in (-1, 1) for y in edge_y]
        holes = [h for y in cells_y for h in truss(0, y, 62, 80 if y or not long else 82)] + [rrect(44, 7, 3.4, (0, y), n=3) for y, _ in strips]
        skin(root, T, 82.4, 2 * E - 7.4, P, holes, dens=14)
        for y, seed in strips:
            add("kapton_gold", foil(56, 16, seed + s, 0.8, 2.4), T=T @ move(0, y, -0.9))

    # --- end plates
    if ff != "6U":
        for sy, hole in ((-1, 68), (1, 72)):
            P = [(sx * a, sz * b) for sx in (-1, 1) for sz in (-1, 1) for a, b in ((45, 24), (24, 45))] + [(sx * 45, 0) for sx in (-1, 1)]
            T = frame((0, sy * E, 0), (0, sy, 0), (0, 0, 1))
            add("alu_brushed", plate(notched(97.4, 97.4, 7.2, 7.2), [rrect(hole, hole, 5)] + screw_holes(P, 1.5), -3, 0, 0.3, dens=16, lite=True), T=T)
            for p in P:
                add("alu_machined", csk(on(T, *p, 0), (0, sy, 0), 1.5))

    {"1U": _one, "3U": _three, "6U": _six}[ff](root, front, back, F0, B0, E, inner)
    for i, T in mounts_of(ff).items():
        Node(i, root, T)
    hand_over(finish(f"frame-{ff.lower()}", {"1U": "1U body", "3U": "3U body: rails, plates, body cells, one access cover, harness",
                                             "6U": "6U body: payload bay with its own end plate, two bus columns with two access covers, radiators, handles"}[ff],
                     frame_ff=ff, tris_max={"1U": 26000, "3U": 56000, "6U": 92000}[ff], merge={"gold_contact": "kapton_gold", "pcb_black": "anodised_black", "chip_black": "anodised_black"}))


ROD = 37.0


def lead(node, P, n, at, plugged=False, **k):
    wires(node, P, n, at, plugged=plugged, step=k.pop("step", 5.0), **k)


def _one(root, front, back, F0, B0, E, inner):
    # back: one module and the thruster port under it
    skin(root, back, 82.4, 2 * E - 3.4, holes=[circle(7.4, 24, (0, -36))], dens=20)
    cell_plate(root, back @ move(0, 0, PLATE), 0, 12.5, 1, 74, 58)
    nozzle_port(root, B0, 0, -36, 64, 19, 22)
    # strip with the lights, cover under it
    P, holes = lights(root, front, 43.6)
    skin(root, front, 82.4, 10.6, P, holes, c=(0, 43.6), dens=0, corner=1)
    root.add("alu_machined", lathe([(3.4, 0), (3.4, 0.9), (2.0, 0.9), (2.0, -3), (0, -3)], 20, 0.2), T=F0 @ move(26, 43.6))
    c = Node("cover_z", root)
    skin(c, front, 82.2, 85.6, edge(82.2, 85.6, 3, 4, (0, -5.4), 4), [circle(20, 32, (0, 14))], c=(0, -5.4), dens=10)
    wheel_window(c, F0, 0, 14)
    d_connector(c, F0, 18, -30)
    tag(c, F0, 18, -17.5, 24, 9)
    blanket(c, F0, -18.5, -29, 34, 30, 31, ((-20, -24),))
    lead(c, [(-20, -20, SKIN + 2.6), (-20, -17, SKIN + 5), (-26, -9, SKIN + 3.4), (-33, 2, SKIN + 2.6)], 5, [0.5], step=2.4)
    saddle(c, F0, -33, 2.5, 20)
    hn = Node("harness", root)
    lead(hn, [(-38.6, -40, 36), (-38.6, -20, 40), (-38.6, 10, 41), (-38, 34, 40)], 7, [0.3, 0.6, 0.9])


def _three(root, front, back, F0, B0, E, inner):
    add = root.add
    CY, GY = (-112.0, 0.0, 112.0), (-56.0, 56.0)
    # back: three cell modules, foil strips with wires between them, the thruster port in the lower one
    skin(root, back, 82.4, 320, holes=[circle(7.4, 24, (0, GY[0]))], dens=24)
    for i, y in enumerate(CY):
        cell_plate(root, B0, 0, y, i + 1)
    for g in GY:
        for a in (-1, 1):
            q = [(a * 37.2, g + b * 6.6) for b in (-1, 0, 1)]
            skin(root, B0, 7.8, 21.6, q, c=(a * 37.2, g), t=0.9, r=1.4, dens=0, corner=1)
    add("kapton_gold", foil(65.5, 22.6, 21, 0.95, 1.8), T=B0 @ move(0, GY[1]))
    nozzle_port(root, B0, 0, GY[0], 65.5, 22.6, 22)
    zb = -SKIN - 2.6
    lead(root, [(-36, 59.3, zb), (-31, 59.8, zb), (-22, 59.5, zb), (-9, 55, zb), (4, 55.5, zb - 0.3), (17, 57.4, zb), (30, 59.6, zb), (36, 59.3, zb)], 7, [0.42, 0.5, 0.62], spread=0.3, r=0.42)
    for x in (-35.6, 35.6):
        add("alu_machined", rbox((x, 59.3, -SKIN - 2.7), (5.4, 3.7, 4.4), 0.7))
    zs = -SKIN - 2.8
    for sx in (-1, 1):
        lead(root, [(sx * 27, 41.6, zs), (sx * 25, 46.5, zb), (sx * 19, 50.5, zb), (sx * 9, 54, zb - 0.6), (-sx * 5, 56, zb - 0.7)], 4, [], spread=0.4, r=0.42)
        lead(root, [(sx * 30, -41.6, zs), (sx * 28, -47, zb), (sx * 24.5, -52, zb), (sx * 23, -58, zb), (sx * 25.5, -65, zb), (sx * 27, -70.4, zs)], 5, [0.38, 0.6], spread=0.7, r=0.42)
    for x, y in ((27, 42), (-27, 42), (-30, -42), (30, -42), (-27, -70), (27, -70)):
        saddle(root, B0 @ move(0, 0, 1.0), x, y)
    # strip with the lights
    P, holes = lights(root, front, 155)
    skin(root, front, 82.4, 10.6, P, holes, c=(0, 155), dens=0, corner=1)
    pull_pin(root, F0, 26, 155)
    # cover
    y0, y1 = -160.0, 149.0
    mid, hy = (y0 + y1) / 2, (y1 - y0) / 2
    c = Node("cover_z", root)
    P = [(a * 38.4, mid + v) for a in (-1, 1) for v in np.linspace(-hy + 5, hy - 5, 8)] + [(0, y0 + 5), (0, y1 - 5)]
    skin(c, front, 82.2, 2 * hy, P, [circle(20, 32, (0, 94)), rrect(58, 14, 3, (0, 44)), rrect(20.5, 8.4, 2.2, (18, -14), n=3), rrect(13, 26, 4, (25, -44), n=3)], c=(0, mid), dens=11, r=1.9)
    wheel_window(c, F0, 0, 94)
    board_window(c, F0, 0, 44)
    d_connector(c, F0, 18, -14)
    c.add("alu_machined", plate(rrect(13.4, 26.4, 4.2, n=3), [circle(3.4, 18, (0, 6)), circle(3.4, 18, (0, -6))], -PLATE, -0.5, 0.2), T=F0 @ move(25, -44))
    for a in (-1, 1):
        port(c, F0, 25, -44 + a * 6)
    cell_plate(c, F0, 0, -112, 9)
    socks = ((-27, -46), (-10, -49))
    blanket(c, F0, -18.5, -36, 35, 60, 31, socks)
    c.add("kapton_gold", foil(24, 20, 33, 0.9, 1.8), foil(9, 17, 35, 0.12, 3), T=F0 @ move(-22, 15))
    for (x, y), n in zip(socks, (6, 5)):
        lead(c, [(x - 1, -70.5, SKIN + 2.4), (x - 0.4, -66, SKIN + 2.8), (x + 0.8, -58, SKIN + 3.2), (x, y - 4.6, SKIN + 5.4), (x, y - 0.4, SKIN + 5.0), (x, y + 0.6, SKIN + 2.6)], n, [0.32, 0.55], step=2.4, spread=0.25, r=0.42)
        saddle(c, F0 @ move(0, 0, 1.0), x - 1, -70)
    tag(c, F0, 14, 15, 27, 12, 8)
    # harness: a trunk behind the cover, a branch to every bay
    hn = Node("harness", root)
    x, z = -38.6, 41.4
    lead(hn, [(x, -72, z - 6), (x, -55, z - 1), (x, -20, z), (x + 0.5, 20, z), (x, 60, z), (x, 100, z), (x + 1, 122, z - 3), (-30, 134, 34)], 8, [0.12, 0.3, 0.48, 0.66, 0.84], plugged=True, step=9)
    for P in ([(x, -50, z - 1), (x + 2, -66, z - 4), (-30, -76, 33), (-21, -77.5, 26)], [(x, -46, z), (x + 3, -52, z), (-31, -58, 38), (-29, -60, 30)], [(x, 4, z), (x + 3, 10, z + 0.6), (-31, 9, 41.5), (-27, 6, 38)],
              [(x, 26, z), (x + 4, 34, z + 1.0), (-29, 38, 42.8), (-24, 39.4, 40)], [(x, 100, z), (x + 2, 109, z + 0.4), (-35, 117.6, 41.0), (-30.5, 119.8, 38.4)]):
        lead(hn, P, 4, [0.45], plugged=True)


def _six(root, front, back, F0, B0, E, inner):
    add = root.add
    W = 2 * inner
    C = 62.5                      # centre of the two cell columns on the back
    # ---- inside: bulkhead over the payload bay, web between the columns, spars behind both faces
    T = frame((0, -11, 0), (0, 1, 0), (0, 0, 1))
    light = [rrect(26, 26, 6, (a * 53 + b * 17, c * 17), n=3) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
    add("alu_machined", plate(rrect(W - 8, 86, 3), light + screw_holes([(a * 53 + b * 29, c * 28) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)], 1.6), -1.4, 1.6, 0.4, dens=16), T=T)
    T = frame((0, 0, 0), (1, 0, 0))
    add("alu_machined", plate(rrect(84, 168, 3, (0, 74.5)), [rrect(54, 30, 8, (0, y), n=4) for y in (20, 62, 104)], -1.1, 1.1, 0.35, dens=16), T=T)
    for s in (-1, 1):
        add("alu_machined", rbox((0, 75, s * 45.0), (13, 172, 4.6), 0.5))
    # short beams from the spars to the rails, each between two bays, so that every part of the family slides past them (_check.py)
    for x, y, s in ((-1, 53, 1), (-1, 127.5, 1), (1, 70, 1), (-1, 60, -1), (-1, 127.5, -1), (1, 70, -1), (1, 153, -1)):
        add("alu_machined", rbox((x * 55.4, y, s * 45.8), (98, 5, 3.4), 0.4))
    # ---- the sun side: five cell modules, the thruster's panel, and a spine with sensors
    skin(root, back, W, 320, holes=[circle(7.4, 24, (-62, 112))], dens=26)
    for i, (x, y) in enumerate(((-C, -112), (-C, 0), (-C, 112), (C, -112), (C, 0))):
        cell_plate(root, B0, -x, y, i + 11)
    q = edge(82, 88, 3, 3, (-C, 112))
    skin(root, B0, 82, 88, q, [circle(11.5, 24, (-62, 112))], c=(-C, 112), t=1.0, r=1.8, dens=16, corner=2.2)
    nozzle_port(root, B0 @ move(0, 0, 0.9), -62, 112, 66, 72, 22)
    for a, b in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        add("alu_machined", cap_screw(on(B0, -62 + a * 29, 112 + b * 32, 1.4), (0, 0, -1), 1.6, 1.1))
    for y in (-56, 56):  # foil and wires between the modules
        for s in (-1, 1):
            add("kapton_gold", foil(70, 21, int(30 + y / 8 + s), 0.95, 2.2), T=B0 @ move(s * C, y))
            zb, u = -SKIN - 2.6, s * C
            lead(root, [(u - 27, y - 14.4, zb - 0.6), (u - 24, y - 9, zb), (u - 13, y - 2, zb), (u + 2, y + 1, zb - 0.4), (u + 15, y + 4, zb), (u + 25, y + 10, zb), (u + 27, y + 14.4, zb - 0.6)], 6, [0.34, 0.5, 0.66], spread=0.5, r=0.42)
            for a, b in ((-27, -14), (27, 14)):
                saddle(root, B0 @ move(0, 0, 1.0), -(u + a), y + b)
            for a in (-1, 1):
                q = [(s * C + a * 38, y + b * 6.2) for b in (-1, 1)]
                skin(root, B0, 5.6, 20, q, c=(s * C + a * 38, y), t=0.9, r=1.3, dens=0, corner=0.8)
    q = [(a * 15.5, y) for a in (-1, 1) for y in (-150, -92, -32, 32, 92, 150)]
    skin(root, B0, 39, 312, q, t=1.0, r=1.7, dens=16, corner=1.2)
    S = B0 @ move(0, 0, 1.0)
    sun_sensor(root, S, 0, -132)
    handle(root, S, 0, -62, 56)
    patch_antenna(root, S, 0, 0, 24)
    handle(root, S, 0, 62, 56)
    sun_sensor(root, S, 0, 132)
    port(root, S, -6, 104), port(root, S, 6, 104)
    tag(root, S, 0, -103, 24, 9, 12)

    # ---- the access side, payload end: mirror radiator, instrument panel
    y0, y1 = -161.5, -14.5
    mid = (y0 + y1) / 2
    P = edge(W - 0.4, y1 - y0, 8, 5, (0, mid))
    skin(root, front, W - 0.4, y1 - y0, P, c=(0, mid), dens=20)
    mirror_tiles(root, F0, -53, mid, 4, 6)
    for a in (-1, 1):
        for b in (-1, 1):
            add("alu_machined", csk(on(F0, -53 + a * 46, mid + b * 60, 0), (0, 0, 1), 1.5, sink=0))
    q = edge(88, 60, 3, 3, (53, mid - 34), 4)
    skin(root, F0, 88, 60, q, c=(53, mid - 34), t=1.0, r=1.6, dens=14, corner=3)
    G = F0 @ move(0, 0, 1.0)
    for a in (-1, 1):  # stiffening ribs, an X in a frame
        add("alu_brushed", put(rbox((0, 0, 0.5), (78, 3.4, 1.6), 0.4), G @ move(53, mid - 34) @ rot("z", a * 33)))
    add("anodised_black", lathe([(9.5, 0), (9.5, 2.2), (6.4, 2.2), (6.4, 1.2), (0, 1.2)], 28, 0.3), T=G @ move(53, mid - 34, 0.6))
    socks = ((34, mid + 30), (52, mid + 30))
    blanket(root, F0, 41, mid + 36, 54, 54, 41, socks)
    for k, (x, y) in enumerate(socks):
        lead(root, [(x, y + 0.6, SKIN + 2.6), (x, y - 0.4, SKIN + 5.0), (x + 1, y - 5, SKIN + 5.2), (x + 3 + k * 2, y - 14, SKIN + 3.0), (x + 8 + 2 * k, y - 21, SKIN + 2.8)], 5, [0.45, 0.75], step=2.6, r=0.42)
        saddle(root, F0, x + 8.6 + 2 * k, y - 21.5, -20)
    sun_sensor(root, F0, 85, mid + 52)
    d_connector(root, F0, 85, mid + 28)
    tag(root, F0, 85, mid + 13, 24, 9, 9)

    # ---- strip with the lights
    P, holes = lights(root, front, 155, -53)
    skin(root, front, W - 0.4, 10.6, P + [(x, 155) for x in (4, 40, 74, 99)], holes, c=(0, 155), dens=0, corner=1)
    pull_pin(root, F0, -27, 155)
    # ---- cover of the computer and the wheels
    y0, y1 = -12.5, 149.0
    mid, h = (y0 + y1) / 2, y1 - y0
    c = Node("cover_z", root)
    skin(c, front, 102, h, edge(102, h, 4, 6, (-53, mid)), [circle(20, 32, (-53, 92)), rrect(58, 14, 3, (-53, 8), n=3), rrect(20.5, 8.4, 2.2, (-28, 36), n=3)], c=(-53, mid), dens=12, r=1.9)
    wheel_window(c, F0, -53, 92)
    board_window(c, F0, -53, 8)
    d_connector(c, F0, -28, 36)
    blanket(c, F0, -75, 40, 34, 32, 33, ((-75, 45),))
    lead(c, [(-75, 45.6, SKIN + 2.6), (-75, 47, SKIN + 5), (-78, 54, SKIN + 4.6), (-87, 66, SKIN + 3.0), (-92, 82, SKIN + 2.6), (-92, 98, SKIN + 2.6)], 6, [0.35, 0.6, 0.85], step=3, r=0.42)
    saddle(c, F0, -92, 98.5)
    tag(c, F0, -28, 52, 26, 10, 6)
    port(c, F0, -16, 124), port(c, F0, -16, 136)
    # ---- cover of the battery and the tank: a white panel over the battery, the fill valves over the tank
    c = Node("cover_battery", root)
    skin(c, front, 102, h, edge(102, h, 4, 6, (53, mid)), [], c=(53, mid), dens=14, r=1.9)
    c.add("radiator_white", plate(rrect(80, 66, 3), screw_holes(edge(80, 66, 3, 3, (0, 0), 4), 1.4), 0, 1.2, 0.35, dens=16), T=F0 @ move(53, 31))
    for u, v in edge(80, 66, 3, 3, (53, 31), 4):
        c.add("alu_machined", csk(on(F0, u, v, 1.2), (0, 0, 1), 1.4))
    for v in (-16, 0, 16):
        c.add("radiator_white", rbox((53, 31 + v, SKIN + 1.5), (62, 2.6, 1.4), 0.4))
    c.add("alu_machined", plate(rrect(50, 34, 4), screw_holes(edge(50, 34, 3, 2, (0, 0), 4), 1.4), 0, 1.4, 0.35, dens=12), T=F0 @ move(44, 112))
    for u, v in edge(50, 34, 3, 2, (44, 112), 4):
        c.add("alu_machined", csk(on(F0, u, v, 1.4), (0, 0, 1), 1.4))
    for a in (-1, 1):  # fill and vent caps
        c.add("brass", plate(np.array([(math.cos(t) * r, math.sin(t) * r) for k in range(20) for o, r in ((0, 6.4), (0.5, 6.9)) for t in [2 * math.pi * (k + o) / 20]]), z0=1.4, z1=7.0, ch=0.5, bot=False), T=F0 @ move(44 + a * 10.5, 112))
        c.add("brass", plate(circle(2.6, 6), z0=7.0, z1=8.8, ch=0.3, bot=False), T=F0 @ move(44 + a * 10.5, 112))
    c.add("kapton_gold", foil(22, 46, 37, 1.0, 2.0), T=F0 @ move(86, 112))

    # ---- payload end: the frame of the opening, and the plate that carries an optical camera (the radar takes its place)
    T = frame((0, -E, 0), (0, -1, 0), (0, 0, 1))
    P = [(a * x, b * 46.2) for a in (-1, 1) for b in (-1, 1) for x in (18, 58, 92)] + [(a * 109, b * 22) for a in (-1, 1) for b in (-1, 1)]
    add("alu_brushed", plate(notched(2 * 113.15 - 2.6, 97.4, 7.2, 7.2), [rrect(202, 88, 4)] + screw_holes(P, 1.5), -3, -0.0, 0.3, dens=18, lite=True), T=T)
    for p in P:
        add("alu_machined", csk(on(T, *p, 0), (0, -1, 0), 1.5))
    p = Node("payload_plate", root)
    # round for the telescope, with four corners cut deeper for the square housing of the standard camera; both flanges cover it
    lens_hole = []
    for k in range(80):
        t = 2 * math.pi * k / 80
        a, b, h, r = abs(math.cos(t)), abs(math.sin(t)), 35.2, 6.0
        c = h - r  # centre of the corner's rounding
        d = min(h / max(a, b), c * (a + b) + math.sqrt(max(0, r * r - c * c * (a - b) ** 2)) if abs(a - b) * c < r else 1e9)
        lens_hole.append((math.cos(t) * max(40.6, d), math.sin(t) * max(40.6, d)))
    lens_hole = np.array(lens_hole)
    P = [(a * x, b * 39.6) for a in (-1, 1) for b in (-1, 1) for x in (48, 74, 97)]
    p.add("alu_brushed", plate(rrect(201, 87, 3), [lens_hole] + screw_holes(P, 1.6), -2.6, 0, 0.3, dens=18, lite=True), T=T)
    for u in P:
        p.add("alu_machined", csk(on(T, *u, 0), (0, -1, 0), 1.6))
    # one side: laser retro-reflectors and a Sun sensor; the other: a horizon sensor with two eyes, foil, a handle
    M = T @ move(-73, 14)
    p.add("alu_machined", plate(rrect(40, 40, 4), z0=0, z1=3.0, ch=0.5, bot=False), T=M)
    for a in (-1, 1):
        for b in (-1, 1):
            p.add("brass", lathe([(8.2, 3.0), (8.2, 5.2), (6.9, 5.2), (6.9, 3.6)], 20, 0.2), T=M @ move(a * 9.4, b * 9.4))
            for k in range(3):  # the three faces of a corner cube
                q = [on(rot("z", 30 + 120 * k), math.cos(t) * 6.8, math.sin(t) * 6.8, 4.6) for t in (-math.pi / 3, 0, math.pi / 3)] + [np.array((0, 0, 3.2))]
                n = unit(np.cross(q[2] - q[0], q[3] - q[0]))
                n = n if n[2] > 0 else -n
                p.add("osr_silver", geo(q, [n] * 4, [(0, 1, 2), (0, 2, 3)]), T=M @ move(a * 9.4, b * 9.4))
    sun_sensor(p, T, -73, -22)
    M = T @ move(66, 10)
    p.add("anodised_black", rbox((0, 0, 5), (30, 42, 10), 1.0), T=M)
    for b in (-1, 1):
        p.add("anodised_black", lathe([(8.4, 10), (8.4, 17), (7.4, 17), (6.2, 11)], 28, 0.3), T=M @ move(0, b * 10))
        p.add("glass_lens", lathe([(6.4, 11.4), (3, 12.2), (0, 12.4)], 20, 0), T=M @ move(0, b * 10))
    p.add("kapton_gold", foil(30, 22, 52, 0.9, 2.0), T=T @ move(66, -25))
    handle(p, T, 91, 0, 44)

    # ---- radio end
    T = frame((0, E, 0), (0, 1, 0), (0, 0, -1))
    P = [(a * x, b * 45.0) for a in (-1, 1) for b in (-1, 1) for x in (10, 53, 96)] + [(a * 109, b * 22) for a in (-1, 1) for b in (-1, 1)] + [(0, 0)]
    add("alu_brushed", plate(notched(2 * 113.15 - 2.6, 97.4, 7.2, 7.2), [rrect(73, 75.4, 6, (-53, 0)), circle(13.6, 32, (36, 14))] + screw_holes(P, 1.5), -3, 0, 0.3, dens=18, lite=True), T=T)
    for u in P:
        add("alu_machined", csk(on(T, *u, 0), (0, 1, 0), 1.5))
    M = T @ move(36, 14)  # umbilical
    add("alu_machined", lathe([(18, 0), (18, 1.6), (14.4, 2.2), (14.4, 6.5), (13.2, 6.5), (13.2, -2)], 40, 0.3), T=M)
    add("anodised_black", lathe([(13.3, 2.4), (0, 2.4)], 32, 0), T=M)
    for r, n in ((9.6, 14), (5.4, 8), (0, 1)):
        for k in range(n):
            t = 2 * math.pi * k / n
            add("gold_contact", lathe([(0.9, 2.3), (0.9, 4.6), (0, 5.0)], 7, 0.1), T=M @ move(r * math.cos(t), r * math.sin(t)))
    for a in range(4):
        t = math.radians(45 + 90 * a)
        add("alu_machined", csk(on(M, 16.2 * math.cos(t), 16.2 * math.sin(t), 1.75), (0, 1, 0), 0.9, sink=0, n=8))
    mirror_tiles(root, T, 82, 12, 2, 2)
    for x in (24, 48):  # two separation switches
        add("anodised_black", rbox((x, -26, 1.6), (14, 12, 3.2), 0.6), T=T)
        add("brass", lathe([(2.2, 3.2), (2.2, 6.0), (1.2, 6.8), (0, 6.9)], 16, 0.2), T=T @ move(x, -26))
    handle(root, T, 80, -30, 40, 90)
    # ---- harness: a trunk down the web, a branch into every bay
    # Every branch ends beside its bay, in the gap next to the web, where no part of any size has to pass (_check.py).
    hn = Node("harness", root)
    z = 39.5
    lead(hn, [(-52, -27, 6), (-47, -22, 27), (-24, -18.5, 40), (-7, -12, 41.4), (-5, 4, z), (-5, 40, z), (-5, 80, z), (-5, 118, z), (-5.6, 130, 37), (-7, 140, 31), (-7.4, 148, 25)], 7, [0.12, 0.3, 0.42, 0.54, 0.66, 0.78, 0.9], plugged=True, step=9)
    lead(hn, [(50, -27, 12), (45, -22, 29), (24, -18.5, 40), (7, -12, 41.4), (5, 4, z), (5, 40, z), (5.4, 78, z), (8, 92, 37), (10.5, 101, 32), (12, 107, 26)], 6, [0.14, 0.34, 0.5, 0.66, 0.82], plugged=True, step=9)
    for P in ([(5, 8, z), (6.6, 15, z), (7.6, 24, 37), (7.6, 31, 32)], [(-5, 38, z), (-8, 45, 40), (-15, 49, 39.5), (-23, 49.6, 38)], [(-5, 74, z), (-6, 82, z), (-7, 90, 37), (-7, 97, 32)]):
        lead(hn, P, 4, [0.45], plugged=True)
