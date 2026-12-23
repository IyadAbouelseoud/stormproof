"""Sounds of the flight. In space there is only what comes through the structure or over the radio, and nothing else.
uv run --no-project --with numpy python assets/audio/flight.py [cue prefix ...] [--sheet out.png]   (the sheet needs pillow)"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import build as b
from build import SR, TAU, band, fade, filt, n_, put, relay, scrape, shape, slow, static, strike, t_, thud, wheel

b.CUES.clear()
CARRIER = 1020.0                                              # the tone of a healthy link


def hull(x, r, lo=60, hi=2600):
    """Heard with an ear on the frame: no air, no room, the highs gone, a short ring of thin plate."""
    y = filt(x, band(lo, hi, 1.2, -1.5))
    ring = np.zeros(n_(.18)); t = t_(.18)
    for f, a in ((212, .5), (388, .4), (643, .25), (1130, .14)):
        ring += a * np.sin(TAU * f * t + r.uniform(0, 6)) * np.exp(-t / .035)
    return y + .22 * np.convolve(y, ring)[:len(y)] / 60


def radio(x):
    return np.tanh(filt(x, band(320, 2900, 3)) * 1.1)


@b.cue("flight.slew", 1, -10, kbps=80, note="reaction wheels speed up, hold and slow down: she turns the camera to the ground")
def _(r, v):
    sec = 3.4; t = t_(sec)
    s = np.clip(np.minimum(t / 1.1, (sec - t) / 1.5), 0, 1); s = s * s * (3 - 2 * s)
    f = 26 + 44 * s
    x = wheel(TAU * np.cumsum(f) / SR, r, .25 + .75 * s) * (.06 + s)
    y = wheel(TAU * np.cumsum(f * .83 + 3) / SR, r, .25 + .75 * s) * (.04 + s) * .5
    x = hull(x + y + .05 * shape(len(t), r, band(900, 3400, 1)) * s, r)
    put(x, hull(relay(r, 0, 1700), r), 0, .6)
    return fade(x, .02, .3)


@b.cue("flight.lock", 1, -10, kbps=80, note="the cover over the lens swings aside and meets its stop")
def _(r, v):
    x = np.zeros(n_(.6))
    put(x, scrape(r, .22, 500, 2600, 160, .1, .3), 0, .22)
    put(x, strike(r, .2, 760, 9, .05, .4e-3, .9), .21, .7)
    put(x, thud(r, .2, 170, .2, .06, 600), .21, .8)
    return fade(hull(x, r, 60, 4200), 0, .1)


@b.cue("flight.shutter", 2, -4, kbps=112, note="two spring blades across the lens and back, felt through the frame")
def _(r, v):
    x = np.zeros(n_(.42))
    for at, g, f in ((.0, 1, 1480), (.074, .86, 1290)):
        put(x, strike(r, .14, f + 60 * v, 12, .035, .12e-3, .5, grit=.6), at, g)
        put(x, thud(r, .14, 190, .3, .045, 900), at + .001, .9 * g)
        put(x, shape(n_(.03), r, band(1500, 7000, 1)) * np.exp(-np.arange(n_(.03)) / SR / .008), at + .012, .12 * g)
    return fade(hull(x, r, 70, 6500), 0, .08)


@b.cue("flight.readout", 1, -13, kbps=80, note="the strip is read out of the sensor line by line into memory: small steady relay-like ticks")
def _(r, v):
    x = np.zeros(n_(1.55))
    put(x, relay(r, 2, 2000), 0, .5)
    for i in range(46):
        at = .16 + i * .0275
        put(x, strike(r, .02, 2500 + 260 * (i % 4 == 0), 5, .012, .08e-3, .5, grit=.5), at + r.uniform(0, 8e-4), .32 + .18 * (i % 8 == 0))
    n = n_(1.35); e = np.minimum(1, np.minimum(np.arange(n), n - np.arange(n)) / n_(.06))
    put(x, np.sin(TAU * 236 * np.arange(n) / SR) * e * (.8 + .2 * slow(n, r, 9)), .14, .07)
    put(x, relay(r, 1, 2000), 1.44 - .02, .4)
    return fade(hull(x, r, 90, 5200), 0, .05)


@b.cue("flight.hold", 1, -8, kbps=80, note="kept on board: a drawer going home")
def _(r, v):
    x = np.zeros(n_(.5))
    put(x, scrape(r, .16, 300, 1800, 140, .1, .4), 0, .3); put(x, strike(r, .08, 820, 7, .03, .4e-3, .9), 0, .3)
    put(x, thud(r, .3, 118, .25, .1, 420), .15, 1)
    put(x, strike(r, .2, 540, 9, .06, .9e-3, 1.0), .151, .5)
    return fade(hull(x, r), 0, .1)


@b.cue("flight.downlink", 1, -10, kbps=80, note="the strip going down to the ground: carrier up, a burst of data, a clean end")
def _(r, v):
    x = np.zeros(n_(2.0)); t = t_(1.5)
    bits = np.repeat(r.integers(0, 2, 160), len(t) // 160 + 1)[:len(t)]
    f = 1180 + 520 * np.convolve(bits, np.ones(n_(.0015)) / n_(.0015), "same")
    env = np.minimum(1, t / .05) * np.minimum(1, (1.5 - t) / .04)
    put(x, np.sin(TAU * CARRIER * t_(.32)) * np.minimum(1, t_(.32) / .04), .06, .35)
    put(x, np.sin(TAU * np.cumsum(f) / SR) * env * (.8 + .2 * slow(len(t), r, 12)), .36, .34)
    put(x, .05 * static(n_(1.9), r), 0, 1)
    x = radio(x)
    put(x, relay(r, 0, 1800), 0, .35); put(x, relay(r, 1, 1700), 1.88 - .02, .35)
    return fade(x, 0, .05)


@b.cue("flight.breakup", 1, -10, kbps=80, note="the storm reaches the link: the carrier warbles, drops out, comes back thin, is eaten by noise")
def _(r, v):
    sec = 4.2; t = t_(sec); n = len(t)
    bad = np.clip(t / 2.6, 0, 1) ** 1.4
    drop = np.where(slow(n, r, 6) + .75 * (1 - bad) > .55, 1, .04)
    drop = np.convolve(drop, np.ones(n_(.006)) / n_(.006), "same")
    f = CARRIER * (1 + bad * .035 * (2 * slow(n, r, 7) - 1) + bad * .012 * np.sin(TAU * 11 * t))
    tone = np.sin(TAU * np.cumsum(f) / SR) * drop * (1 - .8 * bad)
    noise = static(n, r) * (.04 + .62 * bad) * (.6 + .4 * slow(n, r, 9))
    x = radio(tone * .5 + noise)
    return fade(x, .02, .9)


@b.cue("flight.storm", 1, -10, lufs=-30, loop=True, kbps=80, note="the link in the storm: noise that comes in waves, sweeps of falling whistles, almost no carrier")
def _(r, v):
    n = n_(12); x = static(n, r) * slow(n, r, .45, .35) * .6
    for i in range(9):                                         # whistlers: a real sound of a disturbed magnetic field on a radio
        k = n_(r.uniform(.7, 1.4)); u = np.linspace(0, 1, k)
        f = 2900 * (1 + 2.2 * u) ** -1.15 + 260
        b.put_ring(x, np.sin(TAU * np.cumsum(f) / SR) * np.sin(np.pi * u) ** .7, i * 1.31 + r.uniform(0, .7), r.uniform(.05, .13))
    x += b.tones(n, [CARRIER], [.05], r, .9)
    return np.tanh(x)


@b.cue("flight.crackle", 2, -9, kbps=80, note="a storm passing by: one wave of noise over the link")
def _(r, v):
    n = n_(2.4); u = np.linspace(0, 1, n)
    x = radio(static(n, r) * np.minimum(1, .22 + np.sin(np.pi * u ** .7) ** 1.5) * .8)
    return fade(x, .01, .4)


@b.cue("flight.safe", 1, -6, kbps=96, note="safe mode: relays drop one bank after another, the wheels run down, only a slow tick is left")
def _(r, v):
    sec = 3.4; t = t_(sec); s = np.clip(1 - t / 2.4, 0, 1) ** 1.6
    x = hull(wheel(TAU * np.cumsum(64 * s + 2) / SR, r, s) * s * .5, r)
    for at, g, base in ((.0, 1, 1900), (.23, .8, 2100), (.41, .7, 1750), (.86, .9, 1500)):
        put(x, hull(relay(r, 0, base), r, 60, 5200), at, g)
        put(x, thud(r, .2, 120, .2, .07, 380), at, .5 * g)
    for at in (2.3, 3.0):
        put(x, strike(r, .05, 2300, 5, .014, .1e-3, .5), at, .16)
    return fade(x, 0, .2)


@b.cue("flight.ride", 1, -7, kbps=96, note="keep working: a guarded switch thrown, the wheels take load")
def _(r, v):
    sec = 2.2; t = t_(sec); s = .72 + .28 * np.clip(t / 1.2, 0, 1)
    x = hull(wheel(TAU * np.cumsum(64 * s) / SR, r, s) * np.minimum(1, t / .3) * .32, r)
    put(x, strike(r, .2, 980, 10, .05, .3e-3, .8, grit=.4), 0, .8); put(x, thud(r, .2, 150, .3, .07, 600), .001, 1)
    return fade(x, 0, .7)


@b.cue("flight.reset", 1, -5, kbps=96, note="the computer falls over: everything drops out, a silence, one relay, then it counts itself back up")
def _(r, v):
    x = np.zeros(n_(3.3)); n = n_(.3)
    put(x, hull(wheel(TAU * 64 * np.arange(n) / SR, r, 1) * .4, r), 0, 1)
    put(x, relay(r, 0, 1500), .3 - .01, 1); put(x, thud(r, .3, 96, .4, .12, 320), .3, 1)
    put(x, relay(r, 1, 1800), 1.45, .7)
    for i, at in enumerate((1.75, 1.95, 2.12, 2.26, 2.38, 2.48)):
        put(x, strike(r, .04, 1700 + 160 * i, 6, .016, .1e-3, .5, grit=.4), at, .3 + .05 * i)
    m = n_(.75); u = np.linspace(0, 1, m)
    put(x, hull(wheel(TAU * np.cumsum(20 + 44 * u) / SR, r, .3 + .7 * u) * u * .4 * np.minimum(1, (1 - u) / .2), r), 2.5, 1)
    return fade(x, 0, .1)


@b.cue("flight.print", 2, -9, kbps=80, note="a print laid on the desk in the control room")
def _(r, v):
    x = np.zeros(n_(.55))
    put(x, shape(n_(.2), r, band(700, 6000, 1, -2)) * np.maximum(.35 * (np.linspace(1, 0, n_(.2))), np.sin(np.pi * np.linspace(0, 1, n_(.2))) ** 2), 0, .16)
    put(x, thud(r, .15, 150 + 20 * v, .2, .05, 900), .2, .8)
    put(x, shape(n_(.09), r, band(1200, 7000, 1)) * np.exp(-np.arange(n_(.09)) / SR / .014), .2, .16)
    return fade(x, 0, .1)


@b.cue("flight.fall", 1, -4, kbps=112, note="the last 21 seconds: thin air on the panels, a shudder that grows, two wings going, the carrier fading and cut in mid tone, then nothing")
def _(r, v):
    sec = 21.0; t = t_(sec); n = len(t); u = t / sec
    rise = np.clip((u - .06) / .66, 0, 1) ** 2.2
    end = np.clip((.965 - u) / .10, 0, 1)
    flow = shape(n, r, band(34, 420, 1, -4)) * (.55 + .45 * slow(n, r, 3.2)) + .5 * shape(n, r, band(300, 2600, 1, -5)) * slow(n, r, 6)
    rate = 5 + 13 * rise; shake = np.sin(TAU * np.cumsum(rate) / SR)
    x = flow * rise * (1 + .55 * shake * rise) * .5
    x += np.sin(TAU * np.cumsum(41 + 9 * rise + 1.5 * shake) / SR) * rise * .5
    x += filt(scrape(r, sec, 180, 900, 26, .1, .1), band(120, 900, 1)) * rise * .5
    for at, g in ((.34, .16), (.42, .2), (.48, .26), (.53, .3), (.565, .34)):   # joints giving, before they go
        put(x, hull(strike(r, .5, r.uniform(230, 420), 12, .2, 1.1e-3, 1, grit=.3), r), at * sec, g)
    for at in (.605, .68):                                    # one wing, then the other
        put(x, thud(r, .7, 62, .6, .3, 260), at * sec, 1.3)
        put(x, strike(r, .8, 260, 14, .3, .5e-3, .8, grit=.6), at * sec, .75)
        put(x, scrape(r, .4, 300, 2400, 150, .05, .6), at * sec + .02, .5)
    x = filt(x, band(28, 2400, 1)) * end
    link = np.clip((.80 - u) / .001, 0, 1)                    # cut, not faded
    bad = np.clip((u - .3) / .5, 0, 1)
    warble = np.where(slow(n, r, 7) + .8 * (1 - bad) > .5, 1, .1)
    warble = np.convolve(warble, np.ones(n_(.005)) / n_(.005), "same")
    tone = np.sin(TAU * np.cumsum(CARRIER * (1 - .02 * bad + .006 * bad * shake)) / SR) * warble * (1 - .45 * bad)
    x = np.tanh(x * 1.2) + link * radio(tone * .3 + static(n, r) * (.03 + .24 * bad)) * .45 * np.minimum(1, .35 + t / 1.2)
    return fade(x, .004, .5)


if __name__ == "__main__":
    b.main(sys.argv[1:], "flight")
