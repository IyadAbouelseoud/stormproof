"""The wing nodes, shared by the panels and the far model."""
from _kit import Node, move
from _layout import FOLD_OUT, FOLD_Z, HINGE_OUT, HINGE_Z, mounts_of


def wing_nodes(side, root, ff="3U", inner=True, outer=True, pre=""):
    """(mount node, inner, outer). In all three: +y out of the body, -z up the body, across the panel = -x for px, +x for nx."""
    s = -1 if side == "px" else 1
    w = Node(f"{pre}wing_{side}", root, mounts_of(ff)["socket_panels_1" if side == "px" else "socket_panels_2"])
    i = Node(f"{pre}wing_{side}_inner", w, move(0, HINGE_OUT, 0)) if inner else None
    o = Node(f"{pre}wing_{side}_outer", i, move(s * (FOLD_Z - HINGE_Z), FOLD_OUT - HINGE_OUT, 0)) if inner and outer else None
    return w, i, o
