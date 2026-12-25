"""Listens to the voices without ears, as far as arithmetic can.

    uv run --no-project --python 3.12 --with pocketsphinx==5.1.1 --with espeakng-loader==0.2.4 --with numpy python assets/audio/voices_check.py lines.json

English: a small recogniser (PocketSphinx, its model comes inside the package) writes down what it hears; the share of the words
that came through is printed. It is a weak recogniser, so what counts is the comparison: with the radio and without it.
Arabic: no recogniser is to be had without a download, so each clip is laid against the same sentence read by espeak-ng (a
robot, but it reads vocalised Arabic right) and against all the other sentences. If it says what it should, its own sentence
fits best. This tells whether the right sounds are there in the right order. It cannot tell whether it is well spoken.
Both: the voice's pitch and its spread, which is how we know that five people sound like five people."""
import ctypes
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = Path(__file__).parent
VOICE = HERE.parents[1] / "web" / "public" / "audio" / "voice"
SR = 16000


def decode(path):
    raw = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(path), "-ar", str(SR), "-ac", "1", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<f4").astype(np.float64)


def cepstra(x):
    """What a sound is made of, 100 times a second, without its level or the set it came through."""
    x = np.append(x[0], x[1:] - .97 * x[:-1])
    w, h = 400, 160
    f = np.stack([x[i:i + w] * np.hamming(w) for i in range(0, max(1, len(x) - w), h)])
    p = np.abs(np.fft.rfft(f, 512)) ** 2
    hz = np.linspace(0, SR / 2, 257); m = np.linspace(2595 * np.log10(1 + 300 / 700), 2595 * np.log10(1 + 3100 / 700), 24)
    c = 700 * (10 ** (m / 2595) - 1)
    bank = np.maximum(0, np.minimum((hz[None] - c[:-2, None]) / (c[1:-1] - c[:-2])[:, None], (c[2:, None] - hz[None]) / (c[2:] - c[1:-1])[:, None]))
    e = np.log(p @ bank.T + 1e-7 * np.max(p))
    k = np.arange(22)
    d = np.stack([np.cos(np.pi * q * (k + .5) / 22) for q in range(0, 13)])
    y = e @ d.T
    y = y[y[:, 0] > np.percentile(y[:, 0], 95) - 90]            # leave the silences out
    y[:, 0] *= .3
    v = np.gradient(y, axis=0) * 2
    z = np.concatenate([y, v], 1)
    return (z - z.mean(0)) / (z.std(0) + 1e-6)


def distance(a, b):
    """Dynamic time warping: how far apart two sentences are when each may be said at its own speed."""
    n, m = len(a), len(b)
    c = np.sqrt(np.maximum(0, (a ** 2).sum(1)[:, None] + (b ** 2).sum(1)[None] - 2 * a @ b.T))
    D = np.full((n + 1, m + 1), np.inf); D[0, 0] = 0
    # Anti-diagonals, so that numpy does the work.
    for s in range(2, n + m + 1):
        i = np.arange(max(1, s - m), min(n, s - 1) + 1); j = s - i
        D[i, j] = c[i - 1, j - 1] + np.minimum(np.minimum(D[i - 1, j] + .3, D[i, j - 1] + .3), D[i - 1, j - 1])
    return D[n, m] / (n + m)


class Robot:
    """espeak-ng, reading Arabic."""
    def __init__(self):
        import espeakng_loader
        self.lib = ctypes.cdll.LoadLibrary(espeakng_loader.get_library_path())
        self.rate = self.lib.espeak_Initialize(2, 0, str(espeakng_loader.get_data_path()).encode(), 0)
        self.got = []
        P = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.POINTER(ctypes.c_short), ctypes.c_int, ctypes.c_void_p)
        def take(wav, n, _):
            if n > 0 and wav: self.got.append(np.ctypeslib.as_array(wav, (n,)).copy())
            return 0
        self.cb = P(take)
        self.lib.espeak_SetSynthCallback(self.cb)
        self.lib.espeak_SetVoiceByName(b"ar")

    def say(self, text):
        self.got = []
        b = text.replace("~", ".").encode("utf-8") + b"\0"
        self.lib.espeak_Synth(b, len(b), 0, 1, 0, 1, None, None)
        self.lib.espeak_Synchronize()
        x = np.concatenate(self.got) / 32768
        t = np.arange(0, len(x) / self.rate, 1 / SR)
        return np.interp(t, np.arange(len(x)) / self.rate, x)


def pitch(x):
    """The middle of the voice's pitch and how far it moves, in Hz, from autocorrelation on the louder half."""
    f = [x[i:i + 640] for i in range(0, len(x) - 640, 240)]
    e = np.array([np.std(q) for q in f]); out = []
    for q, a in zip(f, e):
        if a < np.percentile(e, 50): continue
        s = np.fft.irfft(np.abs(np.fft.rfft(q * np.hanning(640), 2048)) ** 1.2)[:300]
        k = 48 + int(np.argmax(s[48:230]))
        if s[k] > .25 * s[0]: out.append(SR / k)
    return (np.median(out), np.percentile(out, 85) - np.percentile(out, 15)) if len(out) > 4 else (0, 0)


def main():
    sys.path.insert(0, str(HERE))
    import voices as V
    index = json.loads((VOICE / "index.json").read_text(encoding="utf-8"))
    said_ar = V.arabic()

    from pocketsphinx import Decoder
    dec = Decoder(samprate=SR, loglevel="FATAL")
    spell = {"km": "kilometers", "kilometres": "kilometers"}
    tokens = lambda s: [spell.get(w, w) for w in re.findall(r"[a-z']+", re.sub(r"\d+", " ", s.lower()))]
    def hears(x):
        dec.start_utt(); dec.process_raw((np.clip(np.concatenate([np.zeros(3200), x * .8, np.zeros(3200)]), -1, 1) * 32767).astype("<i2").tobytes(), full_utt=True); dec.end_utt()
        return dec.hyp().hypstr if dec.hyp() else ""
    def share(want, got):
        want, got = tokens(want), tokens(got); hit = 0; j = 0
        for w in want:
            if w in got[j:]: j += got[j:].index(w) + 1; hit += 1
        return hit, len(want)
    sp = V.Speaker(True); a = b = n = 0; voices = {}
    for text, who, file, *_ in index["en"]:
        x = decode(VOICE / file); voices.setdefault(("en", who), []).append(x)
        if "..." in text: continue
        raw = sp.english(V.english(text), who)
        clean = np.interp(np.arange(0, len(raw) / V.SR, 1 / SR), np.arange(len(raw)) / V.SR, raw)
        said = V.english(text); g = hears(x)
        h, w = share(said, g); h0, _ = share(said, hears(clean)); a += h; b += h0; n += w
        if h < .5 * w: print(f"  heard {h}/{w} (clean {h0}): {said} -> {g}")
    print(f"English: words recognised through the radio {a}/{n} = {a / max(1, n):.0%}, without the radio {b}/{n} = {b / max(1, n):.0%}")

    if index["ar"]:
        robot = Robot(); names = sorted({t for t, *_ in index["ar"]}); ref = {t: cepstra(robot.say(said_ar[t])) for t in names}; first = close = 0
        for text, who, file, *_ in index["ar"]:
            x = decode(VOICE / file); voices.setdefault(("ar", who), []).append(x)
            c = cepstra(x[int(.07 * SR):-int(.11 * SR)]); d = sorted((distance(c, r), t) for t, r in ref.items())
            place = [t for _, t in d].index(text) + 1
            first += place == 1; close += place <= 3
            if place > 1: print(f"  place {place} of {len(names)}: {text}   (nearer: {d[0][1]})")
        print(f"Arabic: own sentence fits best {first}/{len(index['ar'])}, among the best three {close}/{len(index['ar'])}")
    for (lang, who), xs in sorted(voices.items()):
        p = pitch(np.concatenate(xs)); print(f"  {lang} {who:17s} pitch {p[0]:4.0f} Hz, moves {p[1]:3.0f} Hz")


if __name__ == "__main__":
    main()
