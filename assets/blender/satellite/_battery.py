"""Batteries: rows of three round cells in a machined cradle. One row 38 Wh, two 77, three 115: count the cells and you know.
Origin = foot, +y up; the terminal side faces +z."""
from _kit import *  # noqa: F403
from _screws import screws


def build(name, rows, why):
    begin()
    b = Node(f"battery_{name}")
    ys = [14.2 + 21.2 * k for k in range(rows)]
    cells = [(x, y) for x in (-20.6, 0, 20.6) for y in ys]
    mid, top = (ys[0] + ys[-1]) / 2, ys[-1] + 9.8
    Z, Y = frame((0, 0, 0), (0, 0, 1)), frame((0, 0, 0), (0, 1, 0), (0, 0, 1))
    b.add("alu_machined", plate(rrect(77, 66, 3), [rrect(40, 40, 4)], 0, 2.4, 0.4, dens=16), T=Y)
    for z0, z1 in ((22, 27), (-27, -22)):
        b.add("alu_machined", plate(rrect(66, top + 1.4 - 1.7, 5, (0, (top + 1.4 + 1.7) / 2), n=4), [circle(9.5, 24, c) for c in cells], z0, z1, 0.45), T=Z)
    for x in (-10.3, 10.3):  # tie rods
        for y in ([mid] if rows < 3 else [ys[0] + 10.6, ys[1] + 10.6]):
            b.add("alu_machined", lathe([(0, -29), (1.6, -29), (1.6, 29), (0, 29)], 8, 0.3), hexnut((0, 0, 27), (0, 0, 1), 2.8, 2.2), T=Z @ move(x, y))
    for x, y in cells:
        T = Z @ move(x, y)
        b.add("plastic_blue", lathe([(6.4, -32), (8.4, -32), (9.2, -31.2), (9.2, 30.2), (8.4, 31.6), (6.6, 31.6)], 26, 0.3), T=T)
        b.add("alu_machined", lathe([(7.2, 31.2), (6.2, 31.2), (5.2, 30.7), (3.4, 30.7), (3.2, 32.4), (0, 32.4)], 18, 0.2), lathe([(0, -31.8), (7.4, -31.8)], 16, 0.1), T=T)
    # nickel straps with weld dimples
    ln = 8 if rows == 1 else ys[-1] - ys[0] + 8
    for x in (-20.6, 0, 20.6):
        b.add("alu_machined", plate(rrect(8, ln, 3.4, (x, mid)), [rrect(1.2, 5, 0.5, (x, y), 2) for y in ys], 32.4, 32.7, 0.08), T=Z)
        for y in ys:
            for a, c in ((-2.2, -1), (2.2, -1), (-2.2, 1), (2.2, 1)):
                b.add("anodised_black", lathe([(0.55, 32.72), (0, 32.74)], 6, 0), T=Z @ move(x + a, y + c * 1.6))
    b.add("alu_machined", rbox((-10.3, ys[-1], 32.55), (14, 4, 0.3), 0.08), rbox((10.3, ys[0], 32.55), (14, 4, 0.3), 0.08))
    if rows > 1:
        b.add("plastic_blue", rbox((0, mid, 33.1), (9, 2.6, 0.7), 0.15))
    # gold foil round the pack between the plates
    h = top + 0.6 - 3.6
    b.add("kapton_gold", foil(62, 43, 70, 0.9, 2.8, hold=1.0), T=frame((0, top, 0), (0, 1, 0), (0, 0, 1)))
    for s in (-1, 1):
        b.add("kapton_gold", foil(43, h, 71 + s, 0.9, 2.8, hold=1.0), T=frame((s * 30.2, 3.4 + h / 2, 0), (s, 0, 0), (0, 1, 0)))
    if rows == 3:  # the big pack makes real heat: a copper strap down each side to the foot
        for s in (-1, 1):
            b.add("copper_coil", rbox((s * 34.0, top / 2, 0), (1.2, top - 1, 15), 0.3), rbox((s * 33, top + 1.6, 0), (3.2, 1.2, 15), 0.3))
    # balance board: lies along the front edge on top; on the one-row pack it stands on the foot at the back
    e = top + 1.4 + 1.5 if rows > 1 else 3.0
    bz = 24.5 if rows > 1 else -39.0
    if rows > 1:
        b.add("pcb_green", plate(rrect(40, 12, 1, n=3), z0=e, z1=e + 1.2, ch=0.15), T=frame((0, 0, bz), (0, 1, 0), (0, 0, 1)))
        for x, w in ((-12, 9), (3, 7)):
            b.add("plastic_white", rbox((x, e + 2.4, bz + 3.5), (w, 3.4, 5.4), 0.4))
        for k in range(7):
            b.add("plastic_blue", rbox((12 + (k % 4) * 2.0, e + 1.6, bz - 2.5 + (k // 4) * 2.6), (1.2, 0.7, 1.9), 0.12))
        wires(b, [(-12, e + 2.4, 31), (-13, e + 2.4, 35), (-17, e, 37.5), (-22, e - 5.5, 38), (-25, e - 9, 38)], 5, [0.4, 0.7], r=0.5, step=2.4)
    else:
        b.add("pcb_green", plate(rrect(46, 19, 1, (0, 13), n=3), z0=-31.4, z1=-30.2, ch=0.15), T=Z @ move(0, 0, -3))
        b.add("plastic_white", rbox((-12, 14, -36), (9, 5, 3.6), 0.4))
        wires(b, [(-20, 14, 34), (-26, 13, 36), (-33, 9, 34), (-35.6, 6, 27)], 4, [0.5], r=0.5, step=2.4)
    s = screws(b, "battery", [(a * 35.4, 2.4, c * 29) for a in (-1, 1) for c in (-1, 1)])
    hand_over(finish(f"battery-{name}", f"{3 * rows} round cells in a machined cradle, nickel straps, foil, balance board", "battery", tris_max=[9000, 13000, 17000][rows - 1], screws=s, why=why))
