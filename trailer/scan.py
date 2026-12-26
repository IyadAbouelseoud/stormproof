# Scans a finished trailer for flashes, black pictures and stuck pictures.   python scan.py film.mp4
import subprocess, sys, numpy as np
W, H = 160, 90
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", sys.argv[1], "-vf", f"scale={W}:{H}:flags=area,format=rgb24", "-f", "rawvideo", "-"], capture_output=True).stdout
v = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3) / 255.; n = len(v)
lin = np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4); L = (lin * (.2126, .7152, .0722)).sum(-1).astype("f4")
# WCAG 2.3.1: a flash is a pair of opposing changes of 10% or more, the darker side under 0.8, over a quarter of the picture; no more than three
# in any one second. Counted spot by spot, so a cut where one side brightens and the other darkens is one change, not many.
ext = L[0].copy(); way = np.zeros((H, W), int); turn = np.zeros((n, H, W), np.int16)
for i in range(1, n):
    d = L[i] - ext; up = (d >= .1) & (ext < .8); dn = (d <= -.1) & (L[i] < .8)
    turn[i] = (up & (way != 1)) * 1 - (dn & (way != -1)) * 1
    ext = np.where(up | dn, L[i], np.where(way == 1, np.maximum(ext, L[i]), np.where(way == -1, np.minimum(ext, L[i]), ext))); way = np.where(up, 1, np.where(dn, -1, way))
# only changes that a quarter of the picture makes together (inside a tenth of a second) are flashes; the rest is movement
for sign in (1, -1):
    a = (turn == sign).mean((1, 2)); near = np.array([max(a[max(0, j - 5):j + 1].sum() for j in range(i, min(n, i + 6))) for i in range(n)]); turn[(turn == sign) & (near < .25)[:, None, None]] = 0
turn = np.abs(turn)
c = np.concatenate([np.zeros((1, H, W), np.int32), np.cumsum(turn, 0, dtype=np.int32)]); hit = []
for i in range(0, n - 60):
    f = (c[i + 60] - c[i]) // 2; hit.append([(f >= k).mean() for k in (2, 3, 4)])
hit = np.array(hit); print(n, "frames")
for k, x in zip((2, 3, 4), hit.T): print(f"{k} or more flashes in a second: at most {x.max():.0%} of the picture, at {x.argmax() / 60:.2f} s" + (f"; seconds over a quarter: {sorted(set((np.where(x >= .25)[0] // 60).tolist()))}" if x.max() >= .25 else ""))
m = v.mean((1, 2, 3)); same = np.abs(np.diff(v, axis=0)).max((1, 2, 3)) == 0
def runs(x, least):
    o = []; s = None
    for i, b in enumerate(list(x) + [False]):
        if b and s is None: s = i
        if not b and s is not None:
            if i - s >= least: o.append((round(s / 60, 2), i - s))
            s = None
    return o
print("black (start, frames):", runs(m < .004, 1)); print("stuck (start, frames):", runs(same, 1))
d = np.abs(np.diff(v, axis=0)).mean((1, 2, 3)); print("one-frame pops:", [round((i + 1) / 60, 2) for i in range(1, n - 2) if d[i] > .06 and d[i + 1] > .06 and np.abs(v[i + 2] - v[i]).mean() < .35 * d[i]])
for a in sys.argv[2:]:
    i = int(float(a) * 60); print(a, "average brightness:", [round(float(x), 2) for x in L[i:i + 66:3].mean((1, 2))])
