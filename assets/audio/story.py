"""The evening's own sounds: pins in cork, the three beats of the debrief, and the music in orbit, in a storm and at the end.
uv run --no-project --with numpy python assets/audio/story.py [cue prefix ...] [--sheet out.png]   (the sheet needs pillow)

One theme, four notes that climb: G C D G. The hall's music is in C and the launch's in E minor; both hold them. In orbit
the notes come one at a time and never quite together. In a storm only the G is left, with its neighbour rubbing on it.
At the end they come down again, and then start up once more and stop one short: fly again."""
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


# ---- music --------------------------------------------------------------------------------------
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


def score(r, sec, pads, notes, ring=True):
    x = np.zeros((2, n_(sec))); lay = put_ring if ring else put
    for m, at, dur, g in pads:
        p = bow(r, m, dur)
        for c in (0, 1): lay(x[c], p[c], at, g)
    for m, at, g in notes:
        k = felt(r, m); pan = r.uniform(.3, .7)
        lay(x[0], k, at, g * np.sqrt(1 - pan)); lay(x[1], k, at + .0004, g * np.sqrt(pan))
    return x


@b.cue("music.orbit", 1, -8, lufs=-23, loop=True, kbps=80, note="music in orbit: slow chords, and the theme one note at a time")
def _(r, v):
    chords = ((C4 - 12, G3, D4, E4), (B3 - 12, G3, D4, B3), (A3 - 12, E4 - 12, C4, G4), (F4 - 24, F4 - 12, C4, A3), (C4 - 12, G3, E4, B3), (E4 - 24, B3 - 12, G3, D4), (F4 - 24, C4, G3, A3), (G3 - 12, D4 - 12, C4, D4))
    pads = [(m, i * 9 - 1.5, 12.5, (.34, .26, .2, .16)[k]) for i, c in enumerate(chords) for k, m in enumerate(c)]
    notes = [(G4, 5.2, .30), (C5, 14.6, .26), (D5, 23.9, .24), (G5, 33.4, .16), (E5, 36.6, .13), (G4, 43.1, .26), (D5, 52.0, .22), (C5, 55.4, .20), (A4, 61.3, .20), (G4, 66.0, .24), (G5, 69.2, .10)]
    return hall(score(r, 72, pads, notes), r, 6, .55)


@b.cue("music.storm", 1, -8, lufs=-22, loop=True, kbps=80, note="music in a storm: one note, its neighbour, and a pulse that will not settle")
def _(r, v):
    n = n_(24); t = np.arange(n) / SR
    x = score(r, 24, [(G3, 0, 13, .3), (G3 + 1, 5, 11, .20), (G3, 12, 13, .3), (D4, 16, 9, .16), (D4 + 1, 19, 8, .12), (G3 - 12, 0, 13, .34), (G3 - 12, 12, 13, .34)], [])
    beat = np.zeros(n)
    for i in range(32):
        put_ring(beat, thud(r, .5, 49 if i % 4 else 44, .2, .22, 190), i * .75 + (.02 if i % 2 else 0), .5 if i % 4 else .85)
    shiver = shape(n, r, band(900, 3600, 1.5, -2)) * slow(n, r, 5, .2) * (.5 + .5 * np.sin(TAU * t / 12)) ** 2
    y = hall(x, r, 3.5, .45, 2200)
    return y + .30 * beat + .010 * shiver * np.array([[1], [.7]])


@b.cue("music.end", 1, -7, lufs=-21, kbps=96, note="music at the end: the theme comes down, then starts to climb again")
def _(r, v):
    pads = [(m, at, dur, g) for at, dur, c in ((0, 11, (C4 - 12, G3, E4)), (8, 11, (A3 - 12, E4 - 12, C4)), (16, 11, (F4 - 24, C4, A3)), (24, 11, (G3 - 12, D4, B3)), (32, 14, (C4 - 12, G3, D4))) for m, g in zip(c, (.36, .26, .2))]
    notes = [(G5, .02, .34), (D5, 4.0, .34), (C5, 8.1, .34), (G4, 12.2, .36), (A4, 16.2, .28), (C5, 18.2, .26), (E5, 20.2, .24), (D5, 24.3, .30), (G4, 32.2, .32), (C5, 34.2, .32), (D5, 36.2, .36)]
    x = score(r, 52, pads, notes, ring=False)
    x = hall(x, r, 4.5, .45)
    k = n_(6); x[:, -k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    on = int(np.argmax(np.abs(x[0]) > .1 * np.max(np.abs(x))))              # begin on the note itself
    return fade(x[:, max(0, on - n_(.006)):], .003, .05)


if __name__ == "__main__":
    b.main(sys.argv[1:], "story")
