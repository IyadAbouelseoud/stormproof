"""A solar cell module: two half cells with cut corners under coverglass on a kapton-edged base. The split lies on the
local y = 0, which the cell shader needs: it draws the fingers and busbars, so no wire thinner than a pixel is modelled."""
from _kit import *  # noqa: F403


def module(w=74.0, h=74.0, cut=8.0, gap=1.4, z=0.0, tabs=3, seed=1, kapton=True, cell=4.6, edge=3.2, lean=False):
    """{material: geometry} lying in xy, facing +z, base at z. Overall size w x h, kapton `edge` wider all round."""
    out = {"solar_cell": [], "solar_grid": [], "kapton_gold": [], "chip_black": []}
    if kapton:
        o = cut_square(w + 2 * edge, h + 2 * edge, cut + 1.6)
        out["kapton_gold"].append(put(foil(w + 2 * edge, h + 2 * edge, seed, 0.35, cell=cell, hold=1.2, outline=[o],
                                           cap=lambda p: np.where((np.abs(p[..., 0]) < w / 2 + 0.3) & (np.abs(p[..., 1]) < h / 2 + 0.3), 0.12, 0.62)), move(0, 0, z)))
    z += 0.42
    for s in (-1, 1):
        a, b = s * gap / 2, s * h / 2
        P = np.array([(-w / 2, a), (w / 2, a), (w / 2, b - s * cut), (w / 2 - cut, b), (-w / 2 + cut, b), (-w / 2, b - s * cut)])
        out["solar_cell"].append(put(plate(P, z0=-0.2, z1=0.3, ch=0.12, bot=False), move(0, 0, z)))
    z += 0.3
    for i, x in enumerate(np.linspace(-w * 0.26, w * 0.26, tabs)):  # welded silver tabs with a stress-relief slot
        out["solar_grid"].append(put(plate(cut_square(4.8, 2.9, 0.4), [] if lean or i != 1 else [rrect(1.7, 0.7, 0.3, n=2)], 0, 0.22, 0.07, bot=False), move(x, 0, z)))
        for s in (-1, 1):
            out["solar_grid"].append(put(plate(cut_square(5.2, 3.6, 0.4), [] if lean or i != 1 else [circle(0.7, 6, (0, s * 0.6))], -0.35, 0.2, 0.07, bot=False), move(x, s * (h / 2 + 0.7), z)))
    # bypass diodes in two of the cut corners
    for s in (-1, 1):
        M = move(s * (w / 2 - cut * 0.28), s * (h / 2 - cut * 0.28), z - 0.3) @ rot("z", -45)
        out["chip_black"].append(put(rbox((0, 0, 0.45), (3.4, 2.2, 0.9), 0.12), M))
        out["solar_grid"].append(put(slab((0, 0, 0.12), (6.2, 1.2, 0.24)), M))
    return {k: join(*v) for k, v in out.items() if v}


def add_module(node, T, **kw):
    for m, g in module(**kw).items():
        node.add(m, g, T=T)
