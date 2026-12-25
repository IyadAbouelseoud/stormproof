"""The evening's own sounds: pins in cork and the three beats of the debrief.
uv run --no-project --with numpy python assets/audio/story.py [cue prefix ...] [--sheet out.png]   (the sheet needs pillow)

The music is no longer a file: web/src/game/audio/score.ts writes it as it is played, on notes that life.py makes with the
instruments kept here."""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import build as b
from build import SR, TAU, band, fade, n_, put, put_ring, scrape, shape, slow, strike, t_, thud

b.CUES.clear()
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
G3, A3, B3, C4, D4, E4, F4, G4, A4, B4, C5, D5, E5, G5, A5 = 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 79, 81


@b.cue("board.pin", 3, -9, kbps=80, note="a brass pin pushed through paper into cork")
def _(r, v):
    x = np.zeros(n_(.34))
    put(x, scrape(r, .05, 1500, 6000, 220, .2, .4), 0, .18)
    put(x, thud(r, .2, 175 + 14 * v, .22, .06, 700), .018, 1); put(x, strike(r, .12, 900 + 90 * v, 7, .03, .8e-3, 1.0, grit=.3), .019, .22)
    return fade(x, 0, .1)


def glass(r, f, sec, t60, bright=.4):
    """A soft struck tone: a few near-harmonic partials that die at their own speed."""
    t = t_(sec)
    x = sum(a * np.exp(-t * 6.9 / (t60 / (1 + .55 * k))) * np.sin(TAU * f * m * t + r.uniform(0, TAU)) for k, (m, a) in enumerate(((1, 1), (2.003, bright), (3.01, bright * .35), (4.02, bright * .16))))
    return x * np.minimum(1, t / .006)


@b.cue("debrief.promise", 1, -14, kbps=80, note="the promise is read: a clear high fifth")
def _(r, v):
    x = np.zeros(n_(2.4)); put(x, glass(r, hz(G5), 2.3, 1.9, .2), 0, .6); put(x, glass(r, hz(D5), 2.2, 1.7, .2), .05, .45)
    return fade(x, 0, .5)


@b.cue("debrief.tick", 3, -20, kbps=64, note="a hundred days gone by: one tooth of a counter")
def _(r, v):
    x = np.zeros(n_(.09)); put(x, strike(r, .06, 1750 + 120 * v, 6, .016, .2e-3, .8, grit=.3), 0, .7); put(x, thud(r, .06, 320, .1, .02, 1200), 0, .3)
    return fade(x, 0, .02)


@b.cue("debrief.stop", 1, -7, kbps=96, note="the counter stops: a heavy relay falls and the hum behind it runs down")
def _(r, v):
    n = n_(2.4); t = t_(2.4); x = np.zeros(n)
    put(x, thud(r, .5, 62, .3, .3, 260), 0, 1); put(x, strike(r, .4, 410, 9, .12, 1.1e-3, 1.0, grit=.2), 0, .28)
    run = np.sin(TAU * np.cumsum(98 * np.exp(-t * 1.15)) / SR) + .4 * np.sin(TAU * np.cumsum(196 * np.exp(-t * 1.15)) / SR)
    put(x, run * np.exp(-t * 2.1), .01, .3)
    return fade(x, 0, .6)


@b.cue("debrief.hold", 1, -12, kbps=80, note="still up: the counter rests on a warm open chord")
def _(r, v):
    x = np.zeros(n_(2.8))
    for m, a, at in ((C4, .8, 0), (G4, .6, .04), (D5, .4, .09)): put(x, glass(r, hz(m), 2.6, 2.2, .25), at, a)
    return fade(x, 0, .8)


@b.cue("debrief.took", 1, -11, kbps=80, note="what the Sun took: two low notes, down a step")
def _(r, v):
    x = np.zeros(n_(2.6)); put(x, glass(r, hz(G3), 2.3, 1.9, .5), 0, .8); put(x, glass(r, hz(F4 - 12), 2.2, 2.0, .5), .24, .9)
    return fade(x, 0, .7)


# ---- instruments for life.py --------------------------------------------------------------------------------------
def hall(x, r, t60=5.0, wet=.5, bright=2600):
    """A very large quiet room, worked out round the loop so that its tail is already there at the start."""
    n = x.shape[-1]; f = np.fft.rfftfreq(n, 1 / SR); t = np.arange(n) / SR
    out = []
    for ch in x:
        ir = r.standard_normal(n) * np.exp(-t * 6.9 / t60) * np.minimum(1, t / .04)
        spec = np.fft.rfft(ir) / np.sqrt(np.sum(ir ** 2)) / (1 + (f / bright) ** 2) * (f / 90) ** 2 / (1 + (f / 90) ** 2)
        out.append((1 - wet) * ch + wet * 1.6 * np.fft.irfft(np.fft.rfft(ch) * spec, n))
    return np.array(out)


def bow(r, m, sec, soft=1400, attack=2.6, release=3.4):
    """One voice of the pad: five slightly different strings, dark, swelling and going. Two channels."""
    t = t_(sec); f = hz(m); env = np.minimum(1, t / attack) ** 1.5 * np.minimum(1, (sec - t) / release) ** 1.5
    out = np.zeros((2, len(t)))
    for _ in range(5):
        cents = r.uniform(-6, 6); pan = r.uniform(.2, .8); d = f * 2 ** (cents / 1200)
        ph = TAU * d * t + .9 * np.sin(TAU * r.uniform(.12, .3) * t + r.uniform(0, TAU))
        v = sum(np.sin(k * ph + r.uniform(0, TAU)) / k ** 1.25 / (1 + (k * d / soft) ** 2) for k in range(1, 9))
        out += np.array([[np.sqrt(1 - pan)], [np.sqrt(pan)]]) * v
    return out * env / 5


def felt(r, m, sec=5.0):
    """A hammer in felt on one string."""
    f = hz(m); t = t_(sec)
    x = sum(np.exp(-t * (.75 + .5 * k)) * np.sin(TAU * f * k * np.sqrt(1 + .00035 * k * k) * t) / k ** 1.9 for k in range(1, 7))
    x = x * np.minimum(1, t / .004); put(x, thud(r, .12, 140, .1, .04, 500), 0, .10)
    return fade(x, 0, .5)


if __name__ == "__main__":
    b.main(sys.argv[1:], "story")
