"""What was missing between the big sounds: weather on the roof, things that happen in far corners, the hull in the Sun, what
a hand touches, and the notes the music is played with. No recordings.
uv run --no-project --with numpy python assets/audio/life.py [cue prefix ...] [--sheet out.png]   (the sheet needs pillow)

The music is not a track. The game plays single notes on three instruments made here (web/src/game/audio/score.ts writes the
part as it goes), so it follows the story and never comes round."""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import build as b
from build import SR, TAU, band, fade, filt, n_, put, put_ring, relay, room, scrape, shape, slow, stereo, strike, t_, thud
from flight import hull
from story import felt, hall, hz

b.CUES.clear()


# ---- rooms ----------------------------------------------------------------------------------------
@b.cue("room.rain", 1, -9, lufs=-33, loop=True, kbps=80, note="rain on a sheet-metal roof fourteen metres up, thicker and thinner")
def _(r, v):
    n = n_(21)
    def side(q):
        x = shape(n, q, band(260, 5200, 1, -3)) * slow(n, q, .3, .5) * .5 + .5 * shape(n, q, band(70, 300, 1, -2)) * slow(n, q, .5, .5)
        for _ in range(420):                                   # the drops one can tell apart
            f = q.uniform(500, 2600); k = n_(.03); t = np.arange(k) / SR
            put_ring(x, np.sin(TAU * f * t) * np.exp(-t / .005) * np.minimum(1, t / .0004), q.uniform(0, 20.9), min(1.0, q.pareto(2.2) * .35 + .12))
        return filt(x, lambda f: 1 / (1 + (f / 3800) ** 2))
    x = stereo(side, r, .75)
    return hall(x, r, 1.6, .35, 2600)


@b.cue("room.gust", 1, -9, lufs=-35, loop=True, kbps=64, note="wind leaning on the big door and finding the gap under it")
def _(r, v):
    n = n_(27)
    def side(q):
        g = slow(n, q, .16) ** 1.6
        x = shape(n, q, band(38, 330, 1, -4)) * (.25 + g)
        for c, w in ((262, 20), (415, 26), (640, 40)):         # the gap sings a little when it blows hard
            x += .28 * shape(n, q, lambda f, c=c, w=w: np.exp(-((f - c) / w) ** 2) + 1e-9) * g ** 2.4 * slow(n, q, .8, .3)
        return x
    return stereo(side, r, .5)


def far(x, r, t60=2.0, bright=1900, tail=1.8):
    return fade(room(x, r, t60, .95, bright, tail, far=True), .002, .5)


@b.cue("room.crane", 2, -15, kbps=64, note="the hall crane moved a few metres, somewhere behind: contactor, two-speed motor, brake")
def _(r, v):
    sec = (5.2, 3.8)[v]; n = n_(sec); t = np.arange(n) / SR
    s = np.clip(np.minimum(t / .5, (sec - .4 - t) / .25), 0, 1) * (1 + .6 * np.clip((t - 1.2) / .4, 0, 1))
    ph = TAU * np.cumsum(47 * s) / SR
    x = (np.sin(ph) + .6 * np.sin(2 * ph + 1) + .35 * np.sin(5 * ph) + .2 * np.sin(11 * ph)) * np.minimum(1, s) * .22
    x += .10 * shape(n, r, band(180, 1300, 1, -3)) * np.minimum(1, s) * slow(n, r, 6, .5)
    put(x, thud(r, .3, 92, .3, .12, 700), 0, .8); put(x, strike(r, .2, 700, 10, .05, .4e-3, .8), .01, .3)
    put(x, thud(r, .4, 74, .3, .16, 500), sec - .5, 1); put(x, strike(r, .5, 330, 12, .2, 1e-3, .9), sec - .49, .4)
    for k in range(9): put(x, strike(r, .1, r.uniform(1100, 1900), 6, .04, .3e-3, 1), .8 + k * (sec - 1.6) / 9 + r.uniform(0, .12), .10)
    return far(x, r)


@b.cue("room.door", 2, -14, kbps=64, note="a steel door at the far end falls shut")
def _(r, v):
    x = np.zeros(n_(.9))
    put(x, scrape(r, .3, 300, 1500, 60, .3, .3), 0, .08); put(x, thud(r, .5, 66 + 9 * v, .3, .2, 420), .3, 1)
    put(x, strike(r, .5, 240 + 40 * v, 16, .22, 1e-3, .8), .3, .4); put(x, strike(r, .2, 900, 9, .05, .3e-3, .8), .36, .25)
    return far(x, r, 2.4, 1500, 2.2)


@b.cue("room.pipe", 2, -17, kbps=64, note="a pipe that takes up the cold")
def _(r, v):
    x = np.zeros(n_(1.1))
    for k in range(3 + v): put(x, strike(r, .4, 410 + 36 * v + 9 * k, 7, .16, .8e-3, 1.1, spread=.02, grit=.1), .05 + .16 * k ** 1.25, .8 * .72 ** k)
    return far(x, r, 1.8, 2200, 1.5)


@b.cue("room.tape", 3, -15, kbps=64, note="a tape drive looks something up: vacuum, a reel starts, runs, stops, goes back")
def _(r, v):
    sec = (2.3, 1.7, 2.9)[v]; n = n_(sec); t = np.arange(n) / SR
    s = np.zeros(n)
    at = .12
    while at < sec - .5:                                       # short hurried runs
        d = r.uniform(.12, .5); s += np.clip((t - at) / .035, 0, 1) * np.clip((at + d - t) / .05, 0, 1); at += d + r.uniform(.06, .22)
    s = np.minimum(1, s)
    x = .20 * shape(n, r, band(700, 3400, 1.2, -2)) * s + .10 * np.sin(TAU * np.cumsum(310 * s + 40) / SR) * s + .07 * np.sin(TAU * np.cumsum(930 * s) / SR) * s
    x += .03 * shape(n, r, band(250, 1600, 1)) * np.clip(t / .15, 0, 1) * np.clip((sec - .1 - t) / .3, 0, 1)
    edge = np.nonzero(np.diff((s > .5).astype(int)))[0]
    for e in edge: put(x, relay(r, 0, 1500 + 90 * (e % 5)), e / SR, .28)
    return fade(room(x, r, .45, .22, 3200), .004, .15)


@b.cue("room.kettle", 1, -14, kbps=64, note="the night shift's kettle: a murmur, a roll, a click, and it settles")
def _(r, v):
    sec = 19; n = n_(sec); t = np.arange(n) / SR
    k = np.clip(t / 12.5, 0, 1); off = 13.2
    going = np.where(t < off, 1, np.exp(-np.maximum(0, t - off) / 1.1))
    x = shape(n, r, band(140, 900, 1, -3)) * slow(n, r, 7, .4) * k ** 1.8 * going * .5 + .16 * shape(n, r, band(900, 3600, 1, -3)) * k ** 4 * going * slow(n, r, 12, .4)
    for at in np.sort(off * r.uniform(0, 1, 260) ** .55):      # bubbles, more of them and larger
        f = r.uniform(300, 900) * (1.4 - .6 * at / off); m = n_(.035); u = np.arange(m) / SR
        put(x, np.sin(TAU * f * (1 + 6 * u) * u) * np.exp(-u / .008) * np.minimum(1, u / .001), at, r.uniform(.1, .5) * (at / off) ** 1.3)
    put(x, strike(r, .12, 1500, 9, .03, .25e-3, .7, grit=.4), 0, .5); put(x, strike(r, .12, 1250, 9, .035, .25e-3, .7, grit=.4), off, .6)
    return fade(room(x, r, .5, .18, 3000), .001, 2.0)


# ---- the hull -------------------------------------------------------------------------------------
@b.cue("orbit.tick", 5, -11, kbps=64, note="metal taking up heat or giving it back: one joint slips a hair")
def _(r, v):
    x = np.zeros(n_(.6)); f = (520, 840, 1180, 390, 1530)[v]
    put(x, strike(r, .5, f, 9, .12 + .05 * (v % 3), .25e-3, .9, grit=.35), 0, 1)
    if v in (1, 3): put(x, strike(r, .3, f * 1.31, 7, .07, .3e-3, 1), .045 + .02 * v, .4)
    return fade(hull(x, r, 90, 4200), 0, .15)


@b.cue("orbit.relay", 3, -14, kbps=64, note="the power board moves a load from the wings to the battery")
def _(r, v):
    x = np.zeros(n_(.35)); put(x, relay(r, 0, 1500 + 260 * v), 0, 1); put(x, thud(r, .15, 160, .2, .05, 500), 0, .4)
    if v: put(x, relay(r, 1, 1700), .09 + .03 * v, .5)
    return fade(hull(x, r, 90, 3600), 0, .1)


@b.cue("orbit.hit", 5, -10, kbps=64, note="one particle through the counter: a dry crack, no body")
def _(r, v):
    n = n_(.055); t = np.arange(n) / SR
    x = shape(n, r, band(900, 7000, 1)) * np.exp(-t / .0011) + .5 * np.sin(TAU * (1900 + 340 * v) * t) * np.exp(-t / .004)
    return fade(filt(x * np.minimum(1, t / .00006), band(420, 4200, 2)), 0, .02)


# ---- things under the hand --------------------------------------------------------------------------
@b.cue("touch.metal", 3, -11, note="a fingernail and a ring on machined aluminium")
def _(r, v):
    x = np.zeros(n_(.4)); put(x, strike(r, .35, (680, 830, 1010)[v], 11, .13, .4e-3, .9, grit=.25), 0, .9); put(x, thud(r, .1, 230, .1, .03, 900), 0, .4)
    return room(x, r, .2, .10)


@b.cue("touch.plastic", 3, -12, note="a housing tapped: short, dry, a little hollow")
def _(r, v):
    x = np.zeros(n_(.22)); put(x, strike(r, .15, (510, 610, 455)[v], 6, .022, .8e-3, 1.3, spread=.12, grit=.2), 0, .8); put(x, thud(r, .12, 260 + 30 * v, .1, .03, 1100), 0, .6)
    return room(x, r, .16, .08)


@b.cue("touch.paper", 3, -14, note="a sheet moved under a fingertip")
def _(r, v):
    n = n_(.34); u = np.linspace(0, 1, n); x = shape(n, r, band(900, 7500, 1, -3)) * (.25 + slow(n, r, 34) ** 2) * np.sin(np.pi * u ** (.45 + .1 * v)) ** 1.3
    put(x, scrape(r, .22, 1800, 8000, 130, .1, .6), 0, .35)
    return fade(x * np.minimum(1, u / .01 + .12), 0, .08)


@b.cue("touch.glass", 2, -13, note="a knuckle on the window or the lens cover")
def _(r, v):
    x = np.zeros(n_(.5)); t = t_(.45); f = (1320, 1610)[v]
    put(x, sum(a * np.sin(TAU * f * q * t + q) * np.exp(-t / d) for q, a, d in ((1, 1, .035), (2.32, .5, .022), (4.25, .3, .014), (6.6, .15, .009))) * np.minimum(1, t / .0004), 0, .8)
    put(x, thud(r, .1, 310, .1, .03, 1200), 0, .5)
    return room(x, r, .2, .10)


@b.cue("touch.switch", 3, -9, note="a toggle thrown over: spring, then stop")
def _(r, v):
    x = np.zeros(n_(.25)); put(x, strike(r, .08, 1900 + 150 * v, 9, .018, .15e-3, .6, grit=.5), 0, .35)
    put(x, strike(r, .14, 1120 + 90 * v, 12, .035, .22e-3, .6, grit=.5), .021 + .003 * v, 1); put(x, thud(r, .1, 250, .2, .03, 1000), .021 + .003 * v, .6)
    return room(x, r, .18, .08)


@b.cue("touch.valve", 2, -11, note="a quarter turn of a stiff wheel, and what flows behind it changes")
def _(r, v):
    x = np.zeros(n_(1.0)); put(x, scrape(r, .34, 380, 2600, 95, .1, .3), 0, .5); put(x, strike(r, .3, 470 + 60 * v, 9, .09, .8e-3, 1), .33, .6)
    n = n_(.7); u = np.linspace(0, 1, n); put(x, shape(n, r, band(900, 5200, 1, -2)) * np.sin(np.pi * u ** .5) ** 1.5, .2, .09)
    return room(fade(x, 0, .3), r, .25, .10)


@b.cue("photo.shutter", 2, -4, kbps=96, note="a camera in the hand: mirror up, curtains across and back, mirror down, the winder")
def _(r, v):
    x = np.zeros(n_(.62))
    put(x, strike(r, .12, 820 + 40 * v, 12, .035, .25e-3, .7, grit=.5), 0, .7); put(x, thud(r, .12, 178, .3, .05, 900), 0, .9)
    put(x, strike(r, .06, 2350, 9, .014, .08e-3, .45, grit=.8), .038, .55)
    n = n_(.03); put(x, shape(n, r, band(1800, 9000, 1)) * np.exp(-np.arange(n) / SR / .007), .04, .13)
    put(x, strike(r, .06, 2050, 9, .016, .08e-3, .45, grit=.8), .071, .6)
    put(x, strike(r, .14, 690 + 30 * v, 12, .045, .3e-3, .7, grit=.5), .104, .8); put(x, thud(r, .12, 150, .3, .05, 800), .104, .8)
    for i in range(9): put(x, strike(r, .02, 1500 + 60 * (i % 3), 5, .008, .15e-3, .6, grit=.5), .20 + .017 * i, .13)
    m = n_(.17); u = np.linspace(0, 1, m); put(x, (np.sin(TAU * np.cumsum(190 + 120 * u) / SR) + .4 * shape(m, r, band(500, 2600, 1, -2))) * np.sin(np.pi * u) ** .5, .195, .07)
    return fade(x, 0, .12)


@b.cue("photo.print", 1, -9, kbps=80, note="a print pushed out by two rollers, and let go")
def _(r, v):
    sec = 1.5; n = n_(1.15); u = np.linspace(0, 1, n); env = np.clip(u / .05, 0, 1) * np.clip((1 - u) / .06, 0, 1); x = np.zeros(n_(sec))
    put(x, (np.sin(TAU * np.cumsum(136 + 5 * slow(n, r, 6)) / SR) + .5 * np.sin(TAU * np.cumsum(408 + 9 * slow(n, r, 6)) / SR)) * env, 0, .10)
    put(x, shape(n, r, band(900, 6500, 1, -3)) * env * (.4 + .6 * slow(n, r, 22)), 0, .07); put(x, strike(r, .1, 1200, 8, .03, .25e-3, .8), 0, .35)
    put(x, shape(n_(.14), r, band(700, 6000, 1, -2)) * np.sin(np.pi * np.linspace(0, 1, n_(.14))) ** 2, 1.13, .18); put(x, thud(r, .1, 190, .1, .03, 1400), 1.24, .35)
    return fade(x, 0, .1)


@b.cue("touch.hover", 2, -30, kbps=48, note="almost nothing: the air between a hand and a thing")
def _(r, v):
    n = n_(.09); u = np.linspace(0, 1, n)
    return fade(shape(n, r, band(500, 2600, 1, -3)) * np.sin(np.pi * u ** .5) ** 2 * np.minimum(1, u / .02 + .1), 0, .03)


# ---- three instruments --------------------------------------------------------------------------------
FELT, BOW, GLASS = (43, 50, 57, 64, 71, 79), (36, 43, 50, 57, 64), (67, 74, 81, 88)


def key(m):
    def make(r, v):
        sec = 6.5 if m < 60 else 5.2
        x = felt(r, m, sec)[None].repeat(2, 0)
        # The mechanism: felt leaving, wood under it. It is what says somebody is there.
        put(x[0], thud(r, .10, 96, .1, .05, 420), 0, .05); put(x[1], shape(n_(.05), r, band(300, 1800, 1, -3)) * np.exp(-t_(.05) / .012), 0, .010)
        y = np.concatenate([x, np.zeros((2, n_(1.2)))], axis=1)
        return fade(hall(y, r, 2.6, .28, 2000), .002, 1.4)
    return make


def strings(m):
    def make(r, v):
        n = n_(8); t = np.arange(n) / SR; out = np.zeros((2, n)); f = hz(m)
        for i in range(7):
            d = round(f * 2 ** (r.uniform(-7, 7) / 1200) * 8) / 8          # whole cycles in eight seconds: it has no seam
            ph = TAU * d * t + r.uniform(.3, .9) * np.sin(TAU * r.integers(1, 4) / 8 * t + r.uniform(0, TAU)) + r.uniform(0, TAU)
            arm = .75 + .25 * np.sin(TAU * r.integers(1, 3) / 8 * t + r.uniform(0, TAU))
            pan = r.uniform(.15, .85)
            v_ = sum(np.sin(k * ph + r.uniform(0, TAU)) / k ** 1.3 / (1 + (k * d / 1000) ** 2) for k in range(1, 9))
            out += np.array([[np.sqrt(1 - pan)], [np.sqrt(pan)]]) * v_ * arm
        breath = shape(n, r, band(max(200, f * 2), 2400, 1, -5)) * .035
        return hall(out / 7 + breath, r, 3.5, .5, 1700)
    return make


def bell(m):
    def make(r, v):
        t = t_(6.0); f = hz(m)
        x = sum(a * np.sin(TAU * f * q * (1 + d) * t + r.uniform(0, TAU)) * np.exp(-t * k) for q, a, k in ((1, 1, .8), (2.004, .22, 1.7), (3.01, .05, 3)) for d in (-.0006, .0007))
        x = x * (np.minimum(1, t / .22) ** 1.5)                 # a wet finger, not a hammer
        return fade(hall(np.stack([x, np.roll(x, 90)]), r, 3.5, .45, 3400), .002, 1.8)
    return make


for m in FELT: b.cue(f"note.felt.{m}", 1, -7, kbps=64, note="a hammer in felt on one string, in a wooden room")(key(m))
for m in BOW: b.cue(f"note.bow.{m}", 1, -9, lufs=-22, loop=True, kbps=64, note="seven strings bowed very softly, without a beginning or an end")(strings(m))
for m in GLASS: b.cue(f"note.glass.{m}", 1, -10, kbps=48, note="a wet finger on a glass")(bell(m))


if __name__ == "__main__":
    b.main(sys.argv[1:], "life")
