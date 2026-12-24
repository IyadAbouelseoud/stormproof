"""Sounds of the planning table: a brass ring in the hand, the air it is pulled through, a slide with a detent for each month.
uv run --no-project --with numpy python assets/audio/plan.py [cue prefix ...] [--sheet out.png]   (the sheet needs pillow)"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import build as b
from build import TAU, SR, band, fade, filt, n_, put, scrape, shape, slow, strike, thud

b.CUES.clear()


@b.cue("plan.take", 1, -13, kbps=80, note="fingers close on a brass ring")
def _(r, v):
    x = np.zeros(n_(.5))
    put(x, strike(r, .4, 640, 9, .16, .9e-3, 1.0, grit=.1), 0, .5); put(x, thud(r, .12, 210, .1, .05, 900), 0, .5)
    return fade(x, 0, .12)


@b.cue("plan.leave", 1, -14, kbps=80, note="and let it go: it rings a little longer")
def _(r, v):
    x = np.zeros(n_(.9))
    put(x, strike(r, .85, 720, 8, .34, .5e-3, 1.1, grit=.05), 0, .6)
    return fade(x, 0, .3)


@b.cue("plan.stop", 1, -9, kbps=80, note="the end of what the rocket can reach: a felt-covered stop")
def _(r, v):
    x = np.zeros(n_(.4))
    put(x, thud(r, .3, 105, .3, .1, 420), 0, 1); put(x, strike(r, .25, 520, 8, .09, 1.3e-3, 1.1), .001, .25)
    return fade(x, 0, .1)


@b.cue("plan.click", 3, -15, kbps=64, note="one month on the slide: a small spring falls into its notch")
def _(r, v):
    x = np.zeros(n_(.09))
    put(x, strike(r, .05, 2100 + 130 * v, 6, .014, .1e-3, .6, grit=.4), 0, .5); put(x, strike(r, .06, 1250, 6, .02, .25e-3, .8), .007, .8)
    return fade(x, 0, .02)


@b.cue("plan.rocket", 1, -10, kbps=80, note="a desk model lifted off its stand and set down")
def _(r, v):
    x = np.zeros(n_(.75))
    put(x, scrape(r, .1, 500, 2600, 160, .05, .3), 0, .2)
    put(x, thud(r, .25, 165, .2, .08, 700), .3, 1); put(x, strike(r, .35, 830, 9, .12, .7e-3, 1.0, grit=.2), .301, .35)
    return fade(x, 0, .15)


def air(r, level):
    """Air against a fast body: thin and high when there is little of it, low and heavy where it is thick."""
    n = n_(6)
    lo, hi, lufs_like = ((900, 5200, .30), (260, 2600, .62), (70, 1500, 1.0))[level]
    x = shape(n, r, band(lo, hi, 1, -3)) * slow(n, r, 1.1 + level, .55)
    if level:
        x += .55 * shape(n, r, band(48, 190, 2)) * slow(n, r, 5, .3) * level       # it starts to shake
    return np.tanh(x * lufs_like * .6)


for k, (name, lufs) in enumerate((("thin", -38), ("in between", -33), ("thick", -28))):
    b.cue(f"plan.air-{k + 1}", 1, -10, lufs=lufs, loop=True, kbps=64, note=f"the air the ring is pulled through: {name}")(lambda r, v, k=k: air(r, k))

if __name__ == "__main__":
    b.main(sys.argv[1:], "plan")
