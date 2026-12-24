"""The launch: stations answering, the held key, venting, water, ignition, the roar and its crackle, the silence after.
uv run --no-project --with numpy python assets/audio/launch.py [cue prefix ...] [--sheet out.png]   (the sheet needs pillow)

How a rocket sounds. Close by, a broad roar that peaks near 50-100 Hz. The crackle is not noise with a tremolo: the jet
sends out steep pressure fronts, a sharp rise and a slower fall, hundreds a second, and the ear hears tearing cloth.
Far off the high end is gone and the ground rolls. Aboard, only what comes through the metal is left."""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import build as b
from build import SR, TAU, band, fade, filt, n_, put, put_ring, room, scrape, shape, slow, strike, t_, thud

b.CUES.clear()


def soft(x, k=1.0):
    return np.tanh(x * k) / np.tanh(k)


def swell(n, points):
    """Straight lines between (second, level) pairs."""
    t = np.arange(n) / SR
    return np.interp(t, [p[0] for p in points], [p[1] for p in points])


def level(x):
    """Takes out what no speaker can play and what would push the cone to one side."""
    return filt(x, lambda f: 1 / np.sqrt(1 + (22 / f) ** 6))


def fronts(n, r, per_second, tail=.0045, loud=1.6):
    """Steep fronts of uneven strength on a loop of n samples: the crackle."""
    x = np.zeros(n)
    m = int(per_second * n / SR)
    at = r.integers(0, n, m)
    np.add.at(x, at, r.pareto(loud, m).clip(0, 9) + .15)
    k = np.arange(n_(tail * 7)) / SR
    k = np.exp(-k / tail) - .55 * np.exp(-k / (tail * 2.6))
    f = np.fft.rfft(x) * np.fft.rfft(k, n)
    y = np.fft.irfft(f, n)
    return y / np.std(y)


# ---- the control room ------------------------------------------------------------------------------
def answer(step):
    """A lamp key thrown over, and a clean tone that climbs with every station. Four of them make a chord that wants one more."""
    def make(r, v):
        f = 220 * 2 ** ((0, 5, 7, 12)[step] / 12)
        x = np.zeros(n_(1.5)); t = t_(1.4)
        put(x, strike(r, .2, 1500, 9, .035, .2e-3, .7, grit=.35), 0, .55); put(x, thud(r, .15, 170, .1, .05, 800), 0, .5)
        tone = sum(a * np.sin(TAU * f * q * t + q) * np.exp(-t / d) for q, a, d in ((1, 1, .55), (2, .32, .34), (3, .11, .2), (4.02, .05, .1)))
        put(x, tone * np.minimum(1, t / .006), .012, .42)
        return fade(room(x, r, .7, .13), 0, .35)
    return make


for i in range(4):
    b.cue(f"launch.go.{i + 1}", 1, -9, kbps=80, note="a station says go: lamp key and a tone, one step higher each time")(answer(i))


@b.cue("launch.nogo", 1, -6, kbps=80, note="a station says no: the key falls back, a low double knock, nothing rings")
def _(r, v):
    x = np.zeros(n_(.9))
    for at, g in ((0, 1), (.17, .8)):
        put(x, thud(r, .3, 98, .2, .12, 420), at, g); put(x, strike(r, .2, 620, 9, .05, .9e-3, 1.1, grit=.2), at, .4)
    return fade(room(x, r, .4, .12), 0, .2)


@b.cue("launch.charge", 1, -8, kbps=96, loop=False, note="the held key: relays pull in one after the other while the board's hum climbs; cut short if let go")
def _(r, v):
    n = n_(2.6); t = np.arange(n) / SR; k = np.minimum(1, t / 1.7)
    f = 62 * 2 ** (1.55 * k ** 1.3)
    ph = TAU * np.cumsum(f) / SR
    hum = sum(a * np.sin(q * ph + q) for q, a in ((1, 1), (2, .6), (3, .42), (5, .2), (7, .1)))
    x = hum * (.10 + .55 * k ** 1.6)
    x += shape(n, r, band(300, 5200, 1, -2)) * .10 * k ** 2.2
    put(x, strike(r, .2, 1400, 9, .04, .25e-3, .7, grit=.4), 0, .75); put(x, thud(r, .15, 150, .1, .06, 800), 0, .7)
    for i in range(9):
        put(x, strike(r, .12, 1700 + 160 * i, 8, .03, .15e-3, .7, grit=.4), 1.7 * ((i + 1) / 10) ** .72, .16 + .045 * i)
    return fade(x, 0, .5)


@b.cue("launch.commit", 1, -3.5, kbps=112, note="the big contactor goes home and the room feels it")
def _(r, v):
    x = np.zeros(n_(2.2)); t = t_(2.0)
    put(x, thud(r, .9, 46, .7, .55, 240), 0, 1.0); put(x, strike(r, .7, 260, 18, .28, .9e-3, .9, grit=.4), 0, .8)
    put(x, strike(r, .3, 1250, 12, .06, .2e-3, .7, grit=.4), .024, .5); put(x, thud(r, .3, 92, .2, .12, 500), .07, .4)
    put(x, np.sin(TAU * 41 * t) * np.exp(-t / .5) * np.minimum(1, t / .01), 0, .4)
    return fade(room(x, r, 1.1, .2, 2400), 0, .5)


# ---- the pad waiting --------------------------------------------------------------------------------
@b.cue("launch.vent", 1, -8, lufs=-27, loop=True, kbps=96, note="cold oxygen leaving a tank: a hiss that breathes, a valve that chatters")
def _(r, v):
    n = n_(9)
    x = shape(n, r, band(1500, 9000, 1, -2)) * slow(n, r, .55, .25) ** 1.6 + .5 * shape(n, r, band(350, 1500, 1)) * slow(n, r, .9, .2)
    x += .10 * shape(n, r, lambda f: np.exp(-((f - 2350) / 60) ** 2) + .6 * np.exp(-((f - 3120) / 50) ** 2)) * slow(n, r, .4) ** 3
    for i in range(7):
        put_ring(x, strike(r, .1, 900 + 60 * i, 7, .03, .5e-3, 1.0), 3.1 + .062 * i, .6 * (1 - i / 9))
    return x


@b.cue("launch.water", 1, -6, lufs=-22, loop=True, kbps=112, note="deluge: tonnes of water on concrete and steel")
def _(r, v):
    n = n_(6)
    x = shape(n, r, band(420, 6500, 1, -2.5)) * slow(n, r, 9, .72) + .6 * shape(n, r, band(90, 420, 1)) * slow(n, r, 4, .5)
    return x + .16 * fronts(n, r, 900, .0011, 2.2)


# ---- the engine --------------------------------------------------------------------------------------
@b.cue("launch.ignite", 1, -3.2, kbps=128, note="one engine after the other catches, then the front arrives: a hard edge and a long floor under it")
def _(r, v):
    n = n_(5.2); t = np.arange(n) / SR; x = np.zeros(n)
    for i in range(5):                                             # the turbines and the first flames
        put(x, filt(shape(n_(.5), r, band(160, 2400, 1, -3)), band(80, 5000)) * np.exp(-t_(.5) / .09), .055 * i, .5 - .03 * i)
    hit = .30
    env = np.where(t < hit, 0, np.exp(-(t - hit) / 1.25)) * np.minimum(1, np.maximum(0, t - hit) / .012)
    x += env * (1.3 * shape(n, r, band(24, 130, 1.5)) + .55 * shape(n, r, band(130, 1800, 1, -4)) + .22 * fronts(n, r, 260, .004))
    f = 58 * np.exp(-np.maximum(0, t - hit) / .5) + 27
    x += 1.5 * np.sin(TAU * np.cumsum(f) / SR) * np.where(t < hit, 0, np.exp(-(t - hit) / .7)) * np.minimum(1, np.maximum(0, t - hit) / .006)
    return level(fade(soft(x * .55, 1.6), 0, 1.4))


@b.cue("launch.roar", 1, -3.5, lufs=-15, loop=True, kbps=128, note="the jet itself, broad and rough, never quite steady")
def _(r, v):
    n = n_(9)
    x = 1.0 * shape(n, r, band(38, 260, 1.2, -1)) * slow(n, r, 5, .62)
    x += .62 * shape(n, r, band(240, 2600, 1, -4)) * slow(n, r, 11, .5) + .16 * shape(n, r, band(2400, 9000, 1, -3)) * slow(n, r, 17, .35)
    x += .34 * fronts(n, r, 330, .0035)
    return soft(x * .50, 1.5)


@b.cue("launch.crackle", 1, -3.5, lufs=-19, loop=True, kbps=128, note="tearing cloth the size of the sky: steep fronts in bursts")
def _(r, v):
    n = n_(8)
    gust = slow(n, r, 3.2, .12) ** 1.7
    x = fronts(n, r, 120, .0030, 1.25) * gust + .45 * fronts(n, r, 520, .0014, 1.7) * slow(n, r, 6, .15)
    x = np.fft.irfft(np.fft.rfft(x) * band(70, 7500, 1)(np.maximum(np.fft.rfftfreq(n, 1 / SR), 1)), n)
    return soft(x * .32, 1.8)


@b.cue("launch.rumble", 1, -4, lufs=-21, loop=True, kbps=96, note="what comes through the ground and the shoes")
def _(r, v):
    n = n_(9)
    x = shape(n, r, band(24, 72, 2)) * slow(n, r, 2.6, .5) + .45 * shape(n, r, band(60, 170, 1.5, -3)) * slow(n, r, 5, .35)
    x += .10 * shape(n, r, band(170, 700, 1, -5))                  # so that small speakers have something of it
    for i in range(10):
        put_ring(x, strike(r, .12, 700 + 90 * i, 7, .03, .5e-3, 1.0), .5 + .83 * i, .20)   # things on shelves
    return soft(x * .5, 1.2)


@b.cue("launch.clamps", 1, -4, kbps=112, note="hold-downs let go: iron on iron, eight at once, heard across the flat")
def _(r, v):
    x = np.zeros(n_(1.8))
    for at, g in ((0, 1), (.012, .7), (.031, .8), (.05, .5)):
        put(x, strike(r, 1.1, 150 + 300 * at * 10, 16, .4, 1.4e-3, .8, grit=.4), at, g)
    put(x, thud(r, .6, 60, .5, .3, 260), 0, 1.2)
    return fade(room(x, r, 1.3, .3, 1700), 0, .4)


@b.cue("launch.pass", 1, -3.9, kbps=128, note="it goes over the head: brighter as it comes, a wall, then lower and away")
def _(r, v):
    n = n_(6.0); t = np.arange(n) / SR
    env = swell(n, [(0, .55), (.8, 1), (2.0, .8), (4.2, .3), (6, 0)])
    hi = swell(n, [(0, .5), (.8, 1), (1.6, .55), (3, .15), (6, 0)])
    x = env * (shape(n, r, band(32, 170, 1.5)) + .6 * shape(n, r, band(170, 1200, 1, -3))) + hi * (.5 * fronts(n, r, 240, .003, 1.35) + .3 * shape(n, r, band(1200, 7500, 1, -3)))
    return level(fade(soft(x * .5, 1.6), .0, 1.5) * np.minimum(1, t / .003 + .3))


@b.cue("launch.hull", 1, -6, lufs=-23, loop=True, kbps=96, note="aboard: no air, only the engine through tanks and struts")
def _(r, v):
    n = n_(8)
    x = shape(n, r, band(36, 150, 2)) * slow(n, r, 3, .7)
    x += .5 * shape(n, r, lambda f: sum(np.exp(-((f - c) / w) ** 2) for c, w in ((93, 3), (141, 4), (214, 6), (322, 8), (487, 9))) + 1e-9) * slow(n, r, 2, .4)
    x += .05 * shape(n, r, band(900, 2400, 1, -4)) * slow(n, r, 8, .2)
    return soft(x * .45, 1.1)


@b.cue("launch.second", 1, -9, lufs=-28, loop=True, kbps=96, note="one small engine through the frame: a steady low chord")
def _(r, v):
    n = n_(8)
    return shape(n, r, band(48, 120, 2)) * slow(n, r, 1.5, .8) + .55 * shape(n, r, lambda f: sum(np.exp(-((f - c) / w) ** 2) for c, w in ((110, 2), (165, 2.5), (247, 3.5), (331, 4))) + 1e-9) * slow(n, r, .8, .6)


# ---- space ------------------------------------------------------------------------------------------
@b.cue("launch.cutoff", 1, -5, kbps=112, note="the push is gone: valves shut, tanks ring once, then nothing at all")
def _(r, v):
    x = np.zeros(n_(2.6)); t = t_(2.4)
    put(x, thud(r, .5, 70, .4, .22, 220), 0, 1); put(x, strike(r, 1.2, 190, 14, .5, 1.6e-3, 1.0, grit=.15), .015, .5); put(x, strike(r, .5, 410, 10, .16, .9e-3, .9), .09, .3)
    put(x, sum(a * np.sin(TAU * f * t + p) * np.exp(-t / d) for f, a, d, p in ((93, .5, .7, 0), (141, .35, .55, 1), (214, .2, .4, 2))) * np.minimum(1, t / .004), 0, .5)
    return fade(x, 0, .9)


@b.cue("launch.stage", 1, -4, kbps=112, note="bolts cut, springs push: one crack through the frame and a long low ring")
def _(r, v):
    x = np.zeros(n_(2.4))
    put(x, strike(r, .5, 940, 18, .10, .12e-3, .5, grit=.7), 0, 1); put(x, thud(r, .7, 52, .6, .35, 260), .002, 1)
    put(x, strike(r, 1.8, 128, 14, .8, 2e-3, 1.0, spread=.08), .006, .7); put(x, scrape(r, .5, 200, 1800, 70, .2, .6), .08, .25)
    return fade(x, 0, .8)


@b.cue("launch.relight", 1, -6, kbps=112, note="one engine catches in the quiet")
def _(r, v):
    n = n_(1.8); t = np.arange(n) / SR
    x = shape(n, r, band(40, 260, 1.5)) * swell(n, [(0, .5), (.05, 1), (.5, .5), (1.8, 0)]) + .8 * np.sin(TAU * (44 * t + 2 * (1 - np.exp(-t / .1)))) * np.exp(-t / .35)
    put(x, strike(r, .4, 330, 10, .12, .8e-3, 1.0), 0, 1.2)
    return fade(x, 0, .6)


@b.cue("launch.fairing", 1, -5, kbps=112, note="the seam opens end to end like a zip, two shells swing off, and the close air of the nose is gone")
def _(r, v):
    x = np.zeros(n_(3.0))
    for i in range(16):
        put(x, strike(r, .2, 1100 + 55 * i, 10, .05, .15e-3, .6, grit=.5), .011 * i, .65 - .02 * i)
    put(x, thud(r, .6, 66, .5, .3, 300), .02, 1)
    put(x, strike(r, 2.4, 87, 18, 1.1, 2.4e-3, .9, spread=.12), .17, .75)
    n = n_(1.2); put(x, shape(n, r, band(300, 3000, 1, -3)) * np.exp(-t_(1.2) / .16), .05, .35)
    return fade(x, 0, 1.1)


@b.cue("launch.sun", 1, -7, kbps=128, note="not a real sound: light arriving, a wide chord that opens upward out of nothing")
def _(r, v):
    n = n_(7.5); t = np.arange(n) / SR; x = np.zeros(n)
    for i, (q, a) in enumerate(((1, .9), (1.5, .7), (2, .75), (3, .5), (4, .42), (5, .26), (6, .24), (8, .16), (9, .10), (12, .07))):
        env = np.clip((t - .10 * i) / (.55 + .1 * i), .10, 1) ** 1.6 * np.minimum(1, t / .02) * np.exp(-np.maximum(0, t - 1.6) / (2.6 - .14 * i))
        for de in (-.9, .7, 2.1):
            x += a / 3 * env * np.sin(TAU * (73.42 * q + de * q ** .5 * .22) * t + r.uniform(0, 6))
    x += .10 * shape(n, r, band(3000, 11000, 1, -2)) * swell(n, [(0, .02), (1.0, 1), (2.4, .35), (7.5, 0)])
    put(x, thud(r, .1, 73, .0, .05, 200), 0, .12)
    return fade(x, 0, 2.0)


@b.cue("launch.release", 1, -7, kbps=96, note="a latch, four springs, and she slides off her rails")
def _(r, v):
    x = np.zeros(n_(1.7))
    put(x, strike(r, .3, 1650, 12, .06, .15e-3, .7, grit=.4), 0, .9); put(x, thud(r, .25, 145, .2, .08, 600), 0, .7)
    n = n_(.75); t = np.linspace(0, 1, n)
    put(x, shape(n, r, band(600, 3600, 1.2, -2)) * np.minimum(1, t / .1) * (1 - t) ** 1.3, .05, .10)
    put(x, strike(r, .9, 520, 8, .5, .8e-3, 1.1, grit=.05), .74, .30)
    return fade(x, 0, .5)


@b.cue("launch.signal", 1, -11, kbps=80, note="the first words from orbit: noise, then a carrier finds its place, then four short bursts")
def _(r, v):
    n = n_(3.4); t = np.arange(n) / SR
    x = .22 * shape(n, r, band(400, 3000, 1.5, -2)) * swell(n, [(0, .5), (.08, 1), (.9, .8), (1.3, .16), (3.0, .10), (3.4, 0)])
    f = 1120 + 420 * np.exp(-t / .28)
    x += .30 * np.sin(TAU * np.cumsum(f) / SR) * swell(n, [(0, 0), (.25, .3), (1.1, 1), (2.9, .8), (3.4, 0)])
    for i in range(4):
        m = n_(.17); bits = np.repeat(r.integers(0, 2, 24), m // 24 + 1)[:m]
        tone = np.sin(TAU * np.cumsum(np.where(bits > 0, 1680, 1320)) / SR) * np.minimum(1, np.minimum(np.arange(m), np.arange(m)[::-1]) / 200)
        put(x, tone, 1.45 + .29 * i, .55)
    return fade(x, 0, .3)


if __name__ == "__main__":
    b.main(sys.argv[1:], "launch")
