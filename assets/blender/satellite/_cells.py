"""A solar cell module as on the reference: two half cells with cut corners under coverglass on a kapton-edged base."""
from _kit import *  # noqa: F403


def _strip(p, q, w, z):
    """A flat line from p to q, w wide, facing +z."""
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = unit(q - p)
    n = np.array([-d[1], d[0]]) * w / 2
    V = [(*(p - n), z), (*(q - n), z), (*(q + n), z), (*(p + n), z)]
    return geo(V, [(0, 0, 1)] * 4, [(0, 1, 2), (0, 2, 3)])


def module(w=74.0, h=74.0, cut=8.0, gap=1.4, z=0.0, pitch=1.25, tabs=3, seed=1, kapton=True, cell=3.4):
    """{material: geometry} lying in xy, facing +z, base at z. Overall size w x h, kapton 3 mm wider all round."""
    out = {"solar_cell": [], "solar_grid": [], "solar_finger": [], "kapton_gold": []}
    if kapton:
        o = cut_square(w + 6.4, h + 6.4, cut + 1.6)
        out["kapton_gold"].append(put(foil(w + 6.4, h + 6.4, seed, 0.35, cell=cell, hold=1.2, outline=[o],
                                                 cap=lambda p: np.where((np.abs(p[..., 0]) < w / 2 + 0.3) & (np.abs(p[..., 1]) < h / 2 + 0.3), 0.12, 0.62)), move(0, 0, z)))
    z += 0.42
    hh = (h - gap) / 2
    for s in (-1, 1):
        a, b = s * gap / 2, s * h / 2
        P = np.array([(-w / 2, a), (w / 2, a), (w / 2, b - s * cut), (w / 2 - cut, b), (-w / 2 + cut, b), (-w / 2, b - s * cut)])
        out["solar_cell"].append(put(plate(P, z0=-0.2, z1=0.3, ch=0.12), move(0, 0, z)))
        zt = z + 0.33
        for x in np.arange(-w / 2 + 1.1, w / 2 - 0.8, pitch):
            e = min(hh, hh - (abs(x) - (w / 2 - cut))) - 0.7
            out["solar_finger"].append(_strip((x, a + s * 0.9), (x, a + s * e), 0.13, zt))
        out["solar_grid"].append(_strip((-w / 2 + 1, a + s * 0.8), (w / 2 - 1, a + s * 0.8), 0.34, zt))
    z += 0.3
    xs = np.linspace(-w * 0.26, w * 0.26, tabs)
    wire = []
    for i, x in enumerate(xs):  # welded silver tabs across the gap with a stress-relief slot
        out["solar_grid"].append(put(plate(rrect(4.8, 2.9, 0.5, n=2), [rrect(1.7, 0.7, 0.3, n=2)], 0, 0.22, 0.07), move(x, 0, z)))
        for s in (-1, 1):
            y = s * (h / 2 + 0.7)
            out["solar_grid"].append(put(plate(rrect(5.2, 3.6, 0.5, n=2), [circle(0.7, 6, (0, s * 0.6))], -0.35, 0.2, 0.07), move(x, y, z)))
        if i:
            m, k = (x + xs[i - 1]) / 2, 2.7
            for s in (-1, 1):
                wire += [((xs[i - 1] + 2.4, s * 0.5), (m - 3, s * k)), ((m - 3, s * k), (m, s * k * 1.15)),
                         ((m, s * k * 1.15), (m + 3, s * k)), ((m + 3, s * k), (x - 2.4, s * 0.5))]
    for s in (-1, 1):
        for t in (-1, 1):
            wire.append(((s * (xs[-1] + 2.4), t * 0.5), (s * (w / 2 - 1.2), t * 3.6)))
            wire.append(((s * 0.6, t * (h / 2 - 1.2)), (s * w * 0.24, t * (h / 2 - 4.2))))
    for p, q in wire:
        p, q = np.asarray(p, float), np.asarray(q, float)
        P = [np.array([*(p * (1 - k / 2) + q * k / 2), z + 0.1]) for k in (0, 2)]
        out["solar_grid"].append(tube(P, 0.1, 3, caps=False))
    return {k: join(*v) for k, v in out.items() if v}
