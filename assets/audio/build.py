"""Every sound effect and bed in the game, made from noise, struck metal and motors. No recordings, no downloads.

    uv run --no-project --with numpy python assets/audio/build.py            # all
    uv run --no-project --with numpy python assets/audio/build.py part. ui.  # cues starting with these
    ... --sheet qa/play/shots/audio.png                                      # also draw spectrograms (needs pillow)

Deterministic: each file has its own seed, from its name. Needs ffmpeg on the path. Writes
web/public/audio/ and its manifest.json; the cue table is web/src/game/audio/cues/stage.ts.

How the sounds are built
- A strike is a set of resonant modes, spaced as in real bars and plates (not harmonic), each with its own
  decay. How long the two bodies stay in contact decides how bright it is: short and hard, long and dull.
- Things people handle make several small contacts, never one.
- Loops are filtered in the frequency domain at exactly the length of the loop, and every tone completes a
  whole number of cycles, so the end meets the beginning without a cross-fade.
"""
from __future__ import annotations

import json
import subprocess
import sys
import zlib
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "web" / "public" / "audio"
SRC_MUSIC = ROOT / "assets" / "incoming" / "audio"
SR = 48000
TAU = 2 * np.pi
CUES: dict[str, tuple] = {}


def cue(name, count=1, peak=-4.0, lufs=None, loop=False, kbps=96, note=""):
    def wrap(fn):
        CUES[name] = (fn, count, peak, lufs, loop, kbps, note)
        return fn
    return wrap


# ---- building blocks -----------------------------------------------------------------------------
def n_(sec):
    return int(round(sec * SR))


def t_(sec):
    return np.arange(n_(sec)) / SR


def put(buf, x, at=0.0, gain=1.0):
    """Mix x into buf at a time in seconds; anything past the end is cut."""
    i = n_(at)
    m = min(len(x), len(buf) - i)
    if m > 0:
        buf[i:i + m] += gain * x[:m]
    return buf


def put_ring(buf, x, at, gain=1.0):
    """The same on a loop: what runs past the end comes back at the start."""
    idx = (n_(at) + np.arange(len(x))) % len(buf)
    np.add.at(buf, idx, gain * x)
    return buf


def shape(n, r, curve):
    """Noise of n samples with an amplitude curve over frequency. Periodic in n, so it loops as it is."""
    f = np.fft.rfftfreq(n, 1 / SR)
    spec = (r.standard_normal(len(f)) + 1j * r.standard_normal(len(f))) * curve(np.maximum(f, 1.0))
    spec[0] = 0
    x = np.fft.irfft(spec, n)
    return x / (np.std(x) + 1e-12)


def band(lo, hi, order=2, tilt=0.0):
    """Band-pass curve with soft edges; tilt in dB per octave."""
    return lambda f: (1 / np.sqrt(1 + (lo / f) ** (2 * order)) / np.sqrt(1 + (f / hi) ** (2 * order))
                      * (f / np.sqrt(lo * hi)) ** (tilt / 6.02))


def filt(x, curve):
    pad = 4096
    y = np.concatenate([x, np.zeros(pad)])
    f = np.fft.rfftfreq(len(y), 1 / SR)
    return np.fft.irfft(np.fft.rfft(y) * curve(np.maximum(f, 1.0)), len(y))[:len(x)]


def slow(n, r, hz, floor=0.0):
    """A wandering control between floor and 1, slower than hz, periodic."""
    x = shape(n, r, lambda f: (f < hz) * 1.0 + 1e-9)
    x = (x - x.min()) / (x.max() - x.min())
    return floor + (1 - floor) * x


BAR = np.array([1, 2.756, 5.404, 8.933, 13.34, 18.64])


def strike(r, sec, base, modes=14, t60=0.12, contact=0.4e-3, tilt=0.7, spread=0.05, grit=0.25, damp=0.6):
    """One hard contact on a metal body. base Hz, contact in seconds, t60 of the lowest mode."""
    t = t_(sec)
    ratios = np.concatenate([BAR, np.sort(r.uniform(1.3, 16, max(0, modes - len(BAR))))])
    out = np.zeros(len(t))
    for q in ratios[:modes]:
        f = base * q * (1 + spread * r.standard_normal())
        if not 30 < f < 17000:
            continue
        u = 2 * f * contact
        push = abs(np.cos(np.pi * u / 2) / (1 - u * u)) if abs(1 - u * u) > 1e-3 else np.pi / 4
        a = push * q ** -tilt * r.uniform(0.5, 1.2)
        d = t60 * q ** -damp * r.uniform(0.8, 1.25)
        # Two nearly equal modes beat, which is what makes a plate sound like a plate.
        g = f * (1 + r.uniform(0.001, 0.006))
        out += a * np.exp(-6.91 * t / d) * (np.sin(TAU * f * t) + 0.5 * np.sin(TAU * g * t + r.uniform(0, 6)))
    hit = shape(len(t), r, band(1500, min(15000, 0.8 / contact * 3), 1)) * np.exp(-t / (contact * 4 + 6e-4))
    out = out / (np.max(np.abs(out)) + 1e-9) + grit * hit / (np.max(np.abs(hit)) + 1e-9)
    ramp = np.minimum(1, t / max(contact * 0.5, 6e-5))
    return out * ramp


def thud(r, sec, f0=130, drop=0.25, t60=0.09, soft=700):
    """Weight: the low body of something solid taking a load."""
    t = t_(sec)
    f = f0 * (1 + drop * np.exp(-t / 0.015))
    x = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-6.91 * t / t60)
    x += 0.5 * shape(len(t), r, band(60, soft, 1)) * np.exp(-6.91 * t / (t60 * 0.6)) * 0.5
    return x * np.minimum(1, t / 0.0008)


def scrape(r, sec, lo, hi, rough=90, attack=0.2, release=0.5):
    """Dry sliding: many tiny catches, not a hiss."""
    n = n_(sec)
    t = np.linspace(0, 1, n)
    catch = np.zeros(n)
    hits = r.integers(0, n, max(3, int(rough * sec)))
    catch[hits] = r.exponential(1, len(hits)).clip(0, 2.2)
    catch[n_(.002)] = 1.6                               # the first catch is the start of the sound
    k = np.exp(-np.arange(n_(0.02)) / (0.004 * SR))
    grain = np.convolve(catch, k)[:n]
    env = np.minimum(1, .35 + t / attack) * np.minimum(1, (1 - t) / release)
    return shape(n, r, band(lo, hi, 1.5)) * (0.12 + grain) * env / 2.5


def room(x, r, size=0.22, wet=0.12, bright=4500, sec=None, far=False):
    """A real place round the sound: a few early reflections, then a short dark tail. Direct sound first."""
    n = len(x) + (n_(sec) if sec else 0)
    ir = np.zeros(n_(size * 1.6))
    for _ in range(7):
        ir[n_(r.uniform(0.004, 0.035))] += r.choice([-1, 1]) * r.uniform(0.2, 0.7)
    k = np.arange(len(ir)) / SR
    tail = shape(len(ir), r, band(120, bright, 1)) * np.exp(-6.91 * k / size) * np.minimum(1, k / 0.012)
    ir = filt(ir, lambda f: 1 / np.sqrt(1 + (f / bright) ** 2)) + 0.10 * tail
    m = n + len(ir)
    w = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[:n]
    y = np.zeros(n)
    y[:len(x)] = x * (0.35 if far else 1)
    return y + wet * w * (np.std(x) / (np.std(w) + 1e-12)) * 3


def tones(n, freqs, amps, r=None, wobble=0.0):
    """Steady tones for a loop: each frequency is moved to the nearest one that fits the loop."""
    t = np.arange(n) / SR
    out = np.zeros(n)
    for f, a in zip(freqs, amps):
        k = max(1, round(f * n / SR))
        ph = r.uniform(0, 6.28) if r is not None else 0
        am = 1 + (wobble * (2 * slow(n, r, 1.5) - 1) if wobble and r is not None else 0)
        out += a * am * np.sin(TAU * k * t * SR / n + ph)
    return out


def fade(x, a=0.0, b=0.03):
    if a:
        k = n_(a); x[..., :k] *= np.linspace(0, 1, k)
    k = min(x.shape[-1], n_(b))
    x[..., -k:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, k))
    return x


def stereo(fn, r, width=0.6):
    """Left and right from the same recipe with different noise, sharing part of it."""
    m, a, b = fn(r), fn(r), fn(r)
    return np.stack([(1 - width) * m + width * a, (1 - width) * m + width * b])


# ---- the hall ------------------------------------------------------------------------------------
@cue("hall.vent", peak=-9, lufs=-34, loop=True, kbps=96, note="air through ducts, one slow fan, a compressor two rooms away")
def _(r, v):
    n = n_(24)
    air = lambda q: shape(n, q, band(45, 420, 0.8, -3)) * slow(n, q, 0.25, 0.75) + 0.16 * shape(n, q, band(500, 3200, 1, -4))
    x = stereo(air, r, 0.55)
    fan = tones(n, [24.3, 48.6, 97.2, 145.8, 291.6], [.10, .30, .12, .05, .015], r, 0.35)
    # The compressor runs for part of the loop, heard through a wall.
    t = np.arange(n) / SR
    on = np.clip((t - 6) / 1.2, 0, 1) * np.clip((17.5 - t) / 0.8, 0, 1)
    pump = tones(n, [29.2, 58.3, 87.5, 116.7, 175], [.22, .30, .16, .10, .04], r, 0.2)
    puff = shape(n, r, band(90, 520, 1.2)) * (0.5 + 0.5 * np.sin(TAU * round(9.7 * 24) / 24 * t)) ** 3
    comp = on * (pump + 0.16 * puff)
    x = x + fan * np.array([[1.0], [0.9]]) + comp * np.array([[0.75], [1.3]])
    for at, side in ((2.1, 0), (19.6, 1)):   # the ductwork settling
        tick = room(strike(r, 0.5, 640, 9, 0.16, 1.2e-3, 1.0) * 0.5, r, 0.9, 0.9, 1800, 1.4, far=True)
        for c in (0, 1):
            put_ring(x[c], tick, at, 0.20 if c == side else 0.09)
    return x


@cue("hall.night", peak=-12, lufs=-42, loop=True, kbps=64, note="the same hall with the plant off: roof sheets cooling, wind against the door")
def _(r, v):
    n = n_(28)
    x = stereo(lambda q: shape(n, q, band(35, 260, 0.8, -4)) * slow(n, q, 0.2, 0.55), r, 0.6)
    x += 0.10 * stereo(lambda q: shape(n, q, band(260, 900, 1.4, -3)) * slow(n, q, 0.15) ** 2, r, 0.8)
    x += 0.05 * tones(n, [50, 100, 150], [1, .7, .25], r)
    for at in (4.3, 5.0, 13.7, 21.2, 21.5):
        tick = room(strike(r, 0.4, r.uniform(700, 1500), 8, 0.09, 0.8e-3, 0.9), r, 1.1, 1.0, 2600, 1.6, far=True)
        g = r.uniform(0.12, 0.3)
        put_ring(x[0], tick, at, g * r.uniform(.4, 1)); put_ring(x[1], tick, at + 0.0006, g * r.uniform(.4, 1))
    return x


@cue("lamp.on", peak=-6, kbps=96, note="rocker switch, transformer hum that settles, glass and shade warming up")
def _(r, v):
    x = np.zeros(n_(2.8)); t = t_(2.8)
    put(x, strike(r, .10, 1450, 14, .030, .18e-3, .5, grit=.6), 0, .45)
    put(x, strike(r, .16, 820, 14, .055, .25e-3, .5, grit=.5) + .7 * thud(r, .16, 210, t60=.05), .042, 1)
    hum = sum(a * np.sin(TAU * f * t + p) for f, a, p in ((100, 1, 0), (200, .55, 1), (300, .35, 2), (400, .16, .5), (600, .1, 4), (900, .05, 3)))
    env = np.clip((t - .046) / .02, 0, 1) * (.065 * np.exp(-t / .22) + .026) * np.clip((2.8 - t) / 1.4, 0, 1)
    x += hum * env
    for at, f, g in ((.38, 3100, .05), (.61, 4200, .035), (1.02, 2700, .04), (1.55, 3600, .022), (2.05, 2950, .015)):
        put(x, strike(r, .25, f, 5, .11, .1e-3, .8, grit=.1), at, g)
    return room(x, r, .35, .10)


@cue("panels.on", peak=-4, kbps=96, note="contactor, then three banks of light panels with their ballasts")
def _(r, v):
    x = np.zeros(n_(3.0)); t = t_(3.0)
    for i, (at, g) in enumerate(((0, 1), (.31, .62), (.66, .5))):
        put(x, 0.9 * thud(r, .3, 92 + 9 * i, .4, .13) + .55 * strike(r, .3, 410 + 60 * i, 16, .10, .5e-3, .6), at, g)
        put(x, strike(r, .12, 980, 12, .04, .25e-3, .6, grit=.5), at + .011, .4 * g)
        buzz = sum(np.sin(TAU * 100 * k * t + k * k) / k ** .8 for k in range(1, 15))
        put(x, buzz[:n_(3.0 - at)] * np.clip(t / .03, 0, 1)[:n_(3.0 - at)] * (.040 * np.exp(-t / .3) + .007)[:n_(3.0 - at)], at + .02, g)
        for k in range(3):
            put(x, strike(r, .1, r.uniform(2600, 4200), 5, .05, .1e-3, grit=.1), at + .06 + r.uniform(0, .22), .06 * g)
    x *= np.clip((3.0 - t) / 1.3, 0, 1)
    return room(x, r, 1.1, .16, 3200)


# ---- the bench -----------------------------------------------------------------------------------
@cue("part.lift", 3, -8, note="out of its foam: a small drag, a corner letting go, a hand closing")
def _(r, v):
    x = np.zeros(n_(.55))
    put(x, strike(r, .2, 900 + 170 * v, 12, .06, .35e-3, .8, grit=.4), .002, .5)
    put(x, scrape(r, .17, 700, 5200, 160, .05, .6), .004, .30)
    put(x, strike(r, .3, 620 + 90 * v, 12, .13, .45e-3, .7), .125 + .02 * v, .55)
    put(x, scrape(r, .25, 250, 1900, 60, .3, .7), .15, .22)
    return room(x, r, .22, .10)


@cue("part.carry", 2, -12, note="sleeve, glove and a loose washer")
def _(r, v):
    x = np.zeros(n_(.75))
    put(x, scrape(r, .42, 350, 2800, 130, .06, .7), .0, .5)
    put(x, scrape(r, .34, 500, 4200, 90, .4, .5), .30 + .05 * v, .35)
    for k in range(3):
        put(x, strike(r, .12, r.uniform(1500, 2600), 7, .05, .3e-3, 1), .03 + .2 * k + r.uniform(0, .07), .10)
    return room(x, r, .2, .08)


@cue("part.near", 3, -12, note="two edges just touching")
def _(r, v):
    x = np.zeros(n_(.32))
    put(x, strike(r, .2, 1150 + 210 * v, 10, .07, .3e-3, .8, grit=.3), .001, .8)
    put(x, strike(r, .2, 1300 + 190 * v, 9, .05, .25e-3, .8, grit=.3), .037 + .013 * v, .45)
    return room(x, r, .2, .10)


@cue("part.seat", 4, -3.5, kbps=112, note="machined aluminium going home on its rails: guide contact, full load, settle")
def _(r, v):
    x = np.zeros(n_(.8))
    put(x, strike(r, .15, 1180 + 80 * v, 12, .05, .3e-3, .7, grit=.4), 0, .35)
    put(x, scrape(r, .045, 900, 6000, 300, .2, .4), .002, .22)
    at = .030 + .004 * v
    put(x, thud(r, .4, 118 + 7 * v, .35, .15, 600), at, 1.0)
    put(x, strike(r, .6, 385 + 24 * v, 20, .24, .55e-3, .75, grit=.35), at, .75)
    put(x, strike(r, .3, 1500 + 110 * v, 10, .10, .22e-3, .7, grit=.3), at + .003, .28)
    put(x, strike(r, .2, 760 + 60 * v, 9, .06, .5e-3, .9), at + .085 + .012 * v, .16)
    return room(x, r, .32, .14)


@cue("part.latch", 4, -4, kbps=112, note="over-centre latch: spring loads, hook drops")
def _(r, v):
    x = np.zeros(n_(.6))
    put(x, strike(r, .15, 1650 + 120 * v, 13, .045, .2e-3, .6, grit=.5), 0, .5)
    put(x, scrape(r, .07, 1400, 7000, 260, .3, .3), .008, .10)
    at = .088 + .009 * v
    put(x, strike(r, .4, 930 + 55 * v, 18, .10, .24e-3, .6, grit=.55), at, 1)
    put(x, thud(r, .2, 185 + 10 * v, .3, .07), at, .7)
    put(x, strike(r, .1, 2300, 7, .03, .15e-3, .7), at + .012, .25)
    return room(x, r, .28, .12)


@cue("torque.click", 4, -4, kbps=112, note="torque wrench letting go at its setting: one hard click in a steel tube, felt in the hand")
def _(r, v):
    x = np.zeros(n_(.42))
    put(x, strike(r, .35, 1240 + 45 * v, 16, .085, .13e-3, .45, spread=.03, grit=.7), 0, 1)
    put(x, thud(r, .15, 240, .2, .045), .0005, .55)
    put(x, strike(r, .2, 2050 + 70 * v, 9, .05, .12e-3, .5, grit=.4), .0065 + .0008 * v, .38)
    return room(x, r, .28, .11)


@cue("part.refuse", 2, -6, note="will not go: a dull knock against the guide and a short rub back")
def _(r, v):
    x = np.zeros(n_(.5))
    put(x, thud(r, .2, 150 + 14 * v, .15, .075, 420), 0, 1)
    put(x, strike(r, .2, 520 + 40 * v, 8, .045, 1.3e-3, 1.2, grit=.1), 0, .5)
    put(x, scrape(r, .16, 260, 1700, 120, .1, .6), .06, .30)
    put(x, thud(r, .15, 175, .1, .05, 420), .115 + .02 * v, .45)
    return room(x, r, .22, .10)


@cue("turntable.turn", 1, -9, lufs=-32, loop=True, kbps=80, note="ball bearing under load, turned by hand")
def _(r, v):
    n = n_(5); t = np.arange(n) / SR
    x = shape(n, r, band(55, 380, 1, -2)) * slow(n, r, 3, .5) + .22 * shape(n, r, band(900, 3600, 1.2)) * slow(n, r, 6, .2)
    x += .25 * tones(n, [62, 93, 171], [1, .6, .3], r, .4)
    for k in range(40):
        put_ring(x, strike(r, .08, r.uniform(900, 1700), 7, .03, .5e-3, 1), k / 8 + r.uniform(-.012, .012), .18 * r.uniform(.4, 1))
    return x


@cue("turntable.stop", 1, -6, note="slows, drops into its detent")
def _(r, v):
    x = np.zeros(n_(.7))
    put(x, strike(r, .3, 520, 14, .10, .6e-3, .8), .002, .5)
    put(x, thud(r, .3, 125, .3, .10), .002, .5)
    roll = shape(n_(.22), r, band(60, 500, 1)) * np.linspace(1, 0, n_(.22)) ** 1.5
    put(x, roll, .004, .10)
    put(x, strike(r, .35, 610, 14, .12, .45e-3, .7), .17, .9)
    put(x, thud(r, .3, 138, .3, .11), .17, .9)
    return room(x, r, .3, .12)


# ---- first power-on ------------------------------------------------------------------------------
def relay(r, v, base=2350):
    x = np.zeros(n_(.26))
    put(x, strike(r, .1, base + 160 * v, 11, .028, .09e-3, .4, grit=.7), 0, .9)
    for at, g in ((.0021, .5), (.0044, .28), (.0071, .14)):     # contacts bouncing
        put(x, strike(r, .06, base * 1.35, 7, .014, .08e-3, .4, grit=.5), at + r.uniform(0, 4e-4), g)
    put(x, thud(r, .1, 420 + 25 * v, .1, .03, 1200), .0006, .45)
    return x


@cue("power.relay", 3, -6, note="signal relay on a circuit board, contacts bouncing")
def _(r, v):
    return room(relay(r, v), r, .16, .08)


@cue("power.hum", 1, -14, lufs=-38, loop=True, kbps=64, note="converters and a small fan-less bus, close to the ear")
def _(r, v):
    n = n_(6)
    x = tones(n, [100, 200, 300, 400, 500, 700], [1, .55, .22, .2, .07, .05], r, .12)
    return x + .10 * tones(n, [3150, 3162, 6310], [1, .6, .2], r, .6) * .35 + .25 * shape(n, r, band(150, 2400, 1, -4))


@cue("wing.release", 2, -4, kbps=112, note="hot wire parts, the spring throws the panel free")
def _(r, v):
    x = np.zeros(n_(.7)); t = t_(.6)
    snap = shape(n_(.05), r, band(1800, 14000, 1)) * np.exp(-t_(.05) / .0016)
    put(x, snap, 0, .22)
    put(x, strike(r, .2, 1900 + 200 * v, 12, .04, .08e-3, .3, grit=.8), 0, .7)
    spring = np.zeros(len(t))
    for q in (1, 1.51, 2.12, 2.9, 3.77, 5.2, 7.3):
        f = (236 + 22 * v) * q * (1 + .03 * np.exp(-t / .05))
        spring += q ** -.9 * np.sin(TAU * np.cumsum(f) / SR + r.uniform(0, 6)) * np.exp(-t / (.085 / q ** .4))
    put(x, spring * np.minimum(1, t / .001), .004, .38)
    put(x, thud(r, .3, 140, .3, .09), .012, .6)
    return room(x, r, .32, .13)


@cue("wing.swing", 1, -12, note="hinge and spring, the panel moving through air")
def _(r, v):
    sec = 1.5; n = n_(sec); t = np.linspace(0, 1, n)
    env = np.minimum(1, t / .04) * (.35 + .65 * np.sin(np.pi * t ** 1.3)) * np.minimum(1, (1 - t) / .08)
    x = .35 * shape(n, r, band(140, 900, 1, -3)) * env
    put(x, strike(r, .2, 1150, 10, .06, .35e-3, .8), 0, .45)       # the hinge breaking away
    at = 0.05
    while at < sec - .1:                               # the coil spring ticking round, faster as it goes
        put(x, strike(r, .08, r.uniform(1300, 2100), 8, .03, .3e-3, .9), at, .16 * r.uniform(.5, 1))
        at += .085 - .045 * at / sec + r.uniform(-.008, .008)
    put(x, scrape(r, 1.2, 900, 3800, 70, .1, .3), .05, .10)
    return room(x, r, .3, .12)


@cue("wing.lock", 2, -3.5, kbps=112, note="hinge pin drops into its hole, the thin panel shivers")
def _(r, v):
    x = np.zeros(n_(1.0))
    put(x, strike(r, .4, 840 + 60 * v, 18, .12, .22e-3, .55, grit=.5), 0, .9)
    put(x, thud(r, .3, 128 + 8 * v, .35, .12), 0, .9)
    put(x, strike(r, .2, 1500, 10, .05, .2e-3, .6), .024, .4)
    t = t_(.9)
    shiver = sum(a * np.sin(TAU * f * (1 + .02 * v) * t) * np.exp(-t / d) for f, a, d in ((58, .5, .20), (97, .4, .16), (163, .3, .11), (247, .2, .08), (388, .12, .06)))
    put(x, fade(shiver * np.minimum(1, t / .003), 0, .3), .002, .32)
    for k in range(5):
        put(x, strike(r, .08, r.uniform(1800, 2900), 6, .03, .2e-3, .8), .06 + .045 * k + r.uniform(0, .01), .12 * .7 ** k)
    return room(x, r, .34, .13)


WHEEL_HZ = 92.0


def wheel(phase, r, speed):
    """Reaction wheel: imbalance, bearing and motor poles, all locked to one shaft."""
    x = np.zeros(len(phase))
    for k, a in ((1, .55), (2, .42), (3, .16), (4, .20), (6, .10), (8, .16), (12, .05), (16, .07), (24, .035), (3.57, .10), (5.43, .07)):
        x += a * speed ** (.6 + .08 * k) * np.sin(k * phase + k * 1.7)
    return x


@cue("wheel.spinup", 1, -7, kbps=96, note="reaction wheel from rest to speed; ends at the pitch of wheel.run")
def _(r, v):
    sec = 6.0; t = t_(sec); u = np.clip(t / 5.2, 0, 1)
    s = 1 - (1 - u) ** 2.2
    s = np.maximum(s, .02)
    x = wheel(TAU * np.cumsum(WHEEL_HZ * s) / SR, r, s)
    x += .20 * shape(len(t), r, band(700, 5200, 1)) * s ** 2 * .35
    x *= np.minimum(1, t / .25 + .25) * np.clip((sec - t) / .7, 0, 1)
    put(x, relay(r, 1), 0, .5)
    return room(x, r, .2, .06)


@cue("wheel.run", 1, -12, lufs=-32, loop=True, kbps=80, note="the wheel at speed")
def _(r, v):
    n = n_(5); t = np.arange(n) / SR
    k = round(WHEEL_HZ * 5) / 5
    f = [k * q for q in (1, 2, 3, 4, 6, 8, 12, 16, 24, 3.57, 5.43)]
    x = tones(n, f, [.55, .42, .16, .20, .10, .16, .05, .07, .035, .10, .07], r, .15)
    return x + .07 * shape(n, r, band(700, 5200, 1))


# ---- the door ------------------------------------------------------------------------------------
@cue("door.motor", 1, -6, lufs=-24, loop=True, kbps=96, note="geared motor, chain, and steel slats climbing their guides")
def _(r, v):
    sec = 8; n = n_(sec); t = np.arange(n) / SR
    x = tones(n, [49, 98, 147, 196, 294, 392, 588, 833, 1176], [.5, .6, .28, .30, .16, .14, .08, .07, .03], r, .3)
    x += .45 * shape(n, r, band(70, 700, 1, -2)) * slow(n, r, 4, .5) + .10 * shape(n, r, band(1200, 5000, 1)) * slow(n, r, 8, .2)
    for k in range(9 * sec):                            # chain on its sprocket
        put_ring(x, strike(r, .12, 760 * r.uniform(.94, 1.06), 10, .05, .4e-3, .8), k / 9 + r.uniform(-.004, .004), .30 * r.uniform(.6, 1))
    for k in range(3 * sec):                            # a slat leaves the opening
        at = k / 3 + r.uniform(-.03, .03)
        put_ring(x, strike(r, .4, r.uniform(210, 330), 16, .16, .8e-3, .6), at, .50 * r.uniform(.5, 1))
        put_ring(x, strike(r, .2, r.uniform(500, 900), 12, .08, .5e-3, .7), at + r.uniform(.01, .05), .25)
    return room_ring(x, r, .9, .22)


def room_ring(x, r, size, wet):
    """The hall round a loop: the tail wraps, so it still loops."""
    n = len(x); k = np.arange(n) / SR
    ir = shape(n, r, band(110, 3000, 1)) * np.exp(-6.91 * k / size)
    w = np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(ir), n)
    return x + wet * w * np.std(x) / np.std(w) * 2


@cue("door.stop", 1, -3.5, kbps=112, note="brake drops, the curtain of slats takes up its slack, the hall answers")
def _(r, v):
    x = np.zeros(n_(1.4))
    put(x, thud(r, .5, 74, .4, .28, 380), 0, 1)
    put(x, strike(r, .6, 245, 20, .28, .9e-3, .6), 0, .75)
    put(x, strike(r, .3, 690, 14, .10, .4e-3, .6), .006, .4)
    for k in range(9):
        put(x, strike(r, .3, r.uniform(230, 420), 12, .12, .8e-3, .7), .07 + .05 * k + r.uniform(-.015, .015), .34 * .72 ** k)
    return room(x, r, 1.6, .20, 2600, 1.4)


# ---- panels and controls -------------------------------------------------------------------------
@cue("ui.tick", 3, -10, kbps=80, note="microswitch")
def _(r, v):
    x = np.zeros(n_(.09))
    put(x, strike(r, .06, 2700 + 190 * v, 9, .016, .12e-3, .5, grit=.6), 0, .8)
    put(x, thud(r, .05, 520 + 30 * v, .1, .016, 1500), 0, .35)
    return room(x, r, .08, .05)


@cue("ui.confirm", 2, -7, kbps=80, note="panel toggle thrown over")
def _(r, v):
    x = np.zeros(n_(.26))
    put(x, strike(r, .08, 1900 + 150 * v, 10, .022, .18e-3, .5, grit=.5), 0, .45)
    put(x, strike(r, .15, 1180 + 90 * v, 13, .045, .2e-3, .5, grit=.5), .034 + .004 * v, .9)
    put(x, thud(r, .1, 255, .2, .045), .034 + .004 * v, .7)
    return room(x, r, .14, .08)


@cue("ui.warn", 2, -6, kbps=80, note="two heavy relay knocks and a short coil buzz")
def _(r, v):
    x = np.zeros(n_(.5)); t = t_(.16)
    buzz = sum(np.sin(TAU * 100 * k * t) / k for k in (1, 2, 3, 5, 7, 9)) * np.sin(np.pi * t / .16) ** .5
    for at in (0, .165 + .01 * v):
        put(x, thud(r, .15, 168 + 10 * v, .25, .07), at, 1)
        put(x, strike(r, .15, 720 + 60 * v, 12, .05, .45e-3, .7, grit=.3), at, .55)
        put(x, buzz, at + .004, .05)
    return room(x, r, .18, .09)


@cue("ui.page", 2, -12, kbps=80, note="stiff card lifted and laid down")
def _(r, v):
    x = np.zeros(n_(.36)); n = n_(.24); t = np.linspace(0, 1, n)
    flutter = .55 + .45 * np.sin(TAU * (9 * t + 14 * t * t) + v)
    put(x, shape(n, r, band(900, 6500, 1, -2)) * np.minimum(1, t / .02) * (1 - t) ** 1.2 * flutter, .001, .22)
    put(x, thud(r, .08, 310, .1, .03, 1800), .20 + .02 * v, .45)
    put(x, shape(n_(.04), r, band(500, 5000, 1)) * np.exp(-t_(.04) / .006), .20 + .02 * v, .16)
    return room(x, r, .14, .08)


@cue("ui.handover", 1, -7, kbps=80, note="a clipboard slid across a desk and let go")
def _(r, v):
    x = np.zeros(n_(.75))
    put(x, thud(r, .1, 260, .1, .04, 1200), .001, .4)
    put(x, scrape(r, .34, 400, 3200, 140, .06, .4), .003, .40)
    put(x, thud(r, .2, 175, .2, .08, 700), .37, .9)
    put(x, strike(r, .25, 1350, 11, .09, .25e-3, .7), .374, .38)
    put(x, strike(r, .2, 1520, 9, .06, .25e-3, .8), .43, .15)
    return room(x, r, .22, .10)


@cue("ui.vote", 3, -7, kbps=80, note="a large sprung button, down and up")
def _(r, v):
    x = np.zeros(n_(.32))
    put(x, thud(r, .12, 205 + 18 * v, .25, .05, 800), 0, .9)
    put(x, strike(r, .1, 1080 + 90 * v, 10, .03, .3e-3, .6, grit=.4), 0, .6)
    put(x, strike(r, .08, 1700 + 130 * v, 8, .02, .2e-3, .6, grit=.4), .098 + .008 * v, .30)
    return room(x, r, .15, .08)


# ---- the loop (radio) ----------------------------------------------------------------------------
def static(n, r):
    x = shape(n, r, band(380, 2700, 3)) * slow(n, r, 5, .55)
    for _ in range(int(9 * n / SR)):
        k = n_(.004)
        put_ring(x, r.standard_normal(k) * np.exp(-np.arange(k) / (SR * .0007)), r.uniform(0, n / SR), r.uniform(1, 3.5))
    return np.tanh(x * .8)


@cue("radio.static", 1, -12, lufs=-32, loop=True, kbps=64, note="an open channel with nobody on it")
def _(r, v):
    return static(n_(6), r)


@cue("radio.open", 2, -9, kbps=80, note="key pressed, squelch opens")
def _(r, v):
    x = np.zeros(n_(.28))
    put(x, relay(r, v, 1800), 0, .7)
    n = n_(.2); e = np.minimum(1, np.arange(n) / n_(.004)) * np.exp(-np.arange(n) / SR / (.05 + .012 * v))
    put(x, fade(static(n, r) * e, 0, .06), .014, .42)
    return fade(filt(x, band(180, 5200, 1)), 0, .04)


@cue("radio.close", 2, -9, kbps=80, note="squelch tail, key released")
def _(r, v):
    x = np.zeros(n_(.34)); n = n_(.13 + .02 * v)
    put(x, static(n, r) * np.minimum(1, np.arange(n) / 90) * np.minimum(1, np.arange(n)[::-1] / 160), 0, .42)
    put(x, relay(r, v, 1550), n / SR, .8)
    return fade(filt(x, band(180, 5200, 1)), 0, .04)


# ---- the pad -------------------------------------------------------------------------------------
@cue("pad.wind", 1, -8, lufs=-30, loop=True, kbps=96, note="onshore wind over flat concrete, a guy wire singing now and then")
def _(r, v):
    n = n_(26)
    gust = slow(n, r, .2) ** 1.4 * .85 + .15
    def side(q):
        g = np.clip(.7 * gust + .3 * slow(n, q, .6, .2), 0, 1)
        return (shape(n, q, band(50, 260, 1, -3)) * (.2 + .8 * g) + .55 * shape(n, q, band(240, 800, 1.3, -2)) * g ** 2
                + .16 * shape(n, q, band(900, 3400, 1.2, -3)) * g ** 3)
    x = stereo(side, r, .7)
    wire = shape(n, r, lambda f: np.exp(-((f - 412) / 7) ** 2) + .5 * np.exp(-((f - 655) / 10) ** 2) + 1e-9) * gust ** 6
    return x + .09 * wire * np.array([[.5], [1]])


@cue("pad.sea", 1, -8, lufs=-32, loop=True, kbps=96, note="surf half a kilometre off")
def _(r, v):
    sec = 27; n = n_(sec)
    x = stereo(lambda q: .30 * shape(n, q, band(45, 420, 1, -4)), r, .6)
    at, side = 0.6, 0
    while at < sec - 3:
        dur = r.uniform(7, 9.5); m = n_(dur); t = np.arange(m) / SR; rise = r.uniform(1.6, 2.6)
        env = np.where(t < rise, (t / rise) ** 2.2, np.exp(-(t - rise) / 1.9)) * np.clip((dur - t) / 2, 0, 1)
        late = np.where(t < rise, 0, 1 - np.exp(-(t - rise) / .5)) * np.exp(-np.maximum(0, t - rise) / 2.6) * np.clip((dur - t) / 2, 0, 1)
        g = r.uniform(.55, 1); pan = .5 + (.25 if side else -.25) + r.uniform(-.1, .1)
        for c, p in ((0, 1 - pan), (1, pan)):
            w = shape(m, r, band(70, 650, 1, -3)) * env + .30 * shape(m, r, band(600, 2600, 1, -3)) * late
            put_ring(x[c], w, at, g * p * 1.5)
        at += r.uniform(4.6, 6.4); side ^= 1
    return x


# ---- orbit ---------------------------------------------------------------------------------------
@cue("orbit.carrier", 1, -14, lufs=-38, loop=True, kbps=64, note="the satellite's carrier through a receiver: a thin tone that is never quite still")
def _(r, v):
    n = n_(10); t = np.arange(n) / SR
    drift = shape(n, r, lambda f: (f < .5) * 1.0 + 1e-9) * 2.2 + shape(n, r, band(2, 14, 1)) * .8
    phase = TAU * (round(1180 * 10) / 10 * t) + TAU * (np.cumsum(drift - drift.mean()) / SR)
    tone = np.sin(phase) * (.75 + .25 * slow(n, r, .7)) + .06 * np.sin(2 * phase)
    return .55 * tone + .34 * shape(n, r, band(500, 2300, 2)) * slow(n, r, 1.5, .5)


@cue("orbit.wheel", 1, -12, lufs=-36, loop=True, kbps=64, note="the wheel heard through the satellite's frame")
def _(r, v):
    n = n_(8)
    k = round(WHEEL_HZ * 8) / 8
    x = tones(n, [k * q for q in (.5, 1, 2, 3, 4, 3.57, 8)], [.12, 1, .5, .14, .12, .06, .03], r, .25)
    return x + .22 * shape(n, r, band(40, 420, 1, -4)) * slow(n, r, .6, .5)


@cue("lamp.switch", 1, -8, note="the rocker switch of lamp.on by itself")
def _(r, v):
    x = np.zeros(n_(.28))
    put(x, strike(r, .10, 1450, 14, .030, .18e-3, .5, grit=.6), 0, .45)
    put(x, strike(r, .16, 820, 14, .055, .25e-3, .5, grit=.5) + .7 * thud(r, .16, 210, t60=.05), .042, 1)
    return room(x, r, .3, .10)


def mains(t):
    return sum(a * np.sin(TAU * f * t + p) for f, a, p in ((100, 1, 0), (200, .55, 1), (300, .35, 2), (400, .16, .5), (600, .1, 4), (900, .05, 3)))


@cue("lamp.warm", 1, -14, note="filament ticks as the hum comes up; hands over to lamp.hum")
def _(r, v):
    x = np.zeros(n_(1.1)); t = t_(1.1)
    x += mains(t) * np.clip(.12 + t / .5, 0, 1) * np.clip((1.1 - t) / .35, 0, 1) * .16
    for at, f, g in ((.0, 3300, .35), (.17, 4200, .5), (.33, 2900, .4), (.62, 3700, .3)):
        put(x, strike(r, .25, f, 5, .11, .1e-3, .8, grit=.15), at, g)
    return room(x, r, .3, .10)


@cue("lamp.hum", 1, -18, lufs=-44, loop=True, kbps=64, note="the bench lamp's transformer")
def _(r, v):
    n = n_(5)
    return tones(n, [100, 200, 300, 400, 600, 900], [1, .55, .35, .16, .1, .05], r, .08) + .10 * shape(n, r, band(200, 2500, 1, -3))


@cue("part.set", 3, -9, note="back into its foam: a soft landing, a small creak")
def _(r, v):
    x = np.zeros(n_(.42))
    put(x, thud(r, .2, 135 + 12 * v, .15, .07, 380), 0, 1)
    put(x, strike(r, .2, 640 + 70 * v, 8, .045, 1.1e-3, 1.1, grit=.15), 0, .35)
    put(x, scrape(r, .2, 300, 2400, 110, .1, .7), .03, .28)
    return room(x, r, .2, .08)


@cue("part.slide", 2, -10, note="anodised rail in its guide")
def _(r, v):
    x = np.zeros(n_(.72)); n = n_(.6); t = np.linspace(0, 1, n)
    put(x, strike(r, .15, 1100 + 120 * v, 10, .05, .35e-3, .8), 0, .35)
    put(x, shape(n, r, band(700, 4200, 1.2, -2)) * (.5 + .5 * slow(n, r, 28)) * np.minimum(1, t / .08 + .1) * (1 - .45 * t) * np.minimum(1, (1 - t) / .1), 0, .11)
    put(x, scrape(r, .58, 1200, 6500, 210, .08, .3), 0, .22)
    body = shape(n, r, lambda f: sum(np.exp(-((f - c) / 16) ** 2) for c in (430, 1010, 1720)) + 1e-9)
    put(x, body * np.minimum(1, (1 - t) / .1) * np.minimum(1, t / .05), 0, .05)
    return room(x, r, .25, .10)


@cue("fixture.answer", 2, -10, note="the load arriving in the fixture and the bench under it")
def _(r, v):
    x = np.zeros(n_(.5))
    put(x, thud(r, .35, 84 + 7 * v, .25, .16, 300), 0, 1)
    put(x, strike(r, .35, 212 + 14 * v, 9, .15, 1.6e-3, 1.1, grit=.05), .001, .35)
    return room(x, r, .4, .14, 1500)


@cue("turn.detent", 3, -12, note="a bearing ball passing its notch")
def _(r, v):
    x = np.zeros(n_(.16))
    put(x, strike(r, .1, 1250 + 110 * v, 10, .035, .25e-3, .7, grit=.35), 0, .8)
    put(x, thud(r, .08, 230 + 12 * v, .1, .03, 900), 0, .45)
    return room(x, r, .18, .08)


@cue("cover.on", 2, -6, kbps=112, note="a thin side panel laid on its frame")
def _(r, v):
    x = np.zeros(n_(.75)); t = t_(.7)
    put(x, strike(r, .4, 330 + 25 * v, 20, .14, .7e-3, .6, spread=.1, grit=.3), 0, .8)
    put(x, thud(r, .25, 150, .2, .08, 500), 0, .5)
    put(x, strike(r, .4, 410 + 30 * v, 18, .12, .6e-3, .65, spread=.1), .048 + .01 * v, .55)
    sheet = sum(a * np.sin(TAU * f * t + p) * np.exp(-t / d) for f, a, d, p in ((71, .5, .13, 0), (118, .5, .12, 1), (187, .35, .09, 2), (266, .25, .07, 3)))
    put(x, fade(sheet * np.minimum(1, t / .002), 0, .25), 0, .3)
    return room(x, r, .3, .12)


# ---- finishing -----------------------------------------------------------------------------------
def db(x):
    return 20 * np.log10(max(1e-9, float(x)))


def loudness(path):
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"],
                       capture_output=True, text=True)
    tail = p.stderr[p.stderr.rfind("Summary:"):]
    get = lambda k: float(tail.split(k)[1].split()[0]) if k in tail else None
    return get("I:"), get("Peak:")


def weigh(x):
    """Loudness near enough to EBU R128 for beds: K-weighting, no gate."""
    f = np.fft.rfftfreq(x.shape[-1], 1 / SR); f[0] = 1
    k = (f / 60) ** 2 / (1 + (f / 60) ** 2) * (1 + .58 * (f / 1500) ** 2) / (1 + (f / 1500) ** 2) ** 1 * 1.0
    y = np.fft.irfft(np.fft.rfft(x, axis=-1) * np.where(f < 1500, (f / 60) ** 2 / (1 + (f / 60) ** 2), k + .55), x.shape[-1], axis=-1)
    return -0.691 + 10 * np.log10(np.sum(np.mean(y ** 2, axis=-1)) if y.ndim > 1 else np.mean(y ** 2))


def encode(x, dest, kbps):
    ch = 1 if x.ndim == 1 else 2
    pcm = (np.clip(x.T if ch == 2 else x, -1, 1) * 32767).round().astype("<i2").tobytes()
    dest.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", str(ch), "-i", "-",
                    "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", "-c:a", "libmp3lame", "-b:a", f"{kbps}k", str(dest)], input=pcm, check=True)


def faults(x, loop):
    """What a listener would call broken, found by arithmetic."""
    out = []
    y = x if x.ndim == 1 else x[0]
    p = np.max(np.abs(x))
    if db(p) > -3 + 1e-6:
        out.append(f"peak {db(p):.1f} dBFS")
    if loop:
        step = np.abs(np.diff(np.concatenate([y[-2400:], y[:2400]])))
        if step[2399] > 4 * np.percentile(step, 99) + 1e-5:
            out.append("click at the loop point")
        e = [np.std(y[-9600:]), np.std(y[:9600])]
        if abs(db(e[0]) - db(e[1])) > 9:
            out.append("level jump at the loop point")
    else:
        on = np.argmax(np.abs(y) > .1 * p) / SR
        if on > .010:
            out.append(f"starts late ({on * 1000:.0f} ms)")
        if abs(y[-1]) > .003 or np.max(np.abs(y[-48:])) > .01:
            out.append("cut off at the end")
    if abs(np.mean(y)) > .01:
        out.append("DC offset")
    if not np.all(np.isfinite(x)):
        out.append("not finite")
    return out


MUSIC = {
    # The owner's AI-generated deliveries. Trimmed, levelled and shortened here; the originals stay in assets/incoming/audio/.
    "hall": dict(src="music-hall.mp3", kbps=96, lufs=-20, loop=True),
    "launch": dict(src="music-launch.mp3", kbps=112, lufs=-20, loop=False),
}


def decode(path):
    raw = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(path), "-ar", str(SR), "-ac", "2", "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<f4").reshape(-1, 2).T.astype(np.float64)


def music(entries):
    for name, m in MUSIC.items():
        x = decode(SRC_MUSIC / m["src"])
        loud = np.sqrt(np.convolve(np.mean(x ** 2, axis=0), np.ones(4800) / 4800, "same"))
        live = np.nonzero(loud > 10 ** (-52 / 20))[0]
        x = x[:, max(0, live[0] - n_(.05)):live[-1] + n_(.3)]
        k = n_(.02); x[:, :k] *= np.linspace(0, 1, k)
        if m["loop"]:
            # The piece ends in its own fade. Lay that fade over the quiet opening, so it comes round with a breath in it.
            c = n_(4.0); w = np.linspace(0, np.pi / 2, c)
            head = x[:, :c] * np.sin(w) + x[:, -c:] * np.cos(w)
            x = np.concatenate([head, x[:, c:-c]], axis=1)
        else:
            k = n_(3.0); x[:, -k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
        dest = OUT / "music" / f"{name}.mp3"
        encode(x * .5, dest, m["kbps"])
        lufs, _pk = loudness(dest)
        x *= .5 * 10 ** ((m["lufs"] - lufs) / 20)
        over = 10 ** (-3.5 / 20)
        if np.max(np.abs(x)) > over:                   # only the odd peak: soft knee, no pumping
            knee = .7 * over
            a = np.abs(x); x = np.sign(x) * np.where(a > knee, knee + (over - knee) * np.tanh((a - knee) / (over - knee)), a)
        encode(x, dest, m["kbps"])
        lufs, pk = loudness(dest)
        entries[f"music/{name}.mp3"] = dict(cue=f"music.{name}", seconds=round(x.shape[1] / SR, 3), channels=2, loop=m["loop"], lufs=lufs, peakDb=pk,
                                            bytes=dest.stat().st_size, made=f"owner's AI-generated delivery assets/incoming/audio/{m['src']}: ends trimmed, "
                                            + ("closing fade laid over the opening so it loops" if m["loop"] else "three-second fade at the end") + ", levelled to about -20 LUFS")
        print(f"music/{name}.mp3 {x.shape[1] / SR:6.1f} s  {lufs} LUFS  peak {pk}  {dest.stat().st_size // 1024} KB")


def render(name, v):
    fn, count, peak, lufs, loop, _kbps, _note = CUES[name]
    stem = f"{name.replace('.', '-')}" + (f"-{v + 1}" if count > 1 else "")
    x = np.asarray(fn(np.random.default_rng(zlib.crc32(stem.encode())), v), dtype=np.float64)
    x = x - np.mean(x, axis=-1, keepdims=True) if loop else fade(x, 0, .05)
    g = 10 ** (peak / 20) / np.max(np.abs(x))
    if lufs is not None:
        g = min(g, 10 ** ((lufs - weigh(x)) / 20))
    return x * g


def main(args, lane=""):
    """A lane keeps its own script, assets/audio/<lane>.py: `import build as b`, clear b.CUES, add its own with @b.cue,
    and end with b.main(sys.argv[1:], "<lane>"). Its list goes to manifest-<lane>.json."""
    sheet = args[args.index("--sheet") + 1] if "--sheet" in args else None
    only = [a for a in args if not a.startswith("--") and a != sheet]
    OUT.mkdir(parents=True, exist_ok=True)
    mpath = OUT / (f"manifest-{lane}.json" if lane else "manifest.json")
    entries = {e["file"]: e for e in json.loads(mpath.read_text(encoding="utf-8"))["files"]} if mpath.exists() and only else {}
    shots, bad = [], 0
    for name, (fn, count, peak, lufs, loop, kbps, note) in CUES.items():
        if only and not any(name.startswith(o) for o in only):
            continue
        takes = [render(name, v) for v in range(count)]
        force = [np.max(np.sqrt(np.convolve(y ** 2, np.ones(1920) / 1920, 'same'))) if y.ndim == 1 else 1 for y in takes]
        for v in range(count):
            stem = f"{name.replace('.', '-')}" + (f"-{v + 1}" if count > 1 else "")
            x = takes[v] * (min(1, 1.1 * min(force) / force[v]) if count > 1 else 1)   # no variation louder than the rest
            f = faults(x, loop)
            dest = OUT / f"{stem}.mp3"
            encode(x, dest, kbps)
            li, pk = loudness(dest)
            if pk is not None and pk > -3:
                f.append(f"peak after encoding {pk}")
            bad += len(f)
            entries[dest.name] = dict(cue=name, seconds=round(x.shape[-1] / SR, 3), channels=1 if x.ndim == 1 else 2, loop=loop,
                                      lufs=li if li is not None and li > -69 else None, peakDb=pk, bytes=dest.stat().st_size, made=f"assets/audio/{lane or 'build'}.py: {note}")
            shots.append((stem, x if x.ndim == 1 else x[0], loop))
            if f:
                print(stem, "FAULT:", "; ".join(f))
    if not lane and (not only or "music" in only):
        music(entries)
    files = [dict(file=k, **{a: b for a, b in v.items() if a != "file"}) for k, v in sorted(entries.items())]
    mpath.write_text(json.dumps({"note": "Effects and beds are synthesised by assets/audio/build.py (no recordings). Music is the owner's "
                                 "AI-generated delivery, edited. 48 kHz.", "files": files}, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(len(files), "files,", sum(f["bytes"] for f in files) // 1024, "KB,", bad, "faults")
    if sheet:
        draw(shots, sheet)


def draw(shots, dest):
    from PIL import Image, ImageDraw
    w, h, cols = 300, 150, 6
    rows = -(-len(shots) // cols)
    im = Image.new("RGB", (w * cols, h * rows)); d = ImageDraw.Draw(im)
    for i, (name, x, loop) in enumerate(shots):
        win = 512 if len(x) < SR * 1.6 else 2048
        hop = max(1, (len(x) - win) // (w - 10))
        fr = np.stack([x[k * hop:k * hop + win] * np.hanning(win) for k in range(min(w - 10, max(1, (len(x) - win) // hop)))])
        s = 20 * np.log10(np.abs(np.fft.rfft(fr, axis=1)) / win * 4 + 1e-7)
        fq = np.geomspace(40, 20000, 100); b = np.clip((fq / (SR / win)).astype(int), 0, s.shape[1] - 1)
        g = np.clip((s[:, b].T[::-1] + 95) / 80, 0, 1)
        rgb = np.stack([g ** .8, g ** 1.8, .35 * np.sin(g * 3.1)], -1)
        x0, y0 = (i % cols) * w, (i // cols) * h
        im.paste(Image.fromarray((rgb * 255).astype("uint8")), (x0 + 5, y0 + 14))
        lv = np.array([np.max(np.abs(c)) for c in np.array_split(x, w - 10)])
        for k, a in enumerate(lv):
            d.line([(x0 + 5 + k, y0 + 146), (x0 + 5 + k, y0 + 146 - int(30 * a / (lv.max() + 1e-9)))], fill=(120, 200, 255))
        d.text((x0 + 6, y0 + 1), f"{name} {len(x) / SR:.2f}s{' loop' if loop else ''}", fill=(255, 255, 255))
    Path(dest).parent.mkdir(parents=True, exist_ok=True)
    im.save(dest)


if __name__ == "__main__":
    main(sys.argv[1:])
