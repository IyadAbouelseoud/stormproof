"""The fine structure of the clouds, the sea and the aurora: a small block of noise that repeats without a seam.

    uv run python cloud_noise.py      # writes web/public/img/earth/detail/noise.bin

Made, not measured: it sharpens NASA's maps below the size of their dots, and the game says that the clouds are
illustrative. 64 x 64 x 64, two bytes each: smooth noise (Perlin, three octaves) and billows (cells, three octaves).
"""
from pathlib import Path

import numpy as np

N = 64
OUT = Path(__file__).resolve().parent.parent / "web" / "public" / "img" / "earth" / "detail" / "noise.bin"
rng = np.random.default_rng(20190923)
axis = (np.arange(N) + 0.5) / N
P = np.stack(np.meshgrid(axis, axis, axis, indexing="ij"), -1)       # z, y, x


def perlin(f: int) -> np.ndarray:
    g = rng.normal(size=(f, f, f, 3))
    g /= np.linalg.norm(g, axis=-1, keepdims=True)
    q = P * f
    i = np.floor(q).astype(int)
    t = q - i
    w = t ** 3 * (t * (t * 6 - 15) + 10)
    out = np.zeros((N, N, N))
    for c in np.ndindex(2, 2, 2):
        k = (i + c) % f
        d = (g[k[..., 0], k[..., 1], k[..., 2]] * (t - c)).sum(-1)
        out += d * np.prod(np.where(np.array(c) == 1, w, 1 - w), -1)
    return out


def cells(f: int) -> np.ndarray:
    p = rng.random((f, f, f, 3))
    q = P * f
    i = np.floor(q).astype(int)
    best = np.full((N, N, N), 9.0)
    for c in np.ndindex(3, 3, 3):
        o = np.array(c) - 1
        k = (i + o) % f
        d = i + o + p[k[..., 0], k[..., 1], k[..., 2]] - q
        best = np.minimum(best, (d ** 2).sum(-1))
    return 1 - np.sqrt(best)


def even(a: np.ndarray) -> np.ndarray:
    """Spread the values evenly over 0 to 255, so that a threshold means a share of the sky."""
    r = np.empty(a.size)
    r[np.argsort(a, axis=None)] = np.arange(a.size)
    return (r.reshape(a.shape) / a.size * 255).astype(np.uint8)


smooth = even(perlin(4) + 0.55 * perlin(8) + 0.3 * perlin(16))
billow = even(cells(4) + 0.5 * cells(9) + 0.27 * cells(18))
OUT.write_bytes(np.stack([smooth, billow], -1).tobytes())
print(OUT.stat().st_size // 1024, "KB")
