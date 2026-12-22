"""The wing nodes, shared by the panels and the far model."""
from _kit import Node, move
from _layout import FOLD_OUT, FOLD_Z, HINGE_OUT, HINGE_Z, MOUNTS


def wing_nodes(side, root):
    """(mount node, inner, outer). In all three: +y out of the body, -z up the body, across the panel = -x for px, +x for nx."""
    s = -1 if side == "px" else 1
    w = Node(f"wing_{side}", root, MOUNTS["socket_panels_1" if side == "px" else "socket_panels_2"])
    inner = Node(f"wing_{side}_inner", w, move(0, HINGE_OUT, 0))
    outer = Node(f"wing_{side}_outer", inner, move(s * (FOLD_Z - HINGE_Z), FOLD_OUT - HINGE_OUT, 0))
    return w, inner, outer
