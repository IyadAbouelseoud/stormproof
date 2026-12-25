"""Where things sit on the two rockets' skins, in metres and radians. Read by the model (rockets.py) and by the painter of the
skin pictures (assets/textures/launch.py), so that dirt lies under the doors and welds that are really there. No imports but numpy.

Each skin is one 2048 px picture in two columns: the first stage's tanks on the left, everything above on the right. Bearing a runs
from +x towards +z. Columns repeat a little past their edges, so that a small part may lie across the cut at a = 0."""
import numpy as np

N, COL, EDGE, PAD = 2048, 1024, 12, 8

SKIN = {
    "heavy": dict(
        r=1.83, rf=2.6, h=70.0, cut=37.3, split=42.5, neck=55.3, fairing=56.8,
        welds=(1.25, 4.3, 7.4, 10.5, 13.6, 16.7, 19.9, 20.5, 23.7, 26.9, 30.1, 33.3, 36.4),
        welds2=(42.7, 45.4, 48.2, 48.7, 51.6, 54.6, 55.2),
        lox=(20.5, 36.4), lox2=(48.7, 54.6),
        race=(3.14, 1.45, 37.1), race_small=(0.3, 1.45, 20.2), feed=(1.62, 1.5, 21.6),
        # bearing, height, width, height of the door
        doors=((2.86, 1.95, 0.5, 0.62), (1.95, 18.3, 0.55, 0.72), (2.75, 18.6, 0.36, 0.42), (4.4, 18.4, 0.55, 0.72), (0.9, 18.2, 0.4, 0.5), (3.45, 36.85, 0.34, 0.42),
               (5.9, 1.95, 0.5, 0.6), (2.5, 12.1, 0.3, 0.3), (1.2, 36.85, 0.34, 0.4), (5.3, 12.1, 0.3, 0.3)),
        doors2=((2.05, 43.55, 0.5, 0.62), (2.7, 47.3, 0.42, 0.42), (4.2, 43.5, 0.5, 0.62), (0.9, 47.2, 0.4, 0.4), (3.6, 47.0, 0.3, 0.5), (5.4, 54.9, 0.4, 0.34), (2.4, 54.95, 0.34, 0.3)),
        nose_doors=((2.2, 58.4, 0.5, 0.6), (3.75, 58.4, 0.5, 0.6), (5.4, 58.4, 0.5, 0.6), (0.7, 59.6, 0.42, 0.42)),
        ports=((-1.35, 2.1, 0.9), (-1.35, 36.2, 0.8)), port2=(-1.35, 54.2, 0.7),
        vent=(2.5, 34.6), vent2=(2.3, 53.2)),
    "light": dict(
        r=0.6, rf=0.62, h=18.0, cut=10.4, split=12.1, neck=15.2, fairing=15.5,
        welds=(0.42, 5.1, 5.55, 10.38), welds2=(12.2, 12.85, 13.25, 14.95, 15.2),
        lox=(5.6, 10.3), lox2=(13.3, 14.9),
        race=(3.14, 0.55, 10.2), race_small=(0.3, 0.55, 5.4), feed=None,
        doors=((2.6, 0.95, 0.2, 0.26), (2.05, 5.33, 0.2, 0.2), (4.3, 0.95, 0.2, 0.26), (3.6, 5.33, 0.18, 0.2), (1.0, 5.33, 0.2, 0.2), (2.35, 2.9, 0.12, 0.12)),
        doors2=((2.05, 12.52, 0.2, 0.24), (3.7, 12.52, 0.2, 0.24), (5.2, 12.52, 0.18, 0.2), (2.6, 15.06, 0.12, 0.11)),
        nose_doors=((2.3, 15.95, 0.16, 0.2), (4.0, 15.95, 0.16, 0.2)),
        ports=((-1.35, 0.88, 0.36), (-1.35, 9.85, 0.32)), port2=(-1.35, 14.8, 0.3),
        vent=(2.5, 9.9), vent2=(2.3, 14.3)),
}


def spans(kind):
    s = SKIN[kind]
    return (0.0, s["cut"]), (s["cut"], s["h"])


def uv(kind, a, y, col):
    """Picture coordinates (v up) of bearing a (may run a little outside 0..2 pi) and height y in one of the two columns."""
    y0, y1 = spans(kind)[col]
    u = (col * COL + EDGE + a / (2 * np.pi) * (COL - 2 * EDGE)) / N
    return u, (PAD + (np.asarray(y, float) - y0) / (y1 - y0) * (N - 2 * PAD)) / N


def grid(kind, col):
    """Bearing and height at every pixel of one column, row 0 at the top."""
    y0, y1 = spans(kind)[col]
    a = (np.arange(EDGE, COL - EDGE) + 0.5 - EDGE) / (COL - 2 * EDGE) * 2 * np.pi
    y = y0 + ((N - np.arange(N) - 0.5) - PAD) / (N - 2 * PAD) * (y1 - y0)
    return np.meshgrid(a, y)
