"""The screws that hold a part down, each a node with its origin at the seat and local +y along the screw."""
from _kit import *  # noqa: F403


def screws(node, slot, P, r=1.6, d=(0, 1, 0)):
    """P in the part's own axes; heads face d."""
    out = []
    for i, p in enumerate(P):
        T = np.eye(4)
        y = unit(d)
        x = unit(np.cross(y, (0, 0, 1) if abs(y[2]) < 0.9 else (1, 0, 0)))
        T[:3, 0], T[:3, 1], T[:3, 2], T[:3, 3] = x, y, np.cross(x, y), p
        s = Node(f"{slot}_screw_{i + 1}", node, T)
        s.add("steel_screw", cap_screw((0, 0, 0), (0, 1, 0), r, r * 1.05, n=14), put(lathe([(0, -6), (r * 0.5, -5.6), (r * 0.5, 0)], 8, 0), frame((0, 0, 0), (0, 1, 0))))
        out.append(s.name)
    return out
