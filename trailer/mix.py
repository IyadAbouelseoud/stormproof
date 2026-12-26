"""The trailer's sound. Music and drums re-cut on their 120 BPM grid, the game's own effects, a few made impacts, the crew.
    uv run --no-project --python 3.12 --with numpy --with scipy python trailer/mix.py      -> out/mix.wav (48 kHz, 24 bit)"""
import subprocess, sys, wave
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

HERE = Path(__file__).resolve().parent
SR, END = 48000, 90.0
GAME = HERE.parent / "web/public/audio"
r = np.random.default_rng(5)
N = int(END * SR)
db = lambda x: 10 ** (x / 20)


def load(f):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<f4").reshape(-1, 2).astype(np.float64)


def filt(x, kind, f, order=2):
    return sosfilt(butter(order, np.array(f) / (SR / 2), kind, output="sos"), x, axis=0)


class Bus:
    def __init__(self): self.x = np.zeros((N + SR * 12, 2))
    def put(self, y, t, gain=0.0, pan=0.0, fin=0.002, fout=0.01):
        y = np.array(y, dtype=np.float64)
        if y.ndim == 1: y = np.stack([y, y], 1)
        a, b = min(len(y), int(fin * SR)), min(len(y), int(fout * SR))
        if a: y[:a] *= np.linspace(0, 1, a)[:, None]
        if b: y[-b:] *= np.linspace(1, 0, b)[:, None] ** 1.5
        y = y * db(gain) * np.array([min(1, 1 - pan), min(1, 1 + pan)])
        i = int(round(t * SR)); j = max(0, -i); i = max(0, i)
        y = y[j:][: len(self.x) - i]; self.x[i:i + len(y)] += y


music, drums, fx, hits, voice = (Bus() for _ in range(5))

# ---- music ------------------------------------------------------------------------------------
M, D = load(HERE / "in/main-music.mp3"), load(HERE / "in/drums.mp3")
def part(src, bus, at, frm, to, gain=0.0, fin=0.004, fout=0.03): bus.put(src[int(frm * SR):int(to * SR)], at, gain, 0, fin, fout)
PRE = .03                                              # its onsets sit a few hundredths after the grid
part(M, music, 0 - PRE, 76, 82.02, 0, .001, .02)       # the hook opens on the climax, and is cut dead
part(M, music, 8 - PRE, 8, 20.02, 4.5, .02, .05)       # the quiet hall
part(M, music, 20 - PRE, 32, 91.9, 0, .03, 1.2)        # one long piece: promise, breath, launch, storm, fall, again
part(M, music, 80 - PRE, 84, 92.5, 1.0, .03, 2.5)      # the title and its long fade
part(D, drums, 0, 48, 54.02, -3, .001, .02)
part(D, drums, 12, 12, 19.5, -2, .01, .3)
part(D, drums, 24, 40, 44.6, 1, .001, .3)
part(D, drums, 36, 48, 55, -6, .02, .4)
part(D, drums, 52, 48, 58, -4, .001, .3)
part(D, drums, 64, 52, 64.0, -2.5, .001, .05)

# ---- made sounds --------------------------------------------------------------------------------
def env(n, a, d): t = np.arange(n) / SR; return np.minimum(1, t / a) * np.exp(-np.maximum(0, t - a) / d)
def boom(sec=3.0, f0=92, f1=31, d=.8):
    n = int(sec * SR); t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t / .07)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, .003, d)
    click = filt(r.standard_normal(n), "low", 1800) * env(n, .001, .03) * 1.6
    air = filt(r.standard_normal((n, 2)), "low", 420) * env(n, .004, d * .7)[:, None] * 1.4
    return np.tanh((x + click)[:, None] * 1.5 + air) * .8
def whoosh(sec, lo=250, hi=5200, peak=.6):
    n = int(sec * SR); t = np.linspace(0, 1, n); noise = r.standard_normal((n, 2)); out = np.zeros((n, 2)); B = 14
    shape = np.where(t < peak, (t / peak) ** 2.4, np.maximum(0, (1 - t) / (1 - peak)) ** 1.6)
    for i in range(B):                                 # bands that light up one after the other: a sweep without artefacts
        f = lo * (hi / lo) ** (i / (B - 1)); c = np.where(t < peak, t / peak, 1 - .55 * (t - peak) / (1 - peak))
        g = np.exp(-((i / (B - 1) - c) / .22) ** 2)
        out += filt(noise, "band", [f * .8, min(f * 1.25, 20000)]) * g[:, None]
    pan = np.linspace(-.6, .6, n); out *= np.stack([np.minimum(1, 1 - pan), np.minimum(1, 1 + pan)], 1)
    return out * shape[:, None] / (np.max(np.abs(out)) + 1e-9)
def riser(sec, f0=55, f1=220):
    n = int(sec * SR); t = np.arange(n) / SR; k = t / sec
    f = f0 * (f1 / f0) ** k; ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(ph * m * (1 + .003 * s)) / m for m in (1, 2, 3, 4) for s in (-1, 1)) * .16
    return (x * k ** 2.6)[:, None] + whoosh(sec, 200, 9000, .985) * .5
def tone_out(sec=1.6, f=640):                          # the carrier of a link that has gone
    n = int(sec * SR); t = np.arange(n) / SR
    return np.sin(2 * np.pi * f * t) * np.minimum(1, t / .01) * .25

B0 = boom(); BIG = boom(5, 120, 27, 1.5)
for t, g in [(0, -5), (6.0, -4), (7.0, -9), (24, -6), (25, -7), (26, -6), (27, -5), (28.0, -10), (43, -9), (44, -6), (52, -5), (61.0, -8), (62.0, -6), (68.0, -9)]: hits.put(B0, t, g)
for t, g in [(32, -2.5), (64, -3), (80, -2)]: hits.put(BIG, t, g)
for t, sec, g in [(0.0, 1.1, -11), (2.0, .7, -12), (3.5, .7, -12), (9.5, 1.0, -15), (12.0, .5, -20), (16, .8, -18), (20.75, .8, -16), (22.75, .6, -17), (34, .8, -12), (36, .8, -13), (37.5, .8, -12), (39.5, 1.0, -9), (41.5, .8, -14),
                  (46.5, .8, -16), (48, .8, -15), (50.5, .8, -16), (54, .7, -13), (57, .6, -13), (58.5, .7, -11), (65.5, .7, -14), (67.5, .8, -12)]:
    hits.put(whoosh(sec), t - sec * .6, g)
hits.put(riser(3.9), 28.1, -13, fout=.03); hits.put(riser(2.0, 70, 200), 74.0, -19, fout=.5); hits.put(riser(1.4, 80, 240), 50.6, -15, fout=.03)
hits.put(whoosh(2.2, 200, 7000, .96), 77.9, -13)       # drawn in before the title

# ---- the game's own effects ---------------------------------------------------------------------
_c = {}
def S(name, t, g=0.0, frm=0.0, to=None, pan=0.0, fin=.002, fout=.05):
    if name not in _c: _c[name] = load(GAME / f"{name}.mp3")
    x = _c[name]; fx.put(x[int(frm * SR): None if to is None else int(to * SR)], t, g, pan, fin, fout)
S("flight-fall", 0, 1.5, 11, 17, fin=.01, fout=.02); S("launch-crackle", 0, -7, 1, 7, fout=.02); S("flight-breakup", .55, 2, 0, 5.4, fout=.05); S("flight-breakup", 3.7, 0, 0, 2.3, fout=.03)
S("radio-static", 5.35, 8, 0, .65, fout=.02); S("radio-close-1", 5.93, 0); hits.put(filt(tone_out(1.15), "band", [300, 3000]), 6.15, -20, fout=.4)
S("ui-tick-1", 6.35, -8); S("lamp-switch", 7.98, 6); S("lamp-on", 8.0, 0); S("lamp-hum", 8.2, -8, 0, 4, fin=.4, fout=1.5); S("hall-night", 8.3, -6, 0, 11, fin=1, fout=1.5)
for t, i in [(13.82, 1), (14.57, 2), (15.36, 3)]: S(f"part-seat-{i}", t - .34, 0); S(f"part-latch-{i}", t, 3); S(f"torque-click-{i}", t + .14, -3)
S("ui-confirm-1", 12.55, -3); S("part-seat-2", 12.7, 0); S("power-relay-1", 16.0, 2); S("panels-on", 16.05, -2); S("power-hum", 16.1, -10, 0, 4, fin=.5, fout=1); S("wing-release-1", 16.5, 0); S("wing-swing", 16.6, 0); S("wing-lock-1", 18.3, 0)
S("plan-take", 20.75, 0); S("plan-air-1", 20.75, -4, 0, 1.6, fout=.4)
for i, t in enumerate([20.86, 20.93, 21.0, 21.07, 21.14, 21.22]): S(f"plan-click-{i % 3 + 1}", t, -5)
S("plan-stop", 21.3, 0); S("launch-vent", 29.5, -3, 0, 1.0, fout=.3); S("launch-water", 30.5, -2, 0, 1.2, fout=.2)
S("pad-wind", 24, -8, 0, 8, fin=.05, fout=.4); S("launch-vent", 25, 0, 0, 1.1); S("launch-water", 26, 2, 0, 1.2, fout=.2)
for i, t in enumerate([24, 25, 26, 27]): S(f"launch-go-{i + 1}", t, -3)
S("launch-commit", 29.9, 0); S("launch-ignite", 31.85, 3); S("launch-roar", 32.0, 2, 0, 9); S("launch-rumble", 32.0, 1, 0, 9); S("launch-crackle", 33.6, 0, 0, 7); S("launch-clamps", 34.0, -2); S("launch-hull", 37.5, 3, 0, 5, fout=1); S("launch-pass", 39.4, 3); S("launch-roar", 39.5, -2, 1, 6, fout=2.6)
S("launch-fairing", 44.0, 6); S("launch-sun", 44.6, -1, 0, 5, fin=.4, fout=2); S("launch-release", 46.7, 3); S("wing-swing", 48.1, 0); S("wing-lock-2", 49.6, 0); S("orbit-relay-1", 50.6, -4)
S("flight-breakup", 52, 0, 0, 3); S("flight-storm", 52, 7, 0, 6.6, fin=.05, fout=.3); S("flight-crackle-1", 53.2, 0); S("ui-warn-1", 55.0, -4); S("ui-vote-1", 56.25, 2); S("flight-ride", 57.0, 0); S("flight-crackle-2", 57.6, 2); S("flight-reset", 57.9, 0, 0, 1, fout=.3)
S("flight-fall", 58.5, 1.5, 9.5, 12, fout=.02); S("flight-breakup", 59.4, 1, 0, 1.12, fout=.02); S("radio-static", 60.4, 6, 0, .14); S("radio-close-2", 60.5, 0)
S("board-pin-1", 64.0, 9); S("touch-paper-1", 63.75, 2); S("plan-take", 65.6, 0)
for i, t in enumerate([65.9, 66.05, 66.2, 66.4]): S(f"plan-click-{i % 3 + 1}", t, -4)
S("plan-stop", 66.9, 0)
LOOP = dict(latch=("part-latch-2", 2), ring=("plan-stop", 0), pad=("launch-go-2", -3), fire=("launch-ignite", 0), up=("launch-pass", 0), sun=("launch-fairing", 3), wing=("wing-lock-1", 0), storm=("flight-crackle-1", 0), fall=("flight-breakup", -2), pin=("lamp-switch", 7))
order = ["latch", "ring", "pad", "fire", "up", "sun", "wing", "storm", "fall", "pin"]
for i in range(10): n, g = LOOP[order[i]]; S(n, 67.5 + i * .5, g, 0, .6, fout=.15, pan=.25 * (-1) ** i)
for i in range(14): n, g = LOOP[order[i % 10]]; S(n, 72.5 + i * .25, g - 2, 0, .32, fout=.1, pan=.3 * (-1) ** i)
S("orbit-carrier", 76.5, -5, 0, 4, fin=.6, fout=1); S("launch-signal", 76.9, -4)
S("lamp-hum", 86.6, -6, 0, 2, fin=.3, fout=.01); S("lamp-switch", 88.6, 7)

# ---- the crew -------------------------------------------------------------------------------------
LINES = [("wing", 1.45, 3.5), ("battery", 2.72, 3.5), ("hear", 4.3, 4), ("hall", 9.75, 0), ("promise", 19.15, 2), ("go-lead", 24.05, 2), ("go-science", 25.05, 2), ("go-power", 26.05, 2), ("go-orbit", 27.05, 2), ("ignition", 30.75, 1), ("sun", 45.0, 2.5), ("free", 46.95, 1),
         ("lower", 50.55, 1), ("storm-1", 52.7, 2.5), ("storm-2", 57.25, 2.5), ("again", 62.45, 1.5), ("change", 65.55, 2), ("talking", 76.75, 0), ("look", 78.55, 0), ("still", 87.05, 0)]
CUT = {"hear": .97, "storm-1": 1.13, "storm-2": .62}
rt = int(1.1 * SR); room = r.standard_normal((rt, 2)) * np.exp(-np.arange(rt) / SR / .22)[:, None]; room = filt(filt(room, "low", 3800), "high", 300); room /= np.sqrt(np.sum(room ** 2, 0))
spoken = []
for name, t, g in LINES:
    wet, dry = load(HERE / f"out/voice/{name}.wav"), load(HERE / f"out/voice/{name}-dry.wav")
    y = wet * .62                                      # the radio, with the open voice under it for body
    k = int(.075 * SR); m = min(len(y) - k, len(dry)); y[k:k + m] += filt(dry[:m], "high", 110) * .42
    if name in CUT: y = y[: int(CUT[name] * SR)]; S("radio-static", t + CUT[name] - .04, 9, r.uniform(0, 3), None, fout=.01) if False else None
    if name in CUT: _st = load(GAME / "radio-static.mp3")[int(SR):int(1.32 * SR)]; voice.put(_st, t + CUT[name] - .03, 6, fout=.12)
    voice.put(y, t, g, fout=.012)
    voice.put(np.stack([fftconvolve(y[:, i], room[:, i]) for i in (0, 1)], 1) * .11, t, g)
    spoken.append((name, t, t + len(y) / SR))

# ---- together -------------------------------------------------------------------------------------
def rms_env(x, up, down):
    e = np.sqrt(np.convolve(np.mean(x[::48] ** 2, 1), np.ones(20) / 20, "same")); g = np.zeros(len(e)); a = 0.0; ku, kd = 1 - np.exp(-1 / up), 1 - np.exp(-1 / down)
    for i, v in enumerate(e): a += (v - a) * (ku if v > a else kd); g[i] = a
    return np.repeat(g, 48)[: len(x)]
talk = np.clip(rms_env(voice.x, 25, 320) / .06, 0, 1)[:, None]; punch = np.clip(rms_env(hits.x, 6, 180) / .25, 0, 1)[:, None]
talk = np.pad(talk, ((0, len(music.x) - len(talk)), (0, 0)))[SR // 25:]; talk = np.pad(talk, ((0, len(music.x) - len(talk)), (0, 0)))   # begins just before the word
punch = np.pad(punch, ((0, len(music.x) - len(punch)), (0, 0)))
mid = filt(music.x, "band", [500, 4200])               # the band speech lives in gives way more than the rest
bed = music.x * db(-6.5) * (1 - .30 * talk) - mid * db(-6.5) * .38 * talk
out = bed * (1 - .25 * punch) + drums.x * db(-8) * (1 - .45 * talk) + fx.x * db(-8.5) * (1 - .6 * talk) + hits.x * db(-6) * (1 - .3 * talk) + voice.x * db(-3.2)
out = filt(out, "high", 24)
# Held breath and black: what the plan calls silence is silence.
out = out[:N]
for a, b in [(89.0, 90.0)]: out[int(a * SR):int(b * SR)] *= np.linspace(1, 0, int((b - a) * SR))[:, None] ** 2


def write(f, x):
    x = np.clip(x, -1, 1); b = (x * 8388607).astype("<i4").reshape(-1).view("u1").reshape(-1, 4)[:, :3].tobytes()
    with wave.open(str(f), "wb") as w: w.setnchannels(2); w.setsampwidth(3); w.setframerate(SR); w.writeframes(b)


def limit(x, ceil=db(-1.4), look=.004, rel=.09):
    """Looks ahead, so that peaks are turned down before they come, never cut."""
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    up = np.abs(np.stack([np.interp(np.arange(0, len(x), .25), np.arange(len(x)), x[:, i]) for i in (0, 1)], 1)).max(1); up = up[: len(up) // 4 * 4].reshape(-1, 4).max(1); up = np.pad(up, (0, len(x) - len(up)), "edge")
    B = 24; pad = -len(x) % B; need = np.minimum(1, ceil / np.maximum(np.pad(up, (0, pad)), 1e-9)).reshape(-1, B).min(1); w = int(look * SR / B); need = -maximum_filter1d(-need, 2 * w + 1)
    g = np.empty(len(need)); a = 1.0; k = 1 - np.exp(-B / (rel * SR))
    for i, v in enumerate(need): a = v if v < a else a + (v - a) * k; g[i] = a
    g = uniform_filter1d(g, w)
    return x * np.interp(np.arange(len(x)), (np.arange(len(g)) + .5) * B, g)[:, None]


def lufs(x):
    p = HERE / "out/_t.wav"; write(p, x)
    o = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(p), "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"], capture_output=True, text=True).stderr
    import re
    return float(re.findall(r"I:\s+(-?[\d.]+)", o)[-1]), float(re.findall(r"Peak:\s+(-?[\d.]+)", o)[-1])


x = out / np.max(np.abs(out)) * .5
for _ in range(3):
    L, P = lufs(limit(x)); x *= db(np.clip(-14 - L, -12, 12))
y = limit(x); L, P = lufs(y); write(HERE / "out/mix.wav", y)
print(f"{len(y) / SR:.2f} s, {L:.1f} LUFS, true peak {P:.1f} dB")
for n in spoken: print(f"{n[0]:11} {n[1]:6.2f} - {n[2]:6.2f}")
for name, b, g in [("music", music, -6.5), ("drums", drums, -8), ("fx", fx, -8.5), ("hits", hits, -6), ("voice", voice, -3.2)]:
    q = b.x[:N] * db(g); print(f"{name:6}", " ".join(f"{20 * np.log10(np.sqrt(np.mean(q[i * SR * 4:(i + 1) * SR * 4] ** 2)) + 1e-6):5.0f}" for i in range(22)))
vb = filt(voice.x[:N] * db(-3.2), "band", [300, 4000]); rb = filt(out - voice.x[:N] * db(-3.2), "band", [300, 4000])
print("voice over the rest, 300-4000 Hz, dB:", " ".join(f"{n}:{10 * np.log10(np.mean(vb[int(a * SR):int(b * SR)] ** 2) / (np.mean(rb[int(a * SR):int(b * SR)] ** 2) + 1e-12)):.0f}" for n, a, b in spoken))
