"""The billows of the launch smoke: one small block of noise that repeats in every direction.

    uv run --no-project --with numpy python assets/textures/launch_noise.py

Writes web/public/textures/launch/billow.bin: 64 x 64 x 64, two bytes a voxel.
  r = large round billows (inverted cell noise over soft noise), g = the smaller ones on top of them.
Read by web/src/game/scenes/launch/volume.ts as a Data3DTexture. Same seed, same bytes."""
from pathlib import Path

import numpy as np

N = 64
OUT = Path(__file__).resolve().parents[2] / "web" / "public" / "textures" / "launch" / "billow.bin"
r = np.random.default_rng(20261224)
axis = (np.arange(N) + 0.5) / N
P = np.stack(np.meshgrid(axis, axis, axis, indexing="ij"), -1).reshape(-1, 3)


def cells(k):
    """1 at the middle of a cell, 0 at its walls; wraps round."""
    pts = r.random((k, k, k, 3))
    home = np.floor(P * k).astype(int)
    best = np.full(len(P), 9.0)
    for d in np.ndindex(3, 3, 3):
        c = home + np.array(d) - 1
        q = c + pts[tuple((c % k).T)]
        best = np.minimum(best, ((P * k - q) ** 2).sum(-1))
    return np.clip(1 - np.sqrt(best), 0, 1)


def soft(k):
    """Gradient noise that wraps, 0..1."""
    g = r.normal(size=(k, k, k, 3))
    g /= np.linalg.norm(g, axis=-1, keepdims=True)
    home = np.floor(P * k).astype(int)
    f = P * k - home
    u = f * f * f * (f * (f * 6 - 15) + 10)
    out = np.zeros(len(P))
    for d in np.ndindex(2, 2, 2):
        d = np.array(d)
        w = np.prod(np.where(d, u, 1 - u), -1)
        out += w * (g[tuple(((home + d) % k).T)] * (f - d)).sum(-1)
    return out * 0.9 + 0.5


def full(x):
    lo, hi = np.percentile(x, [0.3, 99.7])
    return np.clip((x - lo) / (hi - lo), 0, 1)


big = full(0.62 * cells(4) + 0.25 * cells(8) + 0.13 * cells(16) + 0.35 * soft(4))
small = full(0.6 * cells(9) + 0.28 * cells(18) + 0.12 * cells(30) + 0.15 * soft(8))
OUT.parent.mkdir(parents=True, exist_ok=True)
# x runs fastest in the file, as the card wants it
data = np.stack([big, small], -1).reshape(N, N, N, 2).transpose(2, 1, 0, 3)
OUT.write_bytes((data * 255).round().astype(np.uint8).tobytes())
print(OUT.name, OUT.stat().st_size // 1024, "KB", "mean", big.mean().round(3), small.mean().round(3))
